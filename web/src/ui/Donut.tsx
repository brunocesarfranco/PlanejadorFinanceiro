import { useState } from 'react';

export type Fatia = { chave: string; nome: string; valor: number; cor: string };

function arco(cx: number, cy: number, r: number, ri: number, a0: number, a1: number) {
  const p = (r: number, a: number) => `${cx + r * Math.sin(a)},${cy - r * Math.cos(a)}`;
  const grande = a1 - a0 > Math.PI ? 1 : 0;
  return `M${p(r, a0)}A${r},${r} 0 ${grande} 1 ${p(r, a1)}L${p(ri, a1)}A${ri},${ri} 0 ${grande} 0 ${p(ri, a0)}Z`;
}

/** Rosca com legenda ao lado (nome, %, valor). Cor nunca sozinha: legenda sempre presente. */
export function Donut({ fatias, centro, rotuloCentro, valor, tamanho = 220, semLegenda }: {
  fatias: Fatia[]; centro: string; rotuloCentro: string; valor(v: number): string;
  tamanho?: number;
  /** Quando a legenda é desenhada fora (ex.: lista com barras ao lado). */
  semLegenda?: boolean;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const total = fatias.reduce((s, f) => s + Math.max(f.valor, 0), 0);
  const tam = tamanho, cx = tam / 2, cy = tam / 2, r = tam / 2 - 6, ri = r * 0.66;
  let a = 0;

  return (
    <div className="donut">
      <svg width={tam} height={tam} viewBox={`0 0 ${tam} ${tam}`} role="img" aria-label="Distribuição por tipo">
        {total === 0 && <circle cx={cx} cy={cy} r={(r + ri) / 2} className="donut-vazio" strokeWidth={r - ri} fill="none" />}
        {fatias.map((f) => {
          const frac = Math.max(f.valor, 0) / total;
          const a0 = a;
          a += frac * Math.PI * 2;
          if (frac <= 0) return null;
          const eventos = { onMouseEnter: () => setHover(f.chave), onMouseLeave: () => setHover(null) };
          if (frac >= 0.9999)
            return <circle key={f.chave} cx={cx} cy={cy} r={(r + ri) / 2} fill="none" strokeWidth={r - ri} style={{ stroke: f.cor }} {...eventos} />;
          const d = arco(cx, cy, r, ri, a0, a);
          return (
            <path
              key={f.chave} d={d} style={{ fill: f.cor }}
              className={`fatia ${hover && hover !== f.chave ? 'apagada' : ''}`}
              onMouseEnter={() => setHover(f.chave)} onMouseLeave={() => setHover(null)}
            />
          );
        })}
        <text x={cx} y={cy - 8} textAnchor="middle" className="donut-rotulo">{rotuloCentro}</text>
        <text x={cx} y={cy + 14} textAnchor="middle" className="donut-centro num valor">{centro}</text>
      </svg>
      {!semLegenda && <ul className="legenda">
        {fatias.map((f) => (
          <li key={f.chave} className={hover && hover !== f.chave ? 'apagada' : ''}
            onMouseEnter={() => setHover(f.chave)} onMouseLeave={() => setHover(null)}>
            <i style={{ background: f.cor }} />
            <span className="legenda-nome">{f.nome}</span>
            <span className="num">{total ? ((f.valor / total) * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0,00'}%</span>
            <span className="num valor mudo">{valor(f.valor)}</span>
          </li>
        ))}
      </ul>}
    </div>
  );
}
