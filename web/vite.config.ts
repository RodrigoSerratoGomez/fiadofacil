/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    setupFiles: './src/pruebas/preparar.ts',
    // Más que la espera de `findBy…`: si no, Vitest cortaría la prueba antes de decir qué faltaba
    testTimeout: 20_000,
  },
});
