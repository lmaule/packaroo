import type { Db } from "../db/types";
import { SYNC_TABLES, type Row } from "../sync/tables";

export const BACKUP_FORMAT = "packaroo-backup";
export const BACKUP_VERSION = 1;

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  tables: Record<string, Row[]>;
}

/** Every row of every synced table, including soft-deleted ones, so a restore also keeps deletions. */
export async function buildBackup(db: Db, now = new Date()): Promise<Backup> {
  const tables: Record<string, Row[]> = {};
  for (const t of SYNC_TABLES) {
    const cols = [...t.columns, "updated_at", "deleted"].join(", ");
    tables[t.name] = await db.select<Row>(`SELECT ${cols} FROM ${t.name}`);
  }
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: now.toISOString(), tables };
}

/** Parses and checks a backup file. Throws a readable error for anything that is not a Packaroo backup. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file is not a Packaroo backup.");
  }
  const b = data as Partial<Backup> | null;
  if (!b || b.format !== BACKUP_FORMAT || typeof b.tables !== "object" || b.tables === null) throw new Error("That file is not a Packaroo backup.");
  if (typeof b.version !== "number" || b.version > BACKUP_VERSION) throw new Error("This backup was made by a newer version of Packaroo. Update the app first.");
  for (const t of SYNC_TABLES) {
    const rows = b.tables[t.name];
    if (rows !== undefined && !Array.isArray(rows)) throw new Error(`The backup is damaged (${t.name}).`);
  }
  return b as Backup;
}

/**
 * Merges a backup into the database. A row is written only when it is newer than the one already here (same rule as sync),
 * so restoring an old backup never undoes later work. Returns how many rows were written.
 */
export async function restoreBackup(db: Db, backup: Backup): Promise<number> {
  let written = 0;
  for (const t of SYNC_TABLES) {
    const cols = [...t.columns, "updated_at", "deleted"];
    const sets = cols.filter((c) => c !== "id").map((c) => `${c} = excluded.${c}`).join(", ");
    const sql = `INSERT INTO ${t.name} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})
      ON CONFLICT(id) DO UPDATE SET ${sets} WHERE excluded.updated_at > ${t.name}.updated_at`;
    for (const row of backup.tables[t.name] ?? []) {
      if (typeof row.id !== "string" || typeof row.updated_at !== "number") throw new Error(`The backup is damaged (${t.name}).`);
      const before = await db.select<{ updated_at: number }>(`SELECT updated_at FROM ${t.name} WHERE id = ?`, [row.id]);
      if (before.length && before[0].updated_at >= row.updated_at) continue;
      await db.execute(sql, cols.map((c) => (row[c] === undefined ? (t.booleans.includes(c) ? 0 : null) : row[c])));
      written++;
    }
  }
  return written;
}

/** Name such as packaroo-backup-2026-12-13.json */
export function backupFileName(now = new Date()): string {
  return `packaroo-backup-${now.toISOString().slice(0, 10)}.json`;
}
