import { useEffect, useRef, type ReactNode } from 'react';
import { Icone } from './icons';

/** Modal com <dialog> nativo: foco preso, Esc fecha. */
export function Modal({ titulo, subtitulo, onFechar, children, largo }: { titulo: string; subtitulo?: string; onFechar(): void; children: ReactNode; largo?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} className={`modal ${largo ? "largo" : ""}`} onCancel={(e) => { e.preventDefault(); onFechar(); }} aria-labelledby="modal-titulo">
      <header className="modal-topo">
        <div>
          <h2 id="modal-titulo">{titulo}</h2>
          {subtitulo && <p>{subtitulo}</p>}
        </div>
        <button className="icone" onClick={onFechar} aria-label="Fechar"><Icone nome="fechar" /></button>
      </header>
      {children}
    </dialog>
  );
}
