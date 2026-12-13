import { isTauri } from "../db/tauri";

export interface AvailableUpdate {
  version: string;
  notes: string | null;
  /** Downloads, installs and restarts the app. */
  install: () => Promise<void>;
}

/** Asks GitHub Releases whether a newer signed build exists. Returns null when up to date or outside the desktop app. */
export async function checkForUpdate(): Promise<AvailableUpdate | null> {
  if (!isTauri()) return null;
  const { check } = await import("@tauri-apps/plugin-updater");
  const update = await check();
  if (!update) return null;
  return {
    version: update.version,
    notes: update.body ?? null,
    install: async () => {
      await update.downloadAndInstall();
      const { relaunch } = await import("@tauri-apps/plugin-process");
      await relaunch();
    },
  };
}
