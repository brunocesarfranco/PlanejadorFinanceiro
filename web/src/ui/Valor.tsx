import { formatarReais } from '../domain/money';

/** Valor em reais. Some com o "modo privado" (classe .valor). */
export function Valor({ v, sinal, cor, className = '' }: { v: number; sinal?: boolean; cor?: boolean; className?: string }) {
  const tom = cor ? (v > 0 ? 'pos' : v < 0 ? 'neg' : '') : v < 0 ? 'neg' : '';
  return (
    <span className={`num valor ${tom} ${className}`}>
      {sinal && v > 0 ? '+' : ''}
      {formatarReais(v)}
    </span>
  );
}
