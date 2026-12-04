import { proximoMes, type Mes } from './saldo';
import {
  tiposInvestimento,
  type Carteira, type Cotacao, type Investimento, type Metas, type Operacao, type Provento, type SerieCdi, type TipoInvestimento,
} from './schema';

/** Dados de mercado opcionais. Sem eles, o valor atual cai no valor manual ou no aplicado. */
export type Mercado = { cotacoes?: Record<string, Cotacao>; cdi?: SerieCdi };

/** De onde veio o valor atual da posição. */
export type FonteValor = 'cotacao' | 'cdi' | 'manual' | 'aplicado';

/** Código usado para buscar cotação: o nome do ativo (ex.: ITUB3, BTC). */
export const codigoDe = (inv: Investimento) => inv.nome.trim().toUpperCase();

/** Tipos cotados em bolsa/cripto (os demais não buscam cotação). */
export const tiposCotados: TipoInvestimento[] = ['acoes', 'fiis', 'etfs', 'cripto'];

export type Posicao = {
  inv: Investimento;
  /** Quantidade em carteira; null quando o ativo não é controlado por quantidade (ex.: renda fixa). */
  quantidade: number | null;
  /** Custo médio por unidade, em centavos (fracionário). Inclui taxas. */
  precoMedio: number | null;
  /** Cotação atual por unidade, em centavos (fracionário). */
  precoAtual: number | null;
  /** precoAtual / precoMedio − 1. */
  variacao: number | null;
  fonte: FonteValor;
  /** Custo do que ainda está em carteira (saldo base + compras/aportes − custo das vendas). */
  aplicado: number;
  /** Valor de mercado: informado + movimentações posteriores a ele. Sem valor informado, igual ao aplicado. */
  atual: number;
  /** Ganho de capital: atual − aplicado. */
  lucro: number;
  /** lucro / aplicado; null quando o valor atual é só o aplicado (sem mercado). */
  rentabilidade: number | null;
  /** Proventos recebidos até a referência (total e últimos 12 meses). */
  proventos: number;
  proventos12m: number;
  /** Ganho de capital + proventos. */
  lucroTotal: number;
  /** lucroTotal / aplicado. */
  rentabilidadeTotal: number | null;
  /** Operações do ativo, mais recentes primeiro. */
  operacoes: Operacao[];
  /** Tudo vendido: nada aplicado nem em quantidade. */
  encerrado: boolean;
};

export type Alocacao = { tipo: TipoInvestimento; valor: number; pct: number; qtd: number };

export type ResumoCarteira = {
  posicoes: Posicao[];
  aplicado: number;
  atual: number;
  lucro: number;
  rentabilidade: number | null;
  proventos: number;
  proventos12m: number;
  lucroTotal: number;
  rentabilidadeTotal: number | null;
  alocacao: Alocacao[];
  /** Aportes com data entre (ref, ref + 12 meses]. Positivo. */
  aportesPrevistos12m: number;
};

export type Evento = { data: string; compra: boolean; valor: number; taxas: number; quantidade?: number };

const EPS = 1e-9;

/** Operações + aportes do Planejamento (saída de caixa = compra; entrada = resgate), por data. */
export function eventos(c: Carteira, invId: string): Evento[] {
  const evs: Evento[] = c.operacoes
    .filter((o) => o.investimentoId === invId)
    .map((o) => ({ data: o.data, compra: o.tipo === 'compra', valor: o.valorCentavos, taxas: o.taxasCentavos ?? 0, quantidade: o.quantidade }));
  for (const l of c.lancamentos) {
    if (l.investimentoId !== invId || !l.valorCentavos) continue;
    evs.push({ data: l.data, compra: l.valorCentavos < 0, valor: Math.abs(l.valorCentavos), taxas: 0 });
  }
  return evs.sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
}

