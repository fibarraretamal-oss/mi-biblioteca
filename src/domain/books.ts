import type { Book, BookFields, Movement, Status } from './types.ts';

export const STATUSES: Status[] = ['inventario', 'deseado', 'leyendo', 'leido'];

export const SECTION_NAME: Record<Status, string> = {
  inventario: 'Mis libros',
  deseado: 'Libros que quiero',
  leyendo: 'Leyendo',
  leido: 'Leídos',
};

export const DEFAULT_GENRES = [
  'Novela', 'Fantasía', 'Ciencia ficción', 'Misterio', 'Romance', 'Terror',
  'Historia', 'Biografía', 'Poesía', 'Ensayo', 'Ciencia', 'Desarrollo personal',
  'Infantil', 'Cómic',
];

export function newId(): string {
  const random = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');
  return `${Date.now().toString(36)}-${random()}${random()}`;
}

// --- Fechas -----------------------------------------------------------------

const two = (n: number) => String(n).padStart(2, '0');

/** 28/12/2026 - 21:30 */
export function formatDateTime(ms: number): string {
  const d = new Date(ms);
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()} - ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** Acepta "28/12/2026", "28/12/2026 21:30" y "28/12/2026 - 21:30". Devuelve null si no es una fecha real. */
export function parseDateTime(text: string): number | null {
  const m = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s*-?\s*(\d{1,2}):(\d{2}))?\s*$/.exec(text);
  if (!m) return null;
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const [hour, minute] = [Number(m[4] ?? 0), Number(m[5] ?? 0)];
  if (hour > 23 || minute > 59) return null;
  const d = new Date(year, month - 1, day, hour, minute);
  const real = d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
  return real ? d.getTime() : null;
}

// --- Progreso ---------------------------------------------------------------

/** página actual / total de páginas * 100, acotado entre 0 y 100. */
export function progressPercent(currentPage: number, totalPages: number): number {
  if (totalPages <= 0) return 0;
  return Math.min(100, Math.max(0, (currentPage / totalPages) * 100));
}

/** Un decimal como máximo; nunca muestra 100 % si falta alguna página. */
export function formatPercent(currentPage: number, totalPages: number): string {
  const exact = progressPercent(currentPage, totalPages);
  let shown = Math.round(exact * 10) / 10;
  if (shown >= 100 && exact < 100) shown = 99.9;
  return `${String(shown).replace('.', ',')} %`;
}

/** Entero escrito por el usuario, o null si no lo es. */
export function parseInteger(text: string): number | null {
  const clean = text.trim();
  return /^\d{1,6}$/.test(clean) ? Number(clean) : null;
}

/** Página 130 de 282 - 152 restantes */
export function pageText(page: number, total: number): string {
  const left = total - page;
  return `Página ${formatNumber(page)} de ${formatNumber(total)}${left > 0 ? ` - ${formatNumber(left)} ${left === 1 ? 'restante' : 'restantes'}` : ''}`;
}

// --- Géneros ------------------------------------------------------------------

export const MAX_GENRES = 5;

/** Separa los géneros guardados en un libro, sin repetir por tildes o mayúsculas. */
export function splitGenres(text: string): string[] {
  const seen = new Map<string, string>();
  for (const part of text.split(/[,;\n]/)) {
    const genre = part.trim();
    const key = normalize(genre);
    if (key && !seen.has(key)) seen.set(key, genre);
  }
  return [...seen.values()].slice(0, MAX_GENRES);
}

export const joinGenres = (genres: string[]): string => splitGenres(genres.join('\n')).join(', ');

// --- Creación y cambios de estado ---------------------------------------------

export interface Change {
  book: Book;
  movement: Movement | null;
}

/** Aplica las reglas de cada sección. Única función que cambia el estado de un libro. */
export function moveBook(book: Book, to: Status, now: number): Change {
  if (book.status === to) return { book, movement: null };
  const next: Book = { ...book, status: to, movedAt: now, updatedAt: now };

  if (to === 'leyendo') {
    const paused = book.currentPage > 0 && book.currentPage < book.totalPages && book.startedAt !== null;
    if (!paused) {
      // Lectura nueva (o relectura): parte de cero con la fecha de hoy.
      next.currentPage = 0;
      next.startedAt = now;
    }
    next.finishedAt = null;
  }
  // Un libro ajeno que pasa al inventario es porque ahora lo tengo.
  if (to === 'inventario' && book.ownership === 'ajeno') next.ownership = 'propio';
  if (to === 'leido') {
    next.currentPage = book.totalPages;
    next.finishedAt = now;
  }
  return { book: next, movement: { id: newId(), bookId: book.id, from: book.status, to, at: now } };
}

