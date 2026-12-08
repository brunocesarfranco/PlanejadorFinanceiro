import { formatarCompacto, formatarPct, formatarReais, nomeMes, nomeMesLongo } from '../../domain/money';
import { indiceTwr, mesesAntes, type Desempenho } from '../../domain/rentabilidade';
import { nomeTipo, tiposInvestimento, type TipoInvestimento } from '../../domain/schema';
import { BarChart, TabelaBarras, type Serie } from '../../ui/BarChart';
import { Icone } from '../../ui/icons';
import { LineChart, type SerieLinha } from '../../ui/LineChart';
import { usePreferencia } from '../../ui/preferencias';
import { corIndice, dataBr } from './comum';

export type Periodo = '12m' | 'ano' | 'inicio';
export const nomePeriodo: Record<Periodo, string> = { '12m': 'Últimos 12 meses', ano: 'Este ano', inicio: 'Desde o início' };

export function SeletorPeriodo({ valor, onMudar, opcoes = ['12m', 'ano', 'inicio'] }: { valor: Periodo; onMudar(p: Periodo): void; opcoes?: Periodo[] }) {
  return (
    <label className="seletor">
      <Icone nome="relogio" tamanho={15} />
      <select value={valor} onChange={(e) => onMudar(e.target.value as Periodo)} aria-label="Período">
        {opcoes.map((p) => <option key={p} value={p}>{nomePeriodo[p]}</option>)}
      </select>
    </label>
  );
}

export function SeletorTipo({ valor, tipos, onMudar }: { valor: TipoInvestimento | ''; tipos: TipoInvestimento[]; onMudar(t: TipoInvestimento | ''): void }) {
  return (
    <label className="seletor">
      <Icone nome="filtro" tamanho={15} />
      <select value={valor} onChange={(e) => onMudar(e.target.value as TipoInvestimento | '')} aria-label="Tipo de ativo">
        <option value="">Todos os tipos</option>
        {tipos.map((t) => <option key={t} value={t}>{nomeTipo[t]}</option>)}
      </select>
    </label>
  );
}

/** Data de início do período (exclusiva) em relação a `ref`. */
export function inicioPeriodo(p: Periodo, ref: string): string | null {
  if (p === '12m') return mesesAntes(ref, 12);
  if (p === 'ano') return `${Number(ref.slice(0, 4)) - 1}-12-31`;
  return null;
}

/** Barras empilhadas: valor aplicado + ganho de capital no fim de cada mês. */
export function EvolucaoPatrimonio({ d, periodo, tipo, altura, preencher, tabela }: { d: Desempenho; periodo: Periodo; tipo: TipoInvestimento | ''; altura?: number; preencher?: boolean; tabela?: boolean }) {
  const desde = inicioPeriodo(periodo, d.rastro.dias.at(-1) ?? '')?.slice(0, 7);
  const pontos = d.patrimonio.filter((p) => !desde || p.mes > desde);
  const series: Serie[] = [
    { chave: 'aplicado', nome: 'Valor aplicado', cor: 'var(--s1)' },
    { chave: 'ganho', nome: 'Ganho de capital', cor: 'var(--s3)' },
  ];
  const barras = pontos.map((p) => {
    const x = tipo ? p.porTipo[tipo] : p;
    return { rotulo: nomeMes(p.mes), titulo: `${nomeMesLongo(p.mes)} · ${dataBr(p.data)}`, valores: { aplicado: x.aplicado, ganho: x.valor - x.aplicado } };
  });
  if (!barras.length) return <p className="vazio">Sem movimentações no período.</p>;
  return tabela
    ? <TabelaBarras series={series} barras={barras} valor={formatarReais} />
    : (
      <>
        <div className="legenda-linha centro">{series.map((s) => <span key={s.chave}><i style={{ background: s.cor }} />{s.nome}</span>)}</div>
        <BarChart series={series} barras={barras} eixo={formatarCompacto} valor={formatarReais} rotuloTotal="Patrimônio" altura={altura} preencher={preencher} />
      </>
    );
}

