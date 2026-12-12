import type { Db } from "../db/types";

type Listener = () => void;
const listeners = new Set<Listener>();

/** Calls `fn` whenever the app writes trip data locally. Returns an unsubscribe function. */
export function onLocalWrite(fn: Listener): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

const WRITE = /^\s*(insert|update|delete)\b/i;

/** Wraps a database so app writes announce themselves. Sync itself uses the unwrapped database, so it never wakes itself up. */
export function withWriteNotify(db: Db): Db {
  return {
    select: (sql, params) => db.select(sql, params),
    async execute(sql, params) {
      await db.execute(sql, params);
      if (WRITE.test(sql)) for (const l of listeners) l();
    },
  };
}
