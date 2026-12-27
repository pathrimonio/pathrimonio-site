import { norm } from './intelligence/shared.js';

const FLOW_CODE_PATTERN = /\b(PN|FS)-\d{1,4}\b/i;

/**
 * El modelo cita procesos de muchas formas: «PN-003», «Lienzo principal (PN-003)» o solo el nombre.
 * El código manda; un nombre repetido en varios procesos se informa como ambiguo en vez de adivinar.
 * La comparten la herramienta que borra o mueve y el control de riesgo: si difieren, se confirma un proceso y se toca otro.
 */
export function findFlowByRef(flows = [], ref) {
  const text = String(ref || '').trim();
  if (!text) return { flow: null, ambiguous: [] };
  const code = FLOW_CODE_PATTERN.exec(text)?.[0]?.toUpperCase();
  if (code) {
    const byCode = flows.filter((f) => String(f.code || '').toUpperCase() === code);
    if (byCode.length === 1) return { flow: byCode[0], ambiguous: [] };
  }
  const byId = flows.find((f) => String(f.id) === text);
  if (byId) return { flow: byId, ambiguous: [] };
  const name = norm(text.replace(/\([^)]*\)/g, '').replace(FLOW_CODE_PATTERN, '').replace(/[«»"“”]/g, ''));
  // Sin este corte, un código inexistente deja el nombre vacío y coincide con un proceso sin nombre.
  const byName = name ? flows.filter((f) => norm(f.name) === name) : [];
  if (byName.length === 1) return { flow: byName[0], ambiguous: [] };
  return { flow: null, ambiguous: byName };
}
