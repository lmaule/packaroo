import Database from "@tauri-apps/plugin-sql";
import type { Db } from "./types";

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function openTauriDb(): Promise<Db> {
  const d = await Database.load("sqlite:waymark.db");
  return {
    async execute(sql, params = []) {
      await d.execute(sql, params);
    },
    select: <T,>(sql: string, params: unknown[] = []) => d.select<T[]>(sql, params),
  };
}
