import type { SupabaseClient } from "@supabase/supabase-js";
import type { Db } from "../db/types";

export interface Member {
  userId: string;
  email: string;
  role: "owner" | "editor";
}
export interface Sharing {
  members: Member[];
  pending: string[];
}

export function validateEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("That doesn't look like an email address.");
  return email;
}

export async function loadSharing(client: SupabaseClient, tripId: string): Promise<Sharing> {
  const [m, inv] = await Promise.all([
    client.from("trip_member").select("user_id, role").eq("trip_id", tripId),
    client.from("trip_invite").select("email").eq("trip_id", tripId),
  ]);
  if (m.error) throw new Error(m.error.message);
  if (inv.error) throw new Error(inv.error.message);
  const ids = (m.data ?? []).map((r) => r.user_id as string);
  const p = ids.length ? await client.from("profile").select("user_id, email").in("user_id", ids) : { data: [], error: null };
  if (p.error) throw new Error(p.error.message);
  const emails = new Map((p.data ?? []).map((r) => [r.user_id as string, r.email as string]));
  return {
    members: (m.data ?? []).map((r) => ({ userId: r.user_id as string, role: r.role as Member["role"], email: emails.get(r.user_id as string) ?? "Unknown" })),
    pending: (inv.data ?? []).map((r) => r.email as string),
  };
}

/** Returns "joined" when the person already has an account, or "pending" when they will join at their first sign-in. */
export async function inviteMember(client: SupabaseClient, tripId: string, email: string): Promise<"joined" | "pending"> {
  const { data, error } = await client.rpc("invite_member", { p_trip: tripId, p_email: validateEmail(email) });
  if (error) throw new Error(error.message);
  return data as "joined" | "pending";
}

export async function removeMember(client: SupabaseClient, tripId: string, userId: string): Promise<void> {
  const { error } = await client.rpc("remove_member", { p_trip: tripId, p_user: userId });
  if (error) throw new Error(error.message);
}

/** Copies "who is on each of my trips" into the local `member` table, so balances and votes work offline. Returns true if anything changed. */
export async function refreshMembers(client: SupabaseClient, db: Db): Promise<boolean> {
  const m = await client.from("trip_member").select("trip_id, user_id");
  if (m.error) throw new Error(m.error.message);
  const p = await client.from("profile").select("user_id, email");
  if (p.error) throw new Error(p.error.message);
  const emails = new Map((p.data ?? []).map((r) => [r.user_id as string, r.email as string]));
  const rows = (m.data ?? []).map((r) => [r.trip_id as string, r.user_id as string, emails.get(r.user_id as string) ?? "Unknown"] as const);
  const key = (r: readonly string[]) => r.join("|");
  const before = (await db.select<{ trip_id: string; user_id: string; email: string }>("SELECT trip_id, user_id, email FROM member")).map((r) => `${r.trip_id}|${r.user_id}|${r.email}`).sort();
  const after = rows.map(key).sort();
  if (before.join("\n") === after.join("\n")) return false;
  await db.execute("DELETE FROM member");
  for (const r of rows) await db.execute("INSERT INTO member (trip_id, user_id, email) VALUES (?, ?, ?)", [...r]);
  return true;
}
