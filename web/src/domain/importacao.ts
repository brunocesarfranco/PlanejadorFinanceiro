import type { Carteira, ProventoLido, TipoInvestimento, TipoProvento } from './schema';

/**
 * Leitura de texto copiado das telas do Investidor10 (Lançamentos e Proventos).
 * O texto chega "achatado": uma célula por linha. Os registros são reconhecidos por âncoras
 * (Compra/Venda; Dividendos/JCP/Rendimentos...) e pelas datas e valores ao redor.
 */

export type OperacaoLida = {
  nome: string;
  tipo: TipoInvestimento;
  instituicao?: string;
  percentualCdi?: number;
  operacao: 'compra' | 'venda';
  data: string;
  quantidade?: number;
  valorCentavos: number;
};

export type { ProventoLido };

const DATA = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const DINHEIRO = /^-?R\$\s*-?[\d.]+(,\d+)?$/;
const NUMERO = /^[\d.]+(,\d+)?$/;
const TICKER = /^[A-Z]{4}\d{1,2}[A-Z]?$|^[A-Z]{2,6}$/;
const ORIGENS = /^(manual|importado|b3|automático|automatico|cei|nota de corretagem)$/i;
const ANCORA_PROVENTO = /^(dividendos?|jcp|jscp|juros sobre (o )?capital( próprio)?|rendimentos?|amortiza[çc](ão|ões)|juros)$/i;

const iso = (l: string) => l.replace(DATA, '$3-$2-$1');
/** "R$ 1.234,56" | "R$ 299,399997" -> reais (número). */
const reais = (l: string) => Number(l.replace(/R\$|\s/g, '').replace(/\./g, '').replace(',', '.'));
const numero = (l: string) => Number(l.replace(/\./g, '').replace(',', '.'));

/** Nome curto e estável do ativo. "CDB - Banco Exemplo - Pós-Fixado - 100% CDI" -> "CDB Banco Exemplo 100% CDI". */
export function nomeAtivo(bruto: string): string {
  const t = bruto.trim();
  if (!t.includes(' - ')) return t;
  return t.replace(/ - /g, ' ').replace(/\b(Pós-Fixado|Pré-Fixado|Prefixado|Pós-fixado) /, '').replace(/\s+/g, ' ');
}

const RENDA_FIXA = /\b(rdb|cdb|lci|lca|lc|lig|cri|cra|deb[eê]ntures?|tesouro|poupan[çc]a|renda fixa)\b/i;

/** Tipo de investimento a partir da categoria exibida (e do código, como último recurso). */
export function inferirTipo(categoria: string, nome: string): TipoInvestimento {
  const c = categoria.trim();
  if (/^fiis?$|fundos? imobili/i.test(c)) return 'fiis';
  if (/^a[çc](õ|o)es$/i.test(c)) return 'acoes';
  if (/etf/i.test(c)) return 'etfs';
  if (/cripto/i.test(c)) return 'cripto';
  if (RENDA_FIXA.test(c) || RENDA_FIXA.test(nome)) return 'renda_fixa';
  if (/^[A-Z]{4}11$/.test(nome)) return 'fiis';
  if (/^[A-Z]{4}\d$/.test(nome)) return 'acoes';
  return 'outros';
}

function tipoProvento(ancora: string): TipoProvento {
  if (/jcp|jscp|juros sobre/i.test(ancora)) return 'jcp';
  if (/dividend/i.test(ancora)) return 'dividendo';
  if (/rendimento/i.test(ancora)) return 'rendimento';
  if (/amortiza/i.test(ancora)) return 'amortizacao';
  return 'outros';
}

function lerOperacoes(linhas: string[]): OperacaoLida[] {
  const saida: OperacaoLida[] = [];
  let inicio = 0;
  for (let k = 0; k < linhas.length; k++) {
    if (!/^(compra|venda)$/i.test(linhas[k])) continue;
    const ancora = linhas[k];
    let fim = k + 1;
    while (fim < linhas.length && !DATA.test(linhas[fim])) fim++;
    if (fim >= linhas.length) break;
    const pre = linhas.slice(inicio, k);
    const pos = linhas.slice(k + 1, fim);
    inicio = fim + 1 + (ORIGENS.test(linhas[fim + 1] ?? '') ? 1 : 0);
    k = inicio - 1;

    const categoria = pre.at(-1) ?? '';
    const bruto = pre.at(-2) ?? categoria;
    const nome = nomeAtivo(bruto);
    const valores = pos.filter((l) => DINHEIRO.test(l)).map(reais);
    if (!valores.length) continue;
    const total = valores.at(-1)!;
    const preco = valores.length > 1 ? valores[0] : undefined;
    const qtdTexto = pos.slice(0, pos.findIndex((l) => DINHEIRO.test(l))).find((l) => NUMERO.test(l));
    let quantidade = qtdTexto ? numero(qtdTexto) : undefined;
    if (!quantidade && preco) quantidade = Number((total / preco).toFixed(8));
    const tipo = inferirTipo(categoria, nome);
    const cdi = bruto.match(/(\d+(?:[.,]\d+)?)\s*%\s*(do\s+)?CDI/i);
    const partes = bruto.split(' - ');
    saida.push({
      nome,
      tipo,
      ...(tipo === 'renda_fixa' && partes.length > 1 ? { instituicao: partes[1].trim() } : {}),
      ...(cdi ? { percentualCdi: numero(cdi[1]) } : {}),
      operacao: /^venda$/i.test(ancora) ? 'venda' : 'compra',
      data: iso(linhas[fim]),
      ...(tipo !== 'renda_fixa' && quantidade ? { quantidade } : {}),
      valorCentavos: Math.round(total * 100),
    });
  }
  return saida;
}

