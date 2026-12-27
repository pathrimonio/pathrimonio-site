// Exige 8 caracteres y alguna cifra para no tomar por código una rama como «task-scheduler».
const CODE_PATTERN = /(?<![A-Za-z0-9])(PLAN|TASK)-(?=[A-Z]*[0-9])[A-Z0-9]{8,}/gi;

export function extractCodes(...texts) {
  const found = new Set();
  for (const text of texts.flat()) {
    for (const match of String(text ?? '').matchAll(CODE_PATTERN)) found.add(match[0].toUpperCase());
  }
  const codes = [...found];
  return {
    plan_ids: codes.filter((code) => code.startsWith('PLAN-')),
    task_ids: codes.filter((code) => code.startsWith('TASK-'))
  };
}
