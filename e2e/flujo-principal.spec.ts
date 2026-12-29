import { randomInt } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';

const MAXIMO_DE_PASOS = 100;

/**
 * Avanza con Tab hasta que el control tiene el foco, sin importar cuántas veces.
 * Solo se usa `page.keyboard`: `fill`, `press` o `focus` de un control lo enfocarían por su cuenta.
 */
async function irCon(tecla: 'Tab' | 'Shift+Tab', page: Page, control: Locator) {
  await expect(control).toBeVisible();
  for (let paso = 0; paso < MAXIMO_DE_PASOS; paso++) {
    await page.keyboard.press(tecla);
    if (await control.evaluate((nodo) => nodo === document.activeElement)) return;
  }
  throw new Error(`Con ${tecla} no se llega a ${String(control)}`);
}

/** El anillo de foco de 3 px (E2.3 §1). */
const tieneAnillo = (elemento: Locator) => expect(elemento).toHaveCSS('outline', /3px solid/);
const tieneFocoVisible = async (control: Locator) => {
  await expect(control).toBeFocused();
  await tieneAnillo(control);
};

// Los textos van escritos, tal cual E2.4: importarlos de la app no comprobaría nada
test('E-01 · crear cliente, fiar y cobrar solo con el teclado', async ({ page }) => {
  const nombre = 'Rosa Quispe';
  // Al azar, para repetir la prueba sin borrar la base (RN-02, RN-03)
  const celular = `9${String(randomInt(100_000_000)).padStart(8, '0')}`;
  const { keyboard } = page;

  const monto = page.getByLabel('Monto', { exact: true });
  const descripcion = page.getByLabel('Descripción', { exact: true });
  const fiado = page.getByRole('radio', { name: 'Fiado', exact: true });
  const pago = page.getByRole('radio', { name: 'Pago', exact: true });
  const debe = (soles: string) => page.getByText(`Debe ${soles}`, { exact: true });
  const tarjeta = page.getByRole('listitem').filter({ hasText: 'arroz y aceite' });

  await test.step('Crear el cliente', async () => {
    await page.goto('/');
    const clientes = page.getByRole('link', { name: 'Clientes', exact: true });
    await irCon('Tab', page, clientes);
    await tieneFocoVisible(clientes);
    await keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Mis clientes' })).toBeFocused();

    const nuevo = page.getByRole('button', { name: 'Nuevo cliente' });
    await irCon('Tab', page, nuevo);
    await tieneFocoVisible(nuevo);
    await keyboard.press('Enter');

    const ventana = page.getByRole('dialog', { name: 'Nuevo cliente' });
    await tieneFocoVisible(ventana.getByLabel('Nombre'));
    await keyboard.type(nombre);
    await irCon('Tab', page, ventana.getByLabel('Celular'));
    await keyboard.type(celular);
    await keyboard.press('Enter');

    // Se abre su cuenta, lista para anotar un fiado (HU-01)
    await expect(page.getByRole('heading', { level: 1, name: nombre })).toBeVisible();
    await expect(page.getByText(celular.replace(/(\d{3})(?=\d)/g, '$1 '))).toBeVisible();
    await expect(page.getByText('Al día', { exact: true })).toBeVisible();
    await expect(fiado).toBeChecked();
    await tieneFocoVisible(monto);
  });

  await test.step('Anotar el fiado y verificar el saldo', async () => {
    await keyboard.type('50');
    await irCon('Tab', page, descripcion);
    await keyboard.type('arroz y aceite');
    await keyboard.press('Enter');

    await expect(page.getByText('Fiado anotado: S/ 50.00', { exact: true })).toBeVisible();
    await expect(debe('S/ 50.00')).toBeVisible();
    await expect(tarjeta).toContainText('Pendiente');
    // El formulario queda limpio, en «Fiado» y con el foco en Monto (HU-03)
    await expect(page.getByRole('button', { name: 'Registrar fiado' })).toBeVisible();
    await expect(fiado).toBeChecked();
    await expect(monto).toHaveValue('');
    await tieneFocoVisible(monto);
  });

  await test.step('Registrar el pago, con confirmación, y verificar el nuevo saldo', async () => {
    // Son radios nativos: se llega con Tab y se elige con las flechas (E2.3 §6)
    // El radio está oculto: el anillo que se ve es el de su etiqueta
    await irCon('Shift+Tab', page, fiado);
    await tieneAnillo(page.locator('label').filter({ has: fiado }));
    await keyboard.press('ArrowRight');
    await expect(pago).toBeChecked();
    await expect(pago).toBeFocused();
    await tieneAnillo(page.locator('label').filter({ has: pago }));
    await expect(descripcion).toHaveValue('Pago en efectivo');
    await irCon('Tab', page, monto);
    await keyboard.type('30');
    await keyboard.press('Enter');

    const ventana = page.getByRole('dialog', { name: '¿Registrar este pago?' });
    await expect(ventana).toContainText(`S/ 30.00 en efectivo · ${nombre}`);
    await expect(ventana).toContainText('Debe S/ 50.00 → quedará en S/ 20.00');
    await tieneFocoVisible(ventana.getByRole('button', { name: 'Sí, registrar pago' }));
    await keyboard.press('Enter');

    // El saldo baja antes de que responda el servidor: el aviso dice que ya se guardó
    await expect(page.getByText('Pago registrado: S/ 30.00', { exact: true })).toBeVisible();
    await expect(ventana).toBeHidden();
    await expect(debe('S/ 20.00')).toBeVisible();
    await expect(fiado).toBeChecked();
    await expect(monto).toHaveValue('');
    await tieneFocoVisible(monto);

    // Y sigue igual al volver a abrir la cuenta
    await page.reload();
    await expect(debe('S/ 20.00')).toBeVisible();
    await expect(page.getByText('Pagado S/ 30.00 de S/ 50.00')).toBeVisible();
    await expect(tarjeta).toContainText('Parcial · falta S/ 20.00');
  });
});
