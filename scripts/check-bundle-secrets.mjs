// Falla si el sitio compilado contiene una clave: cualquier visitante podría copiarla.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const KEY_PATTERNS = {
  'clave de Google': /\bAIza[0-9A-Za-z_-]{35}|\bAQ\.[A-Za-z0-9_-]{30,}/,
  'clave de OpenAI o compatible': /\bsk-(?:proj-)?[A-Za-z0-9]{32,}/,
  'clave secreta de Supabase': /\bsb_secret_[A-Za-z0-9_-]{16,}/,
  'token de GitHub': /\bgh[pousr]_[A-Za-z0-9]{36,}/
};
const JWT = /\beyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g;

// La clave "anon" de Supabase también es un JWT y es pública por diseño; "service_role" no.
function hasServiceRoleJwt(text) {
  return [...text.matchAll(JWT)].some(([, payload]) => {
    try {
      return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).role === 'service_role';
    } catch {
      return false;
    }
  });
}

export function findSecretsInText(text) {
  const found = Object.entries(KEY_PATTERNS).filter(([, re]) => re.test(text)).map(([label]) => label);
  return hasServiceRoleJwt(text) ? [...found, 'clave service_role de Supabase'] : found;
}

function* textFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* textFiles(path);
    else if (/\.(?:js|mjs|css|html|json|map|txt|svg)$/i.test(entry.name)) yield path;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const dir = process.argv[2] || 'dist';
  if (!existsSync(dir)) {
    console.error(`No existe ${dir}: compila antes de revisar.`);
    process.exit(1);
  }
  const problems = [...textFiles(dir)].flatMap((file) => findSecretsInText(readFileSync(file, 'utf8')).map((label) => `${file}: ${label}`));
  if (problems.length) {
    console.error(`El sitio compilado contiene claves:\n${problems.join('\n')}`);
    process.exit(1);
  }
  console.log(`${dir} no contiene claves.`);
}
