/** Ordenação de tabela pelo cabeçalho. A escolha é gravada como texto "coluna:direcao" (ver `usePreferencia`). */
export type Direcao = 'asc' | 'desc';
export type Ordem<C extends string = string> = { coluna: C; direcao: Direcao };
/** Valor de uma célula para ordenar. Vazio (`null`, `undefined` ou `NaN`) vai para o fim nas duas direções. */
export type ValorOrdem = number | string | null | undefined;

export const textoOrdem = (o: Ordem) => `${o.coluna}:${o.direcao}`;

/** Lê "coluna:direcao". O que não estiver em `colunas` cai no padrão (preferência antiga ou editada à mão). */
export function lerOrdem<C extends string>(texto: string, colunas: readonly C[], padrao: Ordem<C>): Ordem<C> {
  const [coluna, direcao] = texto.split(':');
  const conhecida = colunas.find((c) => c === coluna);
  return conhecida && (direcao === 'asc' || direcao === 'desc') ? { coluna: conhecida, direcao } : padrao;
}

/** Clique no cabeçalho: na coluna já ativa inverte a direção; em outra, começa pela direção natural dela. */
export function proximaOrdem<C extends string>(atual: Ordem<C>, coluna: C, inicial: Direcao): Ordem<C> {
  return atual.coluna === coluna ? { coluna, direcao: atual.direcao === 'asc' ? 'desc' : 'asc' } : { coluna, direcao: inicial };
}

const texto = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });
const vazio = (v: ValorOrdem): v is null | undefined => v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v));

/** Compara dois valores na direção pedida. Texto ignora acento e caixa e lê número como número ("CDB 2" antes de "CDB 10"). */
export function compararValores(a: ValorOrdem, b: ValorOrdem, direcao: Direcao): number {
  if (vazio(a) || vazio(b)) return vazio(a) === vazio(b) ? 0 : vazio(a) ? 1 : -1;
  const c = typeof a === 'number' && typeof b === 'number' ? a - b : texto.compare(String(a), String(b));
  return direcao === 'asc' ? c : -c;
}

/** Cópia ordenada por `valor`. Empate segue `desempate` e, sem ele, a ordem em que os itens vieram. */
export function ordenar<T>(itens: readonly T[], valor: (item: T) => ValorOrdem, direcao: Direcao, desempate?: (a: T, b: T) => number): T[] {
  return [...itens].sort((a, b) => compararValores(valor(a), valor(b), direcao) || (desempate?.(a, b) ?? 0));
}
