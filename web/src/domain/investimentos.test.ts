import { describe, expect, it } from 'vitest';
import { cdiAcumulado, compararMetas, distribuirAporte, evolucaoPorTipo, proventosPorMes, resumirCarteira } from './investimentos';
import { calcularMeses, saidasPorCategoria } from './saldo';
import type { Carteira, Investimento, Lancamento, Operacao, Provento } from './schema';

let n = 0;
const l = (data: string, valorCentavos: number | null, extra: Partial<Lancamento> = {}): Lancamento => ({
  id: String(++n), data, fonte: 'x', descricao: '', valorCentavos, categoria: 'outros', status: 'previsto', ...extra,
});
const inv = (extra: Partial<Investimento> = {}): Investimento => ({
  id: 'a', nome: 'A', tipo: 'renda_fixa', saldoBaseCentavos: 100000, dataBase: '2026-12-01', ...extra,
});
const carteira = (investimentos: Investimento[], lancamentos: Lancamento[], operacoes: Operacao[] = [], proventos: Provento[] = []): Carteira => ({
  versao: 1, saldoInicial: { data: '2026-12-01', valorCentavos: 0 }, investimentos, lancamentos, operacoes, proventos, metas: {}, recorrencias: [],
});
const op = (data: string, tipo: Operacao['tipo'], valorCentavos: number, quantidade?: number, investimentoId = 'a', taxasCentavos?: number): Operacao => ({
  id: String(++n), investimentoId, data, tipo, valorCentavos, quantidade, taxasCentavos,
});

describe('resumirCarteira', () => {
  it('soma aportes até a referência e separa os previstos para 12 meses', () => {
    const c = carteira([inv()], [
      l('2026-12-10', -5000, { investimentoId: 'a' }),
      l('2027-01-10', -7000, { investimentoId: 'a' }),
      l('2028-06-10', -9000, { investimentoId: 'a' }),
    ]);
    const r = resumirCarteira(c, '2026-12-31');
    expect(r.aplicado).toBe(105000);
    expect(r.atual).toBe(105000);
    expect(r.rentabilidade).toBeNull();
    expect(r.aportesPrevistos12m).toBe(7000);
  });

  it('usa valor de mercado informado mais aportes posteriores a ele', () => {
    const c = carteira(
      [inv({ valorAtualCentavos: 110000, dataValorAtual: '2026-12-05' })],
      [l('2026-12-10', -10000, { investimentoId: 'a' })],
    );
    const r = resumirCarteira(c, '2026-12-31');
    expect(r.aplicado).toBe(110000);
    expect(r.atual).toBe(120000);
    expect(r.lucro).toBe(10000);
    expect(r.rentabilidade).toBeCloseTo(10000 / 110000);
  });

  it('agrupa alocação por tipo', () => {
    const c = carteira([inv(), inv({ id: 'b', tipo: 'acoes', saldoBaseCentavos: 300000 })], []);
    const r = resumirCarteira(c, '2026-12-31');
    expect(r.alocacao).toEqual([
      { tipo: 'renda_fixa', valor: 100000, qtd: 1, pct: 0.25 },
      { tipo: 'acoes', valor: 300000, qtd: 1, pct: 0.75 },
    ]);
  });
});

