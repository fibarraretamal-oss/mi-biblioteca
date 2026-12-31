import { unpackBackup } from '../domain/backup';
import type { Backup } from '../domain/backup';
import type { Book, Goal, Movement } from '../domain/types';
import { desktop } from '../platform/desktop';
import { backupName, buildZip } from './backupZip';

export async function saveBackupToFolder(books: Book[], movements: Movement[], goals: Goal[]): Promise<string | null> {
  return desktop.saveZip(backupName(new Date()), await buildZip(books, movements, goals));
}

export async function shareBackup(books: Book[], movements: Movement[], goals: Goal[]): Promise<void> {
  await saveBackupToFolder(books, movements, goals);
}

export async function pickBackup(): Promise<Backup | null> {
  const bytes = await desktop.openZip();
  return bytes ? unpackBackup(bytes) : null;
}
