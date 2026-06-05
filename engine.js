/* ============================================================
   PRECIFICAPÃO — engine.js
   Motor de precificação, CMV, alertas e insights
   ------------------------------------------------------------
   Depende de: storage.js (window.Storage)
   Todas as funções são puras onde possível — recebem dados,
   devolvem resultados, sem efeitos colaterais.
   ============================================================ */

'use strict';

const Engine = (() => {

  /* ============================================================
     CONVERSÃO DE UNIDADES
     Normaliza tudo para a unidade-base antes de calcular.
     g/kg  → grama (g)
     ml/l  → mililitro (ml)
     un    → unidade (sem conversão)
     ============================================================ */
  const CONVERSAO = {
    kg:  (v) => v * 1000,   // kg → g
    g:   (v) => v,
    l:   (v) => v * 1000,   // l → ml
    ml:  (v) => v,
    un:  (v) => v,
    porcao: (v) => v,
  };

  /**
   * Converte uma quantidade para a unidade-base do ingrediente.
   * Ex: 0.5 kg → 500 g  (unidadeIngrediente = 'g')
   */
  function converterParaBase(quantidade, unidadeUsada, unidadeIngrediente) {
    const emBase = CONVERSAO[unidadeUsada]?.(quantidade) ?? quantidade;

    // Se as unidades base são iguais, já está convertido
    const baseUsada  = unidadeUsada  === 'kg' ? 'g'  : unidadeUsada  === 'l' ? 'ml' : unidadeUsada;
    const baseIng    = unidadeIngrediente === 'kg' ? 'g'  : unidadeIngrediente === 'l' ? 'ml' : unidadeIngrediente;

    if (baseUsada !== baseIng) {
      console.warn(`[Engine] Unidades incompatíveis: "${unidadeUsada}" vs "${unidadeIngrediente}"`);
      return quantidade; // fallback: usa sem converter
    }
    return emBase;
  }


  /* ============================================================
     CUSTO DE INGREDIENTE NA RECEITA
     ============================================================ */

  /**
   * Calcula o custo de um único ingrediente dentro de uma receita.
   * @param {object} itemReceita   — { ingredienteId, quantidade, unidade }
   * @param {object} ingrediente   — objeto completo do ingrediente
   * @returns {number} custo em R$
   */
  function custoItemReceita(itemReceita, ingrediente) {
    if (!ingrediente) return 0;

    const qtdConvertida = converterParaBase(
      itemReceita.quantidade,
      itemReceita.unidade,
      ingrediente.unidade
    );

    return qtdConvertida * ingrediente.custoPorUnidade;
  }


  /* ============================================================
     CUSTO TOTAL DA RECEITA
     ============================================================ */

  /**
   * Soma o custo de todos os ingredientes de uma receita.
   * @param {object}   receita      — objeto receita com array de ingredientes
   * @param {object[]} ingredientes — lista completa de ingredientes do storage
   * @returns {number} custo total em R$
   */
  function calcularCustoTotal(receita, ingredientes) {
    return receita.ingredientes.reduce((total, item) => {
      const ing = ingredientes.find(i => i.id === item.ingredienteId);
      return total + custoItemReceita(item, ing);
    }, 0);
  }

  /**
   * Custo por unidade produzida.
   * @param {number} custoTotal   — R$
   * @param {number} rendimento   — quantas unidades a receita produz
   * @returns {number}
   */
  function calcularCustoPorUnidade(custoTotal, rendimento) {
    if (!rendimento || rendimento <= 0) return 0;
    return custoTotal / rendimento;
  }


  /* ============================================================
     PRECIFICAÇÃO
     ============================================================ */

  /**
   * Preço sugerido via markup multiplicador.
   * precoSugerido = custoPorUnidade × markup
   */
  function precoSugeridoMarkup(custoPorUnidade, markup) {
    return custoPorUnidade * markup;
  }

  /**
   * Preço mínimo para cobrir o custo com uma margem bruta mínima.
   * precoMinimo = custoPorUnidade / (1 - margemMin/100)
   */
  function precoMinimo(custoPorUnidade, margemMinimaPerc) {
    const m = margemMinimaPerc / 100;
    if (m >= 1) return custoPorUnidade; // segurança
    return custoPorUnidade / (1 - m);
  }

  /**
   * Margem bruta em percentual.
   * margemBruta = (precoVenda - custoPorUnidade) / precoVenda × 100
   */
  function calcularMargemBruta(precoVenda, custoPorUnidade) {
    if (!precoVenda || precoVenda <= 0) return 0;
    return ((precoVenda - custoPorUnidade) / precoVenda) * 100;
  }

  /**
   * Markup (multiplicador).
   * markup = precoVenda / custoPorUnidade
   */
  function calcularMarkup(precoVenda, custoPorUnidade) {
    if (!custoPorUnidade || custoPorUnidade <= 0) return 0;
    return precoVenda / custoPorUnidade;
  }

  /**
   * Lucro bruto por unidade (R$).
   */
  function calcularLucroPorUnidade(precoVenda, custoPorUnidade) {
    return precoVenda - custoPorUnidade;
  }


  /* ============================================================
     STATUS DA RECEITA
     ============================================================ */

  /**
   * Classifica o status de uma receita com base na margem bruta.
   * Usa as metas definidas em Config.
   * @returns {'sem_preco'|'critico'|'alerta'|'ok'}
   */
  function calcularStatus(precoVenda, margemBruta, config) {
    if (!precoVenda || precoVenda <= 0) return 'sem_preco';
    if (margemBruta < config.margemCritica)    return 'critico';
    if (margemBruta < config.margemMinimaAlerta) return 'alerta';
    return 'ok';
  }


  /* ============================================================
     CMV — CUSTO DE MERCADORIA VENDIDA
     ============================================================ */

  /**
   * Calcula o CMV geral do mix de produtos.
   *
   * CMV = Σ(custoPorUnidade × rendimento) / Σ(precoVenda × rendimento) × 100
   *
   * Receitas sem preço de venda são excluídas do cálculo.
   * @param {object[]} receitas — lista completa de receitas (com campos calculados)
   * @returns {{ cmv: number, totalCusto: number, totalReceita: number }}
   */
  function calcularCMV(receitas) {
    const validas = receitas.filter(r => r.precoVenda > 0 && r.custoPorUnidade > 0);

    if (validas.length === 0) return { cmv: 0, totalCusto: 0, totalReceita: 0 };

    const totalCusto    = validas.reduce((s, r) => s + r.custoTotal, 0);
    const totalReceita  = validas.reduce((s, r) => s + (r.precoVenda * r.rendimento), 0);
    const cmv           = totalReceita > 0 ? (totalCusto / totalReceita) * 100 : 0;

    return {
      cmv:          Number(cmv.toFixed(2)),
      totalCusto:   Number(totalCusto.toFixed(2)),
      totalReceita: Number(totalReceita.toFixed(2)),
    };
  }

  /**
   * CMV ideal recomendado por segmento de padaria.
   * Referência: SEBRAE / ABIA
   */
  const CMV_REFERENCIA = {
    padraoIndustria:  30,  // % — meta geral recomendada
    excelente:        25,
    bom:              30,
    aceitavel:        35,
    critico:          40,
  };

  /**
   * Classifica o CMV calculado.
   * @returns {'excelente'|'bom'|'aceitavel'|'critico'}
   */
  function classificarCMV(cmvPerc) {
    if (cmvPerc <= CMV_REFERENCIA.excelente)  return 'excelente';
    if (cmvPerc <= CMV_REFERENCIA.bom)        return 'bom';
    if (cmvPerc <= CMV_REFERENCIA.aceitavel)  return 'aceitavel';
    return 'critico';
  }


  /* ============================================================
     RECALCULAR RECEITA COMPLETA
     ============================================================ */

  /**
   * Recalcula todos os campos derivados de uma receita e os salva.
   * É o ponto central — chamado após qualquer mudança de ingrediente ou receita.
   *
   * @param {string}   receitaId
   * @param {object[]} ingredientes — lista do Storage (para performance, passa de fora)
   * @param {object}   config
   * @returns {object} receita atualizada com todos os campos calculados
   */
  function recalcularReceita(receitaId, ingredientes, config) {
    const receita = Storage.Receitas.buscarPorId(receitaId);
    if (!receita) return null;

    const custoTotal       = calcularCustoTotal(receita, ingredientes);
    const custoPorUnidade  = calcularCustoPorUnidade(custoTotal, receita.rendimento);
    const margemBruta      = calcularMargemBruta(receita.precoVenda, custoPorUnidade);
    const markup           = calcularMarkup(receita.precoVenda, custoPorUnidade);
    const lucroPorUnidade  = calcularLucroPorUnidade(receita.precoVenda, custoPorUnidade);
    const status           = calcularStatus(receita.precoVenda, margemBruta, config);
    const precoSugerido    = precoSugeridoMarkup(custoPorUnidade, config.markupPadrao);
    const precoMin         = precoMinimo(custoPorUnidade, config.margemMinimaAlerta);

    const calculados = {
      custoTotal:       Number(custoTotal.toFixed(4)),
      custoPorUnidade:  Number(custoPorUnidade.toFixed(4)),
      margemBruta:      Number(margemBruta.toFixed(2)),
      markup:           Number(markup.toFixed(2)),
      lucroPorUnidade:  Number(lucroPorUnidade.toFixed(4)),
      precoSugerido:    Number(precoSugerido.toFixed(2)),
      precoMinimo:      Number(precoMin.toFixed(2)),
      status,
    };

    return Storage.Receitas.salvarCalculados(receitaId, calculados);
  }

  /**
   * Recalcula TODAS as receitas.
   * Útil quando um ingrediente muda de preço.
   * @returns {object[]} receitas atualizadas
   */
  function recalcularTodas() {
    const ingredientes = Storage.Ingredientes.listar();
    const config       = Storage.Config.get();
    const receitas     = Storage.Receitas.listar();

    return receitas.map(r => recalcularReceita(r.id, ingredientes, config)).filter(Boolean);
  }


  /* ============================================================
     GERAÇÃO DE ALERTAS
     ============================================================ */

  /**
   * Analisa todas as receitas e gera alertas automáticos.
   * Substitui os alertas anteriores no storage.
   * @returns {object[]} lista de alertas gerados
   */
  function gerarAlertas() {
    const receitas     = Storage.Receitas.listar();
    const config       = Storage.Config.get();
    const { cmv }      = calcularCMV(receitas);
    const novosAlertas = [];

    // 1. Receitas sem preço definido
    receitas
      .filter(r => !r.precoVenda || r.precoVenda <= 0)
      .forEach(r => {
        novosAlertas.push(Storage.Alertas.criar({
          tipo:       'sem_preco',
          titulo:     `"${r.nome}" sem preço de venda`,
          descricao:  'Esta receita não tem preço de venda definido. Defina um preço para que ela entre nos cálculos de CMV.',
          referencia: { tipo: 'receita', id: r.id, nome: r.nome },
        }));
      });

    // 2. Margem abaixo do mínimo
    receitas
      .filter(r => r.status === 'alerta' || r.status === 'critico')
      .forEach(r => {
        const isCritico = r.status === 'critico';
        novosAlertas.push(Storage.Alertas.criar({
          tipo:       'margem_baixa',
          titulo:     `${isCritico ? '🔴 Crítico' : '🟡 Alerta'}: "${r.nome}" com margem de ${r.margemBruta.toFixed(1)}%`,
          descricao:  isCritico
            ? `A margem está abaixo de ${config.margemCritica}%. Você pode estar vendendo com prejuízo.`
            : `A margem está abaixo de ${config.margemMinimaAlerta}%. Considere ajustar o preço para R$ ${r.precoSugerido?.toFixed(2)}.`,
          referencia: { tipo: 'receita', id: r.id, nome: r.nome },
        }));
      });

    // 3. CMV geral acima da meta
    if (cmv > config.metaCMV && cmv > 0) {
      novosAlertas.push(Storage.Alertas.criar({
        tipo:       'cmv_alto',
        titulo:     `CMV atual (${cmv.toFixed(1)}%) acima da meta (${config.metaCMV}%)`,
        descricao:  `Seu custo de mercadoria vendida está ${(cmv - config.metaCMV).toFixed(1)} pontos acima da meta. Revise os preços dos produtos com menor margem.`,
        referencia: null,
      }));
    }

    return novosAlertas;
  }


  /* ============================================================
     INSIGHTS AUTOMÁTICOS
     ============================================================ */

  /**
   * Gera uma lista de insights acionáveis baseados nos dados atuais.
   * @returns {object[]} array de { tipo, titulo, descricao, impacto, acao }
   */
  function gerarInsights() {
    const receitas    = Storage.Receitas.listar();
    const config      = Storage.Config.get();
    const insights    = [];

    if (receitas.length === 0) return insights;

    const comPreco = receitas.filter(r => r.precoVenda > 0 && r.custoPorUnidade > 0);

    // --- Produto mais rentável ---
    if (comPreco.length > 0) {
      const top = [...comPreco].sort((a, b) => b.margemBruta - a.margemBruta)[0];
      insights.push({
        tipo:      'destaque',
        icone:     '🏆',
        titulo:    `"${top.nome}" é seu produto mais rentável`,
        descricao: `Com ${top.margemBruta.toFixed(1)}% de margem, ele é o mais eficiente do mix. Considere aumentar o volume de produção.`,
        impacto:   'alto',
      });
    }

    // --- Produto que precisa de reajuste urgente ---
    const criticos = comPreco.filter(r => r.status === 'critico');
    if (criticos.length > 0) {
      const pior = criticos.sort((a, b) => a.margemBruta - b.margemBruta)[0];
      insights.push({
        tipo:      'urgente',
        icone:     '🔴',
        titulo:    `Ajuste urgente em "${pior.nome}"`,
        descricao: `Preço atual: R$ ${pior.precoVenda.toFixed(2)}. Preço sugerido: R$ ${pior.precoSugerido?.toFixed(2)}. A margem está em apenas ${pior.margemBruta.toFixed(1)}%.`,
        impacto:   'critico',
      });
    }

    // --- CMV vs meta ---
    const { cmv } = calcularCMV(receitas);
    if (cmv > 0) {
      const diff = cmv - config.metaCMV;
      if (diff > 5) {
        insights.push({
          tipo:      'cmv',
          icone:     '📊',
          titulo:    `CMV ${diff.toFixed(1)} pontos acima da meta`,
          descricao: `Meta: ${config.metaCMV}% · Atual: ${cmv.toFixed(1)}%. Para atingir a meta, os preços precisam ser revisados nos produtos com margem abaixo de ${config.margemMinimaAlerta}%.`,
          impacto:   diff > 10 ? 'critico' : 'medio',
        });
      } else if (diff <= 0) {
        insights.push({
          tipo:      'cmv',
          icone:     '✅',
          titulo:    `CMV dentro da meta — parabéns!`,
          descricao: `Seu CMV atual é ${cmv.toFixed(1)}%, abaixo da meta de ${config.metaCMV}%. Continue monitorando as variações de ingredientes.`,
          impacto:   'positivo',
        });
      }
    }

    // --- Receitas sem preço ---
    const semPreco = receitas.filter(r => !r.precoVenda || r.precoVenda <= 0);
    if (semPreco.length > 0) {
      insights.push({
        tipo:      'acao',
        icone:     '💡',
        titulo:    `${semPreco.length} ${semPreco.length === 1 ? 'receita' : 'receitas'} sem preço definido`,
        descricao: `Sem preço de venda, esses produtos ficam de fora do cálculo de CMV e dos relatórios. Defina os preços para ter uma visão completa.`,
        impacto:   'medio',
      });
    }

    // --- Oportunidade: margem boa + receita simples ---
    const oportunidades = comPreco.filter(r => r.margemBruta >= 55 && r.ingredientes.length <= 5);
    if (oportunidades.length > 0) {
      insights.push({
        tipo:      'oportunidade',
        icone:     '💰',
        titulo:    `${oportunidades.length} produto(s) com alta margem e baixa complexidade`,
        descricao: `"${oportunidades.map(r => r.nome).join('", "')}" têm boa margem e poucos ingredientes. São candidatos para aumentar o volume de produção.`,
        impacto:   'positivo',
      });
    }

    return insights;
  }


  /* ============================================================
     RELATÓRIO RESUMIDO (para o Dashboard)
     ============================================================ */

  /**
   * Agrega todos os KPIs em um único objeto para o dashboard.
   * @returns {object} resumo completo
   */
  function gerarResumoDashboard() {
    const receitas    = Storage.Receitas.listar();
    const config      = Storage.Config.get();
    const { cmv, totalCusto, totalReceita } = calcularCMV(receitas);

    const comPreco    = receitas.filter(r => r.precoVenda > 0);
    const semPreco    = receitas.filter(r => !r.precoVenda || r.precoVenda <= 0);
    const emAlerta    = receitas.filter(r => r.status === 'alerta' || r.status === 'critico');
    const emCritico   = receitas.filter(r => r.status === 'critico');

    const margemMedia = comPreco.length > 0
      ? comPreco.reduce((s, r) => s + r.margemBruta, 0) / comPreco.length
      : 0;

    const topProdutos = [...comPreco]
      .sort((a, b) => b.margemBruta - a.margemBruta)
      .slice(0, 5);

    const piorProdutos = [...comPreco]
      .sort((a, b) => a.margemBruta - b.margemBruta)
      .slice(0, 5);

    return {
      cmv:              cmv,
      cmvStatus:        classificarCMV(cmv),
      cmvMeta:          config.metaCMV,
      totalReceitas:    receitas.length,
      totalComPreco:    comPreco.length,
      totalSemPreco:    semPreco.length,
      totalAlertas:     emAlerta.length,
      totalCriticos:    emCritico.length,
      margemMedia:      Number(margemMedia.toFixed(2)),
      totalCusto,
      totalReceita,
      lucroEstimado:    Number((totalReceita - totalCusto).toFixed(2)),
      topProdutos,
      piorProdutos,
      insights:         gerarInsights(),
    };
  }


  /* ============================================================
     SIMULADOR DE PREÇO
     Responde: "Se eu cobrar R$ X, qual minha margem?"
     e: "Para ter Y% de margem, qual preço devo cobrar?"
     ============================================================ */
  const Simulador = {

    /** Dado um preço de venda, retorna margem e markup */
    simularPreco(custoPorUnidade, precoVenda) {
      return {
        precoVenda,
        margem:  Number(calcularMargemBruta(precoVenda, custoPorUnidade).toFixed(2)),
        markup:  Number(calcularMarkup(precoVenda, custoPorUnidade).toFixed(2)),
        lucro:   Number(calcularLucroPorUnidade(precoVenda, custoPorUnidade).toFixed(4)),
      };
    },

    /** Dada uma margem desejada, retorna o preço necessário */
    simularMargem(custoPorUnidade, margemDesejadaPerc) {
      const preco = custoPorUnidade / (1 - margemDesejadaPerc / 100);
      return {
        margemDesejada: margemDesejadaPerc,
        precoNecessario: Number(preco.toFixed(2)),
        markup:          Number((preco / custoPorUnidade).toFixed(2)),
      };
    },

    /** Dado um markup desejado, retorna preço e margem */
    simularMarkup(custoPorUnidade, markupDesejado) {
      const preco  = custoPorUnidade * markupDesejado;
      const margem = calcularMargemBruta(preco, custoPorUnidade);
      return {
        markupDesejado,
        precoNecessario: Number(preco.toFixed(2)),
        margem:          Number(margem.toFixed(2)),
      };
    },
  };


  /* ============================================================
     EXPORTAÇÕES PÚBLICAS
     ============================================================ */
  return {
    // Cálculos unitários
    calcularCustoTotal,
    calcularCustoPorUnidade,
    calcularMargemBruta,
    calcularMarkup,
    calcularLucroPorUnidade,
    precoSugeridoMarkup,
    precoMinimo,
    calcularStatus,

    // CMV
    calcularCMV,
    classificarCMV,
    CMV_REFERENCIA,

    // Recálculo
    recalcularReceita,
    recalcularTodas,

    // Alertas e insights
    gerarAlertas,
    gerarInsights,

    // Dashboard
    gerarResumoDashboard,

    // Simulador
    Simulador,
  };

})();

window.Engine = Engine;
