import { belongsTo, normalize } from './books.ts';
import { groupWorks } from './works.ts';
import type { Book } from './types.ts';

/** Un ejemplar del inventario, con lo que cada persona registró sobre él. */
export interface Copy {
  id: string;
  mine: Book | null;
  theirs: Book | null;
  owner: 'mine' | 'theirs' | 'both';
}

export const bookOf = (copy: Copy): Book => (copy.mine ?? copy.theirs) as Book;

/** Mi registro sobre un libro de la otra persona, o el suyo sobre uno mío. */
export function linkedTo(book: Book, others: Book[]): Book | undefined {
  return others.find((o) => o.id === book.sourceId || o.sourceId === book.id);
}

/** Ejemplares de una sola persona. */
export function copiesOf(books: Book[], who: 'mine' | 'theirs'): Copy[] {
  return books.map((b) => ({
    id: b.id,
    mine: who === 'mine' ? b : null,
    theirs: who === 'theirs' ? b : null,
    owner: b.ownership === 'compartido' ? 'both' : who,
  }));
}

/** Inventario de los dos. Un libro compartido, o prestado entre ellos, es un solo ejemplar. */
export function jointCopies(mine: Book[], theirs: Book[]): Copy[] {
  const available = theirs.filter((b) => b.status !== 'deseado');
  const byId = new Map(available.map((b) => [b.id, b]));
  const bySource = new Map(available.filter((b) => b.sourceId !== null).map((b) => [b.sourceId, b]));
  const paired = new Set<string>();
  const copies: Copy[] = [];

  for (const m of mine) {
    if (m.status === 'deseado') continue;
    const t = (m.sourceId !== null ? byId.get(m.sourceId) : undefined) ?? bySource.get(m.id);
    // Si los dos dicen "es mío", son dos ejemplares distintos.
    if (t && !paired.has(t.id) && !(m.ownership === 'propio' && t.ownership === 'propio')) {
      paired.add(t.id);
      const shared = m.ownership === 'compartido' || t.ownership === 'compartido';
      if (!shared && m.ownership === 'ajeno' && t.ownership === 'ajeno') continue;
      copies.push({ id: m.id, mine: m, theirs: t, owner: shared ? 'both' : m.ownership === 'ajeno' ? 'theirs' : 'mine' });
    } else if (belongsTo(m, 'inventario')) {
      copies.push(...copiesOf([m], 'mine'));
    }
  }
  const rest = theirs.filter((b) => belongsTo(b, 'inventario') && !paired.has(b.id));
  return [...copies, ...copiesOf(rest, 'theirs')];
}

/** Títulos distintos del inventario conjunto. */
export const distinctTitles = (copies: Copy[]): number => groupWorks(copies, bookOf).length;

export interface CountRow {
  key: string;
  label: string;
  /** Ejemplares en total; uno compartido cuenta una vez. */
  owned: number;
  mine: number;
  theirs: number;
  read: number;
  copies: Copy[];
}

/** Libros por autor o por editorial. `read` incluye los leídos que son de otra persona. */
export function countBy(field: 'author' | 'publisher', copies: Copy[], readers: Book[]): CountRow[] {
  const rows = new Map<string, CountRow & { names: Map<string, number> }>();
  const rowFor = (book: Book) => {
    const name = book[field].trim();
    // "J.R.R. Tolkien" y "J. R. R. Tolkien" son la misma fila.
    const key = normalize(name).replace(/[^\p{L}\p{N}]+/gu, '');
    let row = rows.get(key);
    if (!row) {
      row = { key, label: '', owned: 0, mine: 0, theirs: 0, read: 0, copies: [], names: new Map() };
      rows.set(key, row);
    }
    row.names.set(name, (row.names.get(name) ?? 0) + 1);
    return row;
  };
  for (const copy of copies) {
    const row = rowFor(bookOf(copy));
    row.owned += 1;
    if (copy.owner !== 'theirs') row.mine += 1;
    if (copy.owner !== 'mine') row.theirs += 1;
    row.copies.push(copy);
  }
  for (const book of readers) if (book.status === 'leido') rowFor(book).read += 1;

  const empty = field === 'author' ? 'Sin autor' : 'Sin editorial';
  return [...rows.values()]
    .map(({ names, ...row }) => ({ ...row, label: row.key ? [...names].sort((a, b) => b[1] - a[1])[0][0] : empty }))
    .sort((a, b) => Number(a.key === '') - Number(b.key === '') || b.owned - a.owned || b.read - a.read || (a.key < b.key ? -1 : 1));
}
