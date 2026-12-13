import type { Db } from "./types";

// Every synced table carries a uuid id, updated_at (ms) and a deleted flag, so Phase 2 sync needs no schema rewrite.
const MIGRATIONS: string[] = [
  `CREATE TABLE trip (
     id TEXT PRIMARY KEY,
     title TEXT NOT NULL,
     start_date TEXT NOT NULL,
     home_currency TEXT NOT NULL DEFAULT 'USD',
     updated_at INTEGER NOT NULL,
     deleted INTEGER NOT NULL DEFAULT 0
   );
   CREATE TABLE place (
     id TEXT PRIMARY KEY,
     provider_id TEXT,
     name TEXT NOT NULL,
     lat REAL NOT NULL,
     lon REAL NOT NULL,
     category TEXT,
     address TEXT,
     updated_at INTEGER NOT NULL,
     deleted INTEGER NOT NULL DEFAULT 0
   );
   CREATE TABLE stop (
     id TEXT PRIMARY KEY,
     trip_id TEXT NOT NULL REFERENCES trip(id),
     place_id TEXT NOT NULL REFERENCES place(id),
     nights INTEGER NOT NULL CHECK (nights >= 0),
     position INTEGER NOT NULL,
     updated_at INTEGER NOT NULL,
     deleted INTEGER NOT NULL DEFAULT 0
   );
   CREATE TABLE plan_item (
     id TEXT PRIMARY KEY,
     trip_id TEXT NOT NULL REFERENCES trip(id),
     date TEXT NOT NULL,
     title TEXT NOT NULL,
     start_time TEXT,
     notes TEXT NOT NULL DEFAULT '',
     position INTEGER NOT NULL,
     updated_at INTEGER NOT NULL,
     deleted INTEGER NOT NULL DEFAULT 0
   );
   CREATE INDEX idx_stop_trip ON stop(trip_id);
   CREATE INDEX idx_plan_item_trip_date ON plan_item(trip_id, date);`,
  `CREATE TABLE leg (
     id TEXT PRIMARY KEY,
     trip_id TEXT NOT NULL REFERENCES trip(id),
     from_stop_id TEXT NOT NULL REFERENCES stop(id),
     to_stop_id TEXT NOT NULL REFERENCES stop(id),
     mode TEXT NOT NULL,
     depart_time TEXT,
     notes TEXT NOT NULL DEFAULT '',
     updated_at INTEGER NOT NULL,
     deleted INTEGER NOT NULL DEFAULT 0,
     UNIQUE (from_stop_id, to_stop_id)
   );`,
  `CREATE TABLE idea (
     id TEXT PRIMARY KEY,
     trip_id TEXT NOT NULL REFERENCES trip(id),
     title TEXT NOT NULL,
     notes TEXT NOT NULL DEFAULT '',
     updated_at INTEGER NOT NULL,
     deleted INTEGER NOT NULL DEFAULT 0
   );
   CREATE TABLE expense (
     id TEXT PRIMARY KEY,
     trip_id TEXT NOT NULL REFERENCES trip(id),
     description TEXT NOT NULL,
     category TEXT NOT NULL,
     amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
     currency TEXT NOT NULL,
     rate REAL NOT NULL CHECK (rate > 0),
     home_minor INTEGER NOT NULL,
     updated_at INTEGER NOT NULL,
     deleted INTEGER NOT NULL DEFAULT 0
   );
   CREATE INDEX idx_idea_trip ON idea(trip_id);
   CREATE INDEX idx_expense_trip ON expense(trip_id);`,
  `CREATE TABLE packing_item (
     id TEXT PRIMARY KEY,
     trip_id TEXT NOT NULL REFERENCES trip(id),
     label TEXT NOT NULL,
     checked INTEGER NOT NULL DEFAULT 0,
     updated_at INTEGER NOT NULL,
     deleted INTEGER NOT NULL DEFAULT 0
   );
   CREATE TABLE booking (
     id TEXT PRIMARY KEY,
     trip_id TEXT NOT NULL REFERENCES trip(id),
     kind TEXT NOT NULL,
     title TEXT NOT NULL,
     date TEXT,
     confirmation TEXT NOT NULL DEFAULT '',
     updated_at INTEGER NOT NULL,
     deleted INTEGER NOT NULL DEFAULT 0
   );
   CREATE INDEX idx_packing_trip ON packing_item(trip_id);
   CREATE INDEX idx_booking_trip ON booking(trip_id);`,
  // Sync: places need their trip so the cloud can limit them to its members. sync_meta holds push/pull cursors.
  `ALTER TABLE place ADD COLUMN trip_id TEXT;
   UPDATE place SET trip_id = (SELECT s.trip_id FROM stop s WHERE s.place_id = place.id LIMIT 1);
   CREATE TABLE sync_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);`,
  // Kept although voting and who-owes-who were removed from the app: databases already at version 6 must not have later migrations skipped.
  // Voting and who-owes-who. `member` is a local cache of who can see each trip (refreshed from the cloud, never pushed).
  `CREATE TABLE idea_vote (
     id TEXT PRIMARY KEY,
     trip_id TEXT NOT NULL REFERENCES trip(id),
     idea_id TEXT NOT NULL REFERENCES idea(id),
     user_id TEXT NOT NULL,
     updated_at INTEGER NOT NULL,
     deleted INTEGER NOT NULL DEFAULT 0
   );
   CREATE INDEX idx_vote_idea ON idea_vote(idea_id);
   ALTER TABLE expense ADD COLUMN paid_by TEXT;
   CREATE TABLE member (
     trip_id TEXT NOT NULL,
     user_id TEXT NOT NULL,
     email TEXT NOT NULL,
     PRIMARY KEY (trip_id, user_id)
   );`,
  // Packing categories. Existing items keep category_id NULL and show under "Other".
  `CREATE TABLE packing_category (
     id TEXT PRIMARY KEY,
     trip_id TEXT NOT NULL REFERENCES trip(id),
     name TEXT NOT NULL,
     icon TEXT NOT NULL,
     position INTEGER NOT NULL DEFAULT 0,
     updated_at INTEGER NOT NULL,
     deleted INTEGER NOT NULL DEFAULT 0
   );
   ALTER TABLE packing_item ADD COLUMN category_id TEXT;
   CREATE INDEX idx_packing_category_trip ON packing_category(trip_id);`,
  // On the trip: plans can be ticked off, and the journal keeps one text entry per note. Photos stay on this computer only (not synced).
  `ALTER TABLE plan_item ADD COLUMN done INTEGER NOT NULL DEFAULT 0;
   CREATE TABLE journal_entry (
     id TEXT PRIMARY KEY,
     trip_id TEXT NOT NULL REFERENCES trip(id),
     date TEXT NOT NULL,
     body TEXT NOT NULL,
     updated_at INTEGER NOT NULL,
     deleted INTEGER NOT NULL DEFAULT 0
   );
   CREATE INDEX idx_journal_trip ON journal_entry(trip_id, date);
   CREATE TABLE journal_photo (
     id TEXT PRIMARY KEY,
     entry_id TEXT NOT NULL,
     trip_id TEXT NOT NULL,
     data TEXT NOT NULL,
     created_at INTEGER NOT NULL
   );
   CREATE INDEX idx_journal_photo_entry ON journal_photo(entry_id);`,
];

const inFlight = new WeakMap<Db, Promise<void>>();

/** Brings the database up to date. Concurrent calls for the same database share one run, so tables are never created twice. */
export function migrate(db: Db): Promise<void> {
  let run = inFlight.get(db);
  if (!run) {
    run = runMigrations(db);
    inFlight.set(db, run);
  }
  return run;
}

async function runMigrations(db: Db): Promise<void> {
  const [row] = await db.select<{ user_version: number }>("PRAGMA user_version");
  const current = row?.user_version ?? 0;
  for (let v = current; v < MIGRATIONS.length; v++) {
    for (const stmt of MIGRATIONS[v].split(";").map((s) => s.trim()).filter(Boolean)) {
      await db.execute(stmt);
    }
    // PRAGMA does not accept bound parameters; v is a trusted loop counter.
    await db.execute(`PRAGMA user_version = ${v + 1}`);
  }
}
