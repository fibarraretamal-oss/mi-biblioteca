import { unpackBackup } from '../domain/backup';
import type { Backup } from '../domain/backup';
import type { Book, Movement } from '../domain/types';
import { desktop } from '../platform/desktop';
import { backupName, buildZip } from './backupZip';

export async function saveBackupToFolder(books: Book[], movements: Movement[]): Promise<string | null> {
  return desktop.saveZip(backupName(new Date()), await buildZip(books, movements));
}

export async function shareBackup(books: Book[], movements: Movement[]): Promise<void> {
  await saveBackupToFolder(books, movements);
}

export async function pickBackup(): Promise<Backup | null> {
  const bytes = await desktop.openZip();
  return bytes ? unpackBackup(bytes) : null;
}
