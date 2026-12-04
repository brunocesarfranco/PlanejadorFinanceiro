import type { ReactNode } from 'react';
import { Icone, type NomeIcone } from './icons';
import { usePreferencia } from './preferencias';

export function Kpi({ icone, titulo, ajuda, children, rodape }: {
  icone: NomeIcone; titulo: string; ajuda?: string; children: ReactNode; rodape?: ReactNode;
}) {
  return (
    <section className="card kpi">
      <header className="kpi-topo">
        <span className="kpi-icone"><Icone nome={icone} /></span>
        <h3>{titulo}</h3>
        {ajuda && <span className="ajuda" title={ajuda} aria-label={ajuda}><Icone nome="info" tamanho={15} /></span>}
      </header>
      <div className="kpi-valor">{children}</div>
      {rodape && <div className="kpi-rodape">{rodape}</div>}
    </section>
  );
}

/** Painel com cabeçalho. Com `id`, pode ser recolhido; o estado fica salvo no navegador. */
export function Painel({ titulo, acoes, children, className = '', id, resumo }: {
  titulo: ReactNode; acoes?: ReactNode; children: ReactNode; className?: string;
  id?: string;
  /** Mostrado no cabeçalho quando recolhido (ex.: um total). */
  resumo?: ReactNode;
}) {
  const [recolhido, setRecolhido] = usePreferencia<boolean>(`painel.${id ?? "-"}`, false);
  const fechado = !!id && recolhido;
  return (
    <section className={`card painel ${className} ${fechado ? 'recolhido' : ''}`}>
      <header className="painel-topo">
        <h2>{titulo}</h2>
        {fechado ? resumo && <div className="painel-resumo">{resumo}</div> : acoes && <div className="painel-acoes">{acoes}</div>}
        {id && (
          <button className="icone" onClick={() => setRecolhido(!recolhido)} aria-expanded={!fechado}
            aria-label={fechado ? 'Expandir painel' : 'Recolher painel'} title={fechado ? 'Expandir' : 'Recolher'}>
            <Icone nome="baixo" className={`seta ${fechado ? '' : 'aberta'}`} />
          </button>
        )}
      </header>
      {!fechado && children}
    </section>
  );
}

export function Variacao({ x }: { x: number }) {
  return (
    <span className={`selo ${x >= 0 ? 'pos' : 'neg'}`}>
      {(x * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%
      <Icone nome={x >= 0 ? 'sobe' : 'desce'} tamanho={13} />
    </span>
  );
}
