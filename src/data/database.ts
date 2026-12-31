import type { Book, Goal, Movement } from '../domain/types';
import { announceLocalChange } from '../sync/changes';
import { openSqlite } from './sqlite';
import type { Sqlite, Value } from './sqlite';

const DB_NAME = 'biblioteca.db';

export type BookRow = {
  id: string; title: string; author: string; genre: string; publisher: string;
  total_pages: number; current_page: number; status: Book['status']; cover_file: string | null;
  created_at: number; moved_at: number; started_at: number | null; finished_at: number | null;
  rating: number | null; review: string; updated_at: number; ownership: Book['ownership']; source_id: string | null;
};
export type GoalRow = Goal & { updated_at: number };
export type MovementRow = { id: string; book_id: string; from_status: Movement['from']; to_status: Movement['to']; at: number };

/** Se abre una sola vez, aunque varias partes de la app la pidan al mismo tiempo. */
let opening: Promise<Sqlite> | null = null;

/** Las escrituras se hacen de a una para que dos toques seguidos no mezclen transacciones. */
let queue: Promise<unknown> = Promise.resolve();
function write<T>(task: (d: Sqlite) => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const d = await open();
    let result!: T;
    await d.withTransactionAsync(async () => {
      result = await task(d);
    });
    return result;
  });
  queue = run.catch(() => undefined);
  return run;
}

function open(): Promise<Sqlite> {
  opening ??= prepare().catch((e: unknown) => {
    opening = null; // Permite reintentar.
    throw e;
  });
  return opening;
}

