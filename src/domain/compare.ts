import { normalize, sortBooks, splitGenres, summarize } from './books.ts';
import { groupWorks } from './works.ts';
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
      if (b.status !== 'leido') continue;
      for (const genre of splitGenres(b.genre)) {
        const key = normalize(genre);
        const pair = pairs.get(key) ?? { genre, mine: 0, theirs: 0 };
        pair[who] += 1;
        pairs.set(key, pair);
      }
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
  const own = new Set(mine);
  const read = sortBooks([...mine, ...theirs].filter((b) => b.status === 'leido'), 'title');
  return groupWorks(read, (b) => b).flatMap((group) => {
    const a = group.find((b) => own.has(b));
    const b = group.find((x) => !own.has(x));
    return a && b ? [{ mine: a, theirs: b }] : [];
  });
}