export function createBook(fields: BookFields, status: Status, coverFile: string | null, now: number): Change {
  const book: Book = {
    id: newId(),
    ownership: 'propio',
    sourceId: null,
    ...fields,
    status,
    coverFile,
    currentPage: status === 'leido' ? fields.totalPages : 0,
    createdAt: now,
    movedAt: now,
    startedAt: status === 'leyendo' ? now : null,
    finishedAt: status === 'leido' ? now : null,
    rating: null,
    review: '',
    updatedAt: now,
  };
  return { book, movement: { id: newId(), bookId: book.id, from: null, to: status, at: now } };
}

/** Guarda la página actual. Si es la última, el libro pasa solo a Leídos. */
export function setCurrentPage(book: Book, page: number, now: number): Change {
  if (!Number.isInteger(page) || page < 0 || page > book.totalPages) {
    throw new Error(`La página debe estar entre 0 y ${book.totalPages}.`);
  }
  const updated = { ...book, currentPage: page, updatedAt: now };
  return page === book.totalPages ? moveBook(updated, 'leido', now) : { book: updated, movement: null };
}

export function isValidRating(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= 5 && Number.isInteger(value * 2);
}

export function formatRating(value: number): string {
  return String(value).replace('.', ',');
}

// --- Validación del formulario --------------------------------------------------

export interface FormValues {
  title: string;
  author: string;
  genre: string;
  publisher: string;
  totalPages: string;
  startedAt: string;
  finishedAt: string;
}

export type FormErrors = Partial<Record<keyof FormValues, string>>;

export interface FormContext {
  /** Libro que se edita, o null si es nuevo. */
  book: Book | null;
  status: Status;
}

export function validateForm(values: FormValues, { book, status }: FormContext): FormErrors {
  const errors: FormErrors = {};
  if (!values.title.trim()) errors.title = 'Escribe el título.';
  if (!values.author.trim()) errors.author = 'Escribe el autor o la autora.';

  const pages = parseInteger(values.totalPages);
  if (pages === null || pages < 1) {
    errors.totalPages = 'Escribe un número entero mayor que 0.';
  } else if (book && status !== 'leido' && book.currentPage > 0 && book.currentPage < book.totalPages && pages <= book.currentPage) {
    errors.totalPages = `Vas en la página ${book.currentPage}. El total debe ser mayor.`;
  }

  const started = values.startedAt.trim() ? parseDateTime(values.startedAt) : null;
  const finished = values.finishedAt.trim() ? parseDateTime(values.finishedAt) : null;
  const help = 'Usa el formato 28/12/2026 - 21:30.';
  if (status === 'leyendo' || status === 'leido') {
    if (values.startedAt.trim() && started === null) errors.startedAt = help;
  }
  if (status === 'leido') {
    if (values.finishedAt.trim() && finished === null) errors.finishedAt = help;
    else if (started !== null && finished !== null && finished < started) {
      errors.finishedAt = 'El término no puede ser anterior al inicio.';
    }
  }
  return errors;
}

/** Fecha del formulario. Si el texto no cambió, conserva los segundos originales. */
export function resolveDate(text: string, previous: number | null): number | null {
  if (!text.trim()) return null;
  if (previous !== null && text.trim() === formatDateTime(previous)) return previous;
  return parseDateTime(text);
}

/** Aplica los datos editados sin tocar la sección del libro. */
export function editBook(
  book: Book,
  fields: BookFields,
  extra: { coverFile: string | null; startedAt: number | null; finishedAt: number | null },
  now: number,
): Book {
  const completed = book.currentPage >= book.totalPages;
  return {
    ...book,
    ...fields,
    ...extra,
    currentPage: completed ? fields.totalPages : book.currentPage,
    updatedAt: now,
  };
}

// --- Resumen, búsqueda y filtros --------------------------------------------------

export interface Summary {
  owned: number;
  read: number;
  pages: number;
}

export function summarize(books: Book[]): Summary {
  let owned = 0;
  let read = 0;
  let pages = 0;
  for (const b of books) {
    // Un libro que se está leyendo o ya se leyó sigue siendo parte del inventario.
    if (belongsTo(b, 'inventario')) owned += 1;
    if (b.status === 'leido') read += 1;
    pages += b.status === 'leido' ? b.totalPages : b.currentPage;
  }
  return { owned, read, pages };
}

