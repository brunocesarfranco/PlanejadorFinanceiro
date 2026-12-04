import type { Carteira, Categoria, Lancamento } from './schema';

export type Linha = { l: Lancamento; saldo: number };

export type Mes = {
  mes: string; // AAAA-MM
  abertura: number;
  entradas: number;
  saidas: number; // negativo
  fechamento: number;
  aDefinir: number; // qtd de lançamentos sem valor
  linhas: Linha[];
  investido: Record<string, number>; // saldo de cada investimento no fim do mês
};

export function proximoMes(mes: string): string {
  const [a, m] = mes.split('-').map(Number);
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`;
}

/** Ordena por data; empate mantém a ordem original do array. */
export function ordenar(ls: Lancamento[]): Lancamento[] {
  return ls
    .map((l, i) => ({ l, i }))
    .sort((a, b) => (a.l.data < b.l.data ? -1 : a.l.data > b.l.data ? 1 : a.i - b.i))
    .map((x) => x.l);
}

/** Todos os meses, do saldo inicial ao último lançamento, com saldo corrido. */
export function calcularMeses(c: Carteira): Mes[] {
  const ord = ordenar(c.lancamentos);
  const inv: Record<string, number> = Object.fromEntries(c.investimentos.map((i) => [i.id, i.saldoBaseCentavos]));
  const primeiro = c.saldoInicial.data.slice(0, 7);
  const ultimoLanc = ord.at(-1)?.data.slice(0, 7) ?? primeiro;
  const ultimo = ultimoLanc > primeiro ? ultimoLanc : primeiro;

  const meses: Mes[] = [];
  let saldo = c.saldoInicial.valorCentavos;
  let i = 0;
  // lançamentos anteriores ao saldo inicial entram no primeiro mês
  for (let mes = primeiro; mes <= ultimo; mes = proximoMes(mes)) {
    const m: Mes = { mes, abertura: saldo, entradas: 0, saidas: 0, fechamento: 0, aDefinir: 0, linhas: [], investido: {} };
    while (i < ord.length && (ord[i].data.slice(0, 7) <= mes)) {
      const l = ord[i++];
      const v = l.valorCentavos;
      if (v === null) m.aDefinir++;
      else {
        saldo += v;
        if (v > 0) m.entradas += v;
        else m.saidas += v;
        if (l.investimentoId && l.investimentoId in inv) inv[l.investimentoId] -= v;
      }
      m.linhas.push({ l, saldo });
    }
    m.fechamento = saldo;
    m.investido = { ...inv };
    meses.push(m);
  }
  return meses;
}

/** Saídas do mês agrupadas por categoria (valores positivos), maior primeiro. Ignora aportes em investimento. */
export function saidasPorCategoria(m: Mes): { categoria: Categoria; valor: number }[] {
  const soma = new Map<Categoria, number>();
  for (const { l } of m.linhas) {
    if (l.valorCentavos === null || l.valorCentavos >= 0 || l.investimentoId) continue;
    soma.set(l.categoria, (soma.get(l.categoria) ?? 0) - l.valorCentavos);
  }
  return [...soma].map(([categoria, valor]) => ({ categoria, valor })).sort((a, b) => b.valor - a.valor);
}

export type Dia = {
  data: string; // AAAA-MM-DD
  entradas: number;
  saidas: number; // negativo
  /** Saldo em caixa ao fim do dia (carrega o anterior em dias sem movimento). */
  saldo: number;
  linhas: Linha[];
};

/** Todos os dias do mês, em ordem, com totais do dia e saldo de fechamento do dia. */
export function diasDoMes(m: Mes): Dia[] {
  const [a, mm] = m.mes.split('-').map(Number);
  const total = new Date(a, mm, 0).getDate();
  const dias: Dia[] = [];
  let saldo = m.abertura;
  let i = 0;
  for (let d = 1; d <= total; d++) {
    const data = `${m.mes}-${String(d).padStart(2, '0')}`;
    const dia: Dia = { data, entradas: 0, saidas: 0, saldo, linhas: [] };
    // "<=" também põe no dia 1 lançamentos anteriores ao saldo inicial
    while (i < m.linhas.length && m.linhas[i].l.data <= data) {
      const linha = m.linhas[i++];
      const v = linha.l.valorCentavos;
      if (v !== null) {
        if (v > 0) dia.entradas += v;
        else dia.saidas += v;
      }
      dia.saldo = saldo = linha.saldo;
      dia.linhas.push(linha);
    }
    dias.push(dia);
  }
  return dias;
}

/**
 * Saldo em caixa ao fim do dia `data`: saldo inicial + lançamentos até essa data.
 * Com `apenasRealizados`, ignora os previstos (o que de fato já aconteceu).
 */
export function saldoEm(c: Carteira, data: string, apenasRealizados = false): number {
  let saldo = c.saldoInicial.valorCentavos;
  for (const l of c.lancamentos) {
    if (l.data > data || l.valorCentavos === null) continue;
    if (apenasRealizados && l.status !== 'realizado') continue;
    saldo += l.valorCentavos;
  }
  return saldo;
}
