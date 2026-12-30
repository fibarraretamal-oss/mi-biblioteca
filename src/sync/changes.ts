/** Aviso de que el usuario cambió algo en este equipo, para subirlo pronto a su cuenta. */
let listener: (() => void) | null = null;

export function announceLocalChange(): void {
  listener?.();
}

export function onLocalChange(callback: () => void): () => void {
  listener = callback;
  return () => {
    if (listener === callback) listener = null;
  };
}