/** Posição do investimento ao fim do dia `ref`. */
function acumular(inv: Investimento, evs: Evento[], ref: string) {
  let custo = inv.saldoBaseCentavos;
  let quantidade = 0;
  let porQuantidade = false;
  let fluxoAposValor = 0;
  for (const e of evs) {
    if (e.data > ref) break;
    if (inv.dataValorAtual && e.data > inv.dataValorAtual) fluxoAposValor += e.compra ? e.valor : -e.valor;
    if (e.compra) {
      custo += e.valor + e.taxas;
      if (e.quantidade) {
        quantidade += e.quantidade;
        porQuantidade = true;
      }
    } else if (e.quantidade && quantidade > EPS) {
      // Preço médio: venda baixa o custo na proporção da quantidade vendida.
      const frac = Math.min(e.quantidade / quantidade, 1);
      custo -= Math.round(custo * frac);
      quantidade = Math.max(quantidade - e.quantidade, 0);
    } else {
      // Sem quantidade (renda fixa): resgate abate do aplicado; o que passar disso é rendimento.
      custo = Math.max(custo - e.valor, 0);
    }
  }
  if (quantidade < EPS) quantidade = 0;
  return { custo, quantidade: porQuantidade ? quantidade : null, fluxoAposValor };
}

/**
 * Saldo de um pós-fixado ao fim de `ref`: aplicações e resgates nas suas datas, e o saldo
 * rende `pct`% da taxa diária do CDI de cada dia útil anterior a `ref`.
 */
export function valorPosFixado(evs: Evento[], cdi: SerieCdi, pct: number, ref: string, base?: { valor: number; data: string }): number {
  const todos = [...evs.filter((e) => e.data <= ref)];
  if (base && base.valor > 0) todos.push({ data: base.data, compra: true, valor: base.valor, taxas: 0 });
  todos.sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
  let saldo = 0;
  let i = 0;
  const aplicar = (e: Evento) => (saldo = e.compra ? saldo + e.valor : Math.max(saldo - e.valor, 0));
  for (const d of cdi) {
    if (d.data >= ref) break;
    while (i < todos.length && todos[i].data <= d.data) aplicar(todos[i++]);
    if (todos[0] && d.data >= todos[0].data) saldo *= 1 + (d.taxa / 100) * (pct / 100);
  }
  while (i < todos.length) aplicar(todos[i++]);
  return Math.round(saldo);
}

function posicao(c: Carteira, inv: Investimento, ref: string, mercado: Mercado): Posicao {
  const evs = eventos(c, inv.id);
  const { custo, quantidade, fluxoAposValor } = acumular(inv, evs, ref);
  const cot = tiposCotados.includes(inv.tipo) ? mercado.cotacoes?.[codigoDe(inv)] : undefined;

  let fonte: FonteValor = 'aplicado';
  let atual = custo;
  let precoAtual: number | null = null;
  if (cot && quantidade !== null) {
    fonte = 'cotacao';
    precoAtual = cot.preco * 100;
    atual = Math.round(quantidade * precoAtual);
  } else if (inv.percentualCdi && mercado.cdi?.length && quantidade === null) {
    fonte = 'cdi';
    atual = valorPosFixado(evs, mercado.cdi, inv.percentualCdi, ref, { valor: inv.saldoBaseCentavos, data: inv.dataBase });
  } else if (inv.valorAtualCentavos !== undefined) {
    fonte = 'manual';
    atual = Math.max(inv.valorAtualCentavos + fluxoAposValor, 0);
  }
  const lucro = atual - custo;
  const precoMedio = quantidade ? custo / quantidade : null;
  const inicio12m = somaMeses(ref, -12);
  let proventos = 0, proventos12m = 0;
  for (const pv of c.proventos) {
    if (pv.investimentoId !== inv.id || pv.data > ref) continue;
    proventos += pv.valorCentavos;
    if (pv.data > inicio12m) proventos12m += pv.valorCentavos;
  }
  const temRetorno = fonte !== 'aplicado' || proventos > 0;
  return {
    inv,
    quantidade,
    precoMedio,
    precoAtual,
    variacao: precoAtual && precoMedio ? precoAtual / precoMedio - 1 : null,
    fonte,
    aplicado: custo,
    atual,
    lucro,
    rentabilidade: fonte !== 'aplicado' && custo > 0 ? lucro / custo : null,
    proventos,
    proventos12m,
    lucroTotal: lucro + proventos,
    rentabilidadeTotal: temRetorno && custo > 0 ? (lucro + proventos) / custo : null,
    operacoes: c.operacoes.filter((o) => o.investimentoId === inv.id).sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0)),
    encerrado: custo === 0 && !quantidade && atual === 0,
  };
}

