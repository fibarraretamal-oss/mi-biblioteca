/** Secciones de la app. El valor se guarda tal cual en la base de datos. */
export type Status = 'inventario' | 'deseado' | 'leyendo' | 'leido';

export interface Book {
  id: string;
  title: string;
  author: string;
  genre: string;
  publisher: string;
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

/** Lo que el usuario escribe en el formulario. */
export interface BookFields {
  title: string;
  author: string;
  genre: string;
  publisher: string;
  totalPages: number;
}
