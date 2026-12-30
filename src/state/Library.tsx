import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { removeCover, storeCover, writeCover } from '../data/covers';
import * as db from '../data/database';
import { booksToMerge } from '../domain/backup';
import type { Backup } from '../domain/backup';
import { createBook, editBook, moveBook, setCurrentPage } from '../domain/books';
import type { Change } from '../domain/books';
import type { Book, BookFields, Movement, Status } from '../domain/types';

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
  /** Vuelve a leer los datos guardados, después de sincronizar. */
  reload: () => Promise<void>;
  retry: () => void;
  addBook: (fields: BookFields, status: Status, cover: CoverChange, dates: Dates) => Promise<Book>;
  updateBook: (book: Book, fields: BookFields, cover: CoverChange, dates: Dates) => Promise<void>;
  move: (book: Book, to: Status) => Promise<Book>;
  /** Devuelve el libro guardado; si quedó en "leido", se acaba de terminar. */
  savePage: (book: Book, page: number) => Promise<Book>;
  saveReview: (book: Book, rating: number | null, review: string) => Promise<void>;
  remove: (book: Book) => Promise<void>;
  restore: (backup: Backup, mode: 'replace' | 'merge') => Promise<number>;
}

const Context = createContext<Library | null>(null);

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Library['phase']>('loading');
  const [data, setData] = useState<{ books: Book[]; movements: Movement[]; partnerBooks: Book[] }>({ books: [], movements: [], partnerBooks: [] });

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
      saveReview: async (book, rating, review) => {
        await save({ book: { ...book, rating, review: review.trim(), updatedAt: Date.now() }, movement: null });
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
          await db.importLibrary(books, backup.movements.filter((m) => ids.has(m.bookId)), replace);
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
