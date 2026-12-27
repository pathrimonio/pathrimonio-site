// Revertir una reversión devuelve el trabajo: cuenta como un cambio nuevo, no como otra reversión.
const REAPPLY = /^(Reapply\b|Revert "Revert\b)/;

export const isReapply = (message) => REAPPLY.test(String(message ?? '').trim());

// Las ramas que crea el botón «Revert» de GitHub repiten el nombre de la rama revertida, con sus códigos.
export const isRevertBranch = (branch) => /^revert-\d+-/.test(String(branch ?? ''));

export function revertedCommits(message) {
  if (isReapply(message)) return [];
  return [...String(message ?? '').matchAll(/This reverts commit ([0-9a-f]{40})/gi)].map((m) => m[1].toLowerCase());
}

export function revertedPullRequests(body, repository) {
  const numbers = [];
  for (const [, repo, number] of String(body ?? '').matchAll(/^Reverts\s+([\w.-]+\/[\w.-]+)?#(\d+)/gim)) {
    if (!repo || repo.toLowerCase() === String(repository).toLowerCase()) numbers.push(Number(number));
  }
  return numbers;
}

const QUOTED = [/\b(Revert|Reapply) ".*"/g, /^Reverts\s+.*$/gim, /This reverts commit [0-9a-f]+/gi];

/** Quita lo que solo cita el trabajo revertido, para no darlo por hecho otra vez. */
export function withoutRevertQuotes(text) {
  if (isReapply(text)) return String(text ?? '');
  return QUOTED.reduce((rest, pattern) => rest.replace(pattern, ''), String(text ?? ''));
}

export const quotedByRevert = (text) =>
  isReapply(text) ? '' : QUOTED.flatMap((pattern) => String(text ?? '').match(pattern) ?? []).join('\n');
