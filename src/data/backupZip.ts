import { packBackup } from '../domain/backup';
import type { Book, Goal, Movement } from '../domain/types';
import { readCover } from './covers';

export function backupName(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `MiBiblioteca_${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}_${two(now.getHours())}${two(now.getMinutes())}.zip`;
}

export async function buildZip(books: Book[], movements: Movement[], goals: Goal[]): Promise<Uint8Array> {
  const covers = new Map<string, Uint8Array>();
  for (const { coverFile } of books) {
    const bytes = coverFile ? await readCover(coverFile) : null;
    if (coverFile && bytes) covers.set(coverFile, bytes);
  }
  return packBackup({ exportedAt: Date.now(), books, movements, goals, covers });
}
