import { useEffect, useState } from "react";
import { TripRepo } from "../domain/trips";
import { migrate } from "../db/migrate";
import { isTauri, openTauriDb } from "../db/tauri";
import type { Db } from "../db/types";

export type RepoState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; repo: TripRepo };

export function useRepo(injected?: Db): RepoState {
  const [state, setState] = useState<RepoState>({ status: "loading" });
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!injected && !isTauri()) throw new Error("Waymark stores trips on your computer. Start it with `npm run tauri dev`.");
        const db = injected ?? (await openTauriDb());
        if (!injected) await migrate(db);
        if (!cancelled) setState({ status: "ready", repo: new TripRepo(db) });
      } catch (e) {
        if (!cancelled) setState({ status: "error", message: e instanceof Error ? e.message : String(e) });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [injected]);
  return state;
}
