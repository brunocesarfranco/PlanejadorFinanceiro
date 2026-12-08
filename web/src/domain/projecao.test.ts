import { describe, expect, it } from 'vitest';
import { ehProjetado, lancamentosProjetados, limitePrevisao, mesesComProjecao, porAno, prever } from './projecao';
import { calcularMeses } from './saldo';
import type { Carteira, Lancamento, Recorrencia } from './schema';

let n = 0;
const l = (data: string, fonte: string, valorCentavos: number | null, extra: Partial<Lancamento> = {}): Lancamento => ({
  id: `l${++n}`, data, fonte, descricao: '', valorCentavos, categoria: 'moradia', status: 'previsto', ...extra,
});
const rec = (extra: Partial<Recorrencia> = {}): Recorrencia => ({
  id: 'r', fonte: 'Aluguel', descricao: '', categoria: 'moradia', valorCentavos: -1000, dia: 10, inicio: '2026-12', ...extra,
});
const carteira = (lancamentos: Lancamento[], recorrencias: Recorrencia[] = []): Carteira => ({
  versao: 1, saldoInicial: { data: '2026-12-01', valorCentavos: 10000 }, investimentos: [], lancamentos,
  operacoes: [], proventos: [], metas: {}, recorrencias,
});

describe('lancamentosProjetados', () => {
  it('só projeta depois dos 12 meses já gerados, e respeita o fim da conta', () => {
    const ps = lancamentosProjetados(carteira([], [rec({ fim: '2028-01' })]), '2026-12', '2028-06');
    expect(ps.map((x) => x.data)).toEqual(['2027-12-10', '2028-01-10']);
    expect(ps.every(ehProjetado)).toBe(true);
  });

  it('não projeta mês que já tem lançamento da conta (mesma fonte)', () => {
    const ps = lancamentosProjetados(carteira([l('2027-12-05', 'aluguel', -999)], [rec()]), '2026-12', '2028-01');
    expect(ps.map((x) => x.data)).toEqual(['2028-01-10']);
  });
});

describe('mesesComProjecao + prever', () => {
  it('a previsão tem exatamente os mesmos saldos do Mês a mês', () => {
    const c = carteira([l('2026-12-05', 'Salário', 5000), l('2027-03-05', 'Salário', 5000)], [rec()]);
    const meses = mesesComProjecao(c, '2026-12');
    const prev = prever(c, meses, '2026-12', limitePrevisao('2026-12'), '2026-12-04', 0);
    expect(prev.map((m) => m.fechamento)).toEqual(meses.map((m) => m.fechamento));
    expect(meses.at(-1)!.mes).toBe('2031-11');
  });

  it('sem contas fixas, é o mesmo cálculo do Planejamento', () => {
    const c = carteira([l('2026-12-05', 'A', 100), l('2027-01-05', 'B', -50)]);
    const meses = mesesComProjecao(c, '2026-12');
    const base = calcularMeses(c);
    expect(meses.slice(0, base.length).map((m) => m.fechamento)).toEqual(base.map((m) => m.fechamento));
  });

  it('carteira = valor de hoje + aportes futuros − resgates; patrimônio = caixa + carteira', () => {
    const c = carteira([
      l('2026-12-02', 'Aporte', -300, { investimentoId: 'i' }), // já está no valor de hoje
      l('2026-12-20', 'Aporte', -1000, { investimentoId: 'i' }),
      l('2027-01-16', 'Aporte', -500, { categoria: 'investimento' }),
      l('2027-02-10', 'Resgate', 200, { investimentoId: 'i' }),
    ]);
    const prev = prever(c, mesesComProjecao(c, '2026-12'), '2026-12', '2027-02', '2026-12-04', 50000);
    expect(prev.map((m) => [m.mes, m.fechamento, m.carteira, m.patrimonio])).toEqual([
      ['2026-12', 10000 - 1300, 51000, 8700 + 51000],
      ['2027-01', 8200, 51500, 8200 + 51500],
      ['2027-02', 8400, 51300, 8400 + 51300],
    ]);
  });

  it('marca meses após o último lançamento e agrupa por ano', () => {
    const c = carteira([l('2026-12-05', 'Salário', 5000)], [rec()]);
    const prev = prever(c, mesesComProjecao(c, '2026-12'), '2026-12', '2027-02', '2026-12-04', 0);
    expect(prev.map((m) => m.soContasFixas)).toEqual([false, true, true]);
    expect(porAno(prev).map((a) => [a.ano, a.meses.length, a.fechamento])).toEqual([['2026', 1, prev[0].fechamento], ['2027', 2, prev[2].fechamento]]);
  });
});

describe('duas contas fixas com a mesma fonte', () => {
  it('cada avulso cobre uma conta só; a outra é projetada', () => {
    const recs = [rec({ id: 'a', fonte: 'Salário Empresa', valorCentavos: 450000, dia: 15 }), rec({ id: 'b', fonte: 'Salário Empresa', valorCentavos: 180000, dia: 30 })];
    const ps = lancamentosProjetados(carteira([l('2027-12-30', 'Salário Empresa', 180000)], recs), '2026-12', '2028-01');
    expect(ps.map((x) => [x.data, x.valorCentavos])).toEqual([['2027-12-15', 450000], ['2028-01-15', 450000], ['2028-01-30', 180000]]);
  });
});

describe('aportes fora de entradas/saídas', () => {
  it('aporte não é saída nem resgate é entrada, mas mexem no caixa', () => {
    const c = carteira([
      l('2026-12-05', 'Salário Freela', 800000, { categoria: 'receita' }),
      l('2026-12-16', 'Aporte', -800000, { investimentoId: 'i' }),
      l('2026-12-20', 'Mercado', -50000),
    ]);
    const [dez] = mesesComProjecao(c, '2026-12');
    expect([dez.entradas, dez.saidas, dez.aportes, dez.fechamento]).toEqual([800000, -50000, -800000, 10000 - 50000]);
  });
});
