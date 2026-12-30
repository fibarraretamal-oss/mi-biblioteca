import { desktop } from '../platform/desktop';
import type { Sqlite, Value } from './sqlite';

/** SQLite de la app de Windows: las consultas se ejecutan en el proceso principal. */
export async function openSqlite(name: string): Promise<Sqlite> {
  await desktop.dbOpen(name);
  const exec = (sql: string) => desktop.dbExec(sql);
  const all = <T>(sql: string, params: Value[] = []) => desktop.dbAll(sql, params) as Promise<T[]>;
  return {
    execAsync: exec,
    runAsync: (sql: string, params: Value[]) => desktop.dbRun(sql, params),
    getAllAsync: all,
    getFirstAsync: async <T>(sql: string) => (await all<T>(sql))[0] ?? null,
    withTransactionAsync: async (task) => {
      await exec('BEGIN');
      try {
        await task();
        await exec('COMMIT');
      } catch (e) {
        await exec('ROLLBACK');
        throw e;
      }
    },
  };
}
