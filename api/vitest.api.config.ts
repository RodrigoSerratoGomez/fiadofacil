import { defineConfig } from 'vitest/config';

/** `npm run test:api`: las pruebas A-xx, contra la base de pruebas (E2.9 §1). */
export default defineConfig({
  test: {
    include: ['src/**/*.api.test.ts'],
    globalSetup: './src/pruebas/preparar.ts',
    // Todos los archivos usan la misma base
    fileParallelism: false,
  },
});
