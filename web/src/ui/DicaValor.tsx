import { useRef, useState, type ReactNode } from 'react';
import { Valor } from './Valor';

type Pos = { x: number; y: number; acima: boolean };

/**
 * Envolve um percentual e, no hover/foco, mostra quanto ele representa em reais
 * (como no Investidor10). Usa position: fixed para não ser cortado por cards com overflow.
 */
export function DicaValor({ pergunta, centavos, children }: { pergunta: string; centavos: number; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<Pos | null>(null);

  const abrir = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const acima = r.bottom + 90 > window.innerHeight;
    const x = Math.min(Math.max(r.left + r.width / 2, 150), window.innerWidth - 150);
    setPos({ x, y: acima ? r.top - 8 : r.bottom + 8, acima });
  };
  const fechar = () => setPos(null);

  return (
    <span ref={ref} className="dica-valor" tabIndex={0} onMouseEnter={abrir} onMouseLeave={fechar} onFocus={abrir} onBlur={fechar}>
      {children}
      {pos && (
        <span role="tooltip" className={`dica-valor-pop ${pos.acima ? 'acima' : ''}`} style={{ left: pos.x, top: pos.y }}>
          <span>{pergunta}</span>
          <Valor v={centavos} sinal cor className={`dica-valor-chip ${centavos >= 0 ? 'pos' : 'neg'}`} />
        </span>
      )}
    </span>
  );
}
