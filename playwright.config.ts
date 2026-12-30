import { defineConfig, devices } from '@playwright/test';

/** `npx playwright test`: contra la app ya levantada con `docker compose up` (E2.9 §1). */
export default defineConfig({
  testDir: 'e2e',
  // Con `CAPTURAS=1` saca las imágenes del manual (E-02); si no, solo corre la prueba (E-01)
  testMatch: process.env.CAPTURAS ? 'capturas.spec.ts' : 'flujo-principal.spec.ts',
  // La app se da 15 s para responder: una PC lenta no es una falla
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    // El mismo `PUERTO` que usa docker-compose.yml
    baseURL: `http://localhost:${process.env.PUERTO || 3000}`,
    trace: 'retain-on-failure',
  },
});
