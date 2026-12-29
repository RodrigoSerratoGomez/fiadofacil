// jsdom no tiene `showModal` ni `close`: lo mínimo para abrir y cerrar una ventana en las pruebas.
// Como la nativa, al cerrarse devuelve el foco a lo que lo tenía.
const anteriores = new WeakMap<HTMLDialogElement, Element | null>();
HTMLDialogElement.prototype.showModal = function () {
  anteriores.set(this, document.activeElement);
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  if (!this.open) return;
  this.open = false;
  const anterior = anteriores.get(this);
  if (anterior instanceof HTMLElement) anterior.focus();
  this.dispatchEvent(new Event('close'));
};
