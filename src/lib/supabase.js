import { createClient } from '@supabase/supabase-js';

// Cada variable se lee por su nombre: leer import.meta.env entero incrusta en el bundle todas las VITE_*.
const viteUrl = import.meta.env?.VITE_SUPABASE_URL;
const viteAnonKey = import.meta.env?.VITE_SUPABASE_ANON_KEY;
const nodeEnv = (typeof process !== 'undefined' && process.env) || {};

const supabaseUrl = viteUrl || nodeEnv.VITE_SUPABASE_URL || '';
const supabaseAnonKey = viteAnonKey || nodeEnv.VITE_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

const isBrowser = typeof window !== 'undefined';

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: isBrowser,
        autoRefreshToken: isBrowser,
        detectSessionInUrl: isBrowser
      }
    })
  : null;

export function requireSupabase() {
  if (!supabase) {
    throw new Error('Supabase no está configurado. Definí VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY.');
  }
  return supabase;
}
