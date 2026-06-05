/* ============================================================
   PRECIFICAPÃO — auth.guard.js
   Responsável por:
   1. Verificar se o usuário está autenticado
   2. Carregar dados da nuvem (Supabase) para o localStorage
   3. Interceptar escritas no localStorage e sincronizar com Supabase
   4. Disparar o evento global `ppao:ready` quando tudo estiver pronto
   ============================================================ */

(async () => {

  /* Fallback imediato para file:// (desenvolvimento local) */
  if (window.location.protocol === 'file:') {
    window._ppaoReady = true;
    document.dispatchEvent(new CustomEvent('ppao:ready'));
    return;
  }

  const client = window.supabaseClient;

  if (!client) {
    console.warn('[Precificapão] supabaseClient não inicializado — verifique supabase.client.js');
    window._ppaoReady = true;
    document.dispatchEvent(new CustomEvent('ppao:ready'));
    return;
  }

  /* ---- Verificar sessão ---- */
  const { data: { session } } = await client.auth.getSession().catch(() => ({ data: {} }));
  const isLoginPage = window.location.pathname.includes('login');

  if (!session) {
    if (!isLoginPage) {
      window.location.href = '/app/login.html';
    } else {
      window._ppaoReady = true;
      document.dispatchEvent(new CustomEvent('ppao:ready'));
    }
    return;
  }

  const userId = session.user.id;

  /* ---- Carregar dados da nuvem → localStorage ---- */
  try {
    const { data } = await client
      .from('user_data')
      .select('ingredientes, receitas, alertas, config')
      .eq('user_id', userId)
      .maybeSingle();

    if (data) {
      const map = {
        ppao_ingredientes: data.ingredientes,
        ppao_receitas:     data.receitas,
        ppao_alertas:      data.alertas,
        ppao_config:       data.config,
      };
      Object.entries(map).forEach(([k, v]) => {
        if (v != null) localStorage.setItem(k, JSON.stringify(v));
      });
    }
  } catch (e) {
    console.warn('[Precificapão] Falha ao carregar dados da nuvem:', e.message);
  }

  /* ---- Sincronizar localStorage → Supabase ---- */
  let _syncTimer = null;

  const syncToSupabase = async () => {
    try {
      await client.from('user_data').upsert({
        user_id:      userId,
        ingredientes: JSON.parse(localStorage.getItem('ppao_ingredientes') || '[]'),
        receitas:     JSON.parse(localStorage.getItem('ppao_receitas')     || '[]'),
        alertas:      JSON.parse(localStorage.getItem('ppao_alertas')      || '[]'),
        config:       JSON.parse(localStorage.getItem('ppao_config')       || '{}'),
      }, { onConflict: 'user_id' });
    } catch (e) {
      console.warn('[Precificapão] Falha ao sincronizar:', e.message);
    }
  };

  /* Intercepta localStorage.setItem para sync automático */
  const _origSetItem = localStorage.setItem.bind(localStorage);
  localStorage.setItem = function (key, value) {
    _origSetItem(key, value);
    if (key.startsWith('ppao_')) {
      clearTimeout(_syncTimer);
      _syncTimer = setTimeout(syncToSupabase, 1200);
    }
  };

  /* Sync ao fechar a página */
  window.addEventListener('beforeunload', syncToSupabase);

  /* ---- Expor utilitários globais ---- */
  window.ppaoUser = {
    id:    userId,
    email: session.user.email,
  };

  window.ppaoLogout = async () => {
    await syncToSupabase();
    await client.auth.signOut();
    localStorage.removeItem('ppao_ingredientes');
    localStorage.removeItem('ppao_receitas');
    localStorage.removeItem('ppao_alertas');
    localStorage.removeItem('ppao_config');
    window.location.href = '/app/login.html';
  };

  /* ---- Pronto ---- */
  window._ppaoReady = true;
  document.dispatchEvent(new CustomEvent('ppao:ready', { detail: { session } }));

})();
