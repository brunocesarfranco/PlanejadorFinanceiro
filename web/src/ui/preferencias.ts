import { useEffect, useState } from 'react';

/** Preferência (texto, booleano ou lista) persistida no navegador. */
export function usePreferencia<T extends string | boolean | string[]>(chave: string, padrao: T) {
  const [v, setV] = useState<T>(() => {
    const s = localStorage.getItem(`financas.${chave}`);
    return s === null ? padrao : (JSON.parse(s) as T);
  });
  useEffect(() => localStorage.setItem(`financas.${chave}`, JSON.stringify(v)), [chave, v]);
  return [v, setV] as const;
}
