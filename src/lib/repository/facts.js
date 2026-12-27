/** De una fila de repository_events al hecho que entiende verifiedLevel. */
export function toFact(row, repository) {
  return {
    type: row.type,
    source: row.source ?? 'github',
    repository,
    commits: row.commits,
    at: row.occurred_at,
    result: row.result,
    environment: row.environment
  };
}