function somaMeses(data: string, n: number): string {
  const [a, m, d] = data.split('-').map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function resumirCarteira(c: Carteira, ref: string, mercado: Mercado = {}): ResumoCarteira {
  const limite12m = somaMeses(ref, 12);
  const posicoes = c.investimentos.map((inv) => posicao(c, inv, ref, mercado));

  let aportesPrevistos12m = 0;
  for (const l of c.lancamentos)
    if (l.investimentoId && l.valorCentavos && l.data > ref && l.data <= limite12m) aportesPrevistos12m -= l.valorCentavos;

  const aplicado = posicoes.reduce((s, p) => s + p.aplicado, 0);
  const atual = posicoes.reduce((s, p) => s + p.atual, 0);
  const lucro = atual - aplicado;
  const algumMercado = posicoes.some((p) => p.rentabilidade !== null);
  const proventos = posicoes.reduce((s, p) => s + p.proventos, 0);
  const proventos12m = posicoes.reduce((s, p) => s + p.proventos12m, 0);

  const alocacao = tiposInvestimento
    .map((tipo) => {
      const ps = posicoes.filter((p) => p.inv.tipo === tipo && !p.encerrado);
      const valor = ps.reduce((s, p) => s + p.atual, 0);
      return { tipo, valor, qtd: ps.length, pct: atual > 0 ? valor / atual : 0 };
    })
    .filter((a) => a.qtd > 0);

  return {
    posicoes,
    aplicado,
    atual,
    lucro,
    rentabilidade: algumMercado && aplicado > 0 ? lucro / aplicado : null,
    proventos,
    proventos12m,
    lucroTotal: lucro + proventos,
    rentabilidadeTotal: (algumMercado || proventos > 0) && aplicado > 0 ? (lucro + proventos) / aplicado : null,
    alocacao,
    aportesPrevistos12m,
  };
}

const fimDoMes = (mes: string) => {
  const [a, m] = mes.split('-').map(Number);
  return `${mes}-${String(new Date(a, m, 0).getDate()).padStart(2, '0')}`;
};

/**
 * Valor aplicado no fim de cada mês, somado por tipo. Vai da primeira operação
 * (ou do primeiro mês do Planejamento) até o último mês do Planejamento.
 */
export function evolucaoPorTipo(c: Carteira, meses: Mes[]): { mes: string; porTipo: Record<TipoInvestimento, number> }[] {
  const primeiraOp = c.operacoes.reduce<string | null>((m, o) => (!m || o.data < m ? o.data : m), null)?.slice(0, 7);
  const inicio = [primeiraOp, meses[0]?.mes].filter((x): x is string => !!x).sort()[0];
  const fim = meses.at(-1)?.mes ?? inicio;
  if (!inicio || !fim) return [];
  const evs = new Map(c.investimentos.map((inv) => [inv.id, eventos(c, inv.id)]));
  const saida = [];
  for (let mes = inicio; mes <= fim; mes = proximoMes(mes)) {
    const porTipo = Object.fromEntries(tiposInvestimento.map((t) => [t, 0])) as Record<TipoInvestimento, number>;
    for (const inv of c.investimentos) porTipo[inv.tipo] += acumular(inv, evs.get(inv.id)!, fimDoMes(mes)).custo;
    saida.push({ mes, porTipo });
  }
  return saida;
}

/** Proventos recebidos por mês (data de pagamento), somados pelo tipo do ativo. */
export function proventosPorMes(c: Carteira, inicio: string, fim: string): { mes: string; porTipo: Record<TipoInvestimento, number>; total: number }[] {
  const tipoDe = new Map(c.investimentos.map((i) => [i.id, i.tipo]));
  const saida = [];
  for (let mes = inicio; mes <= fim; mes = proximoMes(mes)) {
    const porTipo = Object.fromEntries(tiposInvestimento.map((t) => [t, 0])) as Record<TipoInvestimento, number>;
    let total = 0;
    for (const p of c.proventos) {
      if (p.data.slice(0, 7) !== mes) continue;
      porTipo[tipoDe.get(p.investimentoId) ?? 'outros'] += p.valorCentavos;
      total += p.valorCentavos;
    }
    saida.push({ mes, porTipo, total });
  }
  return saida;
}

/** Proventos ordenados do mais recente para o mais antigo. */
export const proventosRecentes = (ps: Provento[]) => [...ps].sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));

