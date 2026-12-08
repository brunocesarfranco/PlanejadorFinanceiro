import { describe, expect, it } from 'vitest';
import { lerTextoInvestidor10, nomeAtivo, separarNovos } from './importacao';
import type { Carteira } from './schema';

// Trechos no formato copiado das telas do Investidor10 (valores fictícios).
const rendaFixa = `Renda fixa
Buscar ativos
Investimento
Tipo de investimento
Tipo de ordem
Vencimento
Total
Data do lançamento
Fonte
Opções
RDB - Banco X - Pós-Fixado - 100% CDI
RDB
Compra
Liquidez Diária
R$ 1.500,00
06/10/2025
manual

RDB - Banco X - Pós-Fixado - 100% CDI
RDB
Venda
Liquidez Diária
R$ 1,93
27/11/2025
manual

RDB - Banco X - Pós-Fixado - 100% CDI
RDB
Venda
Liquidez Diária
R$ 1,93
27/11/2025
manual`;

const variavel = `Renda variável
Buscar ativos
Ativo
Tipo de investimento
Tipo de ordem
Quantidade
Preço unitário
Total
Quantidade Total
Data do lançamento
Fonte
Opções

AAAA11
FIIs
Compra
52
R$ 9,25
R$ 481,00
52
06/11/2025
manual


BBBB3
Ações
Compra
3
R$ 9,77
R$ 29,31
39
13/01/2026
manual


CCCC11
BRAETFs
Compra
1
R$ 432,10
R$ 432,10
1
11/09/2026
manual`;

const cripto = `Criptomoedas
Ativo
Tipo de investimento
Tipo de ordem
Quantidade
Preço unitário
Total
Data do lançamento
Fonte
Opções
BTC
BTC
Criptomoedas
Compra
< 0,01
R$ 400.000,00
R$ 300,360000
10/09/2026
manual`;

const proventos = `Proventos
Ativo
Tipo
Data com
Pagamento
Quantidade
Valor
Total
AAAA11
FIIs
Rendimentos
30/10/2026
14/11/2026
52
R$ 0,10
R$ 5,20
BBBB3
Ações
JCP
10/11/2026
28/11/2026
39
R$ 0,0581
R$ 2,27`;

describe('lerTextoInvestidor10', () => {
  it('lê renda fixa: nome curto, instituição, % CDI, sem quantidade', () => {
    const { operacoes } = lerTextoInvestidor10(rendaFixa);
    expect(operacoes).toHaveLength(3);
    expect(operacoes[0]).toEqual({
      nome: 'RDB Banco X 100% CDI', tipo: 'renda_fixa', instituicao: 'Banco X', percentualCdi: 100,
      operacao: 'compra', data: '2025-10-06', valorCentavos: 150000,
    });
    expect(operacoes[1]).toMatchObject({ operacao: 'venda', data: '2025-11-27', valorCentavos: 193 });
  });

  it('lê renda variável com quantidade e infere o tipo pela categoria', () => {
    const { operacoes } = lerTextoInvestidor10(variavel);
    expect(operacoes.map((o) => [o.nome, o.tipo, o.quantidade, o.valorCentavos, o.data])).toEqual([
      ['AAAA11', 'fiis', 52, 48100, '2025-11-06'],
      ['BBBB3', 'acoes', 3, 2931, '2026-01-13'],
      ['CCCC11', 'etfs', 1, 43210, '2026-09-11'],
    ]);
  });

  it('cripto com quantidade "< 0,01" calcula pela divisão total/preço', () => {
    const [btc] = lerTextoInvestidor10(cripto).operacoes;
    expect(btc).toMatchObject({ nome: 'BTC', tipo: 'cripto', valorCentavos: 30036, quantidade: 0.0007509 });
  });

  it('lê proventos com data com, pagamento, quantidade e total', () => {
    const { proventos: ps, operacoes } = lerTextoInvestidor10(proventos);
    expect(operacoes).toHaveLength(0);
    expect(ps).toEqual([
      { nome: 'AAAA11', tipo: 'fiis', tipoProvento: 'rendimento', data: '2026-11-14', dataCom: '2026-10-30', quantidade: 52, valorCentavos: 520 },
      { nome: 'BBBB3', tipo: 'acoes', tipoProvento: 'jcp', data: '2026-11-28', dataCom: '2026-11-10', quantidade: 39, valorCentavos: 227 },
    ]);
  });

  it('provento seguido de operação não pega o valor da operação', () => {
    const r = lerTextoInvestidor10(
      ['MXRF11', 'FIIs', 'Rendimentos', '30/11/2026', '15/12/2026', '100', 'R$ 0,10', 'R$ 10,00',
        'ITUB3', 'Ações', 'Compra', '10', 'R$ 30,00', 'R$ 300,00', '01/12/2026', 'manual'].join('\n'),
    );
    expect(r.proventos.map((p) => p.valorCentavos)).toEqual([1000]);
    expect(r.operacoes.map((o) => [o.nome, o.valorCentavos])).toEqual([['ITUB3', 30000]]);
  });

  it('nome curto de renda fixa', () => expect(nomeAtivo('CDB - Banco Exemplo - Pós-Fixado - 120% CDI')).toBe('CDB Banco Exemplo 120% CDI'));
});

describe('separarNovos', () => {
  it('compara como multiconjunto: só o excedente de operações iguais é novo', () => {
    const c: Carteira = {
      versao: 1, saldoInicial: { data: '2026-12-01', valorCentavos: 0 }, lancamentos: [], proventos: [], metas: {}, recorrencias: [],
      investimentos: [{ id: 'rdb', nome: 'RDB Banco X 100% CDI', tipo: 'renda_fixa', saldoBaseCentavos: 0, dataBase: '2025-10-06' }],
      operacoes: [{ id: '1', investimentoId: 'rdb', data: '2025-11-27', tipo: 'venda', valorCentavos: 193 }],
    };
    const r = separarNovos(c, lerTextoInvestidor10(rendaFixa + '\n' + variavel));
    expect(r.operacoes.map((o) => o.novo)).toEqual([true, false, true, true, true, true]);
    expect(r.ativosNovos).toEqual(['AAAA11', 'BBBB3', 'CCCC11']);
  });
});
