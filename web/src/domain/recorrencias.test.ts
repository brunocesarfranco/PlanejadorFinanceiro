import { describe, expect, it } from 'vitest';
import { aplicarRecorrencia, dataNoMes, gerarRecorrencias, mesesDaRecorrencia, parcelasRestantes, removerRecorrencia } from './recorrencias';
import type { Carteira, Lancamento, Recorrencia } from './schema';

let n = 0;
const novoId = () => `n${++n}`;
const l = (data: string, fonte: string, valorCentavos: number | null, extra: Partial<Lancamento> = {}): Lancamento => ({
  id: `l${++n}`, data, fonte, descricao: '', valorCentavos, categoria: 'moradia', status: 'previsto', ...extra,
});
const carteira = (lancamentos: Lancamento[], recorrencias: Recorrencia[] = []): Carteira => ({
  versao: 1, saldoInicial: { data: '2026-12-01', valorCentavos: 0 }, investimentos: [], lancamentos,
  operacoes: [], proventos: [], metas: {}, recorrencias,
});
const rec = (extra: Partial<Recorrencia> = {}): Recorrencia => ({
  id: 'r1', fonte: 'Aluguel Apto', descricao: 'Aluguel', categoria: 'moradia', valorCentavos: -180000, dia: 10, inicio: '2026-12', ...extra,
});
const doRec = (c: Carteira) => c.lancamentos.filter((x) => x.recorrenciaId === 'r1').sort((a, b) => a.data.localeCompare(b.data));

describe('datas', () => {
  it('usa o último dia quando o mês é mais curto', () => {
    expect(dataNoMes('2027-02', 30)).toBe('2027-02-28');
    expect(dataNoMes('2028-02', 30)).toBe('2028-02-29');
    expect(dataNoMes('2026-12', 5)).toBe('2026-12-05');
  });

  it('gera do mês atual até o horizonte de 12 meses, ou até o fim', () => {
    expect(mesesDaRecorrencia(rec(), '2026-12')).toHaveLength(12);
    expect(mesesDaRecorrencia(rec({ inicio: '2026-01' }), '2026-12')[0]).toBe('2026-12');
    expect(mesesDaRecorrencia(rec({ fim: '2027-01' }), '2026-12')).toEqual(['2026-12', '2027-01']);
    expect(parcelasRestantes(rec({ fim: '2027-01' }), '2026-12')).toBe(2);
    expect(parcelasRestantes(rec(), '2026-12')).toBeNull();
  });
});

describe('aplicarRecorrencia', () => {
  it('cria um previsto por mês com o valor fixo', () => {
    const c = carteira([]);
    const r = aplicarRecorrencia(c, rec({ fim: '2027-02' }), '2026-12', novoId);
    expect(r.criados).toBe(3);
    expect(doRec(c).map((x) => [x.data, x.valorCentavos, x.status])).toEqual([
      ['2026-12-10', -180000, 'previsto'], ['2027-01-10', -180000, 'previsto'], ['2027-02-10', -180000, 'previsto'],
    ]);
  });

  it('adota o lançamento avulso de mesma fonte (sem acento/caixa) em vez de duplicar', () => {
    const c = carteira([l('2027-01-04', 'aluguel apto', -175000, { descricao: 'Jan' })]);
    aplicarRecorrencia(c, rec({ fim: '2027-01' }), '2026-12', novoId);
    expect(c.lancamentos).toHaveLength(2);
    const jan = doRec(c)[1];
    expect([jan.data, jan.valorCentavos, jan.fonte, jan.descricao]).toEqual(['2027-01-10', -180000, 'Aluguel Apto', 'Jan']);
  });

  it('não altera realizado: só liga, para não gerar de novo', () => {
    const c = carteira([l('2026-12-05', 'Água', -12345, { status: 'realizado' })]);
    aplicarRecorrencia(c, rec({ fonte: 'Agua', valorCentavos: -20000, dia: 5, fim: '2026-12' }), '2026-12', novoId);
    expect(c.lancamentos).toHaveLength(1);
    expect(c.lancamentos[0]).toMatchObject({ data: '2026-12-05', valorCentavos: -12345, fonte: 'Água', recorrenciaId: 'r1' });
  });

  it('não mexe em meses passados nem em aportes', () => {
    const c = carteira([
      l('2026-11-05', 'Aluguel Apto', -1),
      l('2026-12-05', 'Aluguel Apto', -2, { investimentoId: 'x' }),
    ]);
    aplicarRecorrencia(c, rec({ fim: '2026-12' }), '2026-12', novoId);
    expect(c.lancamentos[0]).toMatchObject({ data: '2026-11-05', valorCentavos: -1 });
    expect(c.lancamentos[0].recorrenciaId).toBeUndefined();
    expect(c.lancamentos[1].recorrenciaId).toBeUndefined();
    expect(c.lancamentos).toHaveLength(3);
  });

  it('ao encurtar as parcelas, remove os previstos que sobraram', () => {
    const c = carteira([]);
    aplicarRecorrencia(c, rec({ fim: '2027-03' }), '2026-12', novoId);
    const r = aplicarRecorrencia(c, rec({ fim: '2027-01' }), '2026-12', novoId);
    expect(r.removidos).toBe(2);
    expect(doRec(c)).toHaveLength(2);
  });

  it('gerar só completa meses faltantes, sem desfazer ajustes do usuário', () => {
    const c = carteira([], [rec({ fim: '2027-01' })]);
    aplicarRecorrencia(c, c.recorrencias[0], '2026-12', novoId);
    doRec(c)[0].valorCentavos = -190000;
    c.recorrencias[0].fim = '2027-02';
    expect(gerarRecorrencias(c, '2026-12', novoId).criados).toBe(1);
    expect(doRec(c).map((x) => x.valorCentavos)).toEqual([-190000, -180000, -180000]);
  });
});

