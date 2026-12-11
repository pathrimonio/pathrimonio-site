/**
 * Aplica sobre colecciones en memoria el efecto de una solicitud aprobada de la Bandeja.
 * Devuelve false si el tipo de solicitud no se resuelve aquí (lo maneja el repositorio).
 */
export function applyApprovedPayloadToState(payload = {}, { siteProjects = [], marketPaths = [] } = {}) {
  const now = new Date().toISOString();

  if (payload.kind === 'publish_site_project' && payload.project_id) {
    const project = siteProjects.find((sp) => sp.id === payload.project_id);
    if (project) {
      project.name = payload.proposed_live?.name || project.draft_name || project.name;
      project.status = payload.proposed_live?.status || project.draft_status || project.status;
      project.public_summary =
        payload.proposed_live?.public_summary || project.draft_summary || project.public_summary;
      project.draft_name = null;
      project.draft_status = null;
      project.draft_summary = null;
      project.cms_state = 'PUBLISHED';
      project.is_published = true;
      project.updated_at = now;
    }
    return true;
  }

  if (payload.kind === 'certify_market_path' && payload.market_path_id) {
    const path = marketPaths.find((m) => m.id === payload.market_path_id);
    if (path) {
      path.status = 'VALIDATED';
      path.is_patrimonio_validated = true;
      path.published_at = path.published_at || now;
      path.updated_at = now;
    }
    return true;
  }

  return false;
}

export function markQueueItemReviewed(item, { decision, reviewerEmail, reviewNote }) {
  item.status = decision;
  item.reviewed_by = reviewerEmail || 'admin';
  item.review_note = reviewNote || '';
  item.reviewed_at = new Date().toISOString();
  return item;
}
