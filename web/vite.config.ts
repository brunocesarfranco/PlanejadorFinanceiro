import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { devApi } from './dev-api/plugin';

/** `vite --mode demo` usa data/demo.json (fictício, ver scripts/gerar-demo.ts); o padrão usa data/financas.json. */
export default defineConfig(({ mode }) => {
  const arquivo = fileURLToPath(new URL(`../data/${mode === 'demo' ? 'demo' : 'financas'}.json`, import.meta.url));
  return { plugins: [react(), devApi(arquivo)] };
});
