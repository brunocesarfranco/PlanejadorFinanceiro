import { fimDoHorizonte, normalizar, notaAvulso, somarMeses } from './recorrencias';
import { calcularMeses, ehInvestimento, proximoMes, type Mes } from './saldo';
import type { Carteira, Lancamento } from './schema';

/**
 * Até onde o Planejamento enxerga o futuro (Mês a mês e Previsões usam o mesmo limite,
 * para os números serem idênticos nas duas telas).
 */
export const MESES_PREVISAO = 60;
export const limitePrevisao = (mesAtual: string) => somarMeses(mesAtual, MESES_PREVISAO - 1);

const PREFIXO = 'proj:';
/** Lançamento projetado: conta fixa num mês além do que já foi gerado. Não existe na API. */
export const ehProjetado = (l: Lancamento) => l.id.startsWith(PREFIXO);

export { ehInvestimento };


/**
 * Contas fixas nos meses depois do horizonte já gerado (12 meses), até `ate`.
 * Mês que já tem lançamento da conta (ligado ou de mesma fonte) não recebe projeção.
 */
export function lancamentosProjetados(c: Carteira, mesAtual: string, ate: string): Lancamento[] {
  const depoisDoGerado = proximoMes(fimDoHorizonte(mesAtual));
  const out: Lancamento[] = [];
  for (let mes = depoisDoGerado; mes <= ate; mes = proximoMes(mes)) {
    const doMes = c.lancamentos.filter((l) => l.data.startsWith(mes));
    const pendentes = c.recorrencias.filter((r) => r.inicio <= mes && (!r.fim || mes <= r.fim) && !doMes.some((l) => l.recorrenciaId === r.id));
    // Cada avulso de mesma fonte cobre uma conta só, a mais compatível (ex.: dois "Salário Empresa").
    const pares = pendentes.flatMap((r) =>
      doMes.filter((l) => !l.recorrenciaId && normalizar(l.fonte) === normalizar(r.fonte)).map((l) => ({ r, l, nota: notaAvulso(l, r) })));
    const cobertas = new Set<string>();
    const usados = new Set<string>();
    for (const p of pares.sort((a, b) => a.nota - b.nota)) {
      if (cobertas.has(p.r.id) || usados.has(p.l.id)) continue;
      cobertas.add(p.r.id);
      usados.add(p.l.id);
    }
    for (const r of pendentes) {
      if (cobertas.has(r.id)) continue;
      const [a, m] = mes.split('-').map(Number);
      const dia = Math.min(r.dia, new Date(a, m, 0).getDate());
      out.push({
        id: `${PREFIXO}${r.id}:${mes}`, data: `${mes}-${String(dia).padStart(2, '0')}`, fonte: r.fonte, descricao: r.descricao,
        valorCentavos: r.valorCentavos, categoria: r.categoria, status: 'previsto', recorrenciaId: r.id,
      });
    }
  }
  return out.sort((a, b) => a.data.localeCompare(b.data));
}

/** Meses do Planejamento com as contas fixas projetadas: a base única de Mês a mês e Previsões. */
export function mesesComProjecao(c: Carteira, mesAtual: string): Mes[] {
  const ate = limitePrevisao(mesAtual);
  return calcularMeses({ ...c, lancamentos: [...c.lancamentos, ...lancamentosProjetados(c, mesAtual, ate)] }, ate);
}

export type MesPrevisto = Mes & {
  /** Lançamentos projetados de contas fixas no mês. */
  projetados: number;
  /** Depois do último lançamento cadastrado: só contas fixas entram. */
  soContasFixas: boolean;
  /** Valor da carteira no fim do mês: valor de hoje + aportes − resgates previstos até lá (sem rendimento). */
  carteira: number;
  /** Caixa + carteira. */
  patrimonio: number;
};

/**
 * Previsão de `mesAtual` até `ate`, a partir de `meses` (de `mesesComProjecao`, os mesmos do Mês a mês).
 * `carteiraHoje`: valor atual da carteira (mercado), que já inclui os aportes até `hoje`.
 */
export function prever(c: Carteira, meses: Mes[], mesAtual: string, ate: string, hoje: string, carteiraHoje: number): MesPrevisto[] {
  const ultimoReal = c.lancamentos.reduce((m, l) => (l.data.slice(0, 7) > m ? l.data.slice(0, 7) : m), '');
  let carteira = carteiraHoje;
  const out: MesPrevisto[] = [];
  for (const m of meses) {
    if (m.mes > ate) break;
    for (const { l } of m.linhas) if (ehInvestimento(l) && l.valorCentavos !== null && l.data > hoje) carteira -= l.valorCentavos;
    if (m.mes < mesAtual) continue;
    out.push({
      ...m,
      projetados: m.linhas.filter(({ l }) => ehProjetado(l)).length,
      soContasFixas: m.mes > ultimoReal,
      carteira,
      patrimonio: m.fechamento + carteira,
    });
  }
  return out;
}

export type Ano = {
  ano: string; entradas: number; saidas: number; aportes: number; abertura: number; fechamento: number;
  carteira: number; patrimonio: number; meses: MesPrevisto[];
};

/** Agrupa a previsão por ano (totais e posição no fim do último mês do ano). */
export function porAno(meses: MesPrevisto[]): Ano[] {
  const anos: Ano[] = [];
  for (const m of meses) {
    const ano = m.mes.slice(0, 4);
    let a = anos.at(-1);
    if (!a || a.ano !== ano) anos.push((a = { ano, entradas: 0, saidas: 0, aportes: 0, abertura: m.abertura, fechamento: 0, carteira: 0, patrimonio: 0, meses: [] }));
    a.entradas += m.entradas;
    a.saidas += m.saidas;
    a.aportes += m.aportes;
    a.fechamento = m.fechamento;
    a.carteira = m.carteira;
    a.patrimonio = m.patrimonio;
    a.meses.push(m);
  }
  return anos;
}
