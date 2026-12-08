import { useState } from 'react';
import { useTamanho } from './useTamanho';

export type SerieLinha = { chave: string; nome: string; cor: string; valores: (number | null)[]; principal?: boolean };

type Props = {
  series: SerieLinha[];
  /** Rótulo de cada ponto no eixo X e no tooltip. */
  rotulos: string[];
  titulos?: string[];
  eixo(v: number): string;
  valor(v: number): string;
  altura?: number;
  /** Cresce para ocupar a altura que sobrar no painel (nunca menos que `altura`): ver `.grafico.preencher` no CSS. */
  preencher?: boolean;
  /** Chaves escondidas pela legenda. Sem `onAlternar`, a legenda é só informativa. */
  ocultas?: Set<string>;
  onAlternar?(chave: string): void;
};

const M = { topo: 12, dir: 16, base: 30, esq: 56 };

function passoBonito(faixa: number, divisoes = 5) {
  const bruto = faixa / divisoes || 0.01;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  return ([1, 2, 2.5, 5, 10].find((m) => m * pot >= bruto) ?? 10) * pot;
}

/** Linhas com crosshair e tooltip. A série `principal` ganha área preenchida. */
export function LineChart({ series, rotulos, titulos = rotulos, eixo, valor, altura: alturaMinima = 300, preencher, ocultas = new Set(), onAlternar }: Props) {
  const [ref, medida] = useTamanho<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const { largura } = medida;
  const altura = preencher ? Math.max(medida.altura, alturaMinima) : alturaMinima;
  const w = Math.max(largura, 320);
  const plotW = w - M.esq - M.dir;
  const plotH = altura - M.topo - M.base;

  const visiveis = series.filter((s) => !ocultas.has(s.chave));
  const todos = visiveis.flatMap((s) => s.valores.filter((v): v is number => v !== null));
  // Gráfico esticado ganha mais linhas de grade (uma a cada ~56 px) em vez de afastar as mesmas cinco.
  const divisoes = preencher ? Math.max(5, Math.round(plotH / 56)) : 5;
  const passo = passoBonito(Math.max(...todos, 0) - Math.min(...todos, 0), divisoes);
  const max = Math.ceil(Math.max(0, ...todos) / passo) * passo || passo;
  const min = Math.floor(Math.min(0, ...todos) / passo) * passo;
  const ticks: number[] = [];
  for (let t = min; t <= max + passo / 2; t += passo) ticks.push(Number(t.toFixed(10)));

  const n = rotulos.length;
  const x = (i: number) => M.esq + (n > 1 ? (i / (n - 1)) * plotW : plotW / 2);
  const y = (v: number) => M.topo + ((max - v) / (max - min || 1)) * plotH;
  const pular = Math.max(1, Math.ceil(n / Math.max(Math.floor(plotW / 64), 1)));

  const caminho = (vs: (number | null)[]) => {
    let d = '', solto = true;
    vs.forEach((v, i) => {
      if (v === null) { solto = true; return; }
      d += `${solto ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      solto = false;
    });
    return d;
  };

  const aoMover = (e: React.MouseEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - r.left) / r.width) * (n - 1));
    setHover(Math.min(Math.max(i, 0), n - 1));
  };

  return (
    <div className={preencher ? 'grafico grafico-linha preencher' : 'grafico grafico-linha'}>
      <div className="legenda-linha legenda-series" role={onAlternar ? 'group' : undefined} aria-label="Séries">
        {series.map((s) => onAlternar ? (
          <button key={s.chave} type="button" className={`legenda-botao ${ocultas.has(s.chave) ? 'desligada' : ''}`}
            aria-pressed={!ocultas.has(s.chave)} onClick={() => onAlternar(s.chave)}>
            <i style={{ background: s.cor }} />{s.nome}
          </button>
        ) : <span key={s.chave}><i style={{ background: s.cor }} />{s.nome}</span>)}
      </div>
      <div className="grafico-area" ref={ref} style={preencher ? { minHeight: alturaMinima } : undefined}>
        {largura > 0 && n > 0 && (
          <svg width={w} height={altura} role="img" aria-label={`Gráfico de linhas: ${visiveis.map((s) => s.nome).join(', ')}`}>
            <defs>
              {visiveis.filter((s) => s.principal).map((s) => (
                <linearGradient key={s.chave} id={`area-${s.chave}`} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" style={{ stopColor: s.cor, stopOpacity: 0.22 }} />
                  <stop offset="100%" style={{ stopColor: s.cor, stopOpacity: 0 }} />
                </linearGradient>
              ))}
            </defs>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={M.esq} x2={w - M.dir} y1={y(t)} y2={y(t)} className={t === 0 ? 'eixo-zero' : 'grade'} />
                <text x={M.esq - 10} y={y(t)} dy="0.32em" textAnchor="end" className="eixo-txt">{eixo(t)}</text>
              </g>
            ))}
            {rotulos.map((r, i) => (i % pular === 0 || i === n - 1) && (n - 1 - i >= pular / 2 || i === n - 1) ? (
              <text key={i} x={x(i)} y={altura - 8} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} className="eixo-txt">{r}</text>
            ) : null)}
            {visiveis.filter((s) => s.principal).map((s) => {
              const pts = s.valores.map((v, i) => (v === null ? null : [x(i), y(v)] as const)).filter(Boolean) as (readonly [number, number])[];
              if (pts.length < 2) return null;
              const d = `M${pts[0][0]},${y(Math.max(min, 0))}` + pts.map(([a, b]) => `L${a},${b}`).join('') + `L${pts.at(-1)![0]},${y(Math.max(min, 0))}Z`;
              return <path key={`a${s.chave}`} d={d} fill={`url(#area-${s.chave})`} />;
            })}
            {visiveis.map((s) => (
              <path key={s.chave} d={caminho(s.valores)} fill="none" className={`linha ${s.principal ? 'principal' : ''}`} style={{ stroke: s.cor }} />
            ))}
            {hover !== null && (
              <g className="crosshair">
                <line x1={x(hover)} x2={x(hover)} y1={M.topo} y2={M.topo + plotH} />
                {visiveis.map((s) => s.valores[hover] === null ? null : (
                  <circle key={s.chave} cx={x(hover)} cy={y(s.valores[hover]!)} r={4.5} style={{ fill: s.cor }} />
                ))}
              </g>
            )}
            <rect x={M.esq} y={M.topo} width={plotW} height={plotH} fill="transparent" onMouseMove={aoMover} onMouseLeave={() => setHover(null)} />
          </svg>
        )}
      </div>
      {hover !== null && (
        <div className="tooltip" style={{ left: Math.min(Math.max(x(hover), 130), w - 130), top: M.topo + 8, transform: 'translate(-50%, 0)' }}>
          <strong>{titulos[hover]}</strong>
          {visiveis.filter((s) => s.valores[hover] !== null).sort((a, b) => b.valores[hover]! - a.valores[hover]!).map((s) => (
            <div key={s.chave} className={`tooltip-linha ${s.principal ? 'total' : ''}`}>
              <i style={{ background: s.cor }} />{s.nome}<span className="num">{valor(s.valores[hover]!)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Linha pequena sem eixos, para cartões. */
export function Sparkline({ valores, cor = 'var(--pos)', largura = 120, altura = 34 }: { valores: number[]; cor?: string; largura?: number; altura?: number }) {
  if (valores.length < 2) return null;
  const min = Math.min(...valores), max = Math.max(...valores);
  const x = (i: number) => 2 + (i / (valores.length - 1)) * (largura - 8);
  const y = (v: number) => 3 + (1 - (v - min) / (max - min || 1)) * (altura - 6);
  const d = valores.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  return (
    <svg className="sparkline" width={largura} height={altura} viewBox={`0 0 ${largura} ${altura}`} aria-hidden="true">
      <path d={d} fill="none" style={{ stroke: cor }} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(valores.length - 1)} cy={y(valores.at(-1)!)} r={3} style={{ fill: 'var(--surface)', stroke: cor }} strokeWidth={2} />
    </svg>
  );
}
