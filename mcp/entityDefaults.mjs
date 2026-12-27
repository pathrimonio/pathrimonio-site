// Sin un estado explícito lo nuevo nace sin hacer: un valor por defecto no puede dar por hecho algo que nadie declaró.
export const DEFAULT_STATUS = { story: 'Pendiente', dataModel: 'Borrador', interface: 'Borrador' };

/** Un criterio enviado sin `checked` conserva lo que ya tenía, buscado por id o por texto; si es nuevo, queda sin marcar. */
export function buildStoryCriteriaRows(storyId, criteria = [], existing = []) {
  const byId = new Map(existing.map((row) => [row.id, row]));
  const byText = new Map(existing.map((row) => [row.text, row]));
  return criteria.map((criterion, position) => {
    const previous = criterion.id ? byId.get(String(criterion.id)) : byText.get(criterion.text);
    return {
      story_id: storyId,
      id: String(criterion.id || `crit-${position + 1}`),
      text: criterion.text,
      checked: criterion.checked ?? previous?.checked ?? false,
      position
    };
  });
}
