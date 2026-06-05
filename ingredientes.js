/* ============================================================
   PRECIFICAPÃO — ingredientes.js
   Lógica das telas de ingredientes (lista + formulário)
   Depende de: storage.js, engine.js
   ============================================================ */

'use strict';

const IngredientesApp = (() => {

  /* ---- estado ---- */
  let _filtroCategoria = 'todos';
  let _termoBusca      = '';
  let _editandoId      = null;   // null = novo, string = editando

  /* ---- mapa de labels ---- */
  const CAT_LABEL = {
    seco:      { emoji: '🌾', label: 'Seco' },
    liquido:   { emoji: '💧', label: 'Líquido' },
    laticinio: { emoji: '🥛', label: 'Laticínio' },
    outro:     { emoji: '📦', label: 'Outro' },
  };

  const UNIDADE_LABEL = { g:'g', kg:'kg', ml:'ml', l:'L', un:'un' };

  /* ============================================================
     FORMATADORES
  ============================================================ */
  const fmt = {
    moeda:  (v) => `R$ ${Number(v).toFixed(4)}`.replace('.', ','),
    moeda2: (v) => `R$ ${Number(v).toFixed(2)}`.replace('.', ','),
    num:    (v, dec=2) => Number(v).toFixed(dec).replace('.', ','),
  };


  /* ============================================================
     TOAST
  ============================================================ */
  function toast(msg, tipo = '') {
    const el = document.getElementById('app-toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'app-toast show' + (tipo ? ' ' + tipo : '');
    setTimeout(() => el.classList.remove('show'), 3200);
  }


  /* ============================================================
     LISTA DE INGREDIENTES
  ============================================================ */
  function ingredientesFiltrados() {
    let lista = Storage.Ingredientes.listar();

    if (_filtroCategoria !== 'todos') {
      lista = lista.filter(i => i.categoria === _filtroCategoria);
    }

    if (_termoBusca) {
      const t = _termoBusca.toLowerCase();
      lista = lista.filter(i =>
        i.nome.toLowerCase().includes(t) ||
        (i.fornecedor || '').toLowerCase().includes(t)
      );
    }

    return lista.sort((a, b) => a.nome.localeCompare(b.nome));
  }

  function renderizarTabela() {
    const tbody  = document.getElementById('ing-tbody');
    const vazio  = document.getElementById('ing-vazio');
    const lista  = ingredientesFiltrados();
    const todos  = Storage.Ingredientes.listar();

    /* stats */
    document.getElementById('stat-total')?.setAttribute('data-val', todos.length);
    document.getElementById('stat-secos')?.setAttribute('data-val',
      todos.filter(i => i.categoria === 'seco').length
    );
    document.getElementById('stat-liquidos')?.setAttribute('data-val',
      todos.filter(i => i.categoria === 'liquido' || i.categoria === 'laticinio').length
    );

    /* anima stat values */
    document.querySelectorAll('[data-val]').forEach(el => {
      el.textContent = el.getAttribute('data-val');
    });

    if (!tbody) return;

    if (lista.length === 0) {
      tbody.innerHTML = '';
      vazio?.classList.remove('hidden');
      return;
    }
    vazio?.classList.add('hidden');

    tbody.innerHTML = lista.map(ing => {
      const cat = CAT_LABEL[ing.categoria] || CAT_LABEL.outro;
      return `
        <tr data-id="${ing.id}">
          <td>
            <div style="font-weight:600;color:var(--text)">${ing.nome}</div>
            ${ing.fornecedor ? `<div style="font-size:.75rem;color:var(--text-muted)">${ing.fornecedor}</div>` : ''}
          </td>
          <td>
            <span class="cat-badge cat-${ing.categoria}">
              ${cat.emoji} ${cat.label}
            </span>
          </td>
          <td style="color:var(--text-muted)">
            ${fmt.moeda2(ing.precoEmbalagem)} / ${fmt.num(ing.qtdEmbalagem, ing.unidade === 'un' ? 0 : 0)} ${UNIDADE_LABEL[ing.unidade]}
          </td>
          <td style="font-weight:700;color:var(--primary)">
            ${fmt.moeda(ing.custoPorUnidade)} <span style="font-weight:400;color:var(--text-muted);font-size:.78rem">/ ${UNIDADE_LABEL[ing.unidade]}</span>
          </td>
          <td>
            <div class="row-actions">
              <button class="row-btn edit" title="Editar" onclick="IngredientesApp.abrirEdicao('${ing.id}')">✏️</button>
              <button class="row-btn delete" title="Remover" onclick="IngredientesApp.confirmarRemocao('${ing.id}', '${ing.nome.replace(/'/g,"\\'")}')">🗑️</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  /* contador na badge do sidebar */
  function atualizarBadgeSidebar() {
    const badge = document.getElementById('badge-ingredientes');
    if (badge) badge.textContent = Storage.Ingredientes.listar().length;
  }


  /* ============================================================
     MODAL DE CONFIRMAÇÃO DE REMOÇÃO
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
    const overlay = document.getElementById('modal-remover');
    const id = overlay?.dataset.removerId;
    if (!id) return;

    const resultado = Storage.Ingredientes.remover(id);
    fecharModalRemover();

    if (!resultado.sucesso) {
      toast(`⚠️ ${resultado.erro}`, 'error');
      return;
    }

    // Recalcula receitas afetadas
    Engine.recalcularTodas();
    Engine.gerarAlertas();
    renderizarTabela();
    atualizarBadgeSidebar();
    toast('🗑️ Ingrediente removido com sucesso.', '');
  }


  /* ============================================================
     FORMULÁRIO (novo ou edição — mesmo HTML, estados diferentes)
  ============================================================ */

  function calcularPreviewCusto() {
    const preco = parseFloat(
      document.getElementById('f-preco')?.value?.replace(',', '.') || '0'
    );
    const qtd   = parseFloat(
      document.getElementById('f-qtd')?.value?.replace(',', '.') || '0'
    );
    const unidade = document.getElementById('f-unidade')?.value || 'g';

    const custo = (preco > 0 && qtd > 0) ? preco / qtd : 0;

    const valEl  = document.getElementById('preview-custo-val');
    const subEl  = document.getElementById('preview-custo-sub');
    const cardEl = document.getElementById('preview-card');

    if (valEl) valEl.textContent = custo > 0
      ? `R$ ${custo.toFixed(4).replace('.', ',')}`
      : '—';

    if (subEl) subEl.textContent = custo > 0
      ? `por ${UNIDADE_LABEL[unidade]}`
      : 'preencha preço e quantidade';

    if (cardEl) {
      cardEl.style.borderColor = custo > 0 ? 'var(--primary)' : 'var(--border)';
    }
  }

  function preencherFormulario(ing) {
    if (!ing) return;
    document.getElementById('f-nome').value      = ing.nome;
    document.getElementById('f-categoria').value = ing.categoria;
    document.getElementById('f-unidade').value   = ing.unidade;
    document.getElementById('f-preco').value     = ing.precoEmbalagem;
    document.getElementById('f-qtd').value       = ing.qtdEmbalagem;
    if (document.getElementById('f-fornecedor'))
      document.getElementById('f-fornecedor').value = ing.fornecedor || '';
    calcularPreviewCusto();
  }

  function abrirEdicao(id) {
    // Redireciona para a página de edição passando o ID via query string
    window.location.href = `novo.html?id=${id}`;
  }

  function validarFormulario() {
    let ok = true;
    const campos = [
      { id: 'f-nome',     errId: 'err-nome',     msg: 'Informe o nome do ingrediente' },
      { id: 'f-preco',    errId: 'err-preco',     msg: 'Informe o preço da embalagem' },
      { id: 'f-qtd',      errId: 'err-qtd',       msg: 'Informe a quantidade da embalagem' },
    ];

    campos.forEach(({ id, errId, msg }) => {
      const el  = document.getElementById(id);
      const err = document.getElementById(errId);
      const val = el?.value?.trim();
      const invalido = !val || (id !== 'f-nome' && parseFloat(val) <= 0);

      el?.classList.toggle('error', invalido);
      if (err) { err.textContent = msg; err.classList.toggle('show', invalido); }
      if (invalido) ok = false;
    });

    return ok;
  }

  function submeterFormulario(e) {
    e?.preventDefault();
    if (!validarFormulario()) return;

    const dados = {
      nome:           document.getElementById('f-nome').value.trim(),
      categoria:      document.getElementById('f-categoria').value,
      unidade:        document.getElementById('f-unidade').value,
      precoEmbalagem: parseFloat(document.getElementById('f-preco').value),
      qtdEmbalagem:   parseFloat(document.getElementById('f-qtd').value),
      fornecedor:     document.getElementById('f-fornecedor')?.value?.trim() || '',
    };

    if (_editandoId) {
      Storage.Ingredientes.atualizar(_editandoId, dados);
      Engine.recalcularTodas();
      Engine.gerarAlertas();
      toast('✅ Ingrediente atualizado! Receitas recalculadas.', 'success');
    } else {
      Storage.Ingredientes.criar(dados);
      toast('✅ Ingrediente cadastrado com sucesso!', 'success');
    }

    setTimeout(() => { window.location.href = 'index.html'; }, 800);
  }


  /* ============================================================
     INICIALIZAÇÃO — LISTA (index.html)
  ============================================================ */
  function initLista() {
    // Garante dados demo na primeira visita
    Storage.Demo.popular();
    Engine.recalcularTodas();

    renderizarTabela();
    atualizarBadgeSidebar();

    // Busca
    const searchInput = document.getElementById('busca-input');
    searchInput?.addEventListener('input', e => {
      _termoBusca = e.target.value;
      renderizarTabela();
    });

    // Filtros de categoria
    document.querySelectorAll('.filter-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        _filtroCategoria = pill.dataset.cat;
        renderizarTabela();
      });
    });

    // Modal remover
    document.getElementById('btn-modal-cancelar')?.addEventListener('click', fecharModalRemover);
    document.getElementById('btn-modal-confirmar')?.addEventListener('click', executarRemocao);
    document.getElementById('modal-remover')?.addEventListener('click', e => {
      if (e.target === e.currentTarget) fecharModalRemover();
    });

    // Sidebar mobile
    document.getElementById('sidebar-toggle')?.addEventListener('click', () => {
      document.getElementById('sidebar')?.classList.toggle('open');
    });
  }


  /* ============================================================
     INICIALIZAÇÃO — FORMULÁRIO (novo.html)
  ============================================================ */
  function initFormulario() {
    Storage.Demo.popular();

    // Verifica se está editando (query string ?id=...)
    const params = new URLSearchParams(window.location.search);
    const editId = params.get('id');

    if (editId) {
      _editandoId = editId;
      const ing   = Storage.Ingredientes.buscarPorId(editId);
      if (ing) {
        preencherFormulario(ing);
        const titulo = document.getElementById('form-titulo');
        if (titulo) titulo.textContent = 'Editar ingrediente';
        const breadcrumb = document.getElementById('breadcrumb-action');
        if (breadcrumb) breadcrumb.textContent = 'Editar ingrediente';
      }
    }

    // Preview ao vivo
    ['f-preco', 'f-qtd', 'f-unidade'].forEach(id => {
      document.getElementById(id)?.addEventListener('input', calcularPreviewCusto);
      document.getElementById(id)?.addEventListener('change', calcularPreviewCusto);
    });

    // Submit
    document.getElementById('form-ingrediente')?.addEventListener('submit', submeterFormulario);

    // Limpa erros ao digitar
    document.querySelectorAll('.app-form-input').forEach(inp => {
      inp.addEventListener('input', () => {
        inp.classList.remove('error');
        const errId = inp.id.replace('f-', 'err-');
        document.getElementById(errId)?.classList.remove('show');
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
    initLista,
    initFormulario,
    confirmarRemocao,
    abrirEdicao,
    fecharModalRemover,
    executarRemocao,
  };

})();

window.IngredientesApp = IngredientesApp;
