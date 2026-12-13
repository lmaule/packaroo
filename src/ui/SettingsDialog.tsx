import { useEffect, useState } from "react";
import { testKey } from "../ai/claude";
import { backupFileName, buildBackup, parseBackup, restoreBackup } from "../export/backup";
import { buildIcs } from "../export/calendar";
import { buildPrintableHtml, downloadText, printHtml } from "../export/printable";
import { ExtrasRepo } from "../domain/extras";
import type { Trip, TripRepo } from "../domain/trips";
import type { SyncState } from "../sync/useSync";
import { clearApiKey, getApiKey, keyStoreAvailable, looksLikeKey, maskKey, saveApiKey } from "../ai/keystore";

/** Settings for the AI features: the person's own Claude API key, kept in the operating system's secure storage. */
export function SettingsDialog({ signedIn, onClose, onKeyChange, repo, trip, sync, onRestored }: {
  signedIn: boolean; onClose: () => void; onKeyChange: (hasKey: boolean) => void;
  repo?: TripRepo | null; trip?: Trip | null; sync?: SyncState; onRestored?: () => void;
}) {
  const [confirmText, setConfirmText] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const available = keyStoreAvailable();

  useEffect(() => {
    if (available) getApiKey().then(setSaved).catch((e) => setNote({ ok: false, text: String(e) }));
  }, [available]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setNote(null);
    try {
      await fn();
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!looksLikeKey(draft)) return setNote({ ok: false, text: "That doesn't look like a Claude API key. It starts with sk-ant-." });
    const key = draft.trim();
    void run(async () => {
      await testKey(key);
      await saveApiKey(key);
      setSaved(key);
      setDraft("");
      onKeyChange(true);
      setNote({ ok: true, text: "Key works and is saved." });
    });
  };

  const remove = () =>
    run(async () => {
      await clearApiKey();
      setSaved(null);
      onKeyChange(false);
      setNote({ ok: true, text: "Key removed from this computer." });
    });

  const exportTrip = (kind: "ics" | "pdf") =>
    run(async () => {
      if (!repo || !trip) return;
      const [stops, items, bookings] = await Promise.all([repo.listStops(trip.id), repo.listPlanItems(trip.id), new ExtrasRepo(repo.db).listBookings(trip.id)]);
      if (kind === "ics") downloadText(`${trip.title}.ics`.replace(/[\\/:*?"<>|]/g, "_"), buildIcs(trip, stops, items, bookings), "text/calendar");
      else printHtml(buildPrintableHtml(trip, stops, items, bookings));
    });

  const backUp = () =>
    run(async () => {
      if (!repo) return;
      downloadText(backupFileName(), JSON.stringify(await buildBackup(repo.db), null, 2), "application/json");
      setNote({ ok: true, text: "Backup saved to your downloads." });
    });

  const restore = (file: File | undefined) => {
    if (!file || !repo) return;
    void run(async () => {
      const n = await restoreBackup(repo.db, parseBackup(await file.text()));
      onRestored?.();
      setNote({ ok: true, text: n ? `Restored ${n} items from the backup.` : "Nothing to restore: everything in that backup is already here." });
    });
  };

  const deleteAccount = () =>
    run(async () => {
      if (!sync?.client) return;
      const { error } = await sync.client.rpc("delete_my_account");
      if (error) throw new Error(error.message);
      await sync.signOut();
      onClose();
    });

  const button = "rounded-full bg-accent-tint px-4 py-1.5 font-semibold text-accent disabled:opacity-60";
  const field = "w-full rounded-lg border border-line bg-field px-3 py-2 text-sm text-ink outline-none focus:border-accent";
  return (
    <div role="dialog" aria-modal="true" aria-label="Settings" className="fixed inset-0 z-30 grid place-items-center bg-black/30 p-4">
      <div className="flex w-full max-w-md flex-col gap-4 max-h-[90vh] overflow-y-auto rounded-[20px] bg-panel p-6 text-sm shadow-card">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Settings</h2>
          <button type="button" onClick={onClose} className="rounded-full px-3 py-1 font-semibold text-ink-soft hover:bg-accent-tint">Close</button>
        </div>
        <section aria-labelledby="ai-heading" className="flex flex-col gap-3">
          <h3 id="ai-heading" className="font-bold">AI planning</h3>
          <p className="text-ink-soft">Packaroo uses your own Claude API key, so you pay Anthropic directly for what you use. Get one at console.anthropic.com. The key stays in this computer's secure storage and is sent only to Anthropic.</p>
          {!signedIn && <p role="status" className="rounded-lg bg-accent-tint p-3">AI features need an account. Sign in from the top bar first.</p>}
          {!available && <p role="status" className="rounded-lg bg-accent-tint p-3">The key can only be stored in the desktop app.</p>}
          {available && saved && (
            <div className="flex items-center justify-between gap-3">
              <p>Saved key: <strong>{maskKey(saved)}</strong></p>
              <button type="button" onClick={remove} disabled={busy} className="rounded-full px-4 py-1.5 font-semibold text-ink-soft hover:bg-accent-tint disabled:opacity-60">Remove</button>
            </div>
          )}
          {available && (
            <form onSubmit={save} className="flex flex-col gap-3">
              <label className="flex flex-col gap-1 font-semibold">{saved ? "Replace key" : "Claude API key"}
                <input type="password" autoComplete="off" spellCheck={false} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="sk-ant-…" className={field} />
              </label>
              <button type="submit" disabled={busy || !draft} className="rounded-full bg-accent px-4 py-2 font-semibold text-on-accent disabled:opacity-60">{busy ? "Checking…" : "Test and save"}</button>
            </form>
          )}
        </section>
        {note && <p role={note.ok ? "status" : "alert"} className={note.ok ? "text-ink" : "text-accent"}>{note.text}</p>}
        {repo && (
          <section aria-labelledby="data-heading" className="flex flex-col gap-3">
            <h3 id="data-heading" className="font-bold">Your data</h3>
            <p className="text-ink-soft">Trips live on this computer. A backup file holds all of them; restoring it only adds what is newer than what you already have.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={backUp} disabled={busy} className={button}>Back up all trips</button>
              <label className={`${button} cursor-pointer`}>Restore from backup
                <input type="file" accept="application/json,.json" className="sr-only" disabled={busy} onChange={(e) => { restore(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            </div>
            {trip && (
              <div className="flex flex-col gap-2">
                <p className="font-semibold">Export “{trip.title}”</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => exportTrip("ics")} disabled={busy} className={button}>Calendar (.ics)</button>
                  <button type="button" onClick={() => exportTrip("pdf")} disabled={busy} className={button}>PDF itinerary</button>
                </div>
                <p className="text-xs text-ink-soft">For the PDF, choose “Save as PDF” as the printer.</p>
              </div>
            )}
          </section>
        )}
        {sync?.email && (
          <section aria-labelledby="account-heading" className="flex flex-col gap-3">
            <h3 id="account-heading" className="font-bold">Delete account</h3>
            <p className="text-ink-soft">Removes your account and the cloud copy of trips you own. Trips shared with you stay with their owners. Copies on this computer are kept. If you still share a trip you own, remove the other people from it first.</p>
            <label className="flex flex-col gap-1 font-semibold">Type DELETE to confirm
              <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" className={field} />
            </label>
            <button type="button" onClick={deleteAccount} disabled={busy || confirmText !== "DELETE"} className="rounded-full bg-accent px-4 py-2 font-semibold text-on-accent disabled:opacity-60">Delete my account</button>
          </section>
        )}
      </div>
    </div>
  );
}
