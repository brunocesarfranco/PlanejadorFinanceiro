import type { SVGProps } from 'react';

/** Ícones de traço (24×24), herdam a cor do texto. */
const paths = {
  logo: 'M4 19V9m5.33 10V5m5.34 14v-7M20 19V3',
  planejamento: 'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm3 10h2m4 0h2m-8 4h2m4 0h2',
  carteira: 'M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v3m0 4v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5m18 7h-4a2 2 0 0 0 0 4h4v-4Z',
  olho: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  olhoFechado: 'M9.9 4.24A9 9 0 0 1 12 4c6.4 0 10 8 10 8a18 18 0 0 1-2.16 3.19M6.6 6.6A18 18 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M2 2l20 20M14.12 14.12a3 3 0 1 1-4.24-4.24',
  sol: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41',
  lua: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z',
  sair: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4m7 14 5-5-5-5m5 5H9',
  mais: 'M12 5v14M5 12h14',
  esq: 'm15 18-6-6 6-6',
  dir: 'm9 18 6-6-6-6',
  baixo: 'm6 9 6 6 6-6',
  setaCima: 'M12 19V5m-7 7 7-7 7 7',
  setaBaixo: 'M12 5v14m-7-7 7 7 7-7',
  editar: 'M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z',
  lixo: 'M3 6h18m-2 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
  sobe: 'M7 17 17 7m0 0H8m9 0v9',
  desce: 'M17 7 7 17m0 0h9m-9 0V8',
  cofre: 'M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5Zm-17 4v1a2 2 0 0 0 2 2h1m11-1h.01',
  moedas: 'M8 14a6 6 0 1 0 0-12 6 6 0 0 0 0 12Zm10.09-3.63A6 6 0 1 1 10.34 18M7 6h1v4m8.71 3.88.7.71-2.82 2.82',
  carrinho: 'M2 3h3l2.7 11.4a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 7H6m4 14h.01M18 21h.01',
  grafico: 'M3 3v18h18M7 16l4-4 4 4 5-6',
  pizza: 'M21.21 15.89A10 10 0 1 1 8 2.83M22 12A10 10 0 0 0 12 2v10Z',
  cadeado: 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Zm2 0V7a5 5 0 0 1 10 0v4',
  email: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm18 2-10 7L2 6',
  fechar: 'M18 6 6 18M6 6l12 12',
  check: 'M20 6 9 17l-5-5',
  relogio: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-16v6l4 2',
  repetir: 'm17 2 4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4m14-1v1a4 4 0 0 1-4 4H3',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-6v-4m0-4h.01',
  tabela: 'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18',
  escudo: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Zm-3-10 2 2 4-4',
  filtro: 'M22 3H2l8 9.46V19l4 2v-8.54L22 3Z',
  alerta: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0ZM12 9v4m0 4h.01',
} as const;

export type NomeIcone = keyof typeof paths;

export function Icone({ nome, tamanho = 18, ...rest }: { nome: NomeIcone; tamanho?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}
    >
      <path d={paths[nome]} />
    </svg>
  );
}
