import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { normalizeRoleCode } from '../auth/permissionsConfig';
import { COMPLAINT_DETAIL_COLUMNS, COMPLAINT_LIST_COLUMNS } from '../lib/complaints/complaintResponse';
import { recordSystemAudit } from './platformService';

// Se lee con la sesión de la persona: las reglas de la base solo dejan ver y editar a un administrador.
// No pasa por la API de Vercel (el sitio ya usa 11 de sus 12 funciones).

export async function fetchComplaintSummaries() {
  if (!isSupabaseConfigured || !supabase) return { complaints: [], error: 'Supabase no está configurado.' };
  const { data, error } = await supabase
    .from('complaints')
    .select(COMPLAINT_LIST_COLUMNS)
    .order('created_at', { ascending: true })
    .limit(500);
  if (error) return { complaints: [], error: error.message };
  return { complaints: data || [], error: null };
}

export async function fetchComplaintDetail(complaintCode) {
  if (!isSupabaseConfigured || !supabase) throw new Error('Supabase no está configurado.');
  const { data, error } = await supabase
    .from('complaints')
    .select(COMPLAINT_DETAIL_COLUMNS)
    .eq('complaint_code', complaintCode)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('La hoja no existe o tu cuenta no tiene permiso para verla.');
  return data;
}

export async function saveComplaintResponse(complaintCode, patch, reviewerUser) {
  if (normalizeRoleCode(reviewerUser) !== 'admin') throw new Error('Solo un administrador registra respuestas.');
  if (!isSupabaseConfigured || !supabase) throw new Error('Supabase no está configurado.');
  const { data, error } = await supabase
    .from('complaints')
    .update(patch)
    .eq('complaint_code', complaintCode)
    .select(COMPLAINT_DETAIL_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(error.message);
  // Sin permiso, RLS no devuelve error: responde cero filas.
  if (!data) throw new Error('La hoja no se actualizó: no existe o tu cuenta no tiene permiso.');
  await recordSystemAudit({
    actorEmail: reviewerUser?.email,
    actorRole: reviewerUser?.role,
    actionType: 'update_complaint_status',
    targetId: complaintCode,
    summary: `Hoja ${complaintCode} pasó a "${data.status}".`
  });
  return data;
}
