import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { devApi } from './dev-api/plugin';

const arquivo = fileURLToPath(new URL('../data/financas.json', import.meta.url));

export default defineConfig({
  plugins: [react(), devApi(arquivo)],
});
