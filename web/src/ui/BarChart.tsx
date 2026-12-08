import { useState } from 'react';
import { useTamanho } from './useTamanho';

export type Serie = { chave: string; nome: string; cor: string };
export type Barra = { rotulo: string; titulo: string; valores: Record<string, number>; projetado?: boolean; ativo?: boolean };

type Props = {
  series: Serie[];
  barras: Barra[];
  /** Rótulo do eixo Y (compacto). */
  eixo(v: number): string;
  /** Valor no tooltip (completo). */
  valor(v: number): string;
  altura?: number;
  /** Cresce para ocupar a altura que sobrar no painel (nunca menos que `altura`): ver `.grafico.preencher` no CSS. */
  preencher?: boolean;
  onSelecionar?(i: number): void;
  rotuloTotal?: string;
};

const M = { topo: 12, dir: 8, base: 30, esq: 76 };

/** Passo "redondo" (1, 2, 2.5, 5 × 10^n) para ~`divisoes` divisões. */
function passoBonito(faixa: number, divisoes = 4) {
  const bruto = faixa / divisoes || 1;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  return ([1, 2, 2.5, 5, 10].find((m) => m * pot >= bruto) ?? 10) * pot;
}

/** Retângulo com cantos de 4px só na ponta livre (topo se positivo, base se negativo). */
function barraPath(x: number, y: number, w: number, h: number, ponta: 'topo' | 'base' | null) {
  const r = ponta ? Math.min(4, w / 2, h) : 0;
  if (!r) return `M${x},${y}h${w}v${h}h${-w}Z`;
  return ponta === 'topo'
    ? `M${x},${y + h}V${y + r}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}V${y + h}Z`
    : `M${x},${y}V${y + h - r}q0,${r} ${r},${r}h${w - 2 * r}q${r},0 ${r},${-r}V${y}Z`;
}