describe('operações', () => {
  it('calcula quantidade e preço médio; venda baixa o custo proporcionalmente', () => {
    const c = carteira([inv({ tipo: 'acoes', saldoBaseCentavos: 0 })], [], [
      op('2025-11-13', 'compra', 1000, 1),
      op('2025-12-10', 'compra', 26000, 19),
      op('2026-01-13', 'venda', 9999, 10),
    ]);
    const antes = resumirCarteira(c, '2025-12-31').posicoes[0];
    expect(antes.quantidade).toBe(20);
    expect(antes.aplicado).toBe(27000);
    expect(antes.precoMedio).toBe(1350);
    const depois = resumirCarteira(c, '2026-12-31').posicoes[0];
    expect(depois.quantidade).toBe(10);
    expect(depois.aplicado).toBe(13500);
    expect(depois.precoMedio).toBe(1350);
  });

  it('renda fixa sem quantidade: resgate abate o aplicado sem ficar negativo', () => {
    const c = carteira([inv({ saldoBaseCentavos: 0 })], [], [
      op('2025-11-06', 'compra', 500000),
      op('2025-11-19', 'venda', 200000),
      op('2026-03-07', 'venda', 400000),
      op('2026-04-15', 'compra', 300000),
    ]);
    const p = resumirCarteira(c, '2026-12-31').posicoes[0];
    expect(p.quantidade).toBeNull();
    expect(p.aplicado).toBe(300000);
    expect(resumirCarteira(c, '2026-03-31').posicoes[0].encerrado).toBe(true);
  });

  it('evolução começa na primeira operação', () => {
    const c = carteira([inv({ saldoBaseCentavos: 0 })], [], [op('2026-10-05', 'compra', 1000)]);
    const ev = evolucaoPorTipo(c, calcularMeses(c));
    expect(ev.map((e) => [e.mes, e.porTipo.renda_fixa])).toEqual([['2026-10', 1000], ['2026-11', 1000], ['2026-12', 1000]]);
  });
});

describe('mercado', () => {
  const cot = (preco: number) => ({ preco, variacaoDia: null, atualizadoEm: '2026-12-04T18:00:00Z', fonte: 'teste' });

  it('valor atual = quantidade × cotação; taxas entram no preço médio', () => {
    const c = carteira([inv({ nome: 'itub3', tipo: 'acoes', saldoBaseCentavos: 0 })], [], [op('2025-12-10', 'compra', 25011, 7, 'a', 9)]);
    const p = resumirCarteira(c, '2026-12-04', { cotacoes: { ITUB3: cot(45.33) } }).posicoes[0];
    expect(p.fonte).toBe('cotacao');
    expect(p.aplicado).toBe(25020);
    expect(p.precoMedio).toBeCloseTo(25020 / 7);
    expect(p.atual).toBe(31731);
    expect(p.variacao).toBeCloseTo(4533 / (25020 / 7) - 1);
    expect(p.rentabilidade).toBeCloseTo((31731 - 25020) / 25020);
  });

  it('pós-fixado rende o % do CDI a cada dia útil, com resgates nas datas', () => {
    const c = carteira([inv({ saldoBaseCentavos: 0, percentualCdi: 100 })], [], [
      op('2026-01-05', 'compra', 100000),
      op('2026-01-07', 'venda', 50000),
    ]);
    const cdi = [
      { data: '2026-01-05', taxa: 0.05 }, { data: '2026-01-06', taxa: 0.05 },
      { data: '2026-01-07', taxa: 0.05 }, { data: '2026-01-08', taxa: 0.05 },
    ];
    // 100000 × 1,0005² = 100100,025; −50000 = 50100,025; × 1,0005² = 50150,15
    const p = resumirCarteira(c, '2026-01-09', { cdi }).posicoes[0];
    expect(p.fonte).toBe('cdi');
    expect(p.atual).toBe(50150);
    expect(p.aplicado).toBe(50000);
  });

  it('120% do CDI multiplica a taxa diária', () => {
    const c = carteira([inv({ saldoBaseCentavos: 0, percentualCdi: 120 })], [], [op('2026-01-05', 'compra', 100000)]);
    const p = resumirCarteira(c, '2026-01-06', { cdi: [{ data: '2026-01-05', taxa: 0.05 }] }).posicoes[0];
    expect(p.atual).toBe(100060);
  });
});

