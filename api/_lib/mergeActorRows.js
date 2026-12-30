/**
 * Primero se mueven las referencias y al final se borra: si algo falla a mitad, no se pierde ninguna ficha y se puede repetir.
 */
export async function mergeActorRows(sb, { projectId, keepId, removeIds, patch = {} }) {
  const run = async (query, what) => {
    const { data, error } = await query;
    if (error) throw new Error(`No se pudo ${what}: ${error.message}`);
    return data || [];
  };
  const saveRow = async (table, id, values, what) => {
    const rows = await run(sb.from(table).update(values).eq('id', id).select('id'), what);
    if (!rows.length) throw new Error(`No se pudo ${what}: sin permiso o el registro ya no existe.`);
  };
  const removed = new Set(removeIds.map(String));
  const swap = (id) => (removed.has(String(id)) ? keepId : id);
  const flowPatch = (row) => {
    const steps = (Array.isArray(row.steps) ? row.steps : []).map((s) => (removed.has(String(s?.actorId)) ? { ...s, actorId: keepId } : s));
    const owner = swap(row.owner_actor_id);
    const changed = owner !== row.owner_actor_id || steps.some((s, i) => s !== row.steps[i]);
    return changed ? { owner_actor_id: owner, steps } : null;
  };

  const actorRows = await run(sb.from('actors').select('id, software_role_ids').eq('project_id', projectId), 'leer los roles');
  const present = new Set(actorRows.map((a) => String(a.id)));
  if (!present.has(String(keepId)) || [...removed].some((id) => !present.has(id))) throw new Error('Las fichas cambiaron desde que se preparó el cambio. Vuelve a pedirlo.');

  const flowRows = await run(sb.from('business_flows').select('id, owner_actor_id, steps').eq('project_id', projectId), 'leer los procesos');
  for (const row of flowRows) {
    const values = flowPatch(row);
    if (values) await saveRow('business_flows', row.id, values, 'actualizar los procesos');
  }
  // Una propuesta sin decidir restauraría la ficha eliminada al adoptarse.
  const versionRows = await run(
    sb.from('business_flow_versions').select('id, owner_actor_id, steps').eq('project_id', projectId).eq('status', 'proposed'),
    'leer las propuestas de procesos'
  );
  for (const row of versionRows) {
    const values = flowPatch(row);
    if (values) await saveRow('business_flow_versions', row.id, values, 'actualizar las propuestas de procesos');
  }
  await run(sb.from('interface_roles').update({ actor_id: keepId }).in('actor_id', [...removed]).select('interface_id'), 'actualizar las pantallas');
  for (const row of actorRows) {
    const ids = row.software_role_ids || [];
    if (!removed.has(String(row.id)) && ids.some((id) => removed.has(String(id)))) {
      await saveRow('actors', row.id, { software_role_ids: [...new Set(ids.map(swap))] }, 'actualizar los vínculos entre roles');
    }
  }
  const keepValues = {
    ...(patch.description !== undefined ? { description: patch.description } : {}),
    ...(patch.systemAreas ? { system_areas: patch.systemAreas } : {}),
    ...(patch.softwareRoleIds ? { software_role_ids: [...new Set(patch.softwareRoleIds.map(swap))] } : {}),
    ...(patch.assignedWorker ? { assigned_worker: patch.assignedWorker, assigned_worker_name: patch.assignedWorkerName || null } : {})
  };
  if (Object.keys(keepValues).length) await saveRow('actors', keepId, keepValues, 'completar la ficha que queda');

  // Con RLS, una actualización sin permiso afecta 0 filas sin dar error: se relee antes de borrar.
  const pending = await run(sb.from('interface_roles').select('interface_id').in('actor_id', [...removed]), 'comprobar las pantallas');
  if (pending.length) throw new Error(`${pending.length} pantalla(s) siguen usando las fichas repetidas. No eliminé ninguna.`);

  const deleted = await run(sb.from('actors').delete().eq('project_id', projectId).in('id', [...removed]).select('id'), 'eliminar las fichas repetidas');
  if (deleted.length !== removed.size) throw new Error(`Se eliminaron ${deleted.length} de ${removed.size} fichas repetidas.`);
}
