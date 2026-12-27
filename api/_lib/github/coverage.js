const MAX_HISTORY_PAGES = 10;
const MAX_COMPARES = 50;

/**
 * Dice qué commits fusionados están contenidos en el de una señal, por parentesco y nunca por fecha: un commit
 * antiguo puede fusionarse después. El historial leído se reutiliza entre señales del mismo repositorio.
 */
export function createCoverage(github, fullName, { outOfTime = () => false } = {}) {
  const parents = new Map();

  async function readHistory(sha, pending) {
    const missing = new Set(pending).add(sha);
    const keep = (commits) =>
      commits.forEach((commit) => {
        parents.set(commit.sha, (commit.parents ?? []).map((parent) => parent.sha));
        missing.delete(commit.sha);
      });
    const { items } = await github.list(fullName, `/commits?sha=${sha}`, {
      maxPages: MAX_HISTORY_PAGES,
      done: (batch) => {
        keep(batch);
        return !missing.size || outOfTime();
      }
    });
    // `done` no se consulta en la última página.
    keep(items);
  }

  function ancestorsOf(sha) {
    const seen = new Set([sha]);
    const queue = [sha];
    let complete = true;
    while (queue.length) {
      const known = parents.get(queue.pop());
      if (!known) {
        complete = false;
        continue;
      }
      for (const parent of known) {
        if (!seen.has(parent)) {
          seen.add(parent);
          queue.push(parent);
        }
      }
    }
    return { seen, complete };
  }

  return async function containedMerges(sha, mergeShas) {
    const candidates = mergeShas.filter((candidate) => candidate !== sha);
    if (!candidates.length) return [];
    if (!parents.has(sha)) await readHistory(sha, candidates);
    const { seen, complete } = ancestorsOf(sha);
    const contained = candidates.filter((candidate) => seen.has(candidate));
    if (complete) return contained;

    // Lo que queda más atrás del historial leído se pregunta de uno en uno, del más reciente al más antiguo.
    for (const candidate of candidates.filter((item) => !seen.has(item)).slice(0, MAX_COMPARES)) {
      if (outOfTime()) break;
      try {
        const { status } = await github.get(fullName, `/compare/${candidate}...${sha}?per_page=1`);
        if (status === 'ahead' || status === 'identical') contained.push(candidate);
      } catch (error) {
        // Un commit reescrito ya no existe en GitHub.
        if (error.status !== 404) throw error;
      }
    }
    return contained;
  };
}
