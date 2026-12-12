import type { DatabaseSync as Sqlite } from "node:sqlite";
import type { Db } from "./db/types";
import { migrate } from "./db/migrate";

/** In-memory SQLite for tests, behind the same interface the app uses. */
export async function createTestDb(): Promise<Db> {
  // Loaded at runtime because Vite cannot bundle node:sqlite.
  const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");
  const raw: Sqlite = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys = ON");
  const db: Db = {
    async execute(sql, params = []) {
      raw.prepare(sql).run(...(params as never[]));
    },
    async select<T>(sql: string, params: unknown[] = []) {
      return raw.prepare(sql).all(...(params as never[])) as T[];
    },
  };
  await migrate(db);
  return db;
}
