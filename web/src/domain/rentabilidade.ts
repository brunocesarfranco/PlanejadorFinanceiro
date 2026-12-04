import { codigoDe, eventos, tiposCotados, type Evento, type Mercado } from './investimentos';
import type { Carteira, Historico, Investimento, TipoInvestimento } from './schema';

/**
 * Rentabilidade no tempo (TWR diário), como fazem as plataformas de carteira:
 * cada dia rende (valor do dia + proventos − aportes) ÷ valor do dia anterior, e os dias
 * são encadeados. Assim aportes e resgates não distorcem o retorno.
 *
 * Valor diário de cada ativo:
 * - cotados com quantidade: quantidade × último fechamento conhecido (sem histórico, o preço da última compra);
 * - pós-fixados com % do CDI: saldo corrigido dia a dia pelo CDI;
 * - demais: custo (aplicado).
 * No dia de referência vale o valor atual da posição (cotação ao vivo), para fechar com o resumo.
 */

export type SerieAtivo = {
  inv: Investimento;
  /** Valor de mercado ao fim de cada dia (centavos). */
  valor: number[];
  /** Custo do que está em carteira ao fim de cada dia. */
  aplicado: number[];
  /** Aportes − resgates do dia (positivo = dinheiro entrando no ativo). */
  fluxo: number[];
  /** Proventos pagos no dia. */
  proventos: number[];
};

export type Rastro = { dias: string[]; ativos: SerieAtivo[] };