export function formatNumber(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Minúsculas y sin tildes, para que "garcia" encuentre "García". */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** Mis libros es el inventario: también los que se están leyendo y los leídos, pero no los ajenos. */
export function belongsTo(book: Book, section: Status): boolean {
  return section === 'inventario' ? book.status !== 'deseado' && book.ownership !== 'ajeno' : book.status === section;
}

/** Etiqueta que muestra en qué va cada libro del inventario. */
export function stateLabel(book: Book): string {
  if (book.status === 'leido') return 'Leído';
  if (book.status === 'leyendo') return `Leyendo · ${formatPercent(book.currentPage, book.totalPages)}`;
  const paused = book.startedAt !== null && book.currentPage > 0 && book.currentPage < book.totalPages;
  return paused ? `En pausa · ${formatPercent(book.currentPage, book.totalPages)}` : 'Sin empezar';
}

/** Con varios géneros elegidos: que el libro los tenga todos, o cualquiera de ellos. */
export type GenreMatch = 'all' | 'any';

export function matches(book: Book, query: string, genres: string[] = [], match: GenreMatch = 'all'): boolean {
  const text = normalize(`${book.title} ${book.author} ${book.genre} ${book.publisher}`);
  if (!normalize(query).split(/\s+/).filter(Boolean).every((w) => text.includes(w))) return false;
  if (genres.length === 0) return true;
  const own = new Set(splitGenres(book.genre).map(normalize));
  const has = (g: string) => own.has(normalize(g));
  return match === 'all' ? genres.every(has) : genres.some(has);
}

export function filterBooks(books: Book[], status: Status, query = '', genres: string[] = [], match: GenreMatch = 'all'): Book[] {
  return sortBooks(books.filter((b) => belongsTo(b, status) && matches(b, query, genres, match)), 'movement');
}

/** Géneros en uso, sin repetir por tildes o mayúsculas. */
export function genresOf(books: Book[]): string[] {
  const seen = new Map<string, string>();
  for (const genre of books.flatMap((b) => splitGenres(b.genre))) {
    const key = normalize(genre);
    if (!seen.has(key)) seen.set(key, genre);
  }
  return [...seen.values()].sort(compareText);
}

// --- Orden ----------------------------------------------------------------------

export type SortKey = 'movement' | 'recent' | 'oldest' | 'title' | 'author' | 'rating' | 'progress' | 'grouped';

export const SORT_NAME: Record<SortKey, string> = {
  movement: 'Último movimiento',
  recent: 'Añadidos, recientes primero',
  oldest: 'Añadidos, antiguos primero',
  title: 'Título, A a Z',
  author: 'Autor, A a Z',
  rating: 'Mejor calificados',
  progress: 'Más avanzados',
  grouped: 'Título, sin repetir',
};

const compareText = (a: string, b: string) => {
  const [x, y] = [normalize(a), normalize(b)];
  return x < y ? -1 : x > y ? 1 : 0;
};
const byTitle = (a: Book, b: Book) => compareText(a.title, b.title) || compareText(a.author, b.author) || a.createdAt - b.createdAt;

const ORDER: Record<SortKey, (a: Book, b: Book) => number> = {
  movement: (a, b) => b.movedAt - a.movedAt,
  recent: (a, b) => b.createdAt - a.createdAt,
  oldest: (a, b) => a.createdAt - b.createdAt,
  title: byTitle,
  author: (a, b) => compareText(a.author, b.author) || byTitle(a, b),
  rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || byTitle(a, b),
  progress: (a, b) => progressPercent(b.currentPage, b.totalPages) - progressPercent(a.currentPage, a.totalPages) || byTitle(a, b),
  grouped: byTitle,
};

export const compareBooks = (key: SortKey) => ORDER[key];
export const sortBooks = (books: Book[], key: SortKey): Book[] => [...books].sort(ORDER[key]);

// --- Meta anual --------------------------------------------------------------------

export const MAX_GOAL = 9999;

/** Libros terminados en un año. Cuentan también los ajenos; los que no tienen fecha de término, no. */
export function readInYear(books: Book[], year: number): number {
  return books.filter((b) => b.status === 'leido' && b.finishedAt !== null && new Date(b.finishedAt).getFullYear() === year).length;
}
