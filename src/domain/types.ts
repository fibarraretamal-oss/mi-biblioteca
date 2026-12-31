/** Secciones de la app. El valor se guarda tal cual en la base de datos. */
export type Status = 'inventario' | 'deseado' | 'leyendo' | 'leido';

/** De quién es el ejemplar: mío, de otra persona (lo leí prestado) o de los dos. */
export type Ownership = 'propio' | 'ajeno' | 'compartido';

export interface Book {
  id: string;
  title: string;
  author: string;
  /** Hasta 5 géneros separados por coma. */
  genre: string;
  publisher: string;
  ownership: Ownership;
  /** Libro de la otra persona del que salió este registro. */
  sourceId: string | null;
  totalPages: number;
  currentPage: number;
  status: Status;
  /** Solo el nombre del archivo: la carpeta de la app cambia de ruta en iOS al actualizar. */
  coverFile: string | null;
  /** Fechas en milisegundos desde epoch. */
  createdAt: number;
  movedAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  /** 0 a 5 en pasos de 0,5. null = todavía sin calificar. */
  rating: number | null;
  review: string;
  updatedAt: number;
}

export interface Movement {
  id: string;
  bookId: string;
  /** null = registro inicial del libro. */
  from: Status | null;
  to: Status;
  at: number;
}

/** Meta de libros leídos en un año. */
export interface Goal {
  year: number;
  target: number;
}

/** Lo que el usuario escribe en el formulario. */
export interface BookFields {
  title: string;
  author: string;
  genre: string;
  publisher: string;
  totalPages: number;
  ownership?: Ownership;
  sourceId?: string | null;
}