describe('proventos e metas', () => {
  const pv = (data: string, valorCentavos: number, investimentoId = 'a'): Provento => ({ id: String(++n), investimentoId, data, tipo: 'dividendo', valorCentavos });

  it('proventos entram no lucro total, não no ganho de capital', () => {
    const c = carteira([inv({ saldoBaseCentavos: 100000 })], [], [], [pv('2025-06-10', 500), pv('2026-06-10', 700), pv('2027-01-10', 999)]);
    const r = resumirCarteira(c, '2026-12-04');
    expect(r.lucro).toBe(0);
    expect(r.proventos).toBe(1200);
    expect(r.proventos12m).toBe(700);
    expect(r.lucroTotal).toBe(1200);
    expect(r.rentabilidadeTotal).toBeCloseTo(0.012);
  });

  it('agrupa proventos por mês e tipo do ativo', () => {
    const c = carteira([inv(), inv({ id: 'b', tipo: 'fiis' })], [], [], [pv('2026-11-10', 100), pv('2026-11-15', 50, 'b'), pv('2026-12-01', 30, 'b')]);
    const m = proventosPorMes(c, '2026-11', '2026-12');
    expect(m.map((x) => [x.mes, x.porTipo.renda_fixa, x.porTipo.fiis, x.total])).toEqual([['2026-11', 100, 50, 150], ['2026-12', 0, 30, 30]]);
  });

  it('compara alocação com metas e calcula quanto falta', () => {
    const c = carteira([inv({ saldoBaseCentavos: 80000 }), inv({ id: 'b', tipo: 'acoes', saldoBaseCentavos: 20000 })], []);
    const linhas = compararMetas(resumirCarteira(c, '2026-12-04'), { renda_fixa: 50, acoes: 30, cripto: 20 });
    expect(linhas.map((x) => [x.tipo, x.atual, x.meta, x.falta, x.desvio])).toEqual([
      ['renda_fixa', 0.8, 0.5, 0, 30000],
      ['acoes', 0.2, 0.3, 10000, -10000],
      ['cripto', 0, 0.2, 20000, -20000],
    ]);
  });

  it('distribui aporte para as classes abaixo da meta', () => {
    const c = carteira([inv({ saldoBaseCentavos: 80000 }), inv({ id: 'b', tipo: 'acoes', saldoBaseCentavos: 20000 })], []);
    const linhas = compararMetas(resumirCarteira(c, '2026-12-04'), { renda_fixa: 50, acoes: 50 });
    // total 100000 + 20000 = 120000; meta ações 60000, falta 40000 > aporte: tudo para ações
    expect(distribuirAporte(linhas, 100000, 20000)).toEqual({ acoes: 20000 });
    // aporte 100000: total 200000, faltas RF 20000 e ações 80000 = exatamente o aporte
    expect(distribuirAporte(linhas, 100000, 100000)).toEqual({ renda_fixa: 20000, acoes: 80000 });
  });

  it('CDI acumulado compõe as taxas diárias', () => {
    const cdi = [{ data: '2026-01-05', taxa: 0.05 }, { data: '2026-01-06', taxa: 0.05 }, { data: '2026-01-07', taxa: 0.05 }];
    expect(cdiAcumulado(cdi, '2026-01-05', '2026-01-07')).toBeCloseTo(1.0005 ** 2 - 1);
  });
});

describe('evolucaoPorTipo', () => {
  it('soma o investido de fim de mês por tipo', () => {
    const c = carteira([inv(), inv({ id: 'b', tipo: 'acoes' })], [l('2027-01-10', -5000, { investimentoId: 'b' })]);
    const ev = evolucaoPorTipo(c, calcularMeses(c));
    expect(ev.map((e) => [e.mes, e.porTipo.renda_fixa, e.porTipo.acoes])).toEqual([
      ['2026-12', 100000, 100000],
      ['2027-01', 100000, 105000],
    ]);
  });
});

describe('saidasPorCategoria', () => {
  it('soma saídas por categoria e ignora entradas, a definir e aportes', () => {
    const c = carteira([inv()], [
      l('2026-12-01', -100, { categoria: 'moradia' }),
      l('2026-12-02', -300, { categoria: 'cartao' }),
      l('2026-12-03', -50, { categoria: 'moradia' }),
      l('2026-12-04', 999, { categoria: 'receita' }),
      l('2026-12-05', null, { categoria: 'outros' }),
      l('2026-12-06', -700, { categoria: 'investimento', investimentoId: 'a' }),
    ]);
    expect(saidasPorCategoria(calcularMeses(c)[0])).toEqual([
      { categoria: 'cartao', valor: 300 },
      { categoria: 'moradia', valor: 150 },
    ]);
  });
});
