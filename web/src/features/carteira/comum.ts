import type { Posicao, ResumoCarteira } from '../../domain/investimentos';
import type { Mes } from '../../domain/saldo';
import type { Carteira, Investimento, Operacao, Provento, TipoInvestimento } from '../../domain/schema';
import type { Desempenho } from '../../domain/rentabilidade';
import type { NomeIcone } from '../../ui/icons';
import type { EstadoMercado } from './useMercado';

/** Cores das curvas de referência (ordem fixa; a carteira é sempre --s1). */
export const corIndice: Record<string, string> = {
  Carteira: 'var(--s1)', CDI: 'var(--s4)', IPCA: 'var(--s6)', IBOV: 'var(--s3)', IVVB11: 'var(--s5)',
};

/** "x% do CDI" ou "acima/abaixo do CDI" como no Investidor10. */
export function versus(r: number, ref: number | undefined, nome = 'CDI'): string | null {
  if (ref === undefined || ref === 0) return null;
  const rel = r / ref;
  return `${Math.round(rel * 100)}% do ${nome}`;
}

/** Cor fixa por tipo (segue a entidade, nunca a posição). Paleta validada para CVD nos dois temas. */
export const corTipo: Record<TipoInvestimento, string> = {
  renda_fixa: 'var(--s1)', fiis: 'var(--s2)', acoes: 'var(--s3)', etfs: 'var(--s4)', cripto: 'var(--s5)', outros: 'var(--s6)',
};

export const abas = [
  { id: 'resumo', nome: 'Resumo', icone: 'carteira' },
  { id: 'posicoes', nome: 'Posições', icone: 'tabela' },
  { id: 'proventos', nome: 'Proventos', icone: 'moedas' },
  { id: 'patrimonio', nome: 'Patrimônio', icone: 'cofre' },
  { id: 'rentabilidade', nome: 'Rentabilidade', icone: 'grafico' },
  { id: 'analise', nome: 'Análise', icone: 'pizza' },
  { id: 'operacoes', nome: 'Operações', icone: 'editar' },
] as const satisfies readonly { id: string; nome: string; icone: NomeIcone }[];
export type Aba = (typeof abas)[number]['id'];

/** "2026-12-04" -> "04/12/2026" */
export const dataBr = (d: string) => d.split('-').reverse().join('/');

/** Tudo que as abas precisam: dados calculados e ações que abrem os formulários. */
export type CtxCarteira = {
  carteira: Carteira;
  resumo: ResumoCarteira;
  mercado: EstadoMercado;
  meses: Mes[];
  /** Rentabilidade no tempo; null enquanto o histórico de preços carrega. */
  desempenho: Desempenho | null;
  ref: string;
  executar(acao: () => Promise<unknown>): Promise<boolean>;
  novaOperacao(investimentoId?: string): void;
  editarOperacao(o: Operacao): void;
  removerOperacao(o: Operacao): void;
  editarAtivo(i: Investimento): void;
  removerAtivo(p: Posicao): void;
  verHistorico(investimentoId: string): void;
  novoProvento(investimentoId?: string): void;
  editarProvento(p: Provento): void;
  removerProvento(p: Provento): void;
  importar(): void;
};
