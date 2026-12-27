import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : sourceFiles(full);
    return ['.js', '.jsx', '.mjs'].includes(extname(entry.name)) ? [full] : [];
  });
}

test('ningún archivo del repositorio, que es público, trae contraseñas escritas', () => {
  const offenders = ['src', 'api', 'mcp', 'scripts']
    .flatMap((dir) => sourceFiles(join(root, dir)))
    .filter((file) => /\bpassword\s*[:=]\s*(['"])[^'"\s]{6,}\1/i.test(readFileSync(file, 'utf8')));
  assert.deepEqual(offenders, []);
});
