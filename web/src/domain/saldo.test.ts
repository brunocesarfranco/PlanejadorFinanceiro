import { describe, expect, it } from 'vitest';
import { calcularMeses, diasDoMes, proximoMes } from './saldo';
import { lerValor, formatarCentavos } from './money';
import type { Carteira, Lancamento } from './schema';

let n = 0;
const l = (data: string, valorCentavos: number | null, extra: Partial<Lancamento> = {}): Lancamento => ({
  id: String(++n), data, fonte: 'x', descricao: '', valorCentavos, categoria: 'outros', status: 'previsto', ...extra,
});
const carteira = (lancamentos: Lancamento[]): Carteira => ({
  versao: 1,
  saldoInicial: { data: '2026-12-01', valorCentavos: 235471 },
  investimentos: [{ id: 'a3', nome: 'Aporte 03', tipo: 'renda_fixa', saldoBaseCentavos: 1890564, dataBase: '2026-12-16' }],
  lancamentos,
  operacoes: [],
  proventos: [],
  metas: {},
  recorrencias: [],
});

describe('calcularMeses', () => {
  it('calcula saldo corrido em ordem de data, não de inserção', () => {
    const [dez] = calcularMeses(carteira([l('2026-12-15', -10000), l('2026-12-05', 113714)]));
    expect(dez.linhas.map((x) => x.saldo)).toEqual([235471 + 113714, 235471 + 113714 - 10000]);
    expect(dez.entradas).toBe(113714);
    expect(dez.saidas).toBe(-10000);
  });

  it('carrega fechamento para o mês seguinte, inclusive meses vazios', () => {
    const ms = calcularMeses(carteira([l('2026-12-05', 100), l('2027-02-05', 50)]));
    expect(ms.map((m) => m.mes)).toEqual(['2026-12', '2027-01', '2027-02']);
    expect(ms[1].abertura).toBe(235571);
    expect(ms[1].fechamento).toBe(235571);
    expect(ms[2].fechamento).toBe(235621);
  });

  it('valor a definir não altera saldo', () => {
    const [dez] = calcularMeses(carteira([l('2026-12-30', null)]));
    expect(dez.fechamento).toBe(235471);
    expect(dez.aDefinir).toBe(1);
  });

  it('aporte sai do caixa e soma no investimento', () => {
    const ms = calcularMeses(carteira([l('2027-01-16', -765334, { investimentoId: 'a3' })]));
    expect(ms[1].fechamento).toBe(235471 - 765334);
    expect(ms[0].investido.a3).toBe(1890564);
    expect(ms[1].investido.a3).toBe(2655898);
  });
});

describe('money', () => {
  it('lê formatos do Notion', () => {
    expect(lerValor('1.203,7')).toBe(120370);
    expect(lerValor('-2.972,08')).toBe(-297208);
    expect(lerValor('+11.000')).toBe(1100000);
    expect(lerValor('')).toBeNull();
    expect(lerValor('abc')).toBeNaN();
  });
  it('formata', () => expect(formatarCentavos(-297208)).toBe('-2.972,08'));
  it('próximo mês vira o ano', () => expect(proximoMes('2026-12')).toBe('2027-01'));
});

describe('diasDoMes', () => {
  it('agrupa por dia com totais e carrega o saldo em dias sem movimento', () => {
    const [dez] = calcularMeses(carteira([l('2026-12-05', 1000), l('2026-12-05', -300), l('2026-12-10', null), l('2026-12-20', -200)]));
    const dias = diasDoMes(dez);
    expect(dias).toHaveLength(31);
    expect(dias[0].saldo).toBe(235471);
    expect(dias[4]).toMatchObject({ data: '2026-12-05', entradas: 1000, saidas: -300, saldo: 236171 });
    expect(dias[4].linhas).toHaveLength(2);
    expect(dias[9]).toMatchObject({ entradas: 0, saidas: 0, saldo: 236171 });
    expect(dias[9].linhas).toHaveLength(1);
    expect(dias[30].saldo).toBe(235971);
  });
});

describe('quantidade', () => {
  it('lê formatos pt-BR', async () => {
    const { lerQuantidade, formatarQuantidade } = await import('./money');
    expect(lerQuantidade('52')).toBe(52);
    expect(lerQuantidade('0,0007509')).toBe(0.0007509);
    expect(lerQuantidade('1.000,5')).toBe(1000.5);
    expect(lerQuantidade('')).toBeNull();
    expect(lerQuantidade('abc')).toBeNaN();
    expect(formatarQuantidade(0.0007509)).toBe('0,0007509');
  });
});

describe('saldoEm', () => {
  it('soma até a data; com apenasRealizados ignora previstos', async () => {
    const { saldoEm } = await import('./saldo');
    const c = carteira([
      l('2026-12-02', 1000, { status: 'realizado' }),
      l('2026-12-03', -300),
      l('2026-12-10', -50, { status: 'realizado' }),
    ]);
    expect(saldoEm(c, '2026-12-04')).toBe(235471 + 700);
    expect(saldoEm(c, '2026-12-04', true)).toBe(235471 + 1000);
    expect(saldoEm(c, '2026-12-31', true)).toBe(235471 + 950);
  });
});

describe('saldoEmConta', () => {
  it('soma só os realizados, inclusive com data futura, e ignora valores a definir', async () => {
    const { saldoEmConta } = await import('./saldo');
    const c = carteira([
      l('2026-12-02', 1000, { status: 'realizado' }),
      l('2026-12-03', -300),
      l('2027-01-10', -50, { status: 'realizado' }),
      l('2026-12-04', null, { status: 'realizado' }),
    ]);
    expect(saldoEmConta(c)).toBe(235471 + 950);
  });
});

describe('agruparDiasVazios', () => {
  it('junta dias vazios seguidos e mantém hoje sozinho', async () => {
    const { agruparDiasVazios, calcularMeses, diasDoMes } = await import('./saldo');
    const [dez] = calcularMeses(carteira([l('2026-12-02', 100), l('2026-12-06', -50)]));
    const blocos = agruparDiasVazios(diasDoMes(dez), (d) => d.linhas.length > 0, '2026-12-04');
    expect(blocos.slice(0, 5).map((b) => (b.tipo === 'dia' ? b.dia.data.slice(8) : `${b.de.slice(8)}-${b.ate.slice(8)}`))).toEqual(['01-01', '02', '03-03', '04', '05-05']);
    expect(blocos[5]).toMatchObject({ tipo: 'dia' });
    expect(blocos[6]).toMatchObject({ tipo: 'vazio', de: '2026-12-07', ate: '2026-12-31', saldo: 235471 + 50 });
  });
});
