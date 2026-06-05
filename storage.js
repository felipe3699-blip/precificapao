/* ============================================================
   PRECIFICAPÃO — storage.js
   Camada de dados: localStorage + estruturas + CRUD completo
   ------------------------------------------------------------
   DESIGN INTENCIONAL: toda leitura/escrita passa por este
   módulo. Quando migrarmos para um backend, só este arquivo
   muda — o resto do app não precisa saber da diferença.
   ============================================================ */

'use strict';

const Storage = (() => {

  /* ============================================================
     CHAVES DO LOCALSTORAGE
     ============================================================ */
  const KEYS = {
    ingredientes:  'ppao_ingredientes',
    receitas:      'ppao_receitas',
    historicoCusto:'ppao_historico_custo',
    alertas:       'ppao_alertas',
    config:        'ppao_config',
  };


  /* ============================================================
     UTILITÁRIOS INTERNOS
     ============================================================ */

  /** Gera um ID único (timestamp + random) */
  function gerarId() {
    return `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  /** Retorna a data/hora atual em ISO string */
  function agora() {
    return new Date().toISOString();
  }

  /** Lê e parseia uma chave do localStorage; retorna defaultValue se vazio */
  function lerLS(chave, defaultValue = []) {
    try {
      const raw = localStorage.getItem(chave);
      return raw ? JSON.parse(raw) : defaultValue;
    } catch (e) {
      console.error(`[Storage] Erro ao ler "${chave}":`, e);
      return defaultValue;
    }
  }

  /** Serializa e salva no localStorage */
  function salvarLS(chave, valor) {
    try {
      localStorage.setItem(chave, JSON.stringify(valor));
    } catch (e) {
      console.error(`[Storage] Erro ao salvar "${chave}":`, e);
    }
  }


  /* ============================================================
     ESTRUTURAS DE DADOS (schemas comentados)
     ============================================================

     INGREDIENTE {
       id:               string   — gerado automaticamente
       nome:             string   — "Farinha de Trigo"
       unidade:          string   — 'g' | 'kg' | 'ml' | 'l' | 'un'
       precoEmbalagem:   number   — preço pago pela embalagem (R$)
       qtdEmbalagem:     number   — quantidade na embalagem (na unidade acima)
       custoPorUnidade:  number   — calculado: precoEmbalagem / qtdEmbalagem
       fornecedor:       string   — nome do fornecedor (opcional)
       categoria:        string   — 'seco' | 'liquido' | 'laticinio' | 'outro'
       createdAt:        string   — ISO date
       updatedAt:        string   — ISO date
     }

     INGREDIENTE_RECEITA {
       ingredienteId:    string   — referência ao ingrediente
       quantidade:       number   — quantidade usada nesta receita
       unidade:          string   — unidade da quantidade (pode diferir da embalagem)
     }

     RECEITA {
       id:               string
       nome:             string   — "Pão Francês"
       categoria:        string   — 'pao' | 'bolo' | 'salgado' | 'doce' | 'bebida' | 'outro'
       rendimento:       number   — quantas unidades produz
       unidadeRendimento:string   — 'un' | 'kg' | 'g' | 'porcao'
       ingredientes:     INGREDIENTE_RECEITA[]
       tempoPreparo:     number   — minutos (opcional)
       notas:            string   — modo de preparo / observações
       precoVenda:       number   — preço que o padeiro cobra
       custoTotal:       number   — calculado pelo engine
       custoPorUnidade:  number   — calculado: custoTotal / rendimento
       margemBruta:      number   — calculado: (precoVenda - custoPorUnidade) / precoVenda * 100
       markup:           number   — calculado: precoVenda / custoPorUnidade
       status:           string   — 'ok' | 'alerta' | 'critico' | 'sem_preco'
       origenIA:         boolean  — true se cadastrada via leitura de foto
       createdAt:        string
       updatedAt:        string
     }

     HISTORICO_CUSTO {
       id:               string
       ingredienteId:    string
       precoAnterior:    number
       precoNovo:        number
       data:             string
       motivo:           string   — opcional
     }

     CONFIG {
       nomePadaria:        string  — nome da padaria
       metaCMV:            number  — % alvo (ex: 30 para 30%)
       markupPadrao:       number  — multiplicador padrão (ex: 3.0)
       margemMinimaAlerta: number  — % abaixo disso gera alerta (ex: 20)
       margemCritica:      number  — % abaixo disso gera crítico (ex: 10)
       custoFixoMensal:    number  — R$ por mês
       alertaVariacaoCusto:number  — % de variação de ingrediente que gera alerta (ex: 10)
     }
  ============================================================ */


  /* ============================================================
     CONFIG
     ============================================================ */
  const Config = {

    /** Retorna as configurações (com defaults caso nunca tenham sido salvas) */
    get() {
      return lerLS(KEYS.config, {
        nomePadaria:          'Minha Padaria',
        metaCMV:              30,
        markupPadrao:         3.0,
        margemMinimaAlerta:   20,
        margemCritica:        10,
        custoFixoMensal:      0,
        alertaVariacaoCusto:  10,
      });
    },

    /** Salva configurações (merge com o que já existe) */
    salvar(dados) {
      const atual = Config.get();
      salvarLS(KEYS.config, { ...atual, ...dados });
      return Config.get();
    },
  };


  /* ============================================================
     INGREDIENTES
     ============================================================ */
  const Ingredientes = {

    /** Lista todos os ingredientes */
    listar() {
      return lerLS(KEYS.ingredientes);
    },

    /** Busca por ID; retorna null se não encontrado */
    buscarPorId(id) {
      return Ingredientes.listar().find(i => i.id === id) ?? null;
    },

    /** Busca por nome (case-insensitive, parcial) */
    buscarPorNome(termo) {
      const t = termo.toLowerCase();
      return Ingredientes.listar().filter(i => i.nome.toLowerCase().includes(t));
    },

    /**
     * Cria um novo ingrediente.
     * custoPorUnidade é calculado automaticamente.
     */
    criar(dados) {
      const lista = Ingredientes.listar();

      const custoPorUnidade = dados.precoEmbalagem / dados.qtdEmbalagem;

      const novo = {
        id:              gerarId(),
        nome:            dados.nome.trim(),
        unidade:         dados.unidade,
        precoEmbalagem:  Number(dados.precoEmbalagem),
        qtdEmbalagem:    Number(dados.qtdEmbalagem),
        custoPorUnidade: Number(custoPorUnidade.toFixed(6)),
        fornecedor:      dados.fornecedor?.trim() || '',
        categoria:       dados.categoria || 'outro',
        createdAt:       agora(),
        updatedAt:       agora(),
      };

      lista.push(novo);
      salvarLS(KEYS.ingredientes, lista);
      return novo;
    },

    /**
     * Atualiza um ingrediente existente.
     * Recalcula custoPorUnidade e registra histórico de custo se preço mudou.
     */
    atualizar(id, dados) {
      const lista   = Ingredientes.listar();
      const idx     = lista.findIndex(i => i.id === id);
      if (idx === -1) return null;

      const anterior = lista[idx];

      const precoNovo  = dados.precoEmbalagem !== undefined ? Number(dados.precoEmbalagem) : anterior.precoEmbalagem;
      const qtdNova    = dados.qtdEmbalagem   !== undefined ? Number(dados.qtdEmbalagem)   : anterior.qtdEmbalagem;
      const custoNovo  = precoNovo / qtdNova;

      // Registra histórico se o custo mudou
      if (Math.abs(anterior.custoPorUnidade - custoNovo) > 0.000001) {
        HistoricoCusto.registrar({
          ingredienteId: id,
          precoAnterior: anterior.precoEmbalagem,
          precoNovo,
          motivo: dados.motivoAlteracao || '',
        });
      }

      lista[idx] = {
        ...anterior,
        ...dados,
        precoEmbalagem:  precoNovo,
        qtdEmbalagem:    qtdNova,
        custoPorUnidade: Number(custoNovo.toFixed(6)),
        updatedAt:       agora(),
      };

      salvarLS(KEYS.ingredientes, lista);
      return lista[idx];
    },

    /** Remove um ingrediente (verifica se está em uso em receitas) */
    remover(id) {
      const emUso = Receitas.listar().some(r =>
        r.ingredientes.some(i => i.ingredienteId === id)
      );
      if (emUso) {
        return { sucesso: false, erro: 'Ingrediente está sendo usado em uma ou mais receitas.' };
      }

      const lista = Ingredientes.listar().filter(i => i.id !== id);
      salvarLS(KEYS.ingredientes, lista);
      return { sucesso: true };
    },
  };


  /* ============================================================
     RECEITAS
     ============================================================ */
  const Receitas = {

    /** Lista todas as receitas */
    listar() {
      return lerLS(KEYS.receitas);
    },

    /** Lista por categoria */
    listarPorCategoria(categoria) {
      return Receitas.listar().filter(r => r.categoria === categoria);
    },

    /** Busca por ID */
    buscarPorId(id) {
      return Receitas.listar().find(r => r.id === id) ?? null;
    },

    /** Busca por nome (parcial, case-insensitive) */
    buscarPorNome(termo) {
      const t = termo.toLowerCase();
      return Receitas.listar().filter(r => r.nome.toLowerCase().includes(t));
    },

    /**
     * Cria uma nova receita.
     * Os campos calculados (custo, margem, status) são preenchidos
     * pelo engine depois — aqui só persistimos a estrutura base.
     */
    criar(dados) {
      const lista = Receitas.listar();

      const nova = {
        id:               gerarId(),
        nome:             dados.nome.trim(),
        categoria:        dados.categoria || 'outro',
        rendimento:       Number(dados.rendimento),
        unidadeRendimento:dados.unidadeRendimento || 'un',
        ingredientes:     dados.ingredientes || [],
        tempoPreparo:     Number(dados.tempoPreparo) || 0,
        notas:            dados.notas?.trim() || '',
        precoVenda:       Number(dados.precoVenda) || 0,
        // Calculados (engine preenche depois de criar)
        custoTotal:       0,
        custoPorUnidade:  0,
        margemBruta:      0,
        markup:           0,
        status:           'sem_preco',
        origemIA:         dados.origemIA || false,
        createdAt:        agora(),
        updatedAt:        agora(),
      };

      lista.push(nova);
      salvarLS(KEYS.receitas, lista);
      return nova;
    },

    /** Atualiza uma receita existente */
    atualizar(id, dados) {
      const lista = Receitas.listar();
      const idx   = lista.findIndex(r => r.id === id);
      if (idx === -1) return null;

      lista[idx] = {
        ...lista[idx],
        ...dados,
        updatedAt: agora(),
      };

      salvarLS(KEYS.receitas, lista);
      return lista[idx];
    },

    /** Remove uma receita */
    remover(id) {
      const lista = Receitas.listar().filter(r => r.id !== id);
      salvarLS(KEYS.receitas, lista);
      return { sucesso: true };
    },

    /**
     * Salva os campos calculados (custo, margem, status) de volta na receita.
     * Chamado pelo engine após recalcular.
     */
    salvarCalculados(id, calculados) {
      return Receitas.atualizar(id, calculados);
    },
  };


  /* ============================================================
     HISTÓRICO DE CUSTO DE INGREDIENTES
     ============================================================ */
  const HistoricoCusto = {

    listar() {
      return lerLS(KEYS.historicoCusto);
    },

    /** Retorna o histórico de um ingrediente específico */
    porIngrediente(ingredienteId) {
      return HistoricoCusto.listar()
        .filter(h => h.ingredienteId === ingredienteId)
        .sort((a, b) => new Date(b.data) - new Date(a.data));
    },

    registrar({ ingredienteId, precoAnterior, precoNovo, motivo = '' }) {
      const lista = HistoricoCusto.listar();
      const entrada = {
        id:            gerarId(),
        ingredienteId,
        precoAnterior: Number(precoAnterior),
        precoNovo:     Number(precoNovo),
        variacaoPerc:  Number((((precoNovo - precoAnterior) / precoAnterior) * 100).toFixed(2)),
        motivo,
        data:          agora(),
      };
      lista.push(entrada);
      salvarLS(KEYS.historicoCusto, lista);
      return entrada;
    },
  };


  /* ============================================================
     ALERTAS
     ============================================================ */
  const Alertas = {

    listar() {
      return lerLS(KEYS.alertas);
    },

    /** Retorna apenas os não lidos */
    naoLidos() {
      return Alertas.listar().filter(a => !a.lido);
    },

    /** Cria um novo alerta */
    criar({ tipo, titulo, descricao, referencia = null }) {
      const lista = Alertas.listar();
      const novo = {
        id:         gerarId(),
        tipo,        // 'margem_baixa' | 'custo_alterado' | 'cmv_alto' | 'sem_preco'
        titulo,
        descricao,
        referencia,  // { tipo: 'receita'|'ingrediente', id, nome }
        lido:       false,
        createdAt:  agora(),
      };
      lista.push(novo);
      salvarLS(KEYS.alertas, lista);
      return novo;
    },

    /** Marca um alerta como lido */
    marcarLido(id) {
      const lista = Alertas.listar();
      const idx   = lista.findIndex(a => a.id === id);
      if (idx === -1) return null;
      lista[idx].lido = true;
      salvarLS(KEYS.alertas, lista);
      return lista[idx];
    },

    /** Marca todos como lidos */
    marcarTodosLidos() {
      const lista = Alertas.listar().map(a => ({ ...a, lido: true }));
      salvarLS(KEYS.alertas, lista);
    },

    /** Remove alertas resolvidos mais antigos que N dias */
    limparAntigos(dias = 30) {
      const limite = new Date();
      limite.setDate(limite.getDate() - dias);
      const lista = Alertas.listar().filter(a =>
        !a.lido || new Date(a.createdAt) > limite
      );
      salvarLS(KEYS.alertas, lista);
    },

    /**
     * Substitui todos os alertas gerados automaticamente.
     * Alertas marcados como lidos pelo usuário são preservados se
     * continuarem válidos — mas a lógica de geração está no engine.
     */
    substituirAutomaticos(novos) {
      const manuais = Alertas.listar().filter(a => a.tipo === 'manual');
      salvarLS(KEYS.alertas, [...manuais, ...novos]);
    },
  };


  /* ============================================================
     DADOS DE DEMONSTRAÇÃO
     Popula o storage com dados reais de padaria para facilitar
     testes e onboarding de novos usuários.
     ============================================================ */
  const Demo = {

    /** Retorna true se já existem dados cadastrados */
    jaTemDados() {
      return Ingredientes.listar().length > 0;
    },

    /** Popula com ingredientes e receitas de exemplo */
    popular() {
      if (Demo.jaTemDados()) return;

      // --- Ingredientes ---
      const ing = {
        farinha:   Ingredientes.criar({ nome: 'Farinha de Trigo',   unidade: 'g',  precoEmbalagem: 5.90,  qtdEmbalagem: 1000, categoria: 'seco',      fornecedor: 'Moinho Certo' }),
        acucar:    Ingredientes.criar({ nome: 'Açúcar Refinado',    unidade: 'g',  precoEmbalagem: 4.50,  qtdEmbalagem: 1000, categoria: 'seco',      fornecedor: 'Doçura' }),
        sal:       Ingredientes.criar({ nome: 'Sal',                unidade: 'g',  precoEmbalagem: 1.80,  qtdEmbalagem: 1000, categoria: 'seco',      fornecedor: '' }),
        fermento:  Ingredientes.criar({ nome: 'Fermento Biológico', unidade: 'g',  precoEmbalagem: 3.50,  qtdEmbalagem: 100,  categoria: 'seco',      fornecedor: '' }),
        manteiga:  Ingredientes.criar({ nome: 'Manteiga',           unidade: 'g',  precoEmbalagem: 14.90, qtdEmbalagem: 500,  categoria: 'laticinio', fornecedor: '' }),
        ovo:       Ingredientes.criar({ nome: 'Ovo',                unidade: 'un', precoEmbalagem: 18.90, qtdEmbalagem: 30,   categoria: 'outro',     fornecedor: '' }),
        leite:     Ingredientes.criar({ nome: 'Leite Integral',     unidade: 'ml', precoEmbalagem: 4.50,  qtdEmbalagem: 1000, categoria: 'liquido',   fornecedor: '' }),
        cacau:     Ingredientes.criar({ nome: 'Cacau em Pó',        unidade: 'g',  precoEmbalagem: 18.90, qtdEmbalagem: 400,  categoria: 'seco',      fornecedor: '' }),
        cenoura:   Ingredientes.criar({ nome: 'Cenoura',            unidade: 'g',  precoEmbalagem: 3.50,  qtdEmbalagem: 1000, categoria: 'outro',     fornecedor: '' }),
        oleo:      Ingredientes.criar({ nome: 'Óleo de Soja',       unidade: 'ml', precoEmbalagem: 6.90,  qtdEmbalagem: 900,  categoria: 'liquido',   fornecedor: '' }),
      };

      // --- Receitas ---
      Receitas.criar({
        nome: 'Pão Francês',
        categoria: 'pao',
        rendimento: 20,
        unidadeRendimento: 'un',
        precoVenda: 0.85,
        tempoPreparo: 120,
        notas: 'Assar a 220°C por 18 min. Vaporizar no início.',
        ingredientes: [
          { ingredienteId: ing.farinha.id,  quantidade: 500, unidade: 'g' },
          { ingredienteId: ing.sal.id,      quantidade: 10,  unidade: 'g' },
          { ingredienteId: ing.fermento.id, quantidade: 15,  unidade: 'g' },
        ],
      });

      Receitas.criar({
        nome: 'Croissant de Manteiga',
        categoria: 'pao',
        rendimento: 12,
        unidadeRendimento: 'un',
        precoVenda: 5.50,
        tempoPreparo: 240,
        notas: 'Laminação com 3 dobras. Assar 200°C por 20 min.',
        ingredientes: [
          { ingredienteId: ing.farinha.id,   quantidade: 400, unidade: 'g' },
          { ingredienteId: ing.manteiga.id,  quantidade: 200, unidade: 'g' },
          { ingredienteId: ing.ovo.id,       quantidade: 2,   unidade: 'un' },
          { ingredienteId: ing.leite.id,     quantidade: 150, unidade: 'ml' },
          { ingredienteId: ing.acucar.id,    quantidade: 40,  unidade: 'g' },
          { ingredienteId: ing.sal.id,       quantidade: 8,   unidade: 'g' },
          { ingredienteId: ing.fermento.id,  quantidade: 10,  unidade: 'g' },
        ],
      });

      Receitas.criar({
        nome: 'Bolo de Cenoura com Cobertura',
        categoria: 'bolo',
        rendimento: 10,
        unidadeRendimento: 'porcao',
        precoVenda: 12.00,
        tempoPreparo: 60,
        notas: 'Forno 180°C por 40 min. Cobertura: chocolate derretido + manteiga.',
        ingredientes: [
          { ingredienteId: ing.cenoura.id,  quantidade: 300, unidade: 'g' },
          { ingredienteId: ing.oleo.id,     quantidade: 120, unidade: 'ml' },
          { ingredienteId: ing.ovo.id,      quantidade: 3,   unidade: 'un' },
          { ingredienteId: ing.acucar.id,   quantidade: 250, unidade: 'g' },
          { ingredienteId: ing.farinha.id,  quantidade: 240, unidade: 'g' },
          { ingredienteId: ing.cacau.id,    quantidade: 80,  unidade: 'g' },
          { ingredienteId: ing.manteiga.id, quantidade: 50,  unidade: 'g' },
        ],
      });

      Receitas.criar({
        nome: 'Pão de Forma Integral',
        categoria: 'pao',
        rendimento: 1,
        unidadeRendimento: 'kg',
        precoVenda: 0,           // sem preço definido — vai gerar alerta
        tempoPreparo: 150,
        notas: 'Forma 26x10. Assar 180°C por 35 min.',
        ingredientes: [
          { ingredienteId: ing.farinha.id,   quantidade: 500, unidade: 'g' },
          { ingredienteId: ing.leite.id,     quantidade: 200, unidade: 'ml' },
          { ingredienteId: ing.manteiga.id,  quantidade: 40,  unidade: 'g' },
          { ingredienteId: ing.acucar.id,    quantidade: 30,  unidade: 'g' },
          { ingredienteId: ing.sal.id,       quantidade: 10,  unidade: 'g' },
          { ingredienteId: ing.fermento.id,  quantidade: 12,  unidade: 'g' },
        ],
      });

      Config.salvar({ nomePadaria: 'Padaria Demonstração' });
    },
  };


  /* ============================================================
     EXPORTAÇÕES PÚBLICAS
     ============================================================ */
  return {
    Ingredientes,
    Receitas,
    HistoricoCusto,
    Alertas,
    Config,
    Demo,
    // utilitário exposto para o engine
    _gerarId: gerarId,
  };

})();

// Disponibiliza globalmente para os outros scripts
window.Storage = Storage;