async function prepare(): Promise<Sqlite> {
  const d = await openSqlite(DB_NAME);
  await d.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const version = (await d.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0;
  if (version < 1) {
    await d.withTransactionAsync(async () => {
      await d.execAsync(`
        CREATE TABLE books (
          id TEXT PRIMARY KEY NOT NULL,
          title TEXT NOT NULL,
          author TEXT NOT NULL,
          genre TEXT NOT NULL DEFAULT '',
          publisher TEXT NOT NULL DEFAULT '',
          total_pages INTEGER NOT NULL CHECK (total_pages > 0),
          current_page INTEGER NOT NULL DEFAULT 0 CHECK (current_page BETWEEN 0 AND total_pages),
          status TEXT NOT NULL CHECK (status IN ('inventario','deseado','leyendo','leido')),
          cover_file TEXT,
          created_at INTEGER NOT NULL,
          moved_at INTEGER NOT NULL,
          started_at INTEGER,
          finished_at INTEGER,
          rating REAL CHECK (rating IS NULL OR rating BETWEEN 0 AND 5),
          review TEXT NOT NULL DEFAULT '',
          updated_at INTEGER NOT NULL
        );
        CREATE TABLE movements (
          id TEXT PRIMARY KEY NOT NULL,
          book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
          from_status TEXT,
          to_status TEXT NOT NULL,
          at INTEGER NOT NULL
        );
        CREATE INDEX movements_by_book ON movements(book_id, at);
        PRAGMA user_version = 1;
      `);
    });
  }
  if (version < 2) {
    await d.withTransactionAsync(async () => {
      await d.execAsync(`
        -- dirty = 1: cambio hecho en este equipo que todavía no se sube a la cuenta.
        ALTER TABLE books ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1;
        ALTER TABLE movements ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1;
        CREATE TABLE deleted_books (id TEXT PRIMARY KEY NOT NULL, at INTEGER NOT NULL);
        CREATE TABLE uploaded_covers (file TEXT PRIMARY KEY NOT NULL);
        CREATE TABLE cover_trash (file TEXT PRIMARY KEY NOT NULL);
        CREATE TABLE meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
        CREATE TABLE partner_books (
          id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, author TEXT NOT NULL, genre TEXT NOT NULL, publisher TEXT NOT NULL,
          total_pages INTEGER NOT NULL, current_page INTEGER NOT NULL, status TEXT NOT NULL, cover_file TEXT,
          created_at INTEGER NOT NULL, moved_at INTEGER NOT NULL, started_at INTEGER, finished_at INTEGER,
          rating REAL, review TEXT NOT NULL, updated_at INTEGER NOT NULL
        );
        PRAGMA user_version = 2;
      `);
    });
  }
  if (version < 3) {
    await d.withTransactionAsync(async () => {
      await d.execAsync(`
        ALTER TABLE books ADD COLUMN ownership TEXT NOT NULL DEFAULT 'propio';
        ALTER TABLE books ADD COLUMN source_id TEXT;
        ALTER TABLE partner_books ADD COLUMN ownership TEXT NOT NULL DEFAULT 'propio';
        ALTER TABLE partner_books ADD COLUMN source_id TEXT;
        CREATE TABLE goals (year INTEGER PRIMARY KEY NOT NULL, target INTEGER NOT NULL, updated_at INTEGER NOT NULL, dirty INTEGER NOT NULL DEFAULT 1);
        CREATE TABLE partner_goals (year INTEGER PRIMARY KEY NOT NULL, target INTEGER NOT NULL);
        -- Se baja todo otra vez, por si llegó algo con los datos nuevos antes de actualizar este equipo.
        DELETE FROM meta WHERE key LIKE 'cursor.%';
        PRAGMA user_version = 3;
      `);
    });
  }
  return d;
}

const toBook = (r: BookRow): Book => ({
  id: r.id, title: r.title, author: r.author, genre: r.genre, publisher: r.publisher,
  totalPages: r.total_pages, currentPage: r.current_page, status: r.status, coverFile: r.cover_file,
  createdAt: r.created_at, movedAt: r.moved_at, startedAt: r.started_at, finishedAt: r.finished_at,
  rating: r.rating, review: r.review, updatedAt: r.updated_at, ownership: r.ownership, sourceId: r.source_id,
});

export interface Stored {
  books: Book[];
  movements: Movement[];
  partnerBooks: Book[];
  goals: Goal[];
  partnerGoals: Goal[];
}

export async function readAll(): Promise<Stored> {
  await queue;
  const d = await open();
  const books = await d.getAllAsync<BookRow>('SELECT * FROM books');
  const movements = await d.getAllAsync<MovementRow>('SELECT * FROM movements ORDER BY at DESC, rowid DESC');
  const partnerBooks = await d.getAllAsync<BookRow>('SELECT * FROM partner_books');
  return {
    books: books.map(toBook),
    partnerBooks: partnerBooks.map(toBook),
    goals: await d.getAllAsync<Goal>('SELECT year, target FROM goals WHERE target > 0 ORDER BY year'),
    partnerGoals: await d.getAllAsync<Goal>('SELECT year, target FROM partner_goals WHERE target > 0 ORDER BY year'),
    movements: movements.map((m) => ({ id: m.id, bookId: m.book_id, from: m.from_status, to: m.to_status, at: m.at })),
  };
}

const COLUMNS = `id, title, author, genre, publisher, total_pages, current_page, status, cover_file,
  created_at, moved_at, started_at, finished_at, rating, review, updated_at, ownership, source_id`;

const rowValues = (r: BookRow): Value[] => [
  r.id, r.title, r.author, r.genre, r.publisher, r.total_pages, r.current_page, r.status, r.cover_file,
  r.created_at, r.moved_at, r.started_at, r.finished_at, r.rating, r.review, r.updated_at,
  // Un servidor sin el script nuevo no envía estos dos datos.
  r.ownership ?? 'propio', r.source_id ?? null,
];

const toRow = (b: Book): BookRow => ({
  id: b.id, title: b.title, author: b.author, genre: b.genre, publisher: b.publisher,
  total_pages: b.totalPages, current_page: b.currentPage, status: b.status, cover_file: b.coverFile,
  created_at: b.createdAt, moved_at: b.movedAt, started_at: b.startedAt, finished_at: b.finishedAt,
  rating: b.rating, review: b.review, updated_at: b.updatedAt, ownership: b.ownership, source_id: b.sourceId,
});

async function putRow(d: Sqlite, table: 'books' | 'partner_books', row: BookRow, dirty: 0 | 1) {
  const own = table === 'books';
  const updates = COLUMNS.split(',').map((c) => c.trim()).filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`);
  await d.runAsync(
    `INSERT INTO ${table} (${COLUMNS}${own ? ', dirty' : ''}) VALUES (${rowValues(row).map(() => '?').join(', ')}${own ? ', ?' : ''})
     ON CONFLICT(id) DO UPDATE SET ${updates.join(', ')}${own ? ', dirty = excluded.dirty' : ''}`,
    own ? [...rowValues(row), dirty] : rowValues(row),
  );
}

const find = async <T>(d: Sqlite, sql: string, params: Value[]) => (await d.getAllAsync<T>(sql, params))[0];

/** Anota la portada anterior para borrarla también de la cuenta. */
async function trashCover(d: Sqlite, file: string | null | undefined) {
  if (!file) return;
  await d.runAsync('INSERT OR IGNORE INTO cover_trash (file) SELECT file FROM uploaded_covers WHERE file = ?', [file]);
  await d.runAsync('DELETE FROM uploaded_covers WHERE file = ?', [file]);
}

/** Cambio hecho por el usuario en este equipo. */
async function putLocalBook(d: Sqlite, book: Book) {
  const old = await find<BookRow>(d, 'SELECT * FROM books WHERE id = ?', [book.id]);
  const gone = await find<{ at: number }>(d, 'SELECT at FROM deleted_books WHERE id = ?', [book.id]);
  // Siempre posterior a la versión que reemplaza, aunque el reloj de otro equipo esté adelantado.
  const updatedAt = Math.max(book.updatedAt, (old?.updated_at ?? 0) + 1, (gone?.at ?? 0) + 1);
  if (old && old.cover_file !== book.coverFile) await trashCover(d, old.cover_file);
  await d.runAsync('DELETE FROM deleted_books WHERE id = ?', [book.id]);
  await putRow(d, 'books', { ...toRow(book), updated_at: updatedAt }, 1);
}

async function putMovement(d: Sqlite, m: MovementRow, dirty: 0 | 1) {
  await d.runAsync(
    'INSERT OR REPLACE INTO movements (id, book_id, from_status, to_status, at, dirty) VALUES (?, ?, ?, ?, ?, ?)',
    [m.id, m.book_id, m.from_status, m.to_status, m.at, dirty],
  );
}
const toMovementRow = (m: Movement): MovementRow => ({ id: m.id, book_id: m.bookId, from_status: m.from, to_status: m.to, at: m.at });

async function dropLocalBook(d: Sqlite, id: string) {
  const old = await find<BookRow>(d, 'SELECT * FROM books WHERE id = ?', [id]);
  if (!old) return;
  await trashCover(d, old.cover_file);
  await d.runAsync('INSERT OR REPLACE INTO deleted_books (id, at) VALUES (?, ?)', [id, Math.max(Date.now(), old.updated_at + 1)]);
  await d.runAsync('DELETE FROM movements WHERE book_id = ?', [id]);
  await d.runAsync('DELETE FROM books WHERE id = ?', [id]);
}

/** Guarda el libro y su movimiento juntos: o quedan los dos, o ninguno. */
export async function saveBook(book: Book, movement: Movement | null): Promise<void> {
  await write(async (d) => {
    await putLocalBook(d, book);
    if (movement) await putMovement(d, toMovementRow(movement), 1);
  });
  announceLocalChange();
}

async function putGoal(d: Sqlite, { year, target }: Goal) {
  const old = await find<{ updated_at: number }>(d, 'SELECT updated_at FROM goals WHERE year = ?', [year]);
  await d.runAsync('INSERT OR REPLACE INTO goals (year, target, updated_at, dirty) VALUES (?, ?, ?, 1)',
    [year, target, Math.max(Date.now(), (old?.updated_at ?? 0) + 1)]);
}

/** Con target 0 se quita la meta de ese año. */
export async function saveGoal(goal: Goal): Promise<void> {
  await write((d) => putGoal(d, goal));
  announceLocalChange();
}

export async function deleteBook(id: string): Promise<void> {
  await write((d) => dropLocalBook(d, id));
  announceLocalChange();
}

/** Importa un respaldo en una sola transacción: si algo falla, la biblioteca queda como estaba. */
export async function importLibrary(books: Book[], movements: Movement[], goals: Goal[], replace: boolean): Promise<void> {
  await write(async (d) => {
    if (replace) {
      const incoming = new Set(books.map((b) => b.id));
      for (const { id } of await d.getAllAsync<{ id: string }>('SELECT id FROM books')) {
        if (!incoming.has(id)) await dropLocalBook(d, id);
      }
    }
    for (const b of books) await putLocalBook(d, b);
    for (const m of movements) await putMovement(d, toMovementRow(m), 1);
    for (const g of goals) await putGoal(d, g);
  });
  announceLocalChange();
}

// --- Datos que usa la sincronización ------------------------------------------------------

export async function getMeta(key: string): Promise<string | null> {
  await queue;
  const d = await open();
  return (await find<{ value: string }>(d, 'SELECT value FROM meta WHERE key = ?', [key]))?.value ?? null;
}

async function putMeta(d: Sqlite, key: string, value: string | null) {
  if (value === null) await d.runAsync('DELETE FROM meta WHERE key = ?', [key]);
  else await d.runAsync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [key, value]);
}

export const setMeta = (key: string, value: string | null): Promise<void> => write((d) => putMeta(d, key, value));

export interface Pending {
  books: BookRow[];
  movements: MovementRow[];
  deleted: { id: string; at: number }[];
  coversToUpload: string[];
  coversToDelete: string[];
  goals: GoalRow[];
}

export async function readPending(): Promise<Pending> {
  await queue;
  const d = await open();
  const files = (rows: { file: string }[]) => rows.map((r) => r.file);
  return {
    books: await d.getAllAsync<BookRow>(`SELECT ${COLUMNS} FROM books WHERE dirty = 1`),
    movements: await d.getAllAsync<MovementRow>('SELECT id, book_id, from_status, to_status, at FROM movements WHERE dirty = 1'),
    deleted: await d.getAllAsync<{ id: string; at: number }>('SELECT id, at FROM deleted_books'),
    coversToUpload: files(await d.getAllAsync<{ file: string }>(
      'SELECT cover_file AS file FROM books WHERE dirty = 1 AND cover_file IS NOT NULL AND cover_file NOT IN (SELECT file FROM uploaded_covers)')),
    goals: await d.getAllAsync<GoalRow>('SELECT year, target, updated_at FROM goals WHERE dirty = 1'),
    coversToDelete: files(await d.getAllAsync<{ file: string }>('SELECT file FROM cover_trash')),
  };
}

export async function countPending(): Promise<number> {
  const p = await readPending();
  return p.books.length + p.deleted.length + p.movements.length + p.goals.length;
}

/** Solo quita la marca si el libro no volvió a cambiar mientras se subía. */
export function markPushed(done: Partial<Pick<Pending, 'books' | 'movements' | 'deleted' | 'goals'>>): Promise<void> {
  return write(async (d) => {
    for (const b of done.books ?? []) await d.runAsync('UPDATE books SET dirty = 0 WHERE id = ? AND updated_at = ?', [b.id, b.updated_at]);
    for (const m of done.movements ?? []) await d.runAsync('UPDATE movements SET dirty = 0 WHERE id = ?', [m.id]);
    for (const g of done.goals ?? []) await d.runAsync('UPDATE goals SET dirty = 0 WHERE year = ? AND updated_at = ?', [g.year, g.updated_at]);
    for (const x of done.deleted ?? []) await d.runAsync('DELETE FROM deleted_books WHERE id = ? AND at = ?', [x.id, x.at]);
  });
}

export const markCoverUploaded = (file: string): Promise<void> =>
  write(async (d) => { await d.runAsync('INSERT OR IGNORE INTO uploaded_covers (file) VALUES (?)', [file]); });

export const forgetTrash = (files: string[]): Promise<void> =>
  write(async (d) => { for (const f of files) await d.runAsync('DELETE FROM cover_trash WHERE file = ?', [f]); });

export type RemoteBook = BookRow & { deleted: boolean; seq: number };
export type RemoteMovement = MovementRow & { seq: number };

export interface Applied {
  changed: boolean;
  /** Portadas locales que ya no usa ningún libro. */
  unusedCovers: string[];
}

/** Aplica cambios de otro equipo de la misma cuenta. Entre dos versiones de un libro gana la más reciente. */
export function applyOwnBooks(rows: RemoteBook[], cursor: number): Promise<Applied> {
  return write(async (d) => {
    const result: Applied = { changed: false, unusedCovers: [] };
    let inserted = false;
    for (const row of rows) {
      const local = await find<BookRow>(d, 'SELECT * FROM books WHERE id = ?', [row.id]);
      const gone = await find<{ at: number }>(d, 'SELECT at FROM deleted_books WHERE id = ?', [row.id]);
      if (local && local.updated_at > row.updated_at) continue;
      if (gone && !row.deleted && gone.at >= row.updated_at) continue;
      await d.runAsync('DELETE FROM deleted_books WHERE id = ?', [row.id]);
      if (row.deleted) {
        if (!local) continue;
        await d.runAsync('DELETE FROM movements WHERE book_id = ?', [row.id]);
        await d.runAsync('DELETE FROM books WHERE id = ?', [row.id]);
      } else {
        if (local && local.updated_at === row.updated_at
          && local.ownership === (row.ownership ?? 'propio') && local.source_id === (row.source_id ?? null)) {
          await d.runAsync('UPDATE books SET dirty = 0 WHERE id = ?', [row.id]);
          continue;
        }
        if (!local) inserted = true;
        await putRow(d, 'books', row, 0);
        if (row.cover_file) await d.runAsync('INSERT OR IGNORE INTO uploaded_covers (file) VALUES (?)', [row.cover_file]);
      }
      result.changed = true;
      if (local?.cover_file && (row.deleted || local.cover_file !== row.cover_file)) result.unusedCovers.push(local.cover_file);
    }
    await putMeta(d, 'cursor.books', String(cursor));
    // El historial de un libro que recién aparece pudo llegar antes que él: se pide completo otra vez.
    if (inserted) await putMeta(d, 'cursor.movements', null);
    return result;
  });
}

export function applyOwnMovements(rows: RemoteMovement[], cursor: number): Promise<void> {
  return write(async (d) => {
    for (const row of rows) {
      const book = await find<{ id: string }>(d, 'SELECT id FROM books WHERE id = ?', [row.book_id]);
      if (book) await putMovement(d, row, 0);
    }
    await putMeta(d, 'cursor.movements', String(cursor));
  });
}

export function applyPartnerBooks(rows: RemoteBook[], cursor: number): Promise<Applied> {
  return write(async (d) => {
    const result: Applied = { changed: rows.length > 0, unusedCovers: [] };
    for (const row of rows) {
      const old = await find<BookRow>(d, 'SELECT * FROM partner_books WHERE id = ?', [row.id]);
      if (old?.cover_file && (row.deleted || old.cover_file !== row.cover_file)) result.unusedCovers.push(old.cover_file);
      if (row.deleted) await d.runAsync('DELETE FROM partner_books WHERE id = ?', [row.id]);
      else await putRow(d, 'partner_books', row, 0);
    }
    await putMeta(d, 'cursor.partner', String(cursor));
    return result;
  });
}

/** Metas de la cuenta y de la otra persona. Son pocas, así que se leen completas. */
export function applyGoals(own: GoalRow[], partner: Goal[]): Promise<boolean> {
  return write(async (d) => {
    let changed = false;
    for (const g of own) {
      const local = await find<GoalRow>(d, 'SELECT year, target, updated_at FROM goals WHERE year = ?', [g.year]);
      if (local && local.updated_at >= g.updated_at) continue;
      await d.runAsync('INSERT OR REPLACE INTO goals (year, target, updated_at, dirty) VALUES (?, ?, ?, 0)', [g.year, g.target, g.updated_at]);
      changed = true;
    }
    const show = (goals: Goal[]) => JSON.stringify(goals.map((g) => [g.year, g.target]).sort((a, b) => a[0] - b[0]));
    const before = await d.getAllAsync<Goal>('SELECT year, target FROM partner_goals');
    if (show(before) !== show(partner)) {
      await d.runAsync('DELETE FROM partner_goals', []);
      for (const g of partner) await d.runAsync('INSERT INTO partner_goals (year, target) VALUES (?, ?)', [g.year, g.target]);
      changed = true;
    }
    return changed;
  });
}

/** Al cambiar o quitar el vínculo se borra lo que se tenía de la otra persona. */
export function setPartner(id: string | null, name: string | null): Promise<Applied> {
  return write(async (d) => {
    const saved = await find<{ value: string }>(d, "SELECT value FROM meta WHERE key = 'partner.id'", []);
    await putMeta(d, 'partner.name', name);
    if ((saved?.value ?? null) === id) return { changed: false, unusedCovers: [] };
    const covers = await d.getAllAsync<{ file: string }>('SELECT cover_file AS file FROM partner_books WHERE cover_file IS NOT NULL');
    await d.runAsync('DELETE FROM partner_books', []);
    await d.runAsync('DELETE FROM partner_goals', []);
    await putMeta(d, 'cursor.partner', null);
    await putMeta(d, 'partner.id', id);
    return { changed: true, unusedCovers: covers.map((c) => c.file) };
  });
}

/**
 * Deja este equipo listo para una cuenta. La primera vez conserva los libros, que se subirán a ella.
 * Si los libros eran de otra cuenta, los quita de este equipo (siguen guardados en la otra).
 */
export function adoptAccount(accountId: string): Promise<string[]> {
  return write(async (d) => {
    const owner = await find<{ value: string }>(d, "SELECT value FROM meta WHERE key = 'account.id'", []);
    if (owner?.value === accountId) return [];
    let covers: { file: string }[] = [];
    if (owner) {
      covers = await d.getAllAsync<{ file: string }>(
        'SELECT cover_file AS file FROM books WHERE cover_file IS NOT NULL UNION SELECT cover_file FROM partner_books WHERE cover_file IS NOT NULL');
      await d.execAsync(`DELETE FROM movements; DELETE FROM books; DELETE FROM partner_books;
        DELETE FROM deleted_books; DELETE FROM uploaded_covers; DELETE FROM cover_trash;
        DELETE FROM goals; DELETE FROM partner_goals;
        DELETE FROM meta WHERE key LIKE 'cursor.%' OR key LIKE 'partner.%' OR key LIKE 'sync.%';`);
    }
    await putMeta(d, 'account.id', accountId);
    return covers.map((c) => c.file);
  });
}

/** Todas las portadas en uso, propias y de la otra persona, con la cuenta a la que pertenecen. */
export async function coversInUse(): Promise<{ file: string; partner: boolean }[]> {
  await queue;
  const d = await open();
  const rows = await d.getAllAsync<{ file: string; partner: number }>(
    `SELECT cover_file AS file, 0 AS partner FROM books WHERE cover_file IS NOT NULL
     UNION SELECT cover_file, 1 FROM partner_books WHERE cover_file IS NOT NULL`);
  return rows.map((r) => ({ file: r.file, partner: r.partner === 1 }));
}
