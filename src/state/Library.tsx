import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { readCover, removeCover, storeCover, writeCover } from '../data/covers';
import * as db from '../data/database';
import { booksToMerge } from '../domain/backup';
import type { Backup } from '../domain/backup';
import { createBook, editBook, moveBook, setCurrentPage } from '../domain/books';
import type { Change } from '../domain/books';
import { linkedTo } from '../domain/joint';
import type { Book, BookFields, Goal, Movement, Status } from '../domain/types';

/** Qué hacer con la portada al guardar el formulario. */
export type CoverChange = { type: 'keep' } | { type: 'remove' } | { type: 'new'; tempUri: string };

interface Dates {
  startedAt: number | null;
  finishedAt: number | null;
}

interface Library {
  phase: 'loading' | 'ready' | 'error';
  books: Book[];
  movements: Movement[];
  /** Libros de la persona vinculada, solo para mirar. */
  partnerBooks: Book[];
  goals: Goal[];
  partnerGoals: Goal[];
  /** Vuelve a leer los datos guardados, después de sincronizar. */
  reload: () => Promise<void>;
  retry: () => void;
  addBook: (fields: BookFields, status: Status, cover: CoverChange, dates: Dates) => Promise<Book>;
  updateBook: (book: Book, fields: BookFields, cover: CoverChange, dates: Dates) => Promise<void>;
  move: (book: Book, to: Status) => Promise<Book>;
  /** Devuelve el libro guardado; si quedó en "leido", se acaba de terminar. */
  savePage: (book: Book, page: number) => Promise<Book>;
  saveReview: (book: Book, rating: number | null, review: string, finishedAt: number | null) => Promise<void>;
  /** Registra en mi cuenta un libro de la otra persona: lo leí, lo estoy leyendo o es de los dos. */
  adopt: (source: Book, as: 'leido' | 'leyendo' | 'compartido') => Promise<Book>;
  /** Con 0 se quita la meta. */
  setGoal: (year: number, target: number) => Promise<void>;
  remove: (book: Book) => Promise<void>;
  restore: (backup: Backup, mode: 'replace' | 'merge') => Promise<number>;
}

const Context = createContext<Library | null>(null);

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Library['phase']>('loading');
  const [data, setData] = useState<db.Stored>({ books: [], movements: [], partnerBooks: [], goals: [], partnerGoals: [] });

  const reload = useCallback(async () => {
    setData(await db.readAll());
    setPhase('ready');
  }, []);

  const retry = useCallback(() => {
    setPhase('loading');
    reload().catch(() => setPhase('error'));
  }, [reload]);

  useEffect(() => {
    reload().catch(() => setPhase('error'));
  }, [reload]);

  const value = useMemo<Library>(() => {
    const save = async ({ book, movement }: Change) => {
      await db.saveBook(book, movement);
      await reload();
      return book;
    };

    /** Guarda la imagen primero; si la base de datos falla, la borra para no dejar archivos sueltos. */
    const withCover = async (cover: CoverChange, previous: string | null, task: (file: string | null) => Promise<Book>) => {
      const file = cover.type === 'new' ? await storeCover(cover.tempUri) : cover.type === 'keep' ? previous : null;
      try {
        const book = await task(file);
        if (previous !== file) removeCover(previous);
        return book;
      } catch (e) {
        if (cover.type === 'new') removeCover(file);
        throw e;
      }
    };

    return {
      phase,
      books: data.books,
      movements: data.movements,
      partnerBooks: data.partnerBooks,
      goals: data.goals,
      partnerGoals: data.partnerGoals,
      reload,
      retry,
      addBook: (fields, status, cover, dates) =>
        withCover(cover, null, (file) => {
          const change = createBook(fields, status, file, Date.now());
          const book = {
            ...change.book,
            startedAt: dates.startedAt ?? change.book.startedAt,
            finishedAt: dates.finishedAt ?? change.book.finishedAt,
          };
          return save({ ...change, book });
        }),
      updateBook: async (book, fields, cover, dates) => {
        await withCover(cover, book.coverFile, (coverFile) =>
          save({ book: editBook(book, fields, { coverFile, ...dates }, Date.now()), movement: null }));
      },
      move: (book, to) => save(moveBook(book, to, Date.now())),
      savePage: (book, page) => save(setCurrentPage(book, page, Date.now())),
      saveReview: async (book, rating, review, finishedAt) => {
        await save({ book: { ...book, rating, review: review.trim(), finishedAt, updatedAt: Date.now() }, movement: null });
      },
      adopt: async (source, as) => {
        const now = Date.now();
        const mine = linkedTo(source, data.books);
        if (mine) {
          if (as !== 'compartido') return save(moveBook(mine, as, now));
          return save({ book: { ...mine, ownership: 'compartido', updatedAt: now }, movement: null });
        }
        const { title, author, genre, publisher, totalPages } = source;
        const shared = as === 'compartido' || source.ownership === 'compartido';
        const bytes = source.coverFile ? await readCover(source.coverFile) : null;
        // Copia propia de la portada: la de la otra persona puede cambiar o borrarse.
        const cover = bytes ? await writeCover(bytes) : null;
        try {
          return await save(createBook(
            { title, author, genre, publisher, totalPages, ownership: shared ? 'compartido' : 'ajeno', sourceId: source.id },
            as === 'compartido' ? 'inventario' : as, cover, now,
          ));
        } catch (e) {
          removeCover(cover);
          throw e;
        }
      },
      setGoal: async (year, target) => {
        await db.saveGoal({ year, target });
        await reload();
      },
      remove: async (book) => {
        await db.deleteBook(book.id);
        removeCover(book.coverFile);
        await reload();
      },
      restore: async (backup, mode) => {
        const replace = mode === 'replace';
        const incoming = replace ? backup.books : booksToMerge(data.books, backup.books);
        const written: string[] = [];
        try {
          // Las portadas reciben nombres nuevos para no pisar ninguna existente.
          const books: Book[] = [];
          const now = Date.now();
          for (const b of incoming) {
            const bytes = b.coverFile ? backup.covers.get(b.coverFile) : undefined;
            const coverFile = bytes ? await writeCover(bytes) : null;
            if (coverFile) written.push(coverFile);
            // Importar cuenta como un cambio de ahora, para que también gane en los otros equipos.
            books.push({ ...b, coverFile, updatedAt: now });
          }
          const ids = new Set(books.map((b) => b.id));
          await db.importLibrary(books, backup.movements.filter((m) => ids.has(m.bookId)), backup.goals, replace);
          for (const old of data.books) if (replace || ids.has(old.id)) removeCover(old.coverFile);
        } catch (e) {
          written.forEach(removeCover);
          throw e;
        }
        await reload();
        return incoming.length;
      },
    };
  }, [phase, data, reload, retry]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useLibrary(): Library {
  const value = useContext(Context);
  if (!value) throw new Error('useLibrary debe usarse dentro de LibraryProvider');
  return value;
}

export function useBook(id: string): Book | undefined {
  return useLibrary().books.find((b) => b.id === id);
}
