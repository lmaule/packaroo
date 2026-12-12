/** Minimal SQL surface the app needs. Implemented by tauri-plugin-sql in the app and node:sqlite in tests. */
export interface Db {
  execute(sql: string, params?: unknown[]): Promise<void>;
  select<T>(sql: string, params?: unknown[]): Promise<T[]>;
}
