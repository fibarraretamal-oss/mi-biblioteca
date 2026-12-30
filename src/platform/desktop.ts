/** Funciones que expone windows/preload.js. Solo existen en la app de Windows. */
export interface Desktop {
  dbOpen(name: string): Promise<void>;
  dbExec(sql: string): Promise<void>;
  dbRun(sql: string, params: (string | number | null)[]): Promise<void>;
  dbAll(sql: string, params: (string | number | null)[]): Promise<unknown[]>;
  coverWrite(name: string, bytes: Uint8Array): Promise<void>;
  coverRead(name: string): Promise<Uint8Array | null>;
  coverList(): Promise<string[]>;
  coverRemove(name: string): Promise<void>;
  /** Devuelve el nombre del archivo guardado, o null si se cancela. */
  saveZip(name: string, bytes: Uint8Array): Promise<string | null>;
  openZip(): Promise<Uint8Array | null>;
}

export const desktop = (globalThis as unknown as { desktop: Desktop }).desktop;
