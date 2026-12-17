// ============================================================================
// НАСТРОЙКА SUPABASE (Подключено к твоему проекту!)
// ============================================================================
export const SUPABASE_URL = 'https://tbvsqzrhfcahnrfgomyp.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_0L2yvb9N8DgRFC6VsMWtQw_YTXHfUN1';

export function isSupabaseConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY && SUPABASE_URL.startsWith('https://'));
}
