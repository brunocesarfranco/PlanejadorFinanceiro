import { describe, expect, it } from 'vitest';
import { calcularDesempenho, indiceTwr, retornoEntre, simularCarteira, tabelaMensal } from './rentabilidade';
import type { Carteira, Historico } from './schema';

const base = (extra: Partial<Carteira>): Carteira => ({
  versao: 1, saldoInicial: { data: '2026-01-01', valorCentavos: 0 }, lancamentos: [], proventos: [], metas: {}, recorrencias: [],
  investimentos: [{ id: 'a', nome: 'AAAA3', tipo: 'acoes', saldoBaseCentavos: 0, dataBase: '2026-01-01' }],
  operacoes: [], ...extra,
});
const hist = (precos: [string, number][]): Historico => ({ precos: { AAAA3: precos }, erros: {}, ipca: [] });

describe('TWR', () => {
  it('aporte grande no meio não distorce: 10 → 11 → 12 rende 20%', () => {
    const c = base({
      operacoes: [
        { id: '1', investimentoId: 'a', data: '2026-01-02', tipo: 'compra', quantidade: 10, valorCentavos: 10000 },
        // aportes entram no início do dia: compra a 11 num dia que abre e fecha em 11
        { id: '2', investimentoId: 'a', data: '2026-01-04', tipo: 'compra', quantidade: 100, valorCentavos: 110000 },
      ],
    });
    const r = simularCarteira(c, '2026-01-05', hist([['2026-01-02', 10], ['2026-01-03', 11], ['2026-01-04', 11], ['2026-01-05', 12]]), {});
    const idx = indiceTwr(r);
    expect(retornoEntre(r, idx, null, '2026-01-05')).toBeCloseTo(0.2, 6);
  });

  it('compra acima do fechamento conta como perda do dia, sem pesar na base anterior', () => {
    const c = base({
      operacoes: [
        { id: '1', investimentoId: 'a', data: '2026-01-02', tipo: 'compra', quantidade: 1, valorCentavos: 1000 },
        // paga 11 por ação num dia que fecha em 10
        { id: '2', investimentoId: 'a', data: '2026-01-03', tipo: 'compra', quantidade: 9, valorCentavos: 9900 },
      ],
    });
    const r = simularCarteira(c, '2026-01-03', hist([['2026-01-02', 10], ['2026-01-03', 10]]), {});
    // valor 100 sobre base 10 + 99 = -8,26%, não (100 − 99)/10 − 1 = −90%
    expect(retornoEntre(r, indiceTwr(r), null, '2026-01-03')).toBeCloseTo(100 / 109 - 1, 6);
  });

  it('proventos entram no retorno quando pedidos', () => {
    const c = base({
      operacoes: [{ id: '1', investimentoId: 'a', data: '2026-01-02', tipo: 'compra', quantidade: 10, valorCentavos: 10000 }],
      proventos: [{ id: 'p', investimentoId: 'a', data: '2026-01-03', tipo: 'dividendo', valorCentavos: 500 }],
    });
    const r = simularCarteira(c, '2026-01-03', hist([['2026-01-02', 10], ['2026-01-03', 10]]), {});
    expect(retornoEntre(r, indiceTwr(r), null, '2026-01-03')).toBeCloseTo(0, 6);
    expect(retornoEntre(r, indiceTwr(r, undefined, true), null, '2026-01-03')).toBeCloseTo(0.05, 6);
  });

  it('pós-fixado rende o CDI e a tabela mensal agrupa por ano', () => {
    const c = base({
      investimentos: [{ id: 'rf', nome: 'CDB X', tipo: 'renda_fixa', percentualCdi: 100, saldoBaseCentavos: 0, dataBase: '2026-01-30' }],
      operacoes: [{ id: '1', investimentoId: 'rf', data: '2026-01-30', tipo: 'compra', valorCentavos: 100000 }],
    });
    const cdi = [{ data: '2026-01-30', taxa: 0.05 }, { data: '2026-02-02', taxa: 0.05 }];
    const d = calcularDesempenho(c, '2026-02-03', undefined, { cdi }, new Map());
    expect(d.carteira.total).toBeCloseTo(1.0005 ** 2 - 1, 4);
    const t = tabelaMensal(d.rastro, d.indice);
    expect(t[0].ano).toBe('2026');
    // aplicado em 30/01: o CDI de 30/01 rende em janeiro, o de 02/02 em fevereiro
    expect(t[0].meses[0]).toBeCloseTo(0.0005, 6);
    expect(t[0].meses[1]).toBeCloseTo(0.0005, 6);
    expect(d.referencias.CDI.at(-1)! - 1).toBeCloseTo(1.0005 ** 2 - 1, 6);
  });
});
