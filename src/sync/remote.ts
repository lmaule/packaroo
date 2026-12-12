import type { SupabaseClient } from "@supabase/supabase-js";
import type { Remote } from "./engine";
import type { Row } from "./tables";

export class SupabaseRemote implements Remote {
  constructor(private readonly client: SupabaseClient) {}

  async push(table: string, rows: Row[]): Promise<void> {
    if (!rows.length) return;
    const { error } = await this.client.from(table).upsert(rows, { onConflict: "id" });
    if (error) throw new Error(`Could not upload ${table}: ${error.message}`);
  }

  async pull(table: string, afterSeq: number, limit: number): Promise<(Row & { seq: number })[]> {
    const { data, error } = await this.client.from(table).select("*").gt("seq", afterSeq).order("seq").limit(limit);
    if (error) throw new Error(`Could not download ${table}: ${error.message}`);
    // owner_id is cloud-only bookkeeping; seq is kept for the cursor.
    return (data ?? []).map((r: Record<string, unknown>) => {
      const { owner_id: _owner, ...rest } = r;
      return rest as Row & { seq: number };
    });
  }
}
