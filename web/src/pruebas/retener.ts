/**
 * Una respuesta que no llega hasta que la prueba la suelta.
 * Con una espera en milisegundos, en un equipo cargado la respuesta llegaba antes de tiempo.
 */
export function retener() {
  let soltar = () => {};
  const respuesta = new Promise<void>((listo) => (soltar = listo));
  return { respuesta, soltar: () => soltar() };
}
