import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { newId } from '../domain/books';
import { cropRect } from '../domain/crop';
import type { Framing } from '../domain/crop';

/** Foto recién elegida, ya enderezada y con un tamaño razonable. */
export interface PickedImage {
  uri: string;
  width: number;
  height: number;
}

const MAX_SIDE = 1800;
const COVER_WIDTH = 600;
const COVER_HEIGHT = 900;

function coversDir(): Directory {
  const dir = new Directory(Paths.document, 'portadas');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

export function coverUri(fileName: string): string {
  return new File(Paths.document, 'portadas', fileName).uri;
}

/** Abre la cámara o la galería. Devuelve null si el usuario cancela. */
export async function pickImage(source: 'camera' | 'gallery'): Promise<PickedImage | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      throw new Error('La app no tiene permiso para usar la cámara. Actívalo en los ajustes del teléfono o elige una foto de la galería.');
    }
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  const result = source === 'camera'
    ? await ImagePicker.launchCameraAsync(options)
    : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return null;

  // Al procesarla se aplica la rotación de la cámara, así el ancho y el alto son los reales.
  const image = await ImageManipulator.manipulate(result.assets[0].uri, { maxWidth: MAX_SIDE, maxHeight: MAX_SIDE }).renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.92 });
  return { uri: saved.uri, width: saved.width, height: saved.height };
}

/** Recorta en proporción 2:3 y devuelve un archivo temporal de 600 x 900. */
export async function cropCover(image: PickedImage, framing: Framing): Promise<string> {
  const result = await ImageManipulator.manipulate(image.uri)
    .crop(cropRect(image.width, image.height, framing))
    .resize({ width: COVER_WIDTH, height: COVER_HEIGHT })
    .renderAsync();
  return (await result.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 })).uri;
}

/** Pasa la portada temporal al almacenamiento permanente. Devuelve el nombre del archivo. */
export async function storeCover(tempUri: string): Promise<string> {
  const name = `${newId()}.jpg`;
  await new File(tempUri).copy(new File(coversDir(), name));
  return name;
}

export async function writeCover(bytes: Uint8Array): Promise<string> {
  const name = `${newId()}.jpg`;
  await new File(coversDir(), name).write(bytes);
  return name;
}

/** Guarda una portada descargada de la cuenta, con su mismo nombre. */
export async function saveCover(fileName: string, bytes: Uint8Array): Promise<void> {
  await new File(coversDir(), fileName).write(bytes);
}

export async function listCovers(): Promise<string[]> {
  return coversDir().list().map((entry) => entry.name);
}

export async function readCover(fileName: string): Promise<Uint8Array | null> {
  const file = new File(coversDir(), fileName);
  return file.exists ? file.bytes() : null;
}

export function removeCover(fileName: string | null): void {
  if (!fileName) return;
  try {
    const file = new File(coversDir(), fileName);
    if (file.exists) file.delete();
  } catch {
    // Un archivo que no se pudo borrar solo ocupa espacio: no debe interrumpir al usuario.
  }
}
