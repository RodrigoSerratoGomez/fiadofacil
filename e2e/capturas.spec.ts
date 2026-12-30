import { expect, test, type Page } from '@playwright/test';

/**
 * E-02 · Las capturas del manual, con la app real y los datos de ejemplo recién cargados.
 * No es una prueba: solo corre con `CAPTURAS=1` (ver playwright.config.ts), y con la app levantada
 * con `SIMULAR_FALLO_PAGOS=1`: sin eso, la 10 falla y deja el pago anotado. Las demás no guardan nada.
 */
const CARPETA = 'docs/manual';

const CELULAR = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
};
const COMPUTADORA = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 };

test.use({
  colorScheme: 'light',
  locale: 'es-PE',
  timezoneId: 'America/Lima',
  // `locale` no cambia el campo de fecha: sin esto sale 12/29/2026 11:19 PM
  launchOptions: { args: ['--lang=es-PE'] },
});

/** `alto` cambia el alto de la pantalla: con `fullPage`, el menú fijo saldría en medio de la imagen. */
async function capturar(page: Page, nombre: string, alto?: number) {
  const pantalla = page.viewportSize();
  if (alto && pantalla) await page.setViewportSize({ ...pantalla, height: Math.ceil(alto) });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${CARPETA}/${nombre}.png`, animations: 'disabled' });
}

async function abrirCuenta(page: Page, nombre: string) {
  await page.goto(`/clientes?estado=todos&q=${encodeURIComponent(nombre)}`);
  await page.getByRole('link', { name: `Ver cuenta de ${nombre}` }).click();
  await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible();
}

/** Hasta la ventana «¿Registrar este pago?». */
async function pedirPago(page: Page) {
  await abrirCuenta(page, 'Pepe Pérez');
  await page.getByText('Pago', { exact: true }).click();
  await page.getByLabel('Monto', { exact: true }).fill('10');
  await page.getByText('Yape', { exact: true }).click();
  await page.getByRole('button', { name: 'Registrar pago', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '¿Registrar este pago?' })).toBeVisible();
}

test.describe('celular', () => {
  test.use(CELULAR);

  test('1 · Inicio, página completa', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Ver más' })).toBeVisible();
    await expect(page.getByText('Cuentas por cerrar')).toBeVisible();
    const alto = await page.evaluate(() => document.documentElement.scrollHeight);
    await capturar(page, '01-inicio', alto);
  });

  test('2 · Ventana «Nuevo cliente»', async ({ page }) => {
    await page.goto('/clientes');
    await page.getByRole('button', { name: 'Nuevo cliente' }).click();
    await page.getByLabel('Nombre', { exact: true }).fill('Rosa Quispe');
    await page.getByLabel('Celular', { exact: true }).fill('900 000 126');
    await capturar(page, '02-nuevo-cliente');
  });

  test('3 · «¿A quién le fías?»', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Nuevo fiado' }).click();
    const ventana = page.getByRole('dialog', { name: '¿A quién le fías?' });
    await expect(ventana.getByRole('link')).toHaveCount(5);
    await capturar(page, '03-a-quien-le-fias');
  });

  test('4 · Cuenta con deuda, con «Cobrar por WhatsApp» y el formulario en Fiado', async ({
    page,
  }) => {
    await abrirCuenta(page, 'Pepe Pérez');
    await expect(page.getByRole('link', { name: 'Cobrar por WhatsApp' })).toBeVisible();
    // Hasta el final del formulario, más el menú de abajo
    const formulario = await page.locator('form').boundingBox();
    if (!formulario) throw new Error('Falta el formulario');
    await capturar(page, '04-cuenta-con-deuda', formulario.y + formulario.height + 80);
  });

  test('5 · «¿Registrar este pago?»', async ({ page }) => {
    await pedirPago(page);
    await capturar(page, '05-confirmar-pago');
  });

  test('7 · Mis fiados', async ({ page }) => {
    await page.goto('/fiados');
    await expect(page.getByRole('link', { name: /^Registrar pago de/ })).toHaveCount(10);
    await capturar(page, '07-mis-fiados');
  });

  test('8 · «Editar fiado»', async ({ page }) => {
    await abrirCuenta(page, 'Víctor Salazar');
    await page.getByRole('button', { name: /^Editar: Balón de gas/ }).click();
    const ventana = page.getByRole('dialog', { name: 'Editar fiado' });
    await ventana.getByLabel('Monto', { exact: true }).fill('30');
    await ventana.getByLabel('Motivo (opcional)').fill('Precio mal anotado');
    await expect(ventana.getByRole('button', { name: 'Guardar cambios' })).toBeEnabled();
    await capturar(page, '08-editar-fiado');
  });

  test('9 · «Anular pago»', async ({ page }) => {
    await abrirCuenta(page, 'Pepe Pérez');
    await page.getByRole('link', { name: /^Pagos/ }).click();
    await page.getByRole('button', { name: /^Anular: Pago por Yape/ }).click();
    const ventana = page.getByRole('dialog', { name: 'Anular pago' });
    await ventana.getByLabel('Motivo').fill('El monto correcto era S/ 25.00');
    await capturar(page, '09-anular-pago');
  });

  test('10 · Aviso «No se pudo registrar el pago»', async ({ page }) => {
    await pedirPago(page);
    await page.getByRole('button', { name: 'Sí, registrar pago' }).click();
    await expect(page.getByText('No se pudo registrar el pago', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
    await capturar(page, '10-pago-fallido');
  });
});

test.describe('computadora', () => {
  test.use(COMPUTADORA);

  test('6 · Mis clientes', async ({ page }) => {
    await page.goto('/clientes');
    await expect(page.getByRole('link', { name: /^Ver cuenta de/ })).toHaveCount(10);
    await capturar(page, '06-mis-clientes');
  });
});
