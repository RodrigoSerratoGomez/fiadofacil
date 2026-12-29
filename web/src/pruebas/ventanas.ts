// jsdom no tiene `showModal` ni `close`: lo mínimo para abrir y cerrar una ventana en las pruebas.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  if (!this.open) return;
  this.open = false;
  this.dispatchEvent(new Event('close'));
};