function lerProventos(linhas: string[]): ProventoLido[] {
  const ancoras = linhas.map((l, i) => (ANCORA_PROVENTO.test(l) ? i : -1)).filter((i) => i >= 0);
  /** Índice do código do ativo de cada âncora (procura para trás). */
  const tickerDe = (k: number, limite: number) => {
    for (let j = k - 1; j >= limite; j--) if (TICKER.test(linhas[j]) && !ANCORA_PROVENTO.test(linhas[j])) return j;
    return -1;
  };
  const saida: ProventoLido[] = [];
  let limite = 0;
  ancoras.forEach((k, n) => {
    const t = tickerDe(k, limite);
    const proxima = ancoras[n + 1];
    let fim = proxima === undefined ? linhas.length : tickerDe(proxima, k + 1);
    if (fim < 0) fim = proxima;
    // O registro também termina numa linha de operação (Compra/Venda) ou, no último, no próximo código.
    for (let j = k + 1; j < fim; j++) {
      if (/^(compra|venda)$/i.test(linhas[j]) || (proxima === undefined && TICKER.test(linhas[j]))) { fim = j; break; }
    }
    const pos = linhas.slice(k + 1, fim);
    limite = k + 1;
    if (t < 0) return;
    const datas = pos.filter((l) => DATA.test(l)).map(iso);
    const valores = pos.filter((l) => DINHEIRO.test(l)).map(reais);
    if (!datas.length || !valores.length) return;
    const qtd = pos.find((l) => NUMERO.test(l) && !l.includes(','));
    const entre = linhas.slice(t + 1, k);
    saida.push({
      nome: linhas[t],
      ...(entre.length ? { tipo: inferirTipo(entre.at(-1)!, linhas[t]) } : {}),
      tipoProvento: tipoProvento(linhas[k]),
      data: datas.length > 1 ? datas.reduce((a, b) => (a > b ? a : b)) : datas[0],
      ...(datas.length > 1 ? { dataCom: datas.reduce((a, b) => (a < b ? a : b)) } : {}),
      ...(qtd ? { quantidade: numero(qtd) } : {}),
      valorCentavos: Math.round(valores.at(-1)! * 100),
    });
  });
  return saida;
}

export function lerTextoInvestidor10(texto: string): { operacoes: OperacaoLida[]; proventos: ProventoLido[] } {
  const linhas = texto.split(/\r?\n/).map((l) => l.replace(/\t/g, ' ').trim()).filter(Boolean);
  return { operacoes: lerOperacoes(linhas), proventos: lerProventos(linhas) };
}

/**
 * Separa o que é novo do que já existe. Compara como multiconjunto: duas vendas iguais
 * no mesmo dia são legítimas, então só entra o excedente.
 */
export function separarNovos(c: Carteira, lidos: { operacoes: OperacaoLida[]; proventos: ProventoLido[] }) {
  const idPorNome = new Map(c.investimentos.map((i) => [i.nome.trim().toUpperCase(), i.id]));
  const conta = new Map<string, number>();
  const somar = (k: string) => conta.set(k, (conta.get(k) ?? 0) + 1);
  for (const o of c.operacoes) somar(`op|${o.investimentoId}|${o.data}|${o.tipo}|${o.valorCentavos}`);
  for (const p of c.proventos) somar(`pv|${p.investimentoId}|${p.data}|${p.valorCentavos}`);
  const novo = (k: string) => {
    const n = conta.get(k) ?? 0;
    if (n > 0) { conta.set(k, n - 1); return false; }
    return true;
  };
  const id = (nome: string) => idPorNome.get(nome.trim().toUpperCase()) ?? `novo:${nome.trim().toUpperCase()}`;
  return {
    operacoes: lidos.operacoes.map((o) => ({ ...o, novo: novo(`op|${id(o.nome)}|${o.data}|${o.operacao}|${o.valorCentavos}`) })),
    proventos: lidos.proventos.map((p) => ({ ...p, novo: novo(`pv|${id(p.nome)}|${p.data}|${p.valorCentavos}`) })),
    ativosNovos: [...new Set([...lidos.operacoes, ...lidos.proventos].map((x) => x.nome.trim().toUpperCase()).filter((n) => !idPorNome.has(n)))],
  };
}
