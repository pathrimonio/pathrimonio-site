import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { validateInboxPayload } from '../lib/projectInbox';

const LOCAL_STORAGE_KEY = 'pathrimonio_project_inbox_v1';

function readLocalInbox() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalInbox(items) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignorar error de cuota en almacenamiento local
  }
}

async function getAccessToken() {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || null;
  } catch {
    return null;
  }
}

export async function listProjectInboxItems(projectId = 'all') {
  // Primero la API: atiende igual a visitantes sin sesión (página pública del
  // buzón) y al equipo, y oculta los datos de contacto a quien no es del equipo.
  // La lectura directa a la base solo devuelve lo que las reglas de acceso
  // permiten a cada usuario, así que queda como respaldo.
  try {
    const params = new URLSearchParams();
    if (projectId && projectId !== 'all') params.set('project_id', projectId);
    const token = await getAccessToken();
    const res = await fetch(`/api/v1/project-inbox?${params.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.items)) return json.items;
    }
  } catch {
    // Sin API disponible (modo dev Vite puro): seguir con la base o el almacenamiento local
  }

  if (isSupabaseConfigured && supabase) {
    let query = supabase
      .from('project_inbox_items')
      .select('*')
      .order('created_at', { ascending: false });
    if (projectId && projectId !== 'all') {
      query = query.eq('project_id', projectId);
    }
    const { data, error } = await query;
    if (!error && Array.isArray(data)) {
      return data;
    }
  }

  const localItems = readLocalInbox();
  if (!projectId || projectId === 'all') return localItems;
  return localItems.filter((item) => item.project_id === projectId);
}

export async function createProjectInboxItem(payload) {
  const validation = validateInboxPayload(payload);
  if (!validation.ok) {
    throw new Error(validation.error);
  }
  const nowIso = new Date().toISOString();
  const row = {
    ...validation.value,
    created_at: nowIso,
    updated_at: nowIso
  };

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('project_inbox_items')
      .insert(row)
      .select('*')
      .single();
    if (!error && data) {
      return data;
    }
  }

  try {
    const token = await getAccessToken();
    const res = await fetch('/api/v1/project-inbox', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify(row)
    });
    if (res.ok) {
      const json = await res.json();
      if (json.item) return json.item;
    }
  } catch {
    // Fallback local si no hay API disponible
  }

  const current = readLocalInbox();
  writeLocalInbox([row, ...current]);
  return row;
}

export async function updateProjectInboxItem(id, patch = {}) {
  const nextPatch = {
    ...patch,
    updated_at: new Date().toISOString()
  };

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('project_inbox_items')
      .update(nextPatch)
      .eq('id', id)
      .select('*')
      .single();
    if (!error && data) {
      return data;
    }
  }

  try {
    const token = await getAccessToken();
    const res = await fetch('/api/v1/project-inbox', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ id, ...nextPatch })
    });
    if (res.ok) {
      const json = await res.json();
      if (json.item) return json.item;
    }
  } catch {
    // Fallback local
  }

  const current = readLocalInbox();
  const updated = current.map((item) => (item.id === id ? { ...item, ...nextPatch } : item));
  writeLocalInbox(updated);
  return updated.find((item) => item.id === id) || null;
}

export async function upvoteProjectInboxItem(item) {
  // El voto pasa por la API (cualquiera puede votar, pero solo el equipo puede
  // editar un registro directamente en la base).
  try {
    const token = await getAccessToken();
    const res = await fetch('/api/v1/project-inbox', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ id: item.id, action: 'upvote' })
    });
    if (res.ok) {
      const json = await res.json();
      if (json.item) return json.item;
    }
  } catch {
    // Sin API: respaldo local
  }
  const nextVotes = Number(item?.upvotes || 0) + 1;
  const current = readLocalInbox();
  const updated = current.map((row) => (row.id === item.id ? { ...row, upvotes: nextVotes } : row));
  writeLocalInbox(updated);
  return updated.find((row) => row.id === item.id) || { ...item, upvotes: nextVotes };
}

export async function deleteProjectInboxItem(id) {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('project_inbox_items').delete().eq('id', id);
    if (!error) return true;
  }

  try {
    const token = await getAccessToken();
    const res = await fetch(`/api/v1/project-inbox?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (res.ok) return true;
  } catch {
    // Fallback local
  }

  const current = readLocalInbox();
  writeLocalInbox(current.filter((item) => item.id !== id));
  return true;
}

let inboxSubscriberSeq = 0;

export function subscribeProjectInbox(projectId, onChange) {
  if (!isSupabaseConfigured || !supabase) return () => {};
  // supabase.channel() devuelve el canal ya suscrito si el nombre se repite, y añadirle callbacks lanza:
  // Actividad y el Buzón escuchan el mismo proyecto a la vez, así que cada suscriptor lleva su propio nombre.
  inboxSubscriberSeq += 1;
  const channelName = `project-inbox-live:${projectId || 'all'}:${inboxSubscriberSeq}`;
  const filter = projectId && projectId !== 'all' ? `project_id=eq.${projectId}` : undefined;
  const channel = supabase
    .channel(channelName)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'project_inbox_items',
        ...(filter ? { filter } : {})
      },
      () => onChange?.()
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
