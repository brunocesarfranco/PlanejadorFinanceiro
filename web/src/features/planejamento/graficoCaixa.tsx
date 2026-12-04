import type { Serie } from '../../ui/BarChart';
import { Icone } from '../../ui/icons';
import { usePreferencia } from '../../ui/preferencias';

export const SERIE_CAIXA: Serie = { chave: 'caixa', nome: 'Saldo em conta', cor: 'var(--s1)' };
export const SERIE_CARTEIRA: Serie = { chave: 'carteira', nome: 'Carteira', cor: 'var(--s2)' };

/** Mostrar a carteira empilhada sobre o saldo em conta (preferência única para Mês a mês e Previsões). */
export const useComCarteira = () => usePreferencia<boolean>('grafico.comCarteira', true);

export const seriesDoGrafico = (comCarteira: boolean): Serie[] => (comCarteira ? [SERIE_CAIXA, SERIE_CARTEIRA] : [SERIE_CAIXA]);

export function BotaoCarteira({ ativo, onAlternar }: { ativo: boolean; onAlternar(): void }) {
  return (
    <button className={`fantasma ${ativo ? 'ligado' : ''}`} onClick={onAlternar} aria-pressed={ativo}
      title={ativo ? 'Mostrar só o saldo em conta' : 'Somar a carteira de investimentos na mesma barra'}>
      <Icone nome="carteira" tamanho={15} />Carteira {ativo ? 'ligada' : 'desligada'}
    </button>
  );
}

/** Legenda das séries visíveis. */
export function LegendaCaixa({ comCarteira }: { comCarteira: boolean }) {
  return (
    <span className="legenda-linha">
      {seriesDoGrafico(comCarteira).map((s) => <span key={s.chave}><i style={{ background: s.cor }} />{s.nome}</span>)}
    </span>
  );
}
