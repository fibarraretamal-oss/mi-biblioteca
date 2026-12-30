import { newId } from '../domain/books';
import { cropRect } from '../domain/crop';
import type { Framing } from '../domain/crop';
import { desktop } from '../platform/desktop';
import { takeWebcamPhoto } from '../platform/webcam';
import type { PickedImage } from './covers';

const MAX_SIDE = 1800;

export type { PickedImage };

/** El proceso principal entrega las portadas guardadas en esta ruta. */
export const coverUri = (fileName: string) => `/portadas/${fileName}`;

function chooseFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

const toBlobUrl = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<string>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(URL.createObjectURL(b)) : reject(new Error('Prueba con otra imagen.'))), 'image/jpeg', quality));

function draw(source: CanvasImageSource, crop: [number, number, number, number], width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d')!;
  // Los PNG con transparencia quedarían negros en JPEG.
  context.fillStyle = '#FFFFFF';
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, ...crop, 0, 0, width, height);
  return canvas;
}

export async function pickImage(source: 'camera' | 'gallery'): Promise<PickedImage | null> {
  const file = source === 'camera' ? await takeWebcamPhoto() : await chooseFile();
  if (!file) return null;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('No se pudo leer esa imagen. Prueba con un archivo JPG o PNG.');
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const uri = await toBlobUrl(draw(bitmap, [0, 0, bitmap.width, bitmap.height], width, height), 0.92);
  bitmap.close();
  return { uri, width, height };
}

export async function cropCover(image: PickedImage, framing: Framing): Promise<string> {
  const picture = new window.Image();
  picture.src = image.uri;
  await picture.decode();
  const r = cropRect(image.width, image.height, framing);
  return toBlobUrl(draw(picture, [r.originX, r.originY, r.width, r.height], 600, 900), 0.85);
}

export async function writeCover(bytes: Uint8Array): Promise<string> {
  const name = `${newId()}.jpg`;
  await desktop.coverWrite(name, bytes);
  return name;
}

export async function storeCover(tempUri: string): Promise<string> {
  return writeCover(new Uint8Array(await (await fetch(tempUri)).arrayBuffer()));
}

export const saveCover = (fileName: string, bytes: Uint8Array) => desktop.coverWrite(fileName, bytes);

export const listCovers = () => desktop.coverList();

export const readCover = (fileName: string) => desktop.coverRead(fileName);

export function removeCover(fileName: string | null): void {
  // Un archivo que no se pudo borrar solo ocupa espacio: no debe interrumpir al usuario.
  if (fileName) desktop.coverRemove(fileName).catch(() => undefined);
}
