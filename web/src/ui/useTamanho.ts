import { useEffect, useRef, useState } from 'react';

/** Largura e altura atuais de um elemento (para desenhar SVG em pixels reais). */
export function useTamanho<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [tamanho, setTamanho] = useState({ largura: 0, altura: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const largura = Math.floor(e.contentRect.width), altura = Math.floor(e.contentRect.height);
      setTamanho((t) => (t.largura === largura && t.altura === altura ? t : { largura, altura }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, tamanho] as const;
}
