import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { Zippable } from 'fflate';
import { isValidRating, MAX_GOAL, STATUSES } from './books.ts';
import type { Book, Goal, Movement, Status } from './types.ts';

const APP = 'mi-biblioteca';
const VERSION = 1;
const DATA_FILE = 'biblioteca.json';
const COVERS_DIR = 'portadas/';

export interface Backup {
  exportedAt: number;
  books: Book[];
  movements: Movement[];
  goals: Goal[];
  /** nombre de archivo -> contenido JPEG */
  covers: Map<string, Uint8Array>;
}

export function packBackup(backup: Backup): Uint8Array {
  const { books, movements, goals, exportedAt } = backup;
  const files: Zippable = {
    [DATA_FILE]: strToU8(JSON.stringify({ app: APP, version: VERSION, exportedAt, books, movements, goals }, null, 2)),
  };
  // Los JPEG ya vienen comprimidos: se guardan sin recomprimir para que sea rápido.
  for (const [name, bytes] of backup.covers) files[COVERS_DIR + name] = [bytes, { level: 0 }];
  return zipSync(files);
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isStatus = (v: unknown): v is Status => STATUSES.includes(v as Status);
const isDate = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const text = (v: unknown) => (typeof v === 'string' ? v : '');
const safeId = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,64}$/.test(v);
/** Impide que un zip alterado escriba fuera de la carpeta de portadas. */
export const isSafeFileName = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,80}\.jpg$/.test(v);

function readBook(raw: unknown): Book | null {
  if (!isObject(raw) || !safeId(raw.id) || !isStatus(raw.status)) return null;
  const title = text(raw.title).trim();
  const total = raw.totalPages;
  if (!title || typeof total !== 'number' || !Number.isInteger(total) || total < 1) return null;
  if (!isDate(raw.createdAt)) return null;
  const page = typeof raw.currentPage === 'number' && Number.isInteger(raw.currentPage) ? raw.currentPage : 0;
  return {
    id: raw.id,
    title,
    author: text(raw.author),
    genre: text(raw.genre),
    publisher: text(raw.publisher),
    // Los respaldos anteriores no traen estos dos datos.
    ownership: raw.ownership === 'compartido' || (raw.ownership === 'ajeno' && raw.status !== 'inventario') ? raw.ownership : 'propio',
    sourceId: safeId(raw.sourceId) ? raw.sourceId : null,
    totalPages: total,
    currentPage: raw.status === 'leido' ? total : Math.min(Math.max(page, 0), total),
    status: raw.status,
    coverFile: isSafeFileName(raw.coverFile) ? raw.coverFile : null,
    createdAt: raw.createdAt,
    movedAt: isDate(raw.movedAt) ? raw.movedAt : raw.createdAt,
    startedAt: isDate(raw.startedAt) ? raw.startedAt : null,
    finishedAt: isDate(raw.finishedAt) ? raw.finishedAt : null,
    rating: isValidRating(raw.rating) ? raw.rating : null,
    review: text(raw.review),
    updatedAt: isDate(raw.updatedAt) ? raw.updatedAt : raw.createdAt,
  };
}

function readMovement(raw: unknown, bookIds: Set<string>): Movement | null {
  if (!isObject(raw) || !safeId(raw.id) || !safeId(raw.bookId) || !bookIds.has(raw.bookId)) return null;
  if (!isStatus(raw.to) || !isDate(raw.at)) return null;
  return { id: raw.id, bookId: raw.bookId, from: isStatus(raw.from) ? raw.from : null, to: raw.to, at: raw.at };
}

function readGoal(raw: unknown): Goal[] {
  if (!isObject(raw)) return [];
  const { year, target } = raw;
  const valid = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
  return valid(year, 2000, 2200) && valid(target, 1, MAX_GOAL) ? [{ year, target }] : [];
}

/** Lee y valida un respaldo. Lanza un error con mensaje para el usuario si no sirve. */
export function unpackBackup(zip: Uint8Array): Backup {
  let files: Record<string, Uint8Array>;
  let data: unknown;
  try {
    files = unzipSync(zip);
    data = JSON.parse(strFromU8(files[DATA_FILE]));
  } catch {
    throw new Error('Este archivo no es un respaldo de Mi Biblioteca o está dañado.');
  }
  if (!isObject(data) || data.app !== APP || !Array.isArray(data.books)) {
    throw new Error('Este archivo no es un respaldo de Mi Biblioteca.');
  }
  if (typeof data.version !== 'number' || data.version > VERSION) {
    throw new Error('El respaldo se hizo con una versión más nueva de la app. Actualízala e inténtalo otra vez.');
  }

  const byId = new Map<string, Book>();
  for (const raw of data.books) {
    const book = readBook(raw);
    if (!book) throw new Error('El respaldo tiene libros con datos dañados. No se cambió nada en tu biblioteca.');
    byId.set(book.id, book);
  }
  const ids = new Set(byId.keys());
  const movements = new Map<string, Movement>();
  for (const raw of Array.isArray(data.movements) ? data.movements : []) {
    const m = readMovement(raw, ids);
    if (m) movements.set(m.id, m);
  }

  const covers = new Map<string, Uint8Array>();
  for (const book of byId.values()) {
    if (!book.coverFile) continue;
    const bytes = files[COVERS_DIR + book.coverFile];
    if (bytes) covers.set(book.coverFile, bytes);
    else book.coverFile = null;
  }
  return {
    exportedAt: isDate(data.exportedAt) ? data.exportedAt : 0,
    books: [...byId.values()],
    movements: [...movements.values()],
    goals: (Array.isArray(data.goals) ? data.goals : []).flatMap(readGoal),
    covers,
  };
}

/** Al combinar, un libro repetido solo se actualiza si el del respaldo es más reciente. */
export function booksToMerge(current: Book[], incoming: Book[]): Book[] {
  const existing = new Map(current.map((b) => [b.id, b.updatedAt]));
  return incoming.filter((b) => {
    const mine = existing.get(b.id);
    return mine === undefined || b.updatedAt > mine;
  });
}