export type LinhaMeta = {
  tipo: TipoInvestimento;
  valor: number;
  /** Fração atual da carteira. */
  atual: number;
  /** Fração-meta (null = sem meta). */
  meta: number | null;
  /** Quanto falta aportar na classe para chegar à meta, mantendo o total atual (0 se já passou). */
  falta: number;
  /** valor − meta × total: positivo = acima da meta. */
  desvio: number;
};

/** Alocação atual × metas por classe. Classes com meta e sem ativos também aparecem. */
export function compararMetas(r: ResumoCarteira, metas: Metas): LinhaMeta[] {
  return tiposInvestimento
    .filter((t) => r.alocacao.some((a) => a.tipo === t) || (metas[t] ?? 0) > 0)
    .map((tipo) => {
      const valor = r.alocacao.find((a) => a.tipo === tipo)?.valor ?? 0;
      const meta = metas[tipo] === undefined ? null : metas[tipo]! / 100;
      const alvo = meta === null ? valor : meta * r.atual;
      return { tipo, valor, atual: r.atual ? valor / r.atual : 0, meta, falta: Math.max(Math.round(alvo - valor), 0), desvio: Math.round(valor - alvo) };
    });
}

/** CDI acumulado entre (desde, ate): produto de (1 + taxa diária) − 1. */
export function cdiAcumulado(cdi: SerieCdi, desde: string, ate: string): number {
  let f = 1;
  for (const d of cdi) if (d.data >= desde && d.data < ate) f *= 1 + d.taxa / 100;
  return f - 1;
}

/**
 * Divide um aporte entre as classes abaixo da meta, considerando o total após o aporte.
 * Se o aporte não cobre todas as faltas, reparte na proporção de cada falta.
 * Se sobra (todas na meta), a sobra vai proporcional às metas.
 */
export function distribuirAporte(linhas: LinhaMeta[], total: number, aporte: number): Partial<Record<TipoInvestimento, number>> {
  const comMeta = linhas.filter((l) => l.meta !== null && l.meta > 0);
  if (aporte <= 0 || !comMeta.length) return {};
  const novoTotal = total + aporte;
  const faltas = comMeta.map((l) => ({ tipo: l.tipo, falta: Math.max(l.meta! * novoTotal - l.valor, 0), meta: l.meta! }));
  const somaFaltas = faltas.reduce((s, f) => s + f.falta, 0);
  const somaMetas = faltas.reduce((s, f) => s + f.meta, 0);
  const saida: Partial<Record<TipoInvestimento, number>> = {};
  let distribuido = 0;
  faltas.forEach((f, i) => {
    const parte = somaFaltas >= aporte || somaFaltas === 0
      ? (somaFaltas ? (aporte * f.falta) / somaFaltas : (aporte * f.meta) / somaMetas)
      : f.falta + ((aporte - somaFaltas) * f.meta) / somaMetas;
    // o último leva o arredondamento, para a soma fechar no aporte
    const v = i === faltas.length - 1 ? aporte - distribuido : Math.round(parte);
    distribuido += v;
    if (v > 0) saida[f.tipo] = v;
  });
  return saida;
}
