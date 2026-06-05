/* ============================================================
   PRECIFICAPÃO — supabase.client.js
   Configuração do cliente Supabase.
   Preencha SUPABASE_URL e SUPABASE_ANON_KEY com os valores
   do seu projeto em: https://supabase.com/dashboard → Settings → API
   ============================================================ */

const SUPABASE_URL      = 'https://smjoyxkscosnymbgvzat.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_O0N9PLPIJ5d8IX1NzcuzPw_mHalShmZ';

if (typeof window !== 'undefined' && window.supabase) {
  window.supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    {
      auth: {
        persistSession:    true,
        autoRefreshToken:  true,
        detectSessionInUrl: true,
      },
    }
  );
}
