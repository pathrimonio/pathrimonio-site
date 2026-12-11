import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const PLUGIN_ROOT = 'C:/Users/jhan4/.gemini/config/plugins/pathrimonio-sync';
const GUARD_PATH = join(PLUGIN_ROOT, 'scripts', 'sync-guard.mjs');

// El plugin vive fuera del repositorio, en la PC de desarrollo. Donde no está
// (por ejemplo en las pruebas automáticas de GitHub) estas pruebas se saltan.
const PLUGIN_AVAILABLE = existsSync(GUARD_PATH);
const SKIP_REASON = PLUGIN_AVAILABLE ? false : `no se encontró el plugin en ${GUARD_PATH}`;

const {
  detectPathrimonioProject,
  evaluateStopSyncHook,
  parseToolInvocation
} = PLUGIN_AVAILABLE ? await import(pathToFileURL(GUARD_PATH).href) : {};

const pluginTest = (name, fn) => test(name, { skip: SKIP_REASON }, fn);

pluginTest('parseToolInvocation unwraps quoted transcript.jsonl args cleanly for edit_file and call_mcp_tool', () => {
  const editParsed = parseToolInvocation({
    name: 'edit_file',
    args: {
      Path: '"f:\\\\SITIO_PATHRIMONIO\\\\src\\\\App.jsx"'
    }
  });
  assert.equal(editParsed.toolName, 'edit_file');
  assert.equal(editParsed.parsedArgs.Path, 'f:\\SITIO_PATHRIMONIO\\src\\App.jsx');

  const mcpParsed = parseToolInvocation({
    name: 'call_mcp_tool',
    args: {
      ServerName: '"pathrimonio-files"',
      ToolName: '"sync_modified_file"',
      Arguments: '{"project_id":"pathway","local_file_path":"F:\\\\Pathway\\\\src\\\\app.ts"}'
    }
  });
  assert.equal(mcpParsed.mcpServer, 'pathrimonio-files');
  assert.equal(mcpParsed.mcpTool, 'sync_modified_file');
  assert.equal(mcpParsed.parsedArgs.project_id, 'pathway');
});

pluginTest('detectPathrimonioProject resolves .pathrimonio.json and registry fallback across repos', () => {
  assert.equal(existsSync(join(PLUGIN_ROOT, 'plugin.json')), true);
  assert.equal(existsSync(join(PLUGIN_ROOT, 'rules', 'AGENTS.md')), true);
  assert.equal(existsSync(join(PLUGIN_ROOT, 'skills', 'pathrimonio-sync', 'SKILL.md')), true);
  assert.equal(existsSync(join(PLUGIN_ROOT, 'hooks.json')), true);

  const siteProj = detectPathrimonioProject({
    cwd: 'f:\\SITIO_PATHRIMONIO',
    workspacePaths: ['f:\\SITIO_PATHRIMONIO']
  });
  assert.equal(siteProj?.project_id, 'pathrimonio-site');

  const pathwayProj = detectPathrimonioProject({
    cwd: 'F:\\Pathway\\Pathway\\app-android',
    workspacePaths: ['F:\\Pathway']
  });
  assert.equal(pathwayProj?.project_id, 'pathway');

  const unknownProj = detectPathrimonioProject({
    cwd: 'C:\\Temp\\random-unrelated-app',
    workspacePaths: ['C:\\Temp\\random-unrelated-app']
  });
  assert.equal(unknownProj, null);
});

pluginTest('evaluateStopSyncHook reminds once when project files are edited without MCP sync and avoids loops', () => {
  const registry = [
    { project_id: 'pathway', root_name: 'Pathway', paths: ['F:/Pathway'] }
  ];

  // 1. Read-only turn -> allows stop
  assert.deepEqual(
    evaluateStopSyncHook(
      { terminationReason: 'NO_TOOL_CALL', continuationActive: false, cwd: 'F:\\Pathway' },
      { steps: [{ step_index: 1, type: 'USER_INPUT' }], registry }
    ),
    {}
  );

  // 2. Edited code without pathrimonio-files sync -> asks to continue
  const blocked = evaluateStopSyncHook(
    { terminationReason: 'NO_TOOL_CALL', continuationActive: false, cwd: 'F:\\Pathway' },
    {
      steps: [
        { step_index: 10, type: 'USER_INPUT' },
        {
          step_index: 11,
          tool_calls: [
            { name: 'edit_file', args: { Path: '"F:\\\\Pathway\\\\Pathway\\\\app-android\\\\src\\\\index.tsx"' } }
          ]
        }
      ],
      registry
    }
  );
  assert.equal(blocked.decision, 'continue');
  assert.match(blocked.reason, /pathway/);
  assert.match(blocked.reason, /index\.tsx/);

  // 3. continuationActive = true -> never loops
  assert.deepEqual(
    evaluateStopSyncHook(
      { terminationReason: 'NO_TOOL_CALL', continuationActive: true, cwd: 'F:\\Pathway' },
      {
        steps: [
          { step_index: 10, type: 'USER_INPUT' },
          {
            step_index: 11,
            tool_calls: [{ name: 'edit_file', args: { Path: '"F:\\\\Pathway\\\\foo.ts"' } }]
          }
        ],
        registry
      }
    ),
    {}
  );

  // 4. Synced via sync_modified_file after edit -> allows stop
  assert.deepEqual(
    evaluateStopSyncHook(
      { terminationReason: 'NO_TOOL_CALL', continuationActive: false, cwd: 'F:\\Pathway' },
      {
        steps: [
          { step_index: 20, type: 'USER_INPUT' },
          {
            step_index: 21,
            tool_calls: [
              { name: 'edit_file', args: { Path: '"F:\\\\Pathway\\\\Pathway\\\\app-android\\\\src\\\\index.tsx"' } }
            ]
          },
          {
            step_index: 22,
            tool_calls: [
              {
                name: 'call_mcp_tool',
                args: {
                  ServerName: '"pathrimonio-files"',
                  ToolName: '"sync_modified_file"',
                  Arguments: '{"project_id":"pathway","local_file_path":"F:\\\\Pathway\\\\Pathway\\\\app-android\\\\src\\\\index.tsx"}'
                }
              }
            ]
          }
        ],
        registry
      }
    ),
    {}
  );

  // 5. Edited then later recorded change via record_project_change -> allows stop
  const tempRoot = join(tmpdir(), `pathrimonio-hook-test-${Date.now()}`);
  mkdirSync(tempRoot, { recursive: true });
  try {
    writeFileSync(join(tempRoot, '.pathrimonio.json'), JSON.stringify({ project_id: 'smat', root_name: 'SMAT' }));
    const res = evaluateStopSyncHook({
      terminationReason: 'NO_TOOL_CALL',
      continuationActive: false,
      cwd: tempRoot
    }, {
      steps: [
        { step_index: 30, type: 'USER_INPUT' },
        { step_index: 31, tool_calls: [{ name: 'write_file', args: { Path: JSON.stringify(join(tempRoot, 'README.md')) } }] },
        {
          step_index: 32,
          tool_calls: [{
            name: 'call_mcp_tool',
            args: {
              ServerName: '"pathrimonio-files"',
              ToolName: '"record_project_change"',
              Arguments: '{"project_id":"smat","summary":"Docs updated"}'
            }
          }]
        }
      ]
    });
    assert.deepEqual(res, {});
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});
