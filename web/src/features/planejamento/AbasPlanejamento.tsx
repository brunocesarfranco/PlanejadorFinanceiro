import { Icone } from '../../ui/icons';

export type AbaPlanejamento = 'mes' | 'previsoes' | 'contas-fixas';

const abas: { id: AbaPlanejamento; nome: string; icone: 'planejamento' | 'grafico' | 'repetir' }[] = [
  { id: 'mes', nome: 'Mês a mês', icone: 'planejamento' },
  { id: 'previsoes', nome: 'Previsões', icone: 'grafico' },
  { id: 'contas-fixas', nome: 'Contas fixas', icone: 'repetir' },
];

/** Lê `#/planejamento/<aba>[/AAAA-MM]`. */
export function lerRotaPlanejamento(partes: string[]): { aba: AbaPlanejamento; mes?: string } {
  const [aba, mes] = partes;
  const valida = abas.some((a) => a.id === aba) ? (aba as AbaPlanejamento) : 'mes';
  return { aba: valida, mes: valida === 'mes' && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes ?? '') ? mes : undefined };
}

export const linkMes = (mes: string) => `#/planejamento/mes/${mes}`;

export function AbasPlanejamento({ atual }: { atual: AbaPlanejamento }) {
  return (
    <nav className="abas" aria-label="Seções do planejamento">
      {abas.map((a) => (
        <a key={a.id} href={`#/planejamento/${a.id}`} className={a.id === atual ? 'ativa' : ''} aria-current={a.id === atual ? 'page' : undefined}>
          <Icone nome={a.icone} tamanho={16} />{a.nome}
        </a>
      ))}
    </nav>
  );
}
