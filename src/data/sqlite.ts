import * as SQLite from 'expo-sqlite';

export type Value = string | number | null;

/** Lo único que la app necesita de SQLite. En Windows lo implementa sqlite.web.ts. */
export interface Sqlite {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params: Value[]): Promise<unknown>;
  getAllAsync<T>(sql: string, params?: Value[]): Promise<T[]>;
  getFirstAsync<T>(sql: string): Promise<T | null>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

export async function openSqlite(name: string): Promise<Sqlite> {
  const d = await SQLite.openDatabaseAsync(name);
  return {
    execAsync: (sql) => d.execAsync(sql),
    runAsync: (sql, params) => d.runAsync(sql, params),
    getAllAsync: <T>(sql: string, params: Value[] = []) => d.getAllAsync<T>(sql, params),
    getFirstAsync: <T>(sql: string) => d.getFirstAsync<T>(sql),
    withTransactionAsync: (task) => d.withTransactionAsync(task),
  };
}