export function BarChart({ series, barras, eixo, valor, altura: alturaMinima = 280, preencher, onSelecionar, rotuloTotal = 'Total' }: Props) {
  const [ref, medida] = useTamanho<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const { largura } = medida;
  const altura = preencher ? Math.max(medida.altura, alturaMinima) : alturaMinima;
  const w = Math.max(largura, 320);
  const plotW = w - M.esq - M.dir;
  const plotH = altura - M.topo - M.base;

  const somas = barras.map((b) => {
    let pos = 0, neg = 0;
    for (const s of series) {
      const v = b.valores[s.chave] ?? 0;
      if (v > 0) pos += v; else neg += v;
    }
    return { pos, neg, total: pos + neg };
  });
  // Gráfico esticado ganha mais linhas de grade (uma a cada ~64 px) em vez de afastar as mesmas quatro.
  const divisoes = preencher ? Math.max(4, Math.round(plotH / 64)) : 4;
  const passo = passoBonito(Math.max(...somas.map((s) => s.pos), 0) - Math.min(...somas.map((s) => s.neg), 0), divisoes);
  const max = Math.ceil(Math.max(0, ...somas.map((s) => s.pos)) / passo) * passo || passo;
  const min = Math.floor(Math.min(0, ...somas.map((s) => s.neg)) / passo) * passo;
  const ticks: number[] = [];
  for (let t = min; t <= max + passo / 2; t += passo) ticks.push(t);

  const y = (v: number) => M.topo + ((max - v) / (max - min)) * plotH;
  const banda = plotW / Math.max(barras.length, 1);
  const bw = Math.min(banda * 0.62, 44);
  const pularRotulo = banda < 52 ? Math.ceil(52 / banda) : 1;

  return (
    <div className={preencher ? 'grafico preencher' : 'grafico'}>
      <div className="grafico-area" ref={ref} style={preencher ? { minHeight: alturaMinima } : undefined}>
        {largura > 0 && (
          <svg width={w} height={altura} role="img" aria-label={`Gráfico de barras com ${barras.length} meses`}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={M.esq} x2={w - M.dir} y1={y(t)} y2={y(t)} className={t === 0 ? 'eixo-zero' : 'grade'} />
                <text x={M.esq - 10} y={y(t)} dy="0.32em" textAnchor="end" className="eixo-txt">{eixo(t)}</text>
              </g>
            ))}
            {barras.map((b, i) => {
              const cx = M.esq + banda * i + banda / 2;
              let topo = 0, fundo = 0;
              const ativas = series.filter((s) => (b.valores[s.chave] ?? 0) !== 0);
              const ultimaPos = [...ativas].reverse().find((s) => b.valores[s.chave] > 0)?.chave;
              const ultimaNeg = [...ativas].reverse().find((s) => b.valores[s.chave] < 0)?.chave;
              return (
                <g key={b.rotulo + i} className={`barra ${b.projetado ? 'projetado' : ''} ${hover === i ? 'hover' : ''}`}>
                  {(hover === i || b.ativo) && (
                    <rect x={M.esq + banda * i + 2} y={M.topo} width={banda - 4} height={plotH} rx={6} className={b.ativo ? 'coluna-ativa' : 'coluna-hover'} />
                  )}
                  {ativas.map((s) => {
                    const v = b.valores[s.chave];
                    const de = v > 0 ? topo : fundo;
                    const ate = de + v;
                    if (v > 0) topo = ate; else fundo = ate;
                    const y1 = y(Math.max(de, ate)), y2 = y(Math.min(de, ate));
                    // 2px de folga entre segmentos empilhados
                    const gap = de !== 0 ? 2 : 0;
                    const h = Math.max(y2 - y1 - gap, 1);
                    const ponta = s.chave === (v > 0 ? ultimaPos : ultimaNeg) ? (v > 0 ? 'topo' : 'base') : null;
                    return (
                      <path key={s.chave} d={barraPath(cx - bw / 2, v > 0 ? y1 : y1 + gap, bw, h, ponta)} style={{ fill: s.cor }} />
                    );
                  })}
                  {i % pularRotulo === 0 && (
                    <text x={cx} y={altura - 10} textAnchor="middle" className={`eixo-txt ${b.ativo ? 'forte' : ''}`}>{b.rotulo}</text>
                  )}
                  <rect
                    x={M.esq + banda * i} y={M.topo} width={banda} height={plotH + M.base} fill="transparent"
                    onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
                    onClick={() => onSelecionar?.(i)} style={{ cursor: onSelecionar ? 'pointer' : 'default' }}
                  />
                </g>
              );
            })}
          </svg>
        )}
      </div>
      {hover !== null && barras[hover] && (
        <div
          className="tooltip"
          style={{
            left: Math.min(Math.max(M.esq + banda * hover + banda / 2, 125), w - 125),
            top: Math.max(y(somas[hover].pos) - 12, 0),
          }}
        >
          <strong>{barras[hover].titulo}{barras[hover].projetado && <em> · projetado</em>}</strong>
          {series.length > 1 && series.filter((s) => barras[hover].valores[s.chave]).map((s) => (
            <div key={s.chave} className="tooltip-linha">
              <i style={{ background: s.cor }} />{s.nome}<span className="num valor">{valor(barras[hover].valores[s.chave])}</span>
            </div>
          ))}
          <div className="tooltip-linha total">
            {series.length === 1 && <i style={{ background: series[0].cor }} />}
            {series.length > 1 ? rotuloTotal : series[0].nome}
            <span className="num valor">{valor(somas[hover].total)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

/** Mesmos dados do gráfico, em tabela (acessibilidade / conferência). */
export function TabelaBarras({ series, barras, valor }: Pick<Props, 'series' | 'barras' | 'valor'>) {
  return (
    <div className="scroll">
      <table className="tabela compacta">
        <thead>
          <tr><th>Mês</th>{series.map((s) => <th key={s.chave} className="dir">{s.nome}</th>)}{series.length > 1 && <th className="dir">Total</th>}</tr>
        </thead>
        <tbody>
          {barras.map((b) => {
            const total = series.reduce((t, s) => t + (b.valores[s.chave] ?? 0), 0);
            return (
              <tr key={b.titulo}>
                <td>{b.titulo}{b.projetado && <span className="mudo"> (projetado)</span>}</td>
                {series.map((s) => <td key={s.chave} className="dir num valor">{valor(b.valores[s.chave] ?? 0)}</td>)}
                {series.length > 1 && <td className="dir num valor">{valor(total)}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
