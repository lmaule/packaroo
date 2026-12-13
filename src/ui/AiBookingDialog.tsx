import { useEffect, useState } from "react";
import { extractBookings, MAX_EMAIL } from "../ai/extractBookings";
import type { BookingDraft } from "../ai/extractBookings";
import { getApiKey } from "../ai/keystore";
import { ExtrasRepo } from "../domain/extras";
import { formatDate } from "../domain/dates";
import type { Trip, TripRepo } from "../domain/trips";

/** Reads a pasted confirmation email into bookings. Nothing is saved until the person ticks and confirms. */
export function AiBookingDialog({ repo, trip, onDone, onClose, onNeedKey }: {
  repo: TripRepo; trip: Trip; onDone: () => void; onClose: () => void; onNeedKey: () => void;
}) {
  const [pasted, setPasted] = useState("");
  const [key, setKey] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [drafts, setDrafts] = useState<BookingDraft[] | null>(null);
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
      const out = await extractBookings(key, pasted);
      setDrafts(out);
      setKeep(out.map(() => true));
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
      for (const [i, d] of drafts.entries()) if (keep[i]) await extras.addBooking(trip.id, d);
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  };

  const chosen = keep.filter(Boolean).length;
  return (
    <div role="dialog" aria-modal="true" aria-label="Add bookings from an email" className="fixed inset-0 z-30 grid place-items-center bg-black/30 p-4">
      <div className="flex max-h-full w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-[20px] bg-panel p-6 text-sm shadow-card">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Add bookings from an email</h2>
          <button type="button" onClick={onClose} className="rounded-full px-3 py-1 font-semibold text-ink-soft hover:bg-accent-tint">Close</button>
        </div>
        {key === null && (
          <p role="status" className="rounded-lg bg-accent-tint p-3">Add your Claude API key first. <button type="button" onClick={() => { onClose(); onNeedKey(); }} className="font-semibold underline">Open settings</button></p>
        )}
        {!drafts && (
          <form onSubmit={run} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 font-semibold">Paste the confirmation email
              <textarea value={pasted} onChange={(e) => setPasted(e.target.value)} rows={8} maxLength={MAX_EMAIL} className="w-full rounded-lg border border-line bg-field px-3 py-2 text-sm font-normal text-ink outline-none focus:border-accent" />
            </label>
            <p className="text-xs text-ink-soft">The pasted text, including any booking reference in it, is sent to Claude (up to {MAX_EMAIL.toLocaleString()} characters). Remove anything private you don't want sent.</p>
            <button type="submit" disabled={busy || !key || !pasted.trim()} className="rounded-full bg-accent px-4 py-2 font-semibold text-on-accent disabled:opacity-60">{busy ? "Reading…" : "Read the email"}</button>
          </form>
        )}
        {drafts && (
          <div className="flex flex-col gap-3">
            <p className="text-ink-soft">Check these against the email. Anything Claude couldn't find is left blank.</p>
            <ul className="flex flex-col gap-2">
              {drafts.map((d, i) => (
                <li key={i} className="flex gap-3 rounded-lg border border-line p-3">
                  <input type="checkbox" id={`bk-${i}`} checked={keep[i] ?? false} onChange={(e) => setKeep(keep.map((k, j) => (j === i ? e.target.checked : k)))} className="mt-1" />
                  <label htmlFor={`bk-${i}`} className="flex-1">
                    <span className="font-semibold">{d.title}</span>
                    <span className="block text-ink-soft">{d.kind} · {d.date ? formatDate(d.date) : "no date found"} · {d.confirmation || "no reference found"}</span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <button type="button" onClick={add} disabled={busy || chosen === 0} className="rounded-full bg-accent px-4 py-2 font-semibold text-on-accent disabled:opacity-60">Add {chosen} {chosen === 1 ? "booking" : "bookings"}</button>
              <button type="button" onClick={() => setDrafts(null)} disabled={busy} className="rounded-full px-4 py-2 font-semibold text-ink-soft hover:bg-accent-tint">Back</button>
            </div>
          </div>
        )}
        {error && <p role="alert" className="text-accent">{error}</p>}
      </div>
    </div>
  );
}
