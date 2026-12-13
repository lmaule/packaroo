import { useEffect, useState } from "react";
import { checkForUpdate, type AvailableUpdate } from "./updater";

/** Checks once at launch and offers to install a newer version. Failures (offline, no release yet) stay silent. */
export function UpdateBanner({ check = checkForUpdate }: { check?: () => Promise<AvailableUpdate | null> }) {
  const [update, setUpdate] = useState<AvailableUpdate | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    check().then(setUpdate).catch(() => {});
  }, [check]);

  if (!update || dismissed) return null;

  const install = async () => {
    setBusy(true);
    setError(null);
    try {
      await update.install();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The update could not be installed.");
      setBusy(false);
    }
  };

  return (
    <div role="status" className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-full bg-panel px-5 py-2 text-sm shadow-card">
      <span>{error ?? `Packaroo ${update.version} is ready.`}</span>
      <button type="button" onClick={install} disabled={busy} className="rounded-full bg-accent px-4 py-1.5 font-semibold text-on-accent disabled:opacity-60">
        {busy ? "Updating…" : error ? "Try again" : "Update and restart"}
      </button>
      {!busy && <button type="button" onClick={() => setDismissed(true)} className="rounded-full px-3 py-1 font-semibold text-ink-soft hover:bg-accent-tint">Later</button>}
    </div>
  );
}
