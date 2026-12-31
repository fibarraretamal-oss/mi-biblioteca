import { normalize } from './books.ts';
import type { Book } from './types.ts';

/**
 * Reconoce cuándo dos registros son la misma obra aunque el título no sea idéntico, por ejemplo
 * "El fantasma de Canterville y otros relatos" y "El fantasma de Canterville y otros cuentos".
 */

const ARTICLES = new Set(['el', 'la', 'los', 'las', 'lo', 'un', 'una', 'unos', 'unas', 'de', 'del', 'al', 'y', 'e', 'o', 'u', 'en', 'the', 'of', 'and', 'an']);

const words = (text: string) => normalize(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Palabras que identifican el título: sin artículos, sin "y otros cuentos" y sin datos de la edición. */
export function titleWords(title: string): string[] {
  const clean = normalize(title)
    .replace(/[([][^\d)\]]*[)\]]/g, (note) => (/\b(tomo|volumen|vol|parte|libro)\b/.test(note) ? note : ' '))
    .replace(/(\S.*?)\s*[,.:;-]?\s*(?:\b(?:y|e|and)\b|&)\s+(?:otr[oa]s?|other)\s.*$/, '$1')
    .replace(/(\S.*?)[\s,.:;-]+(?:edicion|edition)\b.*$/, '$1');
  const all = words(clean);
  const core = all.filter((w) => !ARTICLES.has(w));
  return core.length > 0 ? core : all;
}

/** Cantidad de letras distintas, sin contar más allá de `limit`. */
function distance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = row;
  }
  return previous[b.length];
}

/** Tolera un error de tipeo en palabras largas. Los números y las palabras cortas deben ser iguales. */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 6 || /\d/.test(a + b)) return false;
  return distance(a, b, 1) <= 1;
}

const sameTitle = (a: string[], b: string[]) => a.length === b.length && a.every((w, i) => sameWord(w, b[i]));

/** "Tolkien" y "J. R. R. Tolkien" son la misma persona. Si falta un autor, decide el título. */
function sameAuthor(a: string[], b: string[]): boolean {
  if (a.length === 0 || b.length === 0) return true;
  return a.some((x) => b.some((y) => sameWord(x, y)));
}

const authorWords = (author: string) => {
  const all = words(author);
  const long = all.filter((w) => w.length > 2 && !ARTICLES.has(w));
  return long.length > 0 ? long : all;
};

export function sameWork(a: Pick<Book, 'title' | 'author'>, b: Pick<Book, 'title' | 'author'>): boolean {
  return sameTitle(titleWords(a.title), titleWords(b.title)) && sameAuthor(authorWords(a.author), authorWords(b.author));
}

/** Junta los elementos de una misma obra, conservando el orden en que aparece cada una. */
export function groupWorks<T>(items: T[], bookOf: (item: T) => Book): T[][] {
  interface Group { title: string[]; author: string[]; items: T[] }
  const groups: Group[] = [];
  const exact = new Map<string, Group[]>();
  const byLength = new Map<number, Group[]>();

  for (const item of items) {
    const book = bookOf(item);
    const title = titleWords(book.title);
    const author = authorWords(book.author);
    const key = title.join(' ');
    // Primero los títulos iguales, que son casi todos; después los parecidos.
    const found = exact.get(key)?.find((g) => sameAuthor(g.author, author))
      ?? byLength.get(title.length)?.find((g) => sameTitle(g.title, title) && sameAuthor(g.author, author));
    if (found) {
      found.items.push(item);
      continue;
    }
    const group = { title, author, items: [item] };
    groups.push(group);
    exact.set(key, [...(exact.get(key) ?? []), group]);
    const same = byLength.get(title.length);
    if (same) same.push(group);
    else byLength.set(title.length, [group]);
  }
  return groups.map((g) => g.items);
}