/** Rentabilidade acumulada da carteira (ou de um tipo) contra CDI, IPCA, IBOV e IVVB11, rebaseada no início do período. */
export function GraficoRentabilidade({ d, periodo, tipo = '', altura, preencher, compacto }: { d: Desempenho; periodo: Periodo; tipo?: TipoInvestimento | ''; altura?: number; preencher?: boolean; compacto?: boolean }) {
  const [ocultasLista, setOcultas] = usePreferencia<string[]>('carteira.indicesOcultos', ['IPCA', 'IBOV', 'IVVB11']);
  const ocultas = new Set(ocultasLista);
  const { dias } = d.rastro;
  if (dias.length < 2) return <p className="vazio">Ainda não há histórico suficiente.</p>;
  const ref = dias.at(-1)!;
  const desde = inicioPeriodo(periodo, ref);
  const i0 = desde ? Math.max(dias.findIndex((x) => x > desde) - 1, 0) : 0;
  // Pontos: início do período, fim de cada mês e o dia de referência.
  const idx: number[] = [i0];
  for (let i = i0 + 1; i < dias.length; i++) if (i === dias.length - 1 || dias[i].slice(0, 7) !== dias[i + 1].slice(0, 7)) idx.push(i);
  const indice = tipo ? indiceTwr(d.rastro, (s) => s.inv.tipo === tipo, true) : d.indice;
  const serie = (vs: number[]) => idx.map((i) => vs[i] / vs[i0] - 1);
  const series: SerieLinha[] = [
    { chave: 'Carteira', nome: tipo ? nomeTipo[tipo] : 'Carteira', cor: corIndice.Carteira, valores: serie(indice), principal: true },
    ...Object.entries(d.referencias).map(([k, vs]) => ({ chave: k, nome: k, cor: corIndice[k] ?? 'var(--mute)', valores: serie(vs) })),
  ];
  const fmt = (v: number) => formatarPct(v, true);
  return (
    <LineChart
      series={series}
      rotulos={idx.map((i) => (compacto ? nomeMes(dias[i].slice(0, 7)) : dataMes(dias[i])))}
      titulos={idx.map((i) => dataBr(dias[i]))}
      eixo={(v) => `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`}
      valor={fmt}
      altura={altura}
      preencher={preencher}
      ocultas={ocultas}
      onAlternar={(k) => k !== 'Carteira' && setOcultas(ocultas.has(k) ? ocultasLista.filter((x) => x !== k) : [...ocultasLista, k])}
    />
  );
}

const dataMes = (d: string) => `${d.slice(5, 7)}/${d.slice(2, 4)}`;

export const tiposPresentes = (tipos: TipoInvestimento[]) => tiposInvestimento.filter((t) => tipos.includes(t));

export type ItemBarra = { chave: string; nome: string; valor: number; cor: string; ideal?: number | null };

/** Lista nome · valor · % · barra (a cor identifica o item; o texto continua na cor do texto). */
export function ListaBarras({ itens, mostrarIdeal }: { itens: ItemBarra[]; mostrarIdeal?: boolean }) {
  const total = itens.reduce((s, i) => s + Math.max(i.valor, 0), 0);
  const max = Math.max(...itens.map((i) => i.valor / (total || 1)), ...itens.map((i) => (mostrarIdeal ? i.ideal ?? 0 : 0)), 0.0001);
  return (
    <ul className="lista-barras">
      {itens.map((i) => {
        const pct = total ? i.valor / total : 0;
        return (
          <li key={i.chave}>
            <span className="lb-nome"><span className="ponto" style={{ background: i.cor }} />{i.nome}</span>
            <span className="num valor lb-valor">{formatarReais(i.valor)}</span>
            <span className="num lb-pct">{formatarPct(pct)}{mostrarIdeal && i.ideal != null && <span className="mudo"> / {formatarPct(i.ideal)}</span>}</span>
            <span className="lb-trilho">
              <span style={{ width: `${(pct / max) * 100}%`, background: i.cor }} />
              {mostrarIdeal && i.ideal != null && <span className="lb-ideal" style={{ left: `${(i.ideal / max) * 100}%` }} title={`Ideal ${formatarPct(i.ideal)}`} />}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
