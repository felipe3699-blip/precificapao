/* ============================================================
   PRECIFICAPÃO — receitas.js
   Módulo de receitas: biblioteca, cadastro, cálculo ao vivo
   Depende de: storage.js, engine.js
   ============================================================ */

'use strict';

const ReceitasApp = (() => {

  /* ---- estado ---- */
  let _filtroCategoria = 'todos';
  let _filtroStatus    = 'todos';
  let _busca           = '';
  let _editandoId      = null;
  let _linhasIngredientes = [];   // [{id, ingredienteId, quantidade, unidade}]

  /* ---- mapas ---- */
  const CAT = {
    pao:     { emoji: '🍞', label: 'Pão' },
    bolo:    { emoji: '🎂', label: 'Bolo' },
    salgado: { emoji: '🥟', label: 'Salgado' },
    doce:    { emoji: '🍬', label: 'Doce' },
    bebida:  { emoji: '🥤', label: 'Bebida' },
    outro:   { emoji: '🍽️', label: 'Outro' },
  };

  const STATUS = {
    ok:        { label: 'Ok',         cor: '#22C55E', bg: '#F0FDF4', emoji: '✅' },
    alerta:    { label: 'Alerta',     cor: '#F59E0B', bg: '#FFFBEB', emoji: '⚠️' },
    critico:   { label: 'Crítico',    cor: '#EF4444', bg: '#FEF2F2', emoji: '🔴' },
    sem_preco: { label: 'Sem preço',  cor: '#9CA3AF', bg: '#F9FAFB', emoji: '💤' },
  };

  const UND = { g:'g', kg:'kg', ml:'ml', l:'L', un:'un', porcao:'porção' };

  /* ---- formatadores ---- */
  const R = (v, d=2) => `R$ ${Number(v||0).toFixed(d).replace('.', ',')}`;
  const P = (v)      => `${Number(v||0).toFixed(1).replace('.', ',')}%`;
  const N = (v, d=2) => Number(v||0).toFixed(d).replace('.', ',');


  /* ============================================================
     TOAST
  ============================================================ */
  function toast(msg, tipo = '') {
    const el = document.getElementById('app-toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'app-toast show' + (tipo ? ' ' + tipo : '');
    setTimeout(() => el.classList.remove('show'), 3400);
  }


  /* ============================================================
     CÁLCULO AO VIVO (independente do engine/storage)
     Permite recalcular enquanto o usuário edita o formulário
     sem precisar salvar primeiro.
  ============================================================ */
  function calcularCustoLinha(ingredienteId, quantidade, unidade) {
    const ing = Storage.Ingredientes.buscarPorId(ingredienteId);
    if (!ing || !quantidade) return 0;

    // Conversão básica de unidades
    const conv = { kg: 1000, g: 1, l: 1000, ml: 1, un: 1, porcao: 1 };
    const baseUso = conv[unidade]  ?? 1;
    const baseIng = conv[ing.unidade] ?? 1;

    // Mesma família de unidades (peso ou volume ou unidade)
    const famUso = ['g','kg'].includes(unidade)    ? 'peso'
                 : ['ml','l'].includes(unidade)     ? 'vol'
                 : 'un';
    const famIng = ['g','kg'].includes(ing.unidade) ? 'peso'
                 : ['ml','l'].includes(ing.unidade)  ? 'vol'
                 : 'un';

    if (famUso !== famIng) return 0;  // incompatível

    const qtdBase = quantidade * baseUso;    // na unidade-base
    const ingBase = ing.custoPorUnidade / baseIng * baseUso; // custo/unidade-base
    return (qtdBase / baseUso) * ing.custoPorUnidade * (baseUso / baseIng);
  }

  function recalcularForm() {
    const rendimento  = parseFloat(document.getElementById('f-rendimento')?.value || 0);
    const precoVenda  = parseFloat(document.getElementById('f-preco-venda')?.value || 0);
    const config      = Storage.Config.get();

    // Soma custo de todas as linhas
    let custoTotal = 0;
    document.querySelectorAll('.ing-row').forEach(row => {
      const ingId = row.querySelector('.ing-select')?.value;
      const qtd   = parseFloat(row.querySelector('.ing-qtd')?.value || 0);
      const und   = row.querySelector('.ing-und')?.value || 'g';
      const custo = calcularCustoLinha(ingId, qtd, und);
      const custoEl = row.querySelector('.ing-custo');
      if (custoEl) custoEl.textContent = custo > 0 ? R(custo) : '—';
      custoTotal += custo;
    });

    const custoPorUnidade = rendimento > 0 ? custoTotal / rendimento : 0;
    const margemBruta     = precoVenda > 0
      ? ((precoVenda - custoPorUnidade) / precoVenda) * 100 : 0;
    const markup          = custoPorUnidade > 0 ? precoVenda / custoPorUnidade : 0;
    const precoSugerido   = custoPorUnidade * config.markupPadrao;
    const precoMinimo     = custoPorUnidade > 0
      ? custoPorUnidade / (1 - config.margemMinimaAlerta / 100) : 0;

    // Status
    let status = 'sem_preco';
    if (precoVenda > 0) {
      if (margemBruta < config.margemCritica)      status = 'critico';
      else if (margemBruta < config.margemMinimaAlerta) status = 'alerta';
      else status = 'ok';
    }

    // Atualiza painel de custo
    _setEl('calc-custo-total',   R(custoTotal));
    _setEl('calc-custo-und',     R(custoPorUnidade, 4));
    _setEl('calc-rendimento',    rendimento > 0 ? `${rendimento} ${UND[document.getElementById('f-und-rendimento')?.value] || 'un'}` : '—');

    // Atualiza painel de precificação
    _setEl('calc-preco-sugerido', R(precoSugerido));
    _setEl('calc-preco-min',      R(precoMinimo));

    const margemEl = document.getElementById('calc-margem');
    if (margemEl) {
      margemEl.textContent = precoVenda > 0 ? P(margemBruta) : '—';
      margemEl.style.color = status === 'ok' ? '#22C55E'
                           : status === 'alerta' ? '#F59E0B'
                           : status === 'critico' ? '#EF4444'
                           : '#9CA3AF';
    }

    _setEl('calc-markup', precoVenda > 0 ? `${N(markup)}×` : '—');

    const stEl = document.getElementById('calc-status');
    if (stEl && STATUS[status]) {
      stEl.textContent  = `${STATUS[status].emoji} ${STATUS[status].label}`;
      stEl.style.background = STATUS[status].bg;
      stEl.style.color      = STATUS[status].cor;
    }

    return { custoTotal, custoPorUnidade, margemBruta, markup, precoSugerido, precoMinimo, status };
  }

  function _setEl(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }


  /* ============================================================
     LINHAS DE INGREDIENTE (dinâmico)
  ============================================================ */
  function _opcoesIngredientes() {
    return Storage.Ingredientes.listar()
      .sort((a, b) => a.nome.localeCompare(b.nome))
      .map(i => `<option value="${i.id}">${i.nome} (${UND[i.unidade]})</option>`)
      .join('');
  }

  function adicionarLinhaIngrediente(dados = {}) {
    const rowId  = `row_${Date.now()}_${Math.random().toString(36).slice(2,6)}`;
    const tbody  = document.getElementById('ing-rows');
    if (!tbody) return;

    const tr = document.createElement('tr');
    tr.className = 'ing-row';
    tr.dataset.rowId = rowId;

    tr.innerHTML = `
      <td style="padding:.5rem .25rem">
        <select class="ing-select fi" onchange="ReceitasApp.onChangeIng(this)">
          <option value="">— escolher —</option>
          ${_opcoesIngredientes()}
        </select>
      </td>
      <td style="padding:.5rem .25rem">
        <input type="number" class="ing-qtd fi" placeholder="0" min="0" step="any"
               oninput="ReceitasApp.recalcularForm()" />
      </td>
      <td style="padding:.5rem .25rem">
        <select class="ing-und fi" onchange="ReceitasApp.recalcularForm()">
          <option value="g">g</option>
          <option value="kg">kg</option>
          <option value="ml">ml</option>
          <option value="l">L</option>
          <option value="un">un</option>
        </select>
      </td>
      <td style="padding:.5rem .5rem;font-size:.8rem;font-weight:700;color:var(--primary);white-space:nowrap">
        <span class="ing-custo">—</span>
      </td>
      <td style="padding:.5rem .25rem;text-align:right">
        <button type="button" class="row-btn delete" onclick="ReceitasApp.removerLinha(this)" title="Remover">🗑️</button>
      </td>
    `;

    tbody.appendChild(tr);

    // Preenche se vier dados (edição)
    if (dados.ingredienteId) tr.querySelector('.ing-select').value = dados.ingredienteId;
    if (dados.quantidade)    tr.querySelector('.ing-qtd').value    = dados.quantidade;
    if (dados.unidade)       tr.querySelector('.ing-und').value    = dados.unidade;

    recalcularForm();
  }

  function removerLinha(btn) {
    btn.closest('.ing-row')?.remove();
    recalcularForm();
  }

  function onChangeIng(select) {
    // Ajusta unidade padrão ao ingrediente selecionado
    const ing = Storage.Ingredientes.buscarPorId(select.value);
    if (!ing) return;
    const undEl = select.closest('.ing-row')?.querySelector('.ing-und');
    if (undEl) {
      // Define unidade compatível como padrão
      const compativel = ['g','kg'].includes(ing.unidade) ? 'g'
                        : ['ml','l'].includes(ing.unidade) ? 'ml'
                        : 'un';
      undEl.value = compativel;
    }
    recalcularForm();
  }


  /* ============================================================
     BIBLIOTECA DE RECEITAS (cards)
  ============================================================ */
  function _receitasFiltradas() {
    let lista = Storage.Receitas.listar();
    if (_filtroCategoria !== 'todos') lista = lista.filter(r => r.categoria === _filtroCategoria);
    if (_filtroStatus    !== 'todos') lista = lista.filter(r => r.status    === _filtroStatus);
    if (_busca) {
      const t = _busca.toLowerCase();
      lista = lista.filter(r => r.nome.toLowerCase().includes(t));
    }
    return lista.sort((a, b) => a.nome.localeCompare(b.nome));
  }

  function renderizarBiblioteca() {
    const grid  = document.getElementById('receitas-grid');
    const vazio = document.getElementById('receitas-vazio');
    if (!grid) return;

    const lista = _receitasFiltradas();
    const todas = Storage.Receitas.listar();

    // Stats
    _setEl('stat-total',     todas.length);
    _setEl('stat-ok',        todas.filter(r => r.status === 'ok').length);
    _setEl('stat-alertas',   todas.filter(r => r.status === 'alerta' || r.status === 'critico').length);
    _setEl('stat-sem-preco', todas.filter(r => r.status === 'sem_preco').length);
    document.getElementById('badge-receitas') && (document.getElementById('badge-receitas').textContent = todas.length);

    if (!lista.length) {
      grid.innerHTML = '';
      vazio?.classList.remove('hidden');
      return;
    }
    vazio?.classList.add('hidden');

    grid.innerHTML = lista.map(r => {
      const cat = CAT[r.categoria] || CAT.outro;
      const st  = STATUS[r.status] || STATUS.sem_preco;
      const temPreco = r.precoVenda > 0;

      return `
        <div class="receita-card" onclick="ReceitasApp.abrirDetalhe('${r.id}')">
          <div class="receita-card__header">
            <span class="receita-card__cat">${cat.emoji} ${cat.label}</span>
            <span class="receita-card__status" style="background:${st.bg};color:${st.cor}">${st.emoji} ${st.label}</span>
          </div>
          <h3 class="receita-card__nome">${r.nome}</h3>
          <div class="receita-card__rendimento">Rendimento: ${r.rendimento} ${UND[r.unidadeRendimento] || r.unidadeRendimento}</div>

          <div class="receita-card__nums">
            <div class="receita-card__num">
              <div class="receita-card__num-label">Custo/un</div>
              <div class="receita-card__num-val">${r.custoPorUnidade > 0 ? R(r.custoPorUnidade,4) : '—'}</div>
            </div>
            <div class="receita-card__num">
              <div class="receita-card__num-label">Preço venda</div>
              <div class="receita-card__num-val" style="color:${temPreco ? 'var(--text)' : 'var(--text-light)'}">${temPreco ? R(r.precoVenda) : 'Não definido'}</div>
            </div>
            <div class="receita-card__num">
              <div class="receita-card__num-label">Margem</div>
              <div class="receita-card__num-val" style="color:${st.cor};font-weight:800">${temPreco && r.margemBruta ? P(r.margemBruta) : '—'}</div>
            </div>
          </div>

          <div class="receita-card__footer">
            <span style="font-size:.75rem;color:var(--text-muted)">${r.ingredientes?.length || 0} ingredientes</span>
            <div class="row-actions">
              <button class="row-btn edit" title="Editar" onclick="event.stopPropagation();ReceitasApp.abrirEdicao('${r.id}')">✏️</button>
              <button class="row-btn delete" title="Remover" onclick="event.stopPropagation();ReceitasApp.confirmarRemocao('${r.id}','${r.nome.replace(/'/g,"\\'")}')">🗑️</button>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }


  /* ============================================================
     MODAL DE DETALHE
  ============================================================ */
  function abrirDetalhe(id) {
    const r   = Storage.Receitas.buscarPorId(id);
    if (!r) return;
    const cat = CAT[r.categoria] || CAT.outro;
    const st  = STATUS[r.status] || STATUS.sem_preco;
    const ings = Storage.Ingredientes.listar();

    const linhasIng = (r.ingredientes || []).map(item => {
      const ing = ings.find(i => i.id === item.ingredienteId);
      if (!ing) return '';
      const custo = calcularCustoLinha(item.ingredienteId, item.quantidade, item.unidade);
      return `
        <tr>
          <td>${ing.nome}</td>
          <td style="text-align:right">${N(item.quantidade, item.unidade === 'un' ? 0 : 2)} ${UND[item.unidade]}</td>
          <td style="text-align:right;color:var(--primary);font-weight:600">${custo > 0 ? R(custo) : '—'}</td>
        </tr>
      `;
    }).join('');

    document.getElementById('det-nome').textContent     = r.nome;
    document.getElementById('det-cat').textContent      = `${cat.emoji} ${cat.label}`;
    document.getElementById('det-status').textContent   = `${st.emoji} ${st.label}`;
    document.getElementById('det-status').style.cssText = `background:${st.bg};color:${st.cor};padding:3px 10px;border-radius:9999px;font-size:.78rem;font-weight:600`;
    document.getElementById('det-rendimento').textContent = `${r.rendimento} ${UND[r.unidadeRendimento] || r.unidadeRendimento}`;
    document.getElementById('det-tempo').textContent    = r.tempoPreparo ? `${r.tempoPreparo} min` : '—';
    document.getElementById('det-ing-rows').innerHTML   = linhasIng || '<tr><td colspan="3" style="color:var(--text-muted);text-align:center">Sem ingredientes</td></tr>';
    document.getElementById('det-custo-total').textContent   = r.custoTotal    > 0 ? R(r.custoTotal)         : '—';
    document.getElementById('det-custo-und').textContent     = r.custoPorUnidade > 0 ? R(r.custoPorUnidade, 4) : '—';
    document.getElementById('det-preco-venda').textContent   = r.precoVenda   > 0 ? R(r.precoVenda)          : 'Não definido';
    document.getElementById('det-margem').textContent        = r.margemBruta  ? P(r.margemBruta)             : '—';
    document.getElementById('det-markup').textContent        = r.markup       ? `${N(r.markup)}×`            : '—';
    document.getElementById('det-sugerido').textContent      = r.precoSugerido > 0 ? R(r.precoSugerido)      : '—';
    document.getElementById('det-notas').textContent         = r.notas || 'Sem observações.';
    document.getElementById('det-edit-btn').onclick = () => { fecharDetalhe(); abrirEdicao(id); };

    document.getElementById('modal-detalhe').classList.add('show');
  }

  function fecharDetalhe() {
    document.getElementById('modal-detalhe')?.classList.remove('show');
  }


  /* ============================================================
     DRAWER DE CADASTRO / EDIÇÃO
  ============================================================ */
  function abrirForm() {
    _editandoId = null;
    document.getElementById('drawer-title').textContent        = 'Nova receita';
    document.getElementById('btn-submit-label').textContent    = '💾 Salvar receita';
    document.getElementById('form-receita')?.reset();
    document.getElementById('ing-rows').innerHTML = '';
    // Limpa cálculos
    ['calc-custo-total','calc-custo-und','calc-margem','calc-markup',
     'calc-preco-sugerido','calc-preco-min'].forEach(id => _setEl(id, '—'));
    _setEl('calc-rendimento', '—');
    const stEl = document.getElementById('calc-status');
    if (stEl) { stEl.textContent = '💤 Sem preço'; stEl.style.background = '#F9FAFB'; stEl.style.color = '#9CA3AF'; }

    // Adiciona 1 linha vazia para facilitar
    adicionarLinhaIngrediente();

    document.getElementById('drawer-form').classList.add('open');
    document.getElementById('drawer-overlay').classList.add('show');
  }

  function abrirEdicao(id) {
    _editandoId = id;
    const r = Storage.Receitas.buscarPorId(id);
    if (!r) return;

    document.getElementById('drawer-title').textContent        = 'Editar receita';
    document.getElementById('btn-submit-label').textContent    = '💾 Atualizar receita';

    document.getElementById('f-nome-receita').value            = r.nome;
    document.getElementById('f-categoria-receita').value       = r.categoria;
    document.getElementById('f-rendimento').value              = r.rendimento;
    document.getElementById('f-und-rendimento').value          = r.unidadeRendimento;
    document.getElementById('f-tempo-preparo').value           = r.tempoPreparo || '';
    document.getElementById('f-preco-venda').value             = r.precoVenda || '';
    document.getElementById('f-notas').value                   = r.notas || '';

    // Linhas de ingredientes
    document.getElementById('ing-rows').innerHTML = '';
    (r.ingredientes || []).forEach(item => adicionarLinhaIngrediente(item));
    if (!r.ingredientes?.length) adicionarLinhaIngrediente();

    recalcularForm();

    document.getElementById('drawer-form').classList.add('open');
    document.getElementById('drawer-overlay').classList.add('show');
  }

  function fecharForm() {
    document.getElementById('drawer-form')?.classList.remove('open');
    document.getElementById('drawer-overlay')?.classList.remove('show');
  }


  /* ============================================================
     SUBMIT
  ============================================================ */
  function submeterFormulario() {
    let ok = true;

    const nome = document.getElementById('f-nome-receita')?.value?.trim();
    const rend = parseFloat(document.getElementById('f-rendimento')?.value || 0);

    if (!nome) {
      document.getElementById('f-nome-receita')?.classList.add('error');
      document.getElementById('err-nome-receita')?.classList.add('show');
      ok = false;
    }
    if (!rend || rend <= 0) {
      document.getElementById('f-rendimento')?.classList.add('error');
      document.getElementById('err-rendimento')?.classList.add('show');
      ok = false;
    }
    if (!ok) { toast('⚠️ Corrija os campos em destaque', 'error'); return; }

    // Coleta ingredientes das linhas
    const ingredientes = [];
    document.querySelectorAll('.ing-row').forEach(row => {
      const ingId = row.querySelector('.ing-select')?.value;
      const qtd   = parseFloat(row.querySelector('.ing-qtd')?.value || 0);
      const und   = row.querySelector('.ing-und')?.value || 'g';
      if (ingId && qtd > 0) ingredientes.push({ ingredienteId: ingId, quantidade: qtd, unidade: und });
    });

    const dados = {
      nome,
      categoria:         document.getElementById('f-categoria-receita')?.value || 'outro',
      rendimento:        rend,
      unidadeRendimento: document.getElementById('f-und-rendimento')?.value || 'un',
      tempoPreparo:      parseFloat(document.getElementById('f-tempo-preparo')?.value || 0),
      precoVenda:        parseFloat(document.getElementById('f-preco-venda')?.value || 0),
      notas:             document.getElementById('f-notas')?.value?.trim() || '',
      ingredientes,
    };

    if (_editandoId) {
      Storage.Receitas.atualizar(_editandoId, dados);
      const cfg = Storage.Config.get();
      Engine.recalcularReceita(_editandoId, Storage.Ingredientes.listar(), cfg);
      toast('✅ Receita atualizada!', 'success');
    } else {
      const nova = Storage.Receitas.criar(dados);
      const cfg  = Storage.Config.get();
      Engine.recalcularReceita(nova.id, Storage.Ingredientes.listar(), cfg);
      toast('✅ Receita cadastrada!', 'success');
    }

    Engine.gerarAlertas();
    fecharForm();
    renderizarBiblioteca();
  }


  /* ============================================================
     REMOÇÃO
  ============================================================ */
  function confirmarRemocao(id, nome) {
    const overlay = document.getElementById('modal-remover');
    if (!overlay) return;
    document.getElementById('modal-remover-nome').textContent = nome;
    overlay.dataset.removerId = id;
    overlay.classList.add('show');
  }

  function fecharModalRemover() {
    document.getElementById('modal-remover')?.classList.remove('show');
  }

  function executarRemocao() {
    const id = document.getElementById('modal-remover')?.dataset.removerId;
    if (!id) return;
    Storage.Receitas.remover(id);
    fecharModalRemover();
    toast('🗑️ Receita removida.', '');
    renderizarBiblioteca();
  }


  /* ============================================================
     MODAL IA (placeholder)
  ============================================================ */
  function abrirModalIA() {
    document.getElementById('modal-ia')?.classList.add('show');
  }
  function fecharModalIA() {
    document.getElementById('modal-ia')?.classList.remove('show');
  }


  /* ============================================================
     INIT
  ============================================================ */
  function init() {
    Storage.Demo.popular();
    Engine.recalcularTodas();
    renderizarBiblioteca();

    // Busca
    document.getElementById('busca-input')?.addEventListener('input', e => {
      _busca = e.target.value;
      renderizarBiblioteca();
    });

    // Filtros categoria
    document.querySelectorAll('.filter-pill[data-cat]').forEach(p => {
      p.addEventListener('click', () => {
        document.querySelectorAll('.filter-pill[data-cat]').forEach(x => x.classList.remove('active'));
        p.classList.add('active');
        _filtroCategoria = p.dataset.cat;
        renderizarBiblioteca();
      });
    });

    // Filtros status
    document.querySelectorAll('.filter-pill[data-status]').forEach(p => {
      p.addEventListener('click', () => {
        document.querySelectorAll('.filter-pill[data-status]').forEach(x => x.classList.remove('active'));
        p.classList.add('active');
        _filtroStatus = p.dataset.status;
        renderizarBiblioteca();
      });
    });

    // Recalculo ao alterar campos-chave
    ['f-rendimento','f-und-rendimento','f-preco-venda'].forEach(id => {
      document.getElementById(id)?.addEventListener('input', recalcularForm);
      document.getElementById(id)?.addEventListener('change', recalcularForm);
    });

    // Botões
    document.getElementById('btn-nova-receita')?.addEventListener('click', abrirForm);
    document.getElementById('btn-cancelar')?.addEventListener('click', fecharForm);
    document.getElementById('btn-submit')?.addEventListener('click', submeterFormulario);
    document.getElementById('btn-add-ing')?.addEventListener('click', () => adicionarLinhaIngrediente());
    document.getElementById('btn-ia')?.addEventListener('click', abrirModalIA);
    document.getElementById('btn-fechar-ia')?.addEventListener('click', fecharModalIA);
    document.getElementById('btn-modal-cancelar')?.addEventListener('click', fecharModalRemover);
    document.getElementById('btn-modal-confirmar')?.addEventListener('click', executarRemocao);
    document.getElementById('btn-fechar-detalhe')?.addEventListener('click', fecharDetalhe);

    // Fecha modais ao clicar fora
    ['modal-remover','modal-ia','modal-detalhe'].forEach(id => {
      document.getElementById(id)?.addEventListener('click', e => {
        if (e.target === e.currentTarget) {
          e.currentTarget.classList.remove('show');
        }
      });
    });

    // Limpa erros ao digitar
    document.querySelectorAll('.fi').forEach(el => {
      el.addEventListener('input', () => {
        el.classList.remove('error');
        const errId = el.id?.replace('f-','err-');
        if (errId) document.getElementById(errId)?.classList.remove('show');
      });
    });

    // Sidebar mobile
    document.getElementById('sidebar-toggle')?.addEventListener('click', () => {
      document.getElementById('sidebar')?.classList.toggle('open');
    });
  }


  /* ============================================================
     EXPORTS
  ============================================================ */
  return {
    init,
    renderizarBiblioteca,
    recalcularForm,
    adicionarLinhaIngrediente,
    removerLinha,
    onChangeIng,
    abrirForm,
    abrirEdicao,
    fecharForm,
    submeterFormulario,
    confirmarRemocao,
    fecharModalRemover,
    executarRemocao,
    abrirDetalhe,
    fecharDetalhe,
    abrirModalIA,
    fecharModalIA,
  };

})();

window.ReceitasApp = ReceitasApp;
