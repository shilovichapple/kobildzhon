// ============================================================================
// НАСТРОЙКА SUPABASE (Вставь свои 2 ключа из Settings -> API в Supabase)
// Пока ключи пустые, сайт работает в локальном режиме (localStorage).
// ============================================================================
export const SUPABASE_URL = '';
export const SUPABASE_ANON_KEY = '';

export function isSupabaseConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY && SUPABASE_URL.startsWith('https://'));
}