const somaDia = (d: string, n: number) => {
  const [a, m, dd] = d.split('-').map(Number);
  const x = new Date(a, m - 1, dd + n);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

export function diasEntre(inicio: string, fim: string): string[] {
  const saida: string[] = [];
  for (let d = inicio; d <= fim; d = somaDia(d, 1)) saida.push(d);
  return saida;
}

/** Fechamento conhecido em cada dia (o último até aquele dia), em centavos. */
function precosPorDia(dias: string[], serie: [string, number][] | undefined): (number | null)[] {
  const saida: (number | null)[] = [];
  let k = 0, ultimo: number | null = null;
  for (const d of dias) {
    while (serie && k < serie.length && serie[k][0] <= d) ultimo = serie[k++][1] * 100;
    saida.push(ultimo);
  }
  return saida;
}

function simularAtivo(c: Carteira, inv: Investimento, dias: string[], h: Historico | undefined, m: Mercado, atualRef?: number): SerieAtivo {
  const evs: Evento[] = eventos(c, inv.id);
  if (inv.saldoBaseCentavos > 0) evs.unshift({ data: inv.dataBase, compra: true, valor: inv.saldoBaseCentavos, taxas: 0 });
  evs.sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
  const cotado = tiposCotados.includes(inv.tipo);
  const precos = cotado ? precosPorDia(dias, h?.precos[codigoDe(inv)]) : [];
  const cdi = inv.percentualCdi && m.cdi?.length ? new Map(m.cdi.map((x) => [x.data, x.taxa])) : null;
  const pct = (inv.percentualCdi ?? 0) / 100;

  const n = dias.length;
  const serie: SerieAtivo = { inv, valor: new Array(n).fill(0), aplicado: new Array(n).fill(0), fluxo: new Array(n).fill(0), proventos: new Array(n).fill(0) };
  const pvs = new Map<string, number>();
  for (const p of c.proventos) if (p.investimentoId === inv.id) pvs.set(p.data, (pvs.get(p.data) ?? 0) + p.valorCentavos);

  let custo = 0, qtd = 0, porQtd = false, saldoCdi = 0, ultimoPreco: number | null = null, k = 0;
  for (let i = 0; i < n; i++) {
    const d = dias[i];
    // CDI do dia anterior rende sobre o saldo que estava aplicado nele.
    if (cdi && i > 0 && saldoCdi > 0) {
      const t = cdi.get(dias[i - 1]);
      if (t !== undefined) saldoCdi *= 1 + (t / 100) * pct;
    }
    for (; k < evs.length && evs[k].data <= d; k++) {
      const e = evs[k];
      if (e.data < dias[0]) continue;
      if (e.compra) {
        custo += e.valor + e.taxas;
        serie.fluxo[i] += e.valor + e.taxas;
        saldoCdi += e.valor;
        if (e.quantidade) { qtd += e.quantidade; porQtd = true; ultimoPreco = e.valor / e.quantidade; }
      } else {
        serie.fluxo[i] -= e.valor;
        saldoCdi = Math.max(saldoCdi - e.valor, 0);
        if (e.quantidade && qtd > 1e-9) {
          custo -= Math.round(custo * Math.min(e.quantidade / qtd, 1));
          qtd = Math.max(qtd - e.quantidade, 0);
          ultimoPreco = e.valor / e.quantidade;
        } else custo = Math.max(custo - e.valor, 0);
      }
    }
    if (qtd < 1e-9) qtd = 0;
    let v: number;
    if (porQtd) v = qtd * (precos[i] ?? ultimoPreco ?? 0);
    else if (cdi) v = saldoCdi;
    else v = custo;
    serie.valor[i] = Math.round(v);
    serie.aplicado[i] = custo;
    serie.proventos[i] = pvs.get(d) ?? 0;
  }
  if (atualRef !== undefined && n) serie.valor[n - 1] = atualRef;
  return serie;
}

/**
 * Simula a carteira dia a dia, da primeira movimentação até `ref`.
 * `atuais` (id -> valor atual) fixa o último dia no valor do resumo.
 */
export function simularCarteira(c: Carteira, ref: string, h: Historico | undefined, m: Mercado, atuais?: Map<string, number>): Rastro {
  const datas = [
    ...c.operacoes.map((o) => o.data),
    ...c.investimentos.filter((i) => i.saldoBaseCentavos > 0).map((i) => i.dataBase),
    ...c.lancamentos.filter((l) => l.investimentoId && l.valorCentavos).map((l) => l.data),
  ].filter((d) => d <= ref).sort();
  if (!datas.length) return { dias: [], ativos: [] };
  const dias = diasEntre(datas[0], ref);
  return { dias, ativos: c.investimentos.map((inv) => simularAtivo(c, inv, dias, h, m, atuais?.get(inv.id))) };
}

/**
 * Índice acumulado (1 = início) para um conjunto de ativos. `comProventos` soma os proventos
 * ao retorno do dia em que são pagos.
 */
export function indiceTwr(r: Rastro, filtro: (s: SerieAtivo) => boolean = () => true, comProventos = false): number[] {
  const sel = r.ativos.filter(filtro);
  const idx: number[] = [];
  let acc = 1, anterior = 0;
  for (let i = 0; i < r.dias.length; i++) {
    let v = 0, f = 0, p = 0;
    for (const s of sel) { v += s.valor[i]; f += s.fluxo[i]; p += s.proventos[i]; }
    // Aportes entram no início do dia (rendem a variação do próprio dia, inclusive a diferença
    // entre o preço pago e o fechamento); resgates saem no fim. Sem base, o dia não tem retorno.
    const entrada = Math.max(f, 0), saida = Math.max(-f, 0);
    const base = anterior + entrada;
    if (base > 100) acc *= (v + (comProventos ? p : 0) + saida) / base;
    idx.push(acc);
    anterior = v;
  }
  return idx;
}

/** Retorno entre duas datas a partir do índice (datas fora da série usam as pontas). */
export function retornoEntre(r: Rastro, idx: number[], desde: string | null, ate: string): number {
  const pos = (d: string) => {
    let j = -1;
    for (let i = 0; i < r.dias.length && r.dias[i] <= d; i++) j = i;
    return j;
  };
  const b = pos(ate);
  if (b < 0) return 0;
  const a = desde ? pos(desde) : -1;
  return idx[b] / (a < 0 ? 1 : idx[a]) - 1;
}

export type LinhaAno = { ano: string; meses: (number | null)[]; ano_total: number; acumulado: number };

/** Retorno de cada mês (índice no fim do mês ÷ fim do mês anterior) agrupado por ano, mais recente primeiro. */
export function tabelaMensal(r: Rastro, idx: number[]): LinhaAno[] {
  const fimMes = new Map<string, number>();
  r.dias.forEach((d, i) => fimMes.set(d.slice(0, 7), idx[i]));
  const anos = new Map<string, LinhaAno>();
  let anterior = 1;
  for (const [mes, v] of fimMes) {
    const ano = mes.slice(0, 4);
    if (!anos.has(ano)) anos.set(ano, { ano, meses: new Array(12).fill(null), ano_total: 0, acumulado: 0 });
    const l = anos.get(ano)!;
    l.meses[Number(mes.slice(5)) - 1] = v / anterior - 1;
    l.acumulado = v - 1;
    anterior = v;
  }
  for (const l of anos.values()) l.ano_total = l.meses.reduce<number>((f, x) => f * (1 + (x ?? 0)), 1) - 1;
  return [...anos.values()].reverse();
}

/** Índices de referência, cada um com valor acumulado (1 = início) em cada dia do rastro. */
export function indicesReferencia(r: Rastro, h: Historico | undefined, cdi: Mercado['cdi']): Record<string, number[]> {
  const saida: Record<string, number[]> = {};
  if (!r.dias.length) return saida;
  if (cdi?.length) {
    const taxa = new Map(cdi.map((x) => [x.data, x.taxa]));
    let acc = 1;
    saida.CDI = r.dias.map((_, i) => {
      if (i > 0) { const t = taxa.get(r.dias[i - 1]); if (t !== undefined) acc *= 1 + t / 100; }
      return acc;
    });
  }
  if (h?.ipca.length) {
    // IPCA mensal distribuído nos dias do mês (juros compostos), para a curva ficar contínua.
    const taxa = new Map(h.ipca.map((x) => [x.mes, x.taxa]));
    let acc = 1;
    saida.IPCA = r.dias.map((_, i) => {
      if (i > 0) {
        const mes = r.dias[i - 1].slice(0, 7);
        const t = taxa.get(mes);
        const [a, m] = mes.split('-').map(Number);
        if (t !== undefined) acc *= (1 + t / 100) ** (1 / new Date(a, m, 0).getDate());
      }
      return acc;
    });
  }
  for (const nome of ['IBOV', 'IVVB11', 'SMLL']) {
    const p = precosPorDia(r.dias, h?.precos[nome]);
    const base = p.find((x) => x !== null);
    if (base) saida[nome] = p.map((x) => (x ?? base) / base);
  }
  return saida;
}

export type PontoPatrimonio = {
  mes: string;
  /** Último dia considerado (fim do mês ou a referência). */
  data: string;
  aplicado: number;
  valor: number;
  porTipo: Record<TipoInvestimento, { aplicado: number; valor: number }>;
};

/** Patrimônio no fim de cada mês (e no dia de referência, no último mês). */
export function patrimonioMensal(r: Rastro): PontoPatrimonio[] {
  const fim = new Map<string, number>();
  r.dias.forEach((d, i) => fim.set(d.slice(0, 7), i));
  return [...fim].map(([mes, i]) => {
    const porTipo = Object.fromEntries(['renda_fixa', 'fiis', 'acoes', 'etfs', 'cripto', 'outros'].map((t) => [t, { aplicado: 0, valor: 0 }])) as PontoPatrimonio['porTipo'];
    let aplicado = 0, valor = 0;
    for (const s of r.ativos) {
      aplicado += s.aplicado[i];
      valor += s.valor[i];
      porTipo[s.inv.tipo].aplicado += s.aplicado[i];
      porTipo[s.inv.tipo].valor += s.valor[i];
    }
    return { mes, data: r.dias[i], aplicado, valor, porTipo };
  });
}

export type Retornos = { total: number; m12: number; m1: number };

export type Desempenho = {
  rastro: Rastro;
  /** Índice da carteira com proventos (como o Investidor10). */
  indice: number[];
  carteira: Retornos;
  porTipo: Partial<Record<TipoInvestimento, Retornos>>;
  porAtivo: Map<string, Retornos>;
  referencias: Record<string, number[]>;
  tabela: LinhaAno[];
  patrimonio: PontoPatrimonio[];
};

/** Data `n` meses antes de `d` (mesmo dia). */
export function mesesAntes(d: string, n: number): string {
  const [a, m, dd] = d.split('-').map(Number);
  const t = a * 12 + (m - 1) - n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

/** Tudo que as telas de rentabilidade e patrimônio precisam, calculado uma vez. */
export function calcularDesempenho(c: Carteira, ref: string, h: Historico | undefined, m: Mercado, atuais: Map<string, number>): Desempenho {
  const rastro = simularCarteira(c, ref, h, m, atuais);
  const retornos = (idx: number[]): Retornos => ({
    total: retornoEntre(rastro, idx, null, ref),
    m12: retornoEntre(rastro, idx, mesesAntes(ref, 12), ref),
    m1: retornoEntre(rastro, idx, mesesAntes(ref, 1), ref),
  });
  const indice = indiceTwr(rastro, undefined, true);
  const porTipo: Desempenho['porTipo'] = {};
  for (const t of new Set(c.investimentos.map((i) => i.tipo))) porTipo[t] = retornos(indiceTwr(rastro, (s) => s.inv.tipo === t, true));
  const porAtivo = new Map(rastro.ativos.map((s) => [s.inv.id, retornos(indiceTwr(rastro, (x) => x === s, true))]));
  return {
    rastro, indice, carteira: retornos(indice), porTipo, porAtivo,
    referencias: indicesReferencia(rastro, h, m.cdi),
    tabela: tabelaMensal(rastro, indice),
    patrimonio: patrimonioMensal(rastro),
  };
}
