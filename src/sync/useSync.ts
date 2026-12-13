import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Db } from "../db/types";
import { onLocalWrite } from "./changes";
import { getClient } from "./client";
import { bindSyncUser, syncOnce } from "./engine";
import { SupabaseRemote } from "./remote";
import { refreshMembers } from "./sharing";
import { SYNC_TABLES } from "./tables";

export type SyncStatus = "off" | "syncing" | "synced" | "error";

export interface SyncState {
  configured: boolean;
  email: string | null;
  status: SyncStatus;
  error: string | null;
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  syncNow(): void;
  /** Uploads pending changes and waits for the result. Used before sharing, so the cloud has the trip. */
  flush(): Promise<void>;
  client: SupabaseClient | null;
  userId: string | null;
}

const PUSH_DELAY_MS = 1500;
const POLL_MS = 60_000;

function friendly(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  return /fetch|network|offline/i.test(m) ? "Can't reach the cloud. Your changes are saved here and will upload when you're back online." : m;
}

/**
 * Optional sign-in plus background sync. With no account (or no cloud settings in the build) nothing runs.
 * `db` must be the raw database, not the write-notifying wrapper. `onRemoteChange` fires after other people's changes land locally.
 */
export function useSync(db: Db | null, onRemoteChange: () => void): SyncState {
  const client = getClient();
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<SyncStatus>("off");
  const [error, setError] = useState<string | null>(null);
  const trigger = useRef<(delay: number) => void>(() => {});
  const flushRef = useRef<() => Promise<void>>(async () => {});
  const changed = useRef(onRemoteChange);
  changed.current = onRemoteChange;

  useEffect(() => {
    if (!client) return;
    client.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = client.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [client]);

  const userId = session?.user.id ?? null;
  useEffect(() => {
    if (!client || !db || !userId) {
      setStatus("off");
      return;
    }
    const remote = new SupabaseRemote(client);
    let stopped = false;
    let current: Promise<void> | null = null;
    let again = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const run = (): Promise<void> => {
      if (current) {
        again = true;
        return current;
      }
      current = doSync().finally(() => {
        current = null;
        if (again && !stopped) {
          again = false;
          schedule(PUSH_DELAY_MS);
        }
      });
      return current;
    };
    const doSync = async () => {
      setStatus("syncing");
      try {
        await bindSyncUser(db, userId);
        const { error: claimError } = await client.rpc("claim_invites");
        if (claimError) throw new Error(claimError.message);
        const r = await syncOnce(db, remote);
        if (stopped) return;
        setError(null);
        setStatus("synced");
        const membersChanged = await refreshMembers(client, db);
        if (r.pulled > 0 || membersChanged) changed.current();
      } catch (e) {
        if (stopped) return;
        setError(friendly(e));
        setStatus("error");
        throw e;
      }
    };
    const schedule = (delay: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => void run().catch(() => {}), delay);
    };
    trigger.current = schedule;
    flushRef.current = run;

    schedule(0);
    const poll = setInterval(() => schedule(0), POLL_MS);
    const offWrites = onLocalWrite(() => schedule(PUSH_DELAY_MS));
    // Realtime tells us something changed; the pull itself is the same code path as everything else.
    let channel = client.channel(`packaroo-${userId}`);
    for (const t of SYNC_TABLES) channel = channel.on("postgres_changes", { event: "*", schema: "public", table: t.name }, () => schedule(300));
    channel = channel.on("postgres_changes", { event: "*", schema: "public", table: "trip_member" }, () => schedule(300));
    channel.subscribe();
    const goOnline = () => schedule(0);
    window.addEventListener("online", goOnline);

    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(poll);
      offWrites();
      window.removeEventListener("online", goOnline);
      void client.removeChannel(channel);
    };
  }, [client, db, userId]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!client) throw new Error("This build has no cloud settings.");
    const { error: e } = await client.auth.signInWithPassword({ email: email.trim(), password });
    if (e) throw new Error(e.message);
  }, [client]);
  const signUp = useCallback(async (email: string, password: string) => {
    if (!client) throw new Error("This build has no cloud settings.");
    const { data, error: e } = await client.auth.signUp({ email: email.trim(), password });
    if (e) throw new Error(e.message);
    if (!data.session) throw new Error("Account created. Check your email to confirm it, then sign in.");
  }, [client]);
  const signOut = useCallback(async () => {
    await client?.auth.signOut();
  }, [client]);

  return { configured: client !== null, email: session?.user.email ?? null, status, error, signIn, signUp, signOut, syncNow: () => trigger.current(0), flush: () => flushRef.current(), client, userId };
}
