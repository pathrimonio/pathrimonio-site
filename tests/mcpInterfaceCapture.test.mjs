import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import {
  buildCaptureStoragePath,
  captureScreenshotsWithPlaywright,
  detectImageDimensions,
  mergeInterfaceImages,
  normalizeViewports,
  parseStoredImages,
  resolveBrowserExecutablePath,
  serializeInterfaceImages,
  summarizeImagesForListing
} from '../mcp/interfaceCapture.mjs';

test('parseStoredImages, serializeInterfaceImages and mergeInterfaceImages support single, gallery JSON and replace/append modes', () => {
  assert.deepEqual(parseStoredImages(null), []);
  assert.deepEqual(parseStoredImages('https://cdn.test/a.png'), ['https://cdn.test/a.png']);
  assert.deepEqual(
    parseStoredImages('["https://cdn.test/a.png","https://cdn.test/b.png","https://cdn.test/a.png"]'),
    ['https://cdn.test/a.png', 'https://cdn.test/b.png']
  );

  assert.equal(serializeInterfaceImages([]), null);
  assert.equal(serializeInterfaceImages(['https://cdn.test/a.png']), 'https://cdn.test/a.png');
  assert.equal(
    serializeInterfaceImages(['https://cdn.test/a.png', 'https://cdn.test/b.png']),
    '["https://cdn.test/a.png","https://cdn.test/b.png"]'
  );

  assert.deepEqual(
    mergeInterfaceImages('https://cdn.test/a.png', ['https://cdn.test/b.png'], 'replace'),
    ['https://cdn.test/b.png']
  );
  assert.deepEqual(
    mergeInterfaceImages('https://cdn.test/a.png', ['https://cdn.test/b.png', 'https://cdn.test/a.png'], 'append'),
    ['https://cdn.test/a.png', 'https://cdn.test/b.png']
  );

  const summary = summarizeImagesForListing('["https://cdn.test/screen.png","data:image/png;base64,iVBORw0KGgoAAA"]');
  assert.equal(summary.images_count, 2);
  assert.equal(summary.images[0], 'https://cdn.test/screen.png');
  assert.match(summary.images[1], /^\[inline-base64 len=/);
});

test('buildCaptureStoragePath and normalizeViewports sanitize paths and build desktop/mobile presets cleanly', () => {
  const path = buildCaptureStoragePath({
    projectId: 'mi-proyecto/local',
    interfaceId: 'INT TEST 01',
    slotLabel: 'Desktop View',
    ext: 'png',
    timestamp: 1700000000000
  });
  assert.equal(path, 'mi-proyecto-local/INT-TEST-01/1700000000000-Desktop-View.png');

  const vps = normalizeViewports(['desktop', 'mobile']);
  assert.equal(vps.length, 2);
  assert.deepEqual({ label: vps[0].label, width: vps[0].width, height: vps[0].height, isMobile: vps[0].isMobile }, {
    label: 'desktop',
    width: 1440,
    height: 900,
    isMobile: false
  });
  assert.deepEqual({ label: vps[1].label, width: vps[1].width, height: vps[1].height, isMobile: vps[1].isMobile }, {
    label: 'mobile',
    width: 390,
    height: 844,
    isMobile: true
  });
});

test('detectImageDimensions reads PNG header dimensions accurately and resolveBrowserExecutablePath locates Chromium', () => {
  // Minimal valid PNG signature + IHDR chunk declaring 1440x900
  const pngBuf = Buffer.alloc(24, 0);
  pngBuf[0] = 0x89;
  pngBuf[1] = 0x50;
  pngBuf[2] = 0x4e;
  pngBuf[3] = 0x47;
  pngBuf.write('IHDR', 12, 'ascii');
  pngBuf.writeUInt32BE(1440, 16);
  pngBuf.writeUInt32BE(900, 20);

  const dims = detectImageDimensions(pngBuf);
  assert.deepEqual(dims, { width: 1440, height: 900, aspectRatio: 1.6 });

  const browserPath = resolveBrowserExecutablePath();
  assert.ok(browserPath && existsSync(browserPath), `Debe resolver Chromium/Chrome válido: ${browserPath}`);
});

test('captureScreenshotsWithPlaywright captures desktop and mobile PNGs from a local URL', async () => {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`
      <!doctype html>
      <html>
        <body style="margin:0;background:#18181b;color:#f5a623;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;">
          <main id="screen-root"><h1>Pathrimonio Local Screen Preview</h1></main>
        </body>
      </html>
    `);
  });

  await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  const { port } = server.address();
  const targetUrl = `http://127.0.0.1:${port}/`;

  try {
    const captures = await captureScreenshotsWithPlaywright({
      url: targetUrl,
      viewports: ['desktop', 'mobile'],
      wait_for_selector: '#screen-root',
      wait_ms: 100
    });

    assert.equal(captures.length, 2);
    assert.equal(captures[0].label, 'desktop');
    assert.equal(captures[0].width, 1440);
    assert.equal(captures[0].height, 900);
    assert.equal(captures[0].aspectRatio, 1.6);
    assert.ok(captures[0].buffer.length > 500);

    assert.equal(captures[1].label, 'mobile');
    assert.equal(captures[1].width, 780);
    assert.ok(captures[1].height >= 1680 && captures[1].height <= 1700, `Unexpected mobile height ${captures[1].height}`);
    assert.ok(captures[1].aspectRatio < 0.7);
    assert.ok(captures[1].buffer.length > 500);
  } finally {
    await new Promise((resolveClose) => server.close(resolveClose));
  }
});

