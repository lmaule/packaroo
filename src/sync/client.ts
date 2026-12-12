import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

let client: SupabaseClient | null | undefined;

/** The Supabase client, or null when this build has no cloud settings. The app then works fully offline with no account. */
export function getClient(): SupabaseClient | null {
  if (client === undefined) client = url && key ? createClient(url, key) : null;
  return client;
}
