import { normalize, summarize } from './books.ts';
import type { Summary } from './books.ts';
import type { Book } from './types.ts';

export interface PersonStats extends Summary {
  wanted: number;
  reading: Book[];
  /** Promedio de los libros leídos con nota, o null si no hay. */
  average: number | null;
  rated: number;
}

export interface MonthPair {
  /** "ene", "feb"... */
  label: string;
  year: number;
  mine: number;
  theirs: number;
}

export interface GenrePair {
  genre: string;
  mine: number;
  theirs: number;
}

export interface SharedBook {
  mine: Book;
  theirs: Book;
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** El mismo libro aunque cambien tildes, mayúsculas o signos. */
export const bookKey = (b: Book) => `${normalize(b.title)}|${normalize(b.author)}`.replace(/[^\p{L}\p{N}|]+/gu, ' ').trim();

export function personStats(books: Book[]): PersonStats {
  const ratings = books.filter((b) => b.status === 'leido' && b.rating !== null).map((b) => b.rating as number);
  return {
    ...summarize(books),
    wanted: books.filter((b) => b.status === 'deseado').length,
    reading: books.filter((b) => b.status === 'leyendo').sort((a, b) => b.movedAt - a.movedAt),
    average: ratings.length > 0 ? ratings.reduce((sum, r) => sum + r, 0) / ratings.length : null,
    rated: ratings.length,
  };
}

/** Títulos distintos entre ambos; un libro que tienen los dos cuenta una vez. */
export function distinctOwned(mine: Book[], theirs: Book[]): number {
  return new Set([...mine, ...theirs].filter((b) => b.status !== 'deseado').map(bookKey)).size;
}

/** Libros terminados (o sus páginas) por mes, desde hace `count` meses hasta hoy. */
export function byMonth(mine: Book[], theirs: Book[], measure: 'books' | 'pages', now: number, count = 6): MonthPair[] {
  const today = new Date(now);
  const months: MonthPair[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const sum = (books: Book[]) =>
      books.reduce((total, b) => {
        if (b.status !== 'leido' || b.finishedAt === null) return total;
        const end = new Date(b.finishedAt);
        if (end.getFullYear() !== d.getFullYear() || end.getMonth() !== d.getMonth()) return total;
        return total + (measure === 'books' ? 1 : b.totalPages);
      }, 0);
    months.push({ label: MONTHS[d.getMonth()], year: d.getFullYear(), mine: sum(mine), theirs: sum(theirs) });
  }
  return months;
}

/** Géneros más leídos entre ambos. */
export function topGenres(mine: Book[], theirs: Book[], limit = 5): GenrePair[] {
  const pairs = new Map<string, GenrePair>();
  const add = (books: Book[], who: 'mine' | 'theirs') => {
    for (const b of books) {
      const key = normalize(b.genre);
      if (b.status !== 'leido' || !key) continue;
      const pair = pairs.get(key) ?? { genre: b.genre.trim(), mine: 0, theirs: 0 };
      pair[who] += 1;
      pairs.set(key, pair);
    }
  };
  add(mine, 'mine');
  add(theirs, 'theirs');
  return [...pairs.values()]
    .sort((a, b) => b.mine + b.theirs - (a.mine + a.theirs) || a.genre.localeCompare(b.genre))
    .slice(0, limit);
}

/** Libros que leyeron los dos, para ver las notas lado a lado. */
export function readByBoth(mine: Book[], theirs: Book[]): SharedBook[] {
  const read = (books: Book[]) => new Map(books.filter((b) => b.status === 'leido').map((b) => [bookKey(b), b]));
  const others = read(theirs);
  const shared: SharedBook[] = [];
  for (const [key, book] of read(mine)) {
    const other = others.get(key);
    if (other) shared.push({ mine: book, theirs: other });
  }
  return shared.sort((a, b) => a.mine.title.localeCompare(b.mine.title));
}
