import { configDefaults, defineConfig } from 'vitest/config';

/** `npm test`: lo que no necesita la base. Las pruebas A-xx van en `*.api.test.ts` (vitest.api.config.ts). */
export default defineConfig({
  test: { exclude: [...configDefaults.exclude, '**/*.api.test.ts'] },
});
