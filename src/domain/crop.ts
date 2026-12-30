/** Proporción estándar de una portada: 2 de ancho por 3 de alto. */
export const COVER_RATIO = 2 / 3;

export interface Rect {
  originX: number;
  originY: number;
  width: number;
  height: number;
}

/** Encuadre: zoom >= 1 y centro relativo (0 a 1) dentro de la imagen. */
export interface Framing {
  zoom: number;
  centerX: number;
  centerY: number;
}

export const CENTERED: Framing = { zoom: 1, centerX: 0.5, centerY: 0.5 };
export const MAX_ZOOM = 4;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Mayor rectángulo 2:3 que cabe en la imagen, dividido por el zoom. */
function frameSize(imageW: number, imageH: number, zoom: number) {
  const width = Math.min(imageW, imageH * COVER_RATIO) / zoom;
  return { width, height: width / COVER_RATIO };
}

/** Limita zoom y centro para que el recorte nunca se salga de la imagen. */
export function clampFraming(f: Framing, imageW: number, imageH: number): Framing {
  const zoom = clamp(f.zoom, 1, MAX_ZOOM);
  const { width, height } = frameSize(imageW, imageH, zoom);
  const halfX = width / 2 / imageW;
  const halfY = height / 2 / imageH;
  return {
    zoom,
    centerX: clamp(f.centerX, halfX, 1 - halfX),
    centerY: clamp(f.centerY, halfY, 1 - halfY),
  };
}

/** Rectángulo de recorte en píxeles enteros, siempre dentro de la imagen. */
export function cropRect(imageW: number, imageH: number, framing: Framing = CENTERED): Rect {
  const f = clampFraming(framing, imageW, imageH);
  const size = frameSize(imageW, imageH, f.zoom);
  const width = Math.max(1, Math.min(imageW, Math.round(size.width)));
  const height = Math.max(1, Math.min(imageH, Math.round(size.height)));
  return {
    originX: clamp(Math.round(f.centerX * imageW - width / 2), 0, imageW - width),
    originY: clamp(Math.round(f.centerY * imageH - height / 2), 0, imageH - height),
    width,
    height,
  };
}
