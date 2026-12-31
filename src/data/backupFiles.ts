import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { unpackBackup } from '../domain/backup';
import type { Backup } from '../domain/backup';
import type { Book, Goal, Movement } from '../domain/types';
import { backupName, buildZip } from './backupZip';

const MIME = 'application/zip';

/** Abre el menú de compartir del teléfono (Archivos, Drive, WhatsApp, correo...). */
export async function shareBackup(books: Book[], movements: Movement[], goals: Goal[]): Promise<void> {
  const file = new File(Paths.cache, backupName(new Date()));
  await file.write(await buildZip(books, movements, goals));
  await Sharing.shareAsync(file.uri, { mimeType: MIME, UTI: 'public.zip-archive', dialogTitle: 'Guardar respaldo' });
}

/** Android: guarda el respaldo en una carpeta elegida, sin pasar por otra app. */
export async function saveBackupToFolder(books: Book[], movements: Movement[], goals: Goal[]): Promise<string | null> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch {
    return null; // El usuario cerró el selector.
  }
  const name = backupName(new Date());
  await folder.createFile(name, MIME).write(await buildZip(books, movements, goals));
  return name;
}

/** Devuelve null si el usuario cancela. */
export async function pickBackup(): Promise<Backup | null> {
  // Algunos gestores de archivos no reconocen el tipo zip, por eso se valida el contenido y no el tipo.
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (result.canceled) return null;
  const copy = new File(result.assets[0].uri);
  const backup = unpackBackup(await copy.bytes());
  try {
    copy.delete();
  } catch {
    // Copia temporal: el sistema la limpia después.
  }
  return backup;
}
