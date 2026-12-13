export type Row = Record<string, string | number | boolean | null>;

export interface SyncTable {
  name: string;
  /** Columns shared by the local and cloud table, besides updated_at and deleted. */
  columns: string[];
  /** Columns stored as 0/1 locally and as booleans in the cloud. */
  booleans: string[];
}

/** Parents come before children, so foreign keys hold on both sides when rows arrive in this order. */
export const SYNC_TABLES: SyncTable[] = [
  { name: "trip", columns: ["id", "title", "start_date", "home_currency"], booleans: [] },
  { name: "place", columns: ["id", "trip_id", "provider_id", "name", "lat", "lon", "category", "address"], booleans: [] },
  { name: "stop", columns: ["id", "trip_id", "place_id", "nights", "position"], booleans: [] },
  { name: "plan_item", columns: ["id", "trip_id", "date", "title", "start_time", "notes", "position", "done"], booleans: ["done"] },
  { name: "journal_entry", columns: ["id", "trip_id", "date", "body"], booleans: [] },
  { name: "leg", columns: ["id", "trip_id", "from_stop_id", "to_stop_id", "mode", "depart_time", "notes"], booleans: [] },
  { name: "idea", columns: ["id", "trip_id", "title", "notes"], booleans: [] },
  { name: "expense", columns: ["id", "trip_id", "description", "category", "amount_minor", "currency", "rate", "home_minor"], booleans: [] },
  { name: "packing_category", columns: ["id", "trip_id", "name", "icon", "position"], booleans: [] },
  { name: "packing_item", columns: ["id", "trip_id", "label", "checked", "category_id"], booleans: ["checked"] },
  { name: "booking", columns: ["id", "trip_id", "kind", "title", "date", "confirmation"], booleans: [] },
];
