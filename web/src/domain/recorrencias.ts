import type { Carteira, Lancamento, Recorrencia } from './schema';
import { proximoMes } from './saldo';

/** Quantos meses à frente (contando o atual) as contas fixas geram lançamentos. */
export const HORIZONTE_MESES = 12;

/** Data do `dia` no mês; se o mês for mais curto (ex.: 30 em fevereiro), usa o último dia. */
export function dataNoMes(mes: string, dia: number): string {
  const [a, m] = mes.split('-').map(Number);
  const ultimo = new Date(a, m, 0).getDate();
  return `${mes}-${String(Math.min(dia, ultimo)).padStart(2, '0')}`;
}

export function somarMeses(mes: string, n: number): string {
  let r = mes;
  for (let i = 0; i < n; i++) r = proximoMes(r);
  return r;
}

/** Último mês que as contas fixas cobrem a partir de `mesAtual`. */
export const fimDoHorizonte = (mesAtual: string) => somarMeses(mesAtual, HORIZONTE_MESES - 1);

/** Meses em que a recorrência deve ter lançamento: do atual (ou do início) até o fim ou o horizonte. */
export function mesesDaRecorrencia(r: Recorrencia, mesAtual: string): string[] {
  const de = r.inicio > mesAtual ? r.inicio : mesAtual;
  const horizonte = fimDoHorizonte(mesAtual);
  const ate = r.fim && r.fim < horizonte ? r.fim : horizonte;
  const meses: string[] = [];
  for (let m = de; m <= ate; m = proximoMes(m)) meses.push(m);
  return meses;
}

/** Quantas parcelas restam de `mesAtual` (inclusive) até o fim; null se não tem fim. */
export function parcelasRestantes(r: Recorrencia, mesAtual: string): number | null {
  if (!r.fim) return null;
  let n = 0;
  for (let m = r.inicio > mesAtual ? r.inicio : mesAtual; m <= r.fim; m = proximoMes(m)) n++;
  return n;
}

export const normalizar = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();

/**
 * Entre lançamentos avulsos de mesma fonte no mês (ex.: dois pagamentos "Salário Empresa"),
 * escolhe o de mesmo valor e, depois, o de dia mais próximo do vencimento.
 */
function melhorAvulso(cands: Lancamento[], r: Recorrencia): Lancamento | undefined {
  return [...cands].sort((a, b) => notaAvulso(a, r) - notaAvulso(b, r))[0];
}

/** Quanto menor, mais o lançamento avulso parece ser da conta: mesmo valor pesa mais que o dia. */
export const notaAvulso = (l: Lancamento, r: Recorrencia) =>
  (l.valorCentavos === r.valorCentavos ? 0 : 100) + Math.abs(Number(l.data.slice(8)) - r.dia);

export type Resultado = { criados: number; atualizados: number; removidos: number };

/**
 * Faz a carteira refletir a conta fixa de `mesAtual` em diante (altera `c`).
 * - Mês sem lançamento ligado: adota um lançamento avulso do mês com a mesma fonte
 *   (evita duplicar o que veio do Notion ou foi lançado à mão); se não houver, cria um previsto.
 * - Lançamento ligado e previsto: recebe data, fonte, categoria e valor da conta.
 *   Com `atualizar = false` (só gerar meses novos), os já ligados ficam como estão.
 * - Realizado nunca é alterado: só é ligado, para não ser gerado de novo.
 * - Previsto ligado em mês fora do período (ex.: parcelas encurtadas) é removido.
 */
export function aplicarRecorrencia(c: Carteira, r: Recorrencia, mesAtual: string, novoId: () => string, atualizar = true): Resultado {
  const res: Resultado = { criados: 0, atualizados: 0, removidos: 0 };
  const fonte = normalizar(r.fonte);

  const padronizar = (l: Lancamento) => {
    if (l.status !== 'previsto') return;
    l.data = dataNoMes(l.data.slice(0, 7), r.dia);
    l.fonte = r.fonte;
    l.categoria = r.categoria;
    l.valorCentavos = r.valorCentavos;
    if (!l.descricao) l.descricao = r.descricao;
    res.atualizados++;
  };

  for (const mes of mesesDaRecorrencia(r, mesAtual)) {
    const doMes = c.lancamentos.filter((l) => l.data.startsWith(mes));
    const ligado = doMes.find((l) => l.recorrenciaId === r.id);
    if (ligado) {
      if (atualizar) padronizar(ligado);
      continue;
    }
    const avulso = melhorAvulso(doMes.filter((l) => !l.recorrenciaId && !l.investimentoId && normalizar(l.fonte) === fonte), r);
    if (avulso) {
      avulso.recorrenciaId = r.id;
      padronizar(avulso);
      continue;
    }
    c.lancamentos.push({
      id: novoId(), data: dataNoMes(mes, r.dia), fonte: r.fonte, descricao: r.descricao,
      valorCentavos: r.valorCentavos, categoria: r.categoria, status: 'previsto', recorrenciaId: r.id,
    });
    res.criados++;
  }

  const fora = (mes: string) => mes < r.inicio || (r.fim !== undefined && mes > r.fim);
  const antes = c.lancamentos.length;
  c.lancamentos = c.lancamentos.filter((l) => {
    const mes = l.data.slice(0, 7);
    return !(l.recorrenciaId === r.id && l.status === 'previsto' && mes >= mesAtual && fora(mes));
  });
  res.removidos = antes - c.lancamentos.length;
  return res;
}

/** Gera os meses que faltam (horizonte que avançou) sem mexer no que já está ligado. */
export function gerarRecorrencias(c: Carteira, mesAtual: string, novoId: () => string): Resultado {
  const total: Resultado = { criados: 0, atualizados: 0, removidos: 0 };
  for (const r of c.recorrencias) {
    const x = aplicarRecorrencia(c, r, mesAtual, novoId, false);
    total.criados += x.criados;
    total.atualizados += x.atualizados;
    total.removidos += x.removidos;
  }
  return total;
}

/**
 * Exclui a conta fixa: apaga os lançamentos previstos dela de `mesAtual` em diante
 * (salvo com `manterLancamentos`) e desliga os demais, que ficam como lançamentos avulsos.
 */
export function removerRecorrencia(c: Carteira, id: string, mesAtual: string, manterLancamentos = false): number {
  const antes = c.lancamentos.length;
  c.lancamentos = c.lancamentos
    .filter((l) => manterLancamentos || !(l.recorrenciaId === id && l.status === 'previsto' && l.data.slice(0, 7) >= mesAtual))
    .map((l) => {
      if (l.recorrenciaId !== id) return l;
      const { recorrenciaId: _, ...resto } = l;
      return resto;
    });
  c.recorrencias = c.recorrencias.filter((r) => r.id !== id);
  return antes - c.lancamentos.length;
}