test('MCP pathrimonio-files server registers 58 tools including interface capture, change tracking, render_puml, the agent task queue, business flows/rules, project analyses and flow versions, project read models, deletions, repository registration and development plans', async () => {
  const transport = new StdioClientTransport({
    command: 'node',
    args: [join(process.cwd(), 'mcp', 'pathrimonio-mcp-server.mjs')]
  });
  const client = new Client({ name: 'test-mcp-client', version: '1.0.0' });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    const names = new Set(tools.map((t) => t.name));

    assert.ok(names.has('list_interfaces'));
    assert.ok(names.has('upsert_interface'));
    assert.ok(names.has('delete_interface'));
    assert.ok(names.has('upload_interface_image'));
    assert.ok(names.has('capture_interface_screenshot'));
    assert.ok(names.has('update_project_metadata'));
    assert.ok(names.has('record_project_change'));
    assert.ok(names.has('list_project_changes'));
    assert.ok(names.has('upsert_actor'));
    assert.ok(names.has('upsert_story'));
    assert.ok(names.has('upsert_data_model'));
    assert.ok(names.has('render_puml'));
    for (const name of ['list_agent_tasks', 'claim_agent_task', 'complete_agent_task']) assert.ok(names.has(name), name);
    for (const name of ['upsert_business_flow', 'upsert_business_rule']) assert.ok(names.has(name), name);
    for (const name of ['get_project_overview', 'list_actors', 'list_stories', 'list_data_models', 'list_business_flows']) {
      assert.ok(names.has(name), name);
    }
    for (const name of ['delete_actor', 'delete_story', 'delete_data_model', 'delete_business_flow', 'delete_business_rule']) {
      assert.ok(names.has(name), name);
    }
    for (const name of ['register_repository', 'create_agent_task', 'update_inbox_item_status', 'update_implementation_request_status']) {
      assert.ok(names.has(name), name);
    }
    for (const name of ['upsert_project_analysis', 'propose_business_flow_version', 'list_project_analyses', 'list_business_flow_versions']) {
      assert.ok(names.has(name), name);
    }
    for (const name of ['create_plan', 'update_plan', 'list_plans', 'get_plan', 'submit_plan_for_review', 'create_tasks_from_plan']) {
      assert.ok(names.has(name), name);
    }
    const updatePlanSchema = tools.find((t) => t.name === 'update_plan')?.inputSchema?.properties || {};
    assert.equal('status' in updatePlanSchema, false, 'update_plan no acepta un estado');
    assert.equal(tools.length, 58);

    const upsertSchema = tools.find((t) => t.name === 'upsert_interface')?.inputSchema?.properties || {};
    assert.ok(upsertSchema.image && upsertSchema.images && upsertSchema.image_mode && upsertSchema.image_aspect);

    const renderPumlRes = await client.callTool({
      name: 'render_puml',
      arguments: {
        puml_source: '@startuml\nclass User\n@enduml',
        format: 'json'
      }
    });
    const parsed = JSON.parse(renderPumlRes.content[0].text);
    assert.equal(parsed.ok, true);
    assert.ok(parsed.encoded && parsed.encoded.length > 5);
    assert.ok(parsed.svgUrl.includes('plantuml.com/plantuml/svg/'));
    assert.ok(parsed.pngUrl.includes('plantuml.com/plantuml/png/'));
    assert.ok(parsed.epsUrl.includes('plantuml.com/plantuml/eps/'));
  } finally {
    await client.close();
  }
});
