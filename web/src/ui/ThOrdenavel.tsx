import type { ReactNode } from 'react';
import { Icone } from './icons';
import type { Direcao, Ordem } from './ordem';

/**
 * Cabeçalho de coluna que ordena a tabela ao clicar. A seta mostra a direção em vigor (ou, ao passar o mouse,
 * a que o clique vai aplicar); leitor de tela recebe o mesmo por `aria-sort`.
 */
export function ThOrdenavel<C extends string>({ coluna, ordem, onOrdenar, inicial = 'desc', className = '', dica, children }: {
  coluna: C;
  ordem: Ordem<C>;
  onOrdenar(coluna: C, inicial: Direcao): void;
  /** Direção do primeiro clique: número começa pelo maior (`desc`), texto por A–Z (`asc`). */
  inicial?: Direcao;
  className?: string;
  /** Explicação da coluna, mostrada antes da dica de ordenação. */
  dica?: string;
  children: ReactNode;
}) {
  const ativa = ordem.coluna === coluna;
  const direcao = ativa ? ordem.direcao : inicial;
  const acao = ativa ? `Ordem ${direcao === 'asc' ? 'crescente' : 'decrescente'}: clique para inverter` : 'Clique para ordenar';
  return (
    <th className={`${className} ordenavel`} aria-sort={ativa ? (direcao === 'asc' ? 'ascending' : 'descending') : undefined}>
      <button type="button" className={`ordenar ${ativa ? 'ativa' : ''}`} onClick={() => onOrdenar(coluna, inicial)} title={dica ? `${dica}. ${acao}` : acao}>
        <span className="ordenar-rotulo">{children}<Icone nome={direcao === 'asc' ? 'setaCima' : 'setaBaixo'} tamanho={12} strokeWidth={2.6} /></span>
      </button>
    </th>
  );
}