describe('removerRecorrencia', () => {
  it('apaga previstos futuros e mantém realizados como histórico, desligados', () => {
    const c = carteira([], [rec({ fim: '2027-01' })]);
    aplicarRecorrencia(c, c.recorrencias[0], '2026-12', novoId);
    doRec(c)[0].status = 'realizado';
    expect(removerRecorrencia(c, 'r1', '2026-12')).toBe(1);
    expect(c.lancamentos).toHaveLength(1);
    expect(c.lancamentos[0].recorrenciaId).toBeUndefined();
    expect(c.recorrencias).toEqual([]);
  });
});

describe('novaRecorrenciaSchema', () => {
  it('valida meses AAAA-MM e o fim depois do início', async () => {
    const { novaRecorrenciaSchema } = await import('./schema');
    const base = { fonte: 'X', categoria: 'moradia', valorCentavos: -100, dia: 10, inicio: '2026-12' };
    expect(novaRecorrenciaSchema.safeParse(base).success).toBe(true);
    expect(novaRecorrenciaSchema.safeParse({ ...base, fim: '2027-01' }).success).toBe(true);
    expect(novaRecorrenciaSchema.safeParse({ ...base, inicio: '2026-13' }).success).toBe(false);
    expect(novaRecorrenciaSchema.safeParse({ ...base, fim: '2026-11' }).success).toBe(false);
    expect(novaRecorrenciaSchema.safeParse({ ...base, dia: 32 }).success).toBe(false);
    expect(novaRecorrenciaSchema.safeParse({ ...base, valorCentavos: null }).success).toBe(false);
    expect(novaRecorrenciaSchema.safeParse({ ...base, valorCentavos: 0 }).success).toBe(false);
  });
});

describe('adoção com duas contas de mesma fonte', () => {
  it('liga cada conta ao lançamento de mesmo valor, sem trocar datas', () => {
    const c = carteira([l('2027-01-15', 'Salário Empresa', 450000), l('2027-01-30', 'Salário Empresa', 180000)]);
    aplicarRecorrencia(c, rec({ id: 'b', fonte: 'Salário Empresa', valorCentavos: 180000, dia: 30, inicio: '2027-01', fim: '2027-01' }), '2026-12', novoId);
    aplicarRecorrencia(c, rec({ id: 'a', fonte: 'Salário Empresa', valorCentavos: 450000, dia: 15, inicio: '2027-01', fim: '2027-01' }), '2026-12', novoId);
    expect(c.lancamentos.map((x) => [x.data, x.valorCentavos, x.recorrenciaId])).toEqual([
      ['2027-01-15', 450000, 'a'], ['2027-01-30', 180000, 'b'],
    ]);
  });
});
