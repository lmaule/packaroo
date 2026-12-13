import { useEffect, useState } from "react";
import { getApiKey } from "../ai/keystore";
import { importPlaces, MAX_TEXT } from "../ai/importPlaces";
import type { PlaceDraft } from "../ai/importPlaces";
import { ExtrasRepo } from "../domain/extras";
import { searchPlaces } from "../domain/geocode";
import type { Trip, TripRepo } from "../domain/trips";

/** Pulls places out of pasted text (an article, a list, a chat) and adds the ticked ones to Ideas, each checked on the map first. */
export function AiImportDialog({ repo, trip, onDone, onClose, onNeedKey }: {
  repo: TripRepo; trip: Trip; onDone: () => void; onClose: () => void; onNeedKey: () => void;
}) {
  const [pasted, setPasted] = useState("");
  const [key, setKey] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [drafts, setDrafts] = useState<PlaceDraft[] | null>(null);
  const [keep, setKeep] = useState<boolean[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getApiKey().then(setKey).catch(() => setKey(null));
  }, []);

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!key) return;
    setBusy(true);
    setError(null);
    try {
      const out = await importPlaces(key, pasted, (q) => searchPlaces(q));
      setDrafts(out);
      setKeep(out.map((d) => d.place !== null));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const add = async () => {
    if (!drafts) return;
    setBusy(true);
    try {
      const extras = new ExtrasRepo(repo.db);
      for (const [i, d] of drafts.entries()) {
        if (keep[i] && d.place) await extras.addIdea(trip.id, d.place.name, [d.place.address, d.why].filter(Boolean).join(" · "));
      }
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  };

  const chosen = keep.filter(Boolean).length;
  return (
    <div role="dialog" aria-modal="true" aria-label="Import places" className="fixed inset-0 z-30 grid place-items-center bg-black/30 p-4">
      <div className="flex max-h-full w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-[20px] bg-panel p-6 text-sm shadow-card">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Import places from text</h2>
          <button type="button" onClick={onClose} className="rounded-full px-3 py-1 font-semibold text-ink-soft hover:bg-accent-tint">Close</button>
        </div>
        {key === null && (
          <p role="status" className="rounded-lg bg-accent-tint p-3">Add your Claude API key first. <button type="button" onClick={() => { onClose(); onNeedKey(); }} className="font-semibold underline">Open settings</button></p>
        )}
        {!drafts && (
          <form onSubmit={run} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 font-semibold">Paste an article, list or message
              <textarea value={pasted} onChange={(e) => setPasted(e.target.value)} rows={8} maxLength={MAX_TEXT} placeholder="Copy the text of a web page or a message from a friend and paste it here" className="w-full rounded-lg border border-line bg-field px-3 py-2 text-sm font-normal text-ink outline-none focus:border-accent" />
            </label>
            <p className="text-xs text-ink-soft">Links aren't opened. Copy the page's text instead. The text is sent to Claude, up to {MAX_TEXT.toLocaleString()} characters.</p>
            <button type="submit" disabled={busy || !key || !pasted.trim()} className="rounded-full bg-accent px-4 py-2 font-semibold text-on-accent disabled:opacity-60">{busy ? "Reading…" : "Find places"}</button>
          </form>
        )}
        {drafts && (
          <div className="flex flex-col gap-3">
            <p className="text-ink-soft">They'll be added to Ideas. Every place was looked up on the map; check the address is the one you mean.</p>
            <ul className="flex flex-col gap-2">
              {drafts.map((d, i) => (
                <li key={i} className="flex gap-3 rounded-lg border border-line p-3">
                  <input type="checkbox" id={`imp-${i}`} checked={keep[i] ?? false} disabled={!d.place} onChange={(e) => setKeep(keep.map((k, j) => (j === i ? e.target.checked : k)))} className="mt-1" />
                  <label htmlFor={`imp-${i}`} className="flex-1">
                    <span className="font-semibold">{d.place?.name ?? d.name}</span>
                    {d.place?.address && <span className="block text-xs text-ink-soft">{d.place.address}</span>}
                    {d.why && <span className="block text-ink-soft">{d.why}</span>}
                    {!d.place && <span className="block font-semibold text-accent">Couldn't find "{d.name}" on the map, so it can't be added.</span>}
                  </label>
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <button type="button" onClick={add} disabled={busy || chosen === 0} className="rounded-full bg-accent px-4 py-2 font-semibold text-on-accent disabled:opacity-60">Add {chosen} to Ideas</button>
              <button type="button" onClick={() => setDrafts(null)} disabled={busy} className="rounded-full px-4 py-2 font-semibold text-ink-soft hover:bg-accent-tint">Back</button>
            </div>
          </div>
        )}
        {error && <p role="alert" className="text-accent">{error}</p>}
      </div>
    </div>
  );
}
