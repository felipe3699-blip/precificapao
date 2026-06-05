/* ============================================
   PRECIFICAPÃO — Auth JS
   Login, Cadastro, Validação, UX
   ============================================ */

document.addEventListener('DOMContentLoaded', () => {

  /* ==============================
     TABS: Login ↔ Cadastro
     ============================== */
  const tabs      = document.querySelectorAll('.auth-tab');
  const tabLogin  = document.getElementById('tab-login');
  const tabCad    = document.getElementById('tab-cadastro');
  const formLogin = document.getElementById('form-login');
  const formCad   = document.getElementById('form-cadastro');

  function showTab(target) {
    tabs.forEach(t => t.classList.remove('active'));
    [formLogin, formCad].forEach(f => f.classList.add('hidden'));

    if (target === 'form-login') {
      tabLogin.classList.add('active');
      formLogin.classList.remove('hidden');
    } else {
      tabCad.classList.add('active');
      formCad.classList.remove('hidden');
    }
  }

  tabs.forEach(tab => {
    tab.addEventListener('click', () => showTab(tab.dataset.target));
  });

  // Links de troca dentro dos forms
  document.getElementById('switch-to-cadastro')?.addEventListener('click', () => showTab('form-cadastro'));
  document.getElementById('switch-to-login')?.addEventListener('click',    () => showTab('form-login'));

  // Hash #cadastro na URL → abre aba de cadastro
  if (window.location.hash === '#cadastro') showTab('form-cadastro');


  /* ==============================
     TOGGLE MOSTRAR/OCULTAR SENHA
     ============================== */
  document.querySelectorAll('.form-input-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.target);
      if (!input) return;
      const isPass = input.type === 'password';
      input.type   = isPass ? 'text' : 'password';
      btn.textContent = isPass ? '🙈' : '👁';
    });
  });


  /* ==============================
     PLAN OPTIONS (radio visual)
     ============================== */
  const planCards = document.querySelectorAll('.plan-option-card');
  planCards.forEach(card => {
    card.style.cssText = `
      border: 1.5px solid var(--border);
      border-radius: var(--radius-md);
      padding: 10px 14px;
      transition: all .2s ease;
      text-align: center;
    `;
    const radio = card.closest('label').querySelector('input[type=radio]');
    if (radio?.checked) {
      card.style.borderColor = 'var(--primary)';
      card.style.background  = 'rgba(255,94,26,.06)';
    }

    card.closest('label').addEventListener('click', () => {
      planCards.forEach(c => {
        c.style.borderColor = 'var(--border)';
        c.style.background  = 'transparent';
      });
      card.style.borderColor = 'var(--primary)';
      card.style.background  = 'rgba(255,94,26,.06)';
    });
  });


  /* ==============================
     FORÇA DA SENHA
     ============================== */
  const cadSenha      = document.getElementById('cad-senha');
  const strengthEl    = document.getElementById('password-strength');
  const strengthLabel = document.getElementById('strength-label');
  const segments      = [
    document.getElementById('seg1'),
    document.getElementById('seg2'),
    document.getElementById('seg3'),
    document.getElementById('seg4'),
  ];

  function checkStrength(password) {
    let score = 0;
    if (password.length >= 8)  score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    return score;
  }

  const strengthMap = {
    1: { label: 'Fraca',    cls: 'weak' },
    2: { label: 'Regular',  cls: 'fair' },
    3: { label: 'Boa',      cls: 'good' },
    4: { label: 'Forte ✓',  cls: 'strong' },
  };

  cadSenha?.addEventListener('input', () => {
    const val   = cadSenha.value;
    const score = checkStrength(val);

    if (!val) {
      strengthEl?.classList.remove('show');
      return;
    }
    strengthEl?.classList.add('show');

    const info = strengthMap[score] || strengthMap[1];
    segments.forEach((seg, i) => {
      seg.className = 'strength-segment';
      if (i < score) seg.classList.add('filled', info.cls);
    });
    strengthLabel.textContent  = info.label;
    strengthLabel.className    = `strength-label ${info.cls}`;
  });


  /* ==============================
     VALIDAÇÃO: confirmar senha
     ============================== */
  const cadConfirmar    = document.getElementById('cad-confirmar');
  const cadConfirmErr   = document.getElementById('cad-confirmar-error');
  const cadConfirmOk    = document.getElementById('cad-confirmar-ok');

  function checkPassMatch() {
    if (!cadConfirmar?.value) return;
    const match = cadSenha?.value === cadConfirmar?.value;
    cadConfirmErr?.classList.toggle('show', !match);
    cadConfirmOk?.classList.toggle('show', match);
    cadConfirmar?.classList.toggle('error',   !match);
    cadConfirmar?.classList.toggle('success',  match);
  }

  cadConfirmar?.addEventListener('input', checkPassMatch);
  cadSenha?.addEventListener('input', () => {
    if (cadConfirmar?.value) checkPassMatch();
  });


  /* ==============================
     VALIDAÇÕES GENÉRICAS
     ============================== */
  function setFieldError(inputId, msgId, show) {
    const input = document.getElementById(inputId);
    const msg   = document.getElementById(msgId);
    input?.classList.toggle('error', show);
    msg?.classList.toggle('show', show);
    return show;
  }

  function isValidEmail(v) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
  }


  /* ==============================
     FORM: LOGIN — submit
     ============================== */
  const loginForm = document.getElementById('form-login-data');
  loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    let hasErr = false;

    const email = document.getElementById('login-email')?.value || '';
    const senha = document.getElementById('login-senha')?.value || '';

    if (!isValidEmail(email)) hasErr = setFieldError('login-email', 'login-email-error', true) || hasErr;
    else setFieldError('login-email', 'login-email-error', false);

    if (!senha) hasErr = setFieldError('login-senha', 'login-senha-error', true) || hasErr;
    else setFieldError('login-senha', 'login-senha-error', false);

    if (hasErr) return;

    // Simula loading e redireciona
    const btn = loginForm.querySelector('.btn-auth');
    btn.classList.add('loading');
    btn.disabled = true;

    await delay(1200);

    // TODO: integrar com backend real
    // Por ora, redireciona para o dashboard (a ser criado)
    showToast('✅ Login realizado! Redirecionando...', 'success');
    await delay(800);
    window.location.href = 'dashboard.html';
  });


  /* ==============================
     FORM: CADASTRO — submit
     ============================== */
  const cadForm = document.getElementById('form-cadastro-data');
  cadForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    let hasErr = false;

    const nome     = document.getElementById('cad-nome')?.value?.trim() || '';
    const padaria  = document.getElementById('cad-padaria')?.value?.trim() || '';
    const email    = document.getElementById('cad-email')?.value?.trim() || '';
    const senha    = document.getElementById('cad-senha')?.value || '';
    const confirma = document.getElementById('cad-confirmar')?.value || '';

    if (!nome)             hasErr = setFieldError('cad-nome',    'cad-nome-error',    true) || hasErr;
    else setFieldError('cad-nome', 'cad-nome-error', false);

    if (!padaria)          hasErr = setFieldError('cad-padaria', 'cad-padaria-error', true) || hasErr;
    else setFieldError('cad-padaria', 'cad-padaria-error', false);

    if (!isValidEmail(email)) hasErr = setFieldError('cad-email', 'cad-email-error', true) || hasErr;
    else setFieldError('cad-email', 'cad-email-error', false);

    if (senha.length < 8)  hasErr = setFieldError('cad-senha',  'cad-senha-error',  true) || hasErr;
    else setFieldError('cad-senha', 'cad-senha-error', false);

    if (senha !== confirma) {
      hasErr = true;
      cadConfirmErr?.classList.add('show');
    }

    if (hasErr) {
      showToast('⚠ Corrija os campos destacados', 'error');
      return;
    }

    const btn = cadForm.querySelector('.btn-auth');
    btn.classList.add('loading');
    btn.disabled = true;

    await delay(1400);

    // TODO: integrar com backend real
    showToast('🎉 Conta criada com sucesso! Bem-vindo!', 'success');
    await delay(900);
    window.location.href = 'dashboard.html';
  });


  /* ==============================
     RECUPERAÇÃO DE SENHA
     ============================== */
  const forgotLink    = document.getElementById('forgot-link');
  const backToLogin   = document.getElementById('back-to-login');
  const recoveryPanel = document.getElementById('recovery-panel');
  const loginMain     = document.getElementById('login-main');

  forgotLink?.addEventListener('click', () => {
    loginMain?.classList.add('hide');
    recoveryPanel?.classList.add('show');
  });
  backToLogin?.addEventListener('click', () => {
    recoveryPanel?.classList.remove('show');
    loginMain?.classList.remove('hide');
  });

  const recoveryForm = document.getElementById('form-recovery');
  recoveryForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('recovery-email')?.value || '';

    if (!isValidEmail(email)) {
      setFieldError('recovery-email', 'recovery-email-error', true);
      return;
    }
    setFieldError('recovery-email', 'recovery-email-error', false);

    const btn = recoveryForm.querySelector('.btn-auth');
    btn.classList.add('loading');
    btn.disabled = true;

    await delay(1200);
    btn.classList.remove('loading');
    btn.disabled = false;

    showToast('📧 Link enviado! Verifique seu e-mail.', 'success');
    recoveryPanel?.classList.remove('show');
    loginMain?.classList.remove('hide');
  });


  /* ==============================
     BOTÕES GOOGLE (placeholder)
     ============================== */
  ['btn-google', 'btn-google-cad'].forEach(id => {
    document.getElementById(id)?.addEventListener('click', () => {
      showToast('🔧 Integração Google em breve!', '');
    });
  });


  /* ==============================
     UTILITÁRIOS
     ============================== */
  function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

  function showToast(message, type = '') {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.className   = 'auth-toast show' + (type ? ' ' + type : '');
    setTimeout(() => { toast.classList.remove('show'); }, 3500);
  }


  /* ==============================
     LIMPA erros ao digitar
     ============================== */
  document.querySelectorAll('.form-input').forEach(input => {
    input.addEventListener('input', () => {
      input.classList.remove('error');
      // Oculta msg de erro associada
      const group = input.closest('.form-group');
      group?.querySelectorAll('.form-msg.error').forEach(m => m.classList.remove('show'));
    });
  });

});
