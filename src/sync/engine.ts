import type { Db } from "../db/types";
import { SYNC_TABLES, type Row, type SyncTable } from "./tables";

/** The cloud side of sync. Implemented over Supabase in the app and by an in-memory fake in tests. */
export interface Remote {
  /** Inserts or updates rows. The server keeps the newer `updated_at` when a row already exists. */
  push(table: string, rows: Row[]): Promise<void>;
  /** Rows changed after `afterSeq`, oldest first, each carrying its server `seq`. */
  pull(table: string, afterSeq: number, limit: number): Promise<(Row & { seq: number })[]>;
}

export interface SyncResult {
  pushed: number;
  pulled: number;
}

const PUSH_BATCH = 200;
const PULL_BATCH = 500;

async function getMeta(db: Db, key: string): Promise<number> {
  const [r] = await db.select<{ value: string }>("SELECT value FROM sync_meta WHERE key = ?", [key]);
  return r ? Number(r.value) : 0;
}

async function setMeta(db: Db, key: string, value: number | string): Promise<void> {
  await db.execute("INSERT INTO sync_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [key, String(value)]);
}

export async function getSyncUser(db: Db): Promise<string | null> {
  const [r] = await db.select<{ value: string }>("SELECT value FROM sync_meta WHERE key = 'user'");
  return r?.value ?? null;
}

/** Cursors belong to one account. Signing in as someone else starts over, so nothing is skipped. */
export async function bindSyncUser(db: Db, userId: string): Promise<void> {
  const current = await getSyncUser(db);
  if (current === userId) return;
  await db.execute("DELETE FROM sync_meta");
  await setMeta(db, "user", userId);
}

function toRemote(t: SyncTable, row: Record<string, unknown>): Row {
  const out: Row = {};
  for (const c of [...t.columns, "updated_at"]) out[c] = row[c] as Row[string];
  for (const b of t.booleans) out[b] = Boolean(row[b]);
  out.deleted = Boolean(row.deleted);
  return out;
}

async function pushTable(db: Db, remote: Remote, t: SyncTable): Promise<number> {
  const key = `push:${t.name}`;
  const cursor = await getMeta(db, key);
  // Places that belong to no trip (data from before sync existed) cannot be shared, so they stay local.
  const extra = t.name === "place" ? " AND trip_id IS NOT NULL" : "";
  const rows = await db.select<Record<string, unknown>>(
    `SELECT ${[...t.columns, "updated_at", "deleted"].join(", ")} FROM ${t.name} WHERE updated_at > ?${extra} ORDER BY updated_at`,
    [cursor],
  );
  for (let i = 0; i < rows.length; i += PUSH_BATCH) {
    await remote.push(t.name, rows.slice(i, i + PUSH_BATCH).map((r) => toRemote(t, r)));
  }
  // Only advance once everything went through, so a failure part-way retries the whole table.
  if (rows.length) await setMeta(db, key, Math.max(...rows.map((r) => Number(r.updated_at))));
  return rows.length;
}

async function applyRow(db: Db, t: SyncTable, row: Row): Promise<boolean> {
  const cols = [...t.columns, "updated_at", "deleted"];
  const values = cols.map((c) => {
    const v = row[c];
    return typeof v === "boolean" ? (v ? 1 : 0) : (v ?? null);
  });
  if (t.name === "leg") {
    // Locally a pair of stops has one leg. If two people added one, the newer wins.
    const [clash] = await db.select<{ id: string; updated_at: number }>(
      "SELECT id, updated_at FROM leg WHERE from_stop_id = ? AND to_stop_id = ? AND id <> ?",
      [row.from_stop_id, row.to_stop_id, row.id],
    );
    if (clash) {
      if (clash.updated_at > Number(row.updated_at)) return false;
      await db.execute("DELETE FROM leg WHERE id = ?", [clash.id]);
    }
  }
  const update = cols.filter((c) => c !== "id").map((c) => `${c} = excluded.${c}`).join(", ");
  // The newer write wins; ties go to the cloud copy so every device converges.
  await db.execute(
    `INSERT INTO ${t.name} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})
     ON CONFLICT(id) DO UPDATE SET ${update} WHERE excluded.updated_at >= ${t.name}.updated_at`,
    values,
  );
  return true;
}

async function pullTable(db: Db, remote: Remote, t: SyncTable): Promise<number> {
  const key = `pull:${t.name}`;
  let cursor = await getMeta(db, key);
  let count = 0;
  for (;;) {
    const rows = await remote.pull(t.name, cursor, PULL_BATCH);
    for (const row of rows) {
      if (await applyRow(db, t, row)) count++;
      cursor = Math.max(cursor, Number(row.seq));
    }
    await setMeta(db, key, cursor);
    if (rows.length < PULL_BATCH) return count;
  }
}

/** One full sync: pull what others changed, then push what we changed. Safe to repeat; a failed run just retries. */
export async function syncOnce(db: Db, remote: Remote): Promise<SyncResult> {
  let pulled = 0;
  let pushed = 0;
  // Push first so our rows exist in the cloud before children that reference them, then pull everyone else's.
  for (const t of SYNC_TABLES) pushed += await pushTable(db, remote, t);
  for (const t of SYNC_TABLES) pulled += await pullTable(db, remote, t);
  return { pushed, pulled };
}
