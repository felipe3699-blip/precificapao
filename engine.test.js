/* ============================================================
   PRECIFICAPÃO — engine.test.js
   Testes unitários do motor de cálculo
   ------------------------------------------------------------
   Abre este arquivo em qualquer HTML com storage.js + engine.js
   carregados, chama runTests() no console e vê os resultados.

   Ou inclua numa página de testes: <script src="engine.test.js">
   ============================================================ */

'use strict';

const EngineTests = (() => {

  /* ============================================================
     MINI FRAMEWORK DE TESTES
     ============================================================ */
  let _passou = 0;
  let _falhou = 0;
  const _log   = [];

  function assert(descricao, condicao, detalhes = '') {
    if (condicao) {
      _passou++;
      _log.push({ ok: true,  desc: descricao });
      console.log(`  ✅ ${descricao}`);
    } else {
      _falhou++;
      _log.push({ ok: false, desc: descricao, detalhes });
      console.error(`  ❌ ${descricao}${detalhes ? ' — ' + detalhes : ''}`);
    }
  }

  function aprox(a, b, tolerancia = 0.01) {
    return Math.abs(a - b) <= tolerancia;
  }

  function grupo(nome, fn) {
    console.group(`\n📦 ${nome}`);
    fn();
    console.groupEnd();
  }


  /* ============================================================
     DADOS DE TESTE (independentes do storage)
     ============================================================ */

  // Ingredientes simulados
  const ING = {
    farinha: {
      id: 'farinha_test',
      nome: 'Farinha de Trigo',
      unidade: 'g',
      precoEmbalagem: 5.90,
      qtdEmbalagem: 1000,
      custoPorUnidade: 0.0059,   // R$ por grama
    },
    manteiga: {
      id: 'manteiga_test',
      nome: 'Manteiga',
      unidade: 'g',
      precoEmbalagem: 14.90,
      qtdEmbalagem: 500,
      custoPorUnidade: 0.0298,   // R$ por grama
    },
    ovo: {
      id: 'ovo_test',
      nome: 'Ovo',
      unidade: 'un',
      precoEmbalagem: 18.90,
      qtdEmbalagem: 30,
      custoPorUnidade: 0.63,     // R$ por unidade
    },
    leite: {
      id: 'leite_test',
      nome: 'Leite Integral',
      unidade: 'ml',
      precoEmbalagem: 4.50,
      qtdEmbalagem: 1000,
      custoPorUnidade: 0.0045,   // R$ por ml
    },
    acucar: {
      id: 'acucar_test',
      nome: 'Açúcar',
      unidade: 'g',
      precoEmbalagem: 4.50,
      qtdEmbalagem: 1000,
      custoPorUnidade: 0.0045,   // R$ por grama
    },
  };

  const TODOS_ING = Object.values(ING);

  // Receita: Pão Francês (20 unidades)
  const RECEITA_PAO = {
    id: 'pao_test',
    nome: 'Pão Francês',
    rendimento: 20,
    precoVenda: 0.85,
    ingredientes: [
      { ingredienteId: 'farinha_test',  quantidade: 500, unidade: 'g' },   // 500 × 0.0059 = 2.95
      { ingredienteId: 'manteiga_test', quantidade: 30,  unidade: 'g' },   //  30 × 0.0298 = 0.894
    ],
    // custoTotal esperado: 2.95 + 0.894 = 3.844
    // custoPorUnidade esperado: 3.844 / 20 = 0.1922
    // margemBruta esperada: (0.85 - 0.1922) / 0.85 × 100 = 77.39%
  };

  // Receita: Croissant (12 unidades)
  const RECEITA_CROISSANT = {
    id: 'croissant_test',
    nome: 'Croissant',
    rendimento: 12,
    precoVenda: 5.50,
    ingredientes: [
      { ingredienteId: 'farinha_test',   quantidade: 400, unidade: 'g' },  // 2.36
      { ingredienteId: 'manteiga_test',  quantidade: 200, unidade: 'g' },  // 5.96
      { ingredienteId: 'ovo_test',       quantidade: 2,   unidade: 'un' }, // 1.26
      { ingredienteId: 'leite_test',     quantidade: 150, unidade: 'ml' }, // 0.675
      { ingredienteId: 'acucar_test',    quantidade: 40,  unidade: 'g' },  // 0.18
    ],
    // custoTotal esperado: 2.36 + 5.96 + 1.26 + 0.675 + 0.18 = 10.435
    // custoPorUnidade: 10.435 / 12 = 0.8696
    // margemBruta: (5.50 - 0.8696) / 5.50 × 100 = 84.19%
  };

  // Receita: Produto crítico (margem < 10%)
  const RECEITA_CRITICA = {
    id: 'critica_test',
    nome: 'Produto Crítico',
    rendimento: 1,
    precoVenda: 5.00,
    ingredientes: [
      { ingredienteId: 'manteiga_test', quantidade: 450, unidade: 'g' }, // 450 × 0.0298 = 13.41
    ],
    // custoPorUnidade: 13.41
    // precoVenda (5.00) < custo (13.41) → margem negativa → crítico
  };

  const CONFIG_PADRAO = {
    metaCMV:              30,
    markupPadrao:         3.0,
    margemMinimaAlerta:   20,
    margemCritica:        10,
    custoFixoMensal:      0,
    alertaVariacaoCusto:  10,
  };


  /* ============================================================
     SUÍTES DE TESTE
     ============================================================ */

  function testarCustoTotal() {
    grupo('calcularCustoTotal — Pão Francês', () => {
      const custo = Engine.calcularCustoTotal(RECEITA_PAO, TODOS_ING);

      assert(
        'Custo total ≈ R$ 3.844',
        aprox(custo, 3.844, 0.005),
        `obtido: ${custo.toFixed(4)}`
      );
    });

    grupo('calcularCustoTotal — Croissant', () => {
      const custo = Engine.calcularCustoTotal(RECEITA_CROISSANT, TODOS_ING);

      assert(
        'Custo total ≈ R$ 10.435',
        aprox(custo, 10.435, 0.01),
        `obtido: ${custo.toFixed(4)}`
      );
    });

    grupo('calcularCustoTotal — Receita vazia', () => {
      const receitaVazia = { ...RECEITA_PAO, ingredientes: [] };
      const custo = Engine.calcularCustoTotal(receitaVazia, TODOS_ING);

      assert('Custo de receita vazia = 0', custo === 0, `obtido: ${custo}`);
    });
  }

  function testarCustoPorUnidade() {
    grupo('calcularCustoPorUnidade', () => {
      const custoPao = Engine.calcularCustoPorUnidade(3.844, 20);
      assert(
        'Pão Francês: custo/unidade ≈ R$ 0.1922',
        aprox(custoPao, 0.1922, 0.001),
        `obtido: ${custoPao.toFixed(4)}`
      );

      const custoCroissant = Engine.calcularCustoPorUnidade(10.435, 12);
      assert(
        'Croissant: custo/unidade ≈ R$ 0.8696',
        aprox(custoCroissant, 0.8696, 0.001),
        `obtido: ${custoCroissant.toFixed(4)}`
      );

      assert(
        'Rendimento zero retorna 0',
        Engine.calcularCustoPorUnidade(10, 0) === 0
      );
    });
  }

  function testarMargemEMarkup() {
    grupo('calcularMargemBruta', () => {
      // Pão Francês: custoPorUnidade = 0.1922, precoVenda = 0.85
      const margem = Engine.calcularMargemBruta(0.85, 0.1922);
      assert(
        'Pão Francês: margem ≈ 77.4%',
        aprox(margem, 77.4, 0.5),
        `obtido: ${margem.toFixed(2)}%`
      );

      assert(
        'Preço zero retorna margem 0',
        Engine.calcularMargemBruta(0, 0.5) === 0
      );

      // Margem negativa (vendendo abaixo do custo)
      const margemNeg = Engine.calcularMargemBruta(1.00, 1.50);
      assert(
        'Margem negativa quando preço < custo',
        margemNeg < 0,
        `obtido: ${margemNeg.toFixed(2)}%`
      );
    });

    grupo('calcularMarkup', () => {
      const markup = Engine.calcularMarkup(0.85, 0.1922);
      assert(
        'Markup do pão ≈ 4.42×',
        aprox(markup, 4.42, 0.1),
        `obtido: ${markup.toFixed(2)}`
      );

      assert(
        'Custo zero retorna markup 0',
        Engine.calcularMarkup(5, 0) === 0
      );
    });
  }

  function testarStatus() {
    grupo('calcularStatus', () => {
      assert(
        'Sem preço → "sem_preco"',
        Engine.calcularStatus(0, 50, CONFIG_PADRAO) === 'sem_preco'
      );

      assert(
        'Margem 5% (< crítica 10%) → "critico"',
        Engine.calcularStatus(5.00, 5, CONFIG_PADRAO) === 'critico'
      );

      assert(
        'Margem 15% (< alerta 20%) → "alerta"',
        Engine.calcularStatus(5.00, 15, CONFIG_PADRAO) === 'alerta'
      );

      assert(
        'Margem 60% → "ok"',
        Engine.calcularStatus(5.00, 60, CONFIG_PADRAO) === 'ok'
      );
    });
  }

  function testarPrecoSugerido() {
    grupo('precoSugeridoMarkup + precoMinimo', () => {
      // custoPorUnidade = 0.1922, markup = 3.0 → 0.1922 × 3 = 0.5766
      const sugerido = Engine.precoSugeridoMarkup(0.1922, 3.0);
      assert(
        'Pão Francês: preço sugerido (markup 3×) ≈ R$ 0.577',
        aprox(sugerido, 0.5766, 0.005),
        `obtido: ${sugerido.toFixed(4)}`
      );

      // Preço mínimo para 20% de margem: 0.1922 / (1 - 0.20) = 0.2403
      const minimo = Engine.precoMinimo(0.1922, 20);
      assert(
        'Preço mínimo (margem 20%) ≈ R$ 0.240',
        aprox(minimo, 0.2403, 0.005),
        `obtido: ${minimo.toFixed(4)}`
      );
    });
  }

  function testarCMV() {
    grupo('calcularCMV', () => {
      // Simula receitas já calculadas
      const receitasCalc = [
        {
          precoVenda:      0.85,
          custoPorUnidade: 0.1922,
          custoTotal:      3.844,
          rendimento:      20,
        },
        {
          precoVenda:      5.50,
          custoPorUnidade: 0.8696,
          custoTotal:      10.435,
          rendimento:      12,
        },
      ];

      const { cmv, totalCusto, totalReceita } = Engine.calcularCMV(receitasCalc);

      // totalCusto = 3.844 + 10.435 = 14.279
      // totalReceita = (0.85 × 20) + (5.50 × 12) = 17 + 66 = 83
      // CMV = 14.279 / 83 × 100 = 17.2%
      assert(
        'CMV total ≈ 17.2%',
        aprox(cmv, 17.2, 0.5),
        `obtido: ${cmv}%`
      );

      assert(
        'Total de custo ≈ R$ 14.279',
        aprox(totalCusto, 14.279, 0.01),
        `obtido: ${totalCusto}`
      );

      assert(
        'Total de receita ≈ R$ 83',
        aprox(totalReceita, 83, 0.1),
        `obtido: ${totalReceita}`
      );

      // Lista vazia
      const { cmv: cmvVazio } = Engine.calcularCMV([]);
      assert('CMV de lista vazia = 0', cmvVazio === 0);

      // Receita sem preço é excluída
      const semPreco = [{ precoVenda: 0, custoPorUnidade: 1, custoTotal: 10, rendimento: 10 }];
      const { cmv: cmvSP } = Engine.calcularCMV(semPreco);
      assert('Receitas sem preço excluídas do CMV', cmvSP === 0);
    });

    grupo('classificarCMV', () => {
      assert('CMV 20% → "excelente"',   Engine.classificarCMV(20) === 'excelente');
      assert('CMV 28% → "bom"',         Engine.classificarCMV(28) === 'bom');
      assert('CMV 33% → "aceitavel"',   Engine.classificarCMV(33) === 'aceitavel');
      assert('CMV 42% → "critico"',     Engine.classificarCMV(42) === 'critico');
    });
  }

  function testarSimulador() {
    grupo('Simulador de preço', () => {
      const custoPU = 1.00;

      const s1 = Engine.Simulador.simularPreco(custoPU, 3.00);
      assert(
        'simularPreco(custo=1, preço=3): margem ≈ 66.67%',
        aprox(s1.margem, 66.67, 0.1),
        `obtido: ${s1.margem}%`
      );
      assert(
        'simularPreco(custo=1, preço=3): markup = 3×',
        aprox(s1.markup, 3.0, 0.01),
        `obtido: ${s1.markup}`
      );

      const s2 = Engine.Simulador.simularMargem(custoPU, 60);
      assert(
        'simularMargem(custo=1, margem=60%): preço ≈ R$ 2.50',
        aprox(s2.precoNecessario, 2.50, 0.01),
        `obtido: ${s2.precoNecessario}`
      );

      const s3 = Engine.Simulador.simularMarkup(custoPU, 4);
      assert(
        'simularMarkup(custo=1, markup=4×): preço = R$ 4.00',
        aprox(s3.precoNecessario, 4.00, 0.01),
        `obtido: ${s3.precoNecessario}`
      );
      assert(
        'simularMarkup(custo=1, markup=4×): margem ≈ 75%',
        aprox(s3.margem, 75, 0.1),
        `obtido: ${s3.margem}%`
      );
    });
  }

  function testarCasosLimite() {
    grupo('Casos limite e entradas inválidas', () => {
      assert('custo 0 → margem 0',    Engine.calcularMargemBruta(5, 0) === 100); // 100% de margem pois custo=0
      assert('rendimento 0 → custo/un = 0', Engine.calcularCustoPorUnidade(10, 0) === 0);
      assert('markup 0 → preço sugerido 0',  Engine.precoSugeridoMarkup(1.00, 0) === 0);
      assert('custo 0 → markup 0',    Engine.calcularMarkup(5, 0) === 0);
    });
  }


  /* ============================================================
     RUNNER PRINCIPAL
     ============================================================ */

  function run() {
    _passou = 0; _falhou = 0; _log.length = 0;

    console.log('\n🥖 ==============================');
    console.log('   PRECIFICAPÃO — Engine Tests  ');
    console.log('================================\n');

    testarCustoTotal();
    testarCustoPorUnidade();
    testarMargemEMarkup();
    testarStatus();
    testarPrecoSugerido();
    testarCMV();
    testarSimulador();
    testarCasosLimite();

    const total = _passou + _falhou;
    console.log(`\n================================`);
    console.log(`Resultado: ${_passou}/${total} testes passaram`);
    if (_falhou === 0) {
      console.log('🎉 Todos os testes passaram!');
    } else {
      console.warn(`⚠ ${_falhou} teste(s) falharam.`);
    }
    console.log('================================\n');

    return { passou: _passou, falhou: _falhou, total, log: _log };
  }


  return { run };

})();

// Executa automaticamente se o Engine já estiver carregado
if (typeof Engine !== 'undefined') {
  EngineTests.run();
} else {
  console.warn('[engine.test.js] Engine não encontrado. Carregue engine.js antes deste arquivo.');
}

window.EngineTests = EngineTests;
