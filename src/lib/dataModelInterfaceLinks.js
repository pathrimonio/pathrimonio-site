// Una tabla puede apuntar a una interfaz que se guarda en el mismo lote.
// La base exige que la interfaz exista antes que el enlace, así que la tabla se
// guarda primero sin ese enlace y el enlace se pone después de guardar las
// interfaces. Sin esto el guardado falla con 23503 y corta el resto del lote.

export function splitInterfaceLinks(models = [], pendingInterfaces = [], validInterfaceIds = null) {
  const pendingIds = new Set(
    (pendingInterfaces || []).map((item) => (item && typeof item === 'object' ? item.id : item)).filter(Boolean)
  );
  const firstPassValidIds = new Set();
  if (validInterfaceIds) {
    for (const id of validInterfaceIds) {
      if (!pendingIds.has(id)) firstPassValidIds.add(id);
    }
  }
  const deferred = [];
  for (const model of models || []) {
    const linked = model?.linkedInterface;
    if (!linked || !pendingIds.has(linked)) continue;
    if (validInterfaceIds && !validInterfaceIds.has(linked)) continue;
    deferred.push({ model, interfaceId: linked });
  }
  return {
    // Sin lista de interfaces válidas, cualquier enlace vale salvo los del lote.
    firstPassValidIds: validInterfaceIds ? firstPassValidIds : { has: (id) => !pendingIds.has(id) },
    pendingIds,
    deferred
  };
}
