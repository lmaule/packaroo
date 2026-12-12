import Database from "@tauri-apps/plugin-sql";
import type { Db } from "./types";

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

let opening: Promise<Db> | null = null;

/** One shared connection for the whole app (React StrictMode runs effects twice in development). */
export function openTauriDb(): Promise<Db> {
  opening ??= open();
  return opening;
}

async function open(): Promise<Db> {
  const d = await Database.load("sqlite:waymark.db");
  return {
    async execute(sql, params = []) {
      await d.execute(sql, params);
    },
    select: <T,>(sql: string, params: unknown[] = []) => d.select<T[]>(sql, params),
  };
}
