import { useEffect, useState } from "react";
import { ClaudeError } from "../ai/claude";
import { getApiKey } from "../ai/keystore";
import { draftRoute } from "../ai/itinerary";
import type { Brief, Draft } from "../ai/itinerary";
import { searchPlaces } from "../domain/geocode";
import type { Stop, Trip, TripRepo } from "../domain/trips";

/** Asks Claude for a route, shows it as a draft with every place checked against the map, and adds only what the person keeps. */
export function AiPlanDialog({ repo, trip, stops, onDone, onClose, onNeedKey }: {
  repo: TripRepo; trip: Trip; stops: Stop[]; onDone: () => void; onClose: () => void; onNeedKey: () => void;
}) {
  const [wish, setWish] = useState("");
  const [nights, setNights] = useState(7);
  const [key, setKey] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [keep, setKeep] = useState<boolean[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getApiKey().then(setKey).catch(() => setKey(null));
  }, []);

  const generate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!key) return;
    setBusy(true);
    setError(null);
    try {
      const brief: Brief = { wish, totalNights: nights, alreadyThere: stops.map((s) => s.place.name) };
      const out = await draftRoute(key, brief, searchPlaces);
      setDrafts(out);
      setKeep(out.map((d) => d.place !== null));
    } catch (err) {
      setError(err instanceof ClaudeError || err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const add = async () => {
    if (!drafts) return;
    setBusy(true);
    try {
      for (const [i, d] of drafts.entries()) if (keep[i] && d.place) await repo.addStop(trip.id, d.place, d.nights);
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  };

  const field = "w-full rounded-lg border border-line bg-field px-3 py-2 text-sm text-ink outline-none focus:border-accent";
  const chosen = keep.filter(Boolean).length;
  return (
    <div role="dialog" aria-modal="true" aria-label="Plan with AI" className="fixed inset-0 z-30 grid place-items-center bg-black/30 p-4">
      <div className="flex max-h-full w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-[20px] bg-panel p-6 text-sm shadow-card">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Plan the route with AI</h2>
          <button type="button" onClick={onClose} className="rounded-full px-3 py-1 font-semibold text-ink-soft hover:bg-accent-tint">Close</button>
        </div>
        {key === null && (
          <p role="status" className="rounded-lg bg-accent-tint p-3">Add your Claude API key first. <button type="button" onClick={() => { onClose(); onNeedKey(); }} className="font-semibold underline">Open settings</button></p>
        )}
        {!drafts && (
          <form onSubmit={generate} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 font-semibold">What do you want from this trip?
              <textarea value={wish} onChange={(e) => setWish(e.target.value)} rows={3} maxLength={600} placeholder="Two adults and two kids, love food and trains, slow pace, starting in Tokyo" className={field} />
            </label>
            <label className="flex flex-col gap-1 font-semibold">Nights to plan
              <input type="number" min={1} max={60} value={nights} onChange={(e) => setNights(Math.max(1, Math.min(60, Number(e.target.value) || 1)))} className={field} />
            </label>
            <button type="submit" disabled={busy || !key} className="rounded-full bg-accent px-4 py-2 font-semibold text-on-accent disabled:opacity-60">{busy ? "Planning…" : "Draft a route"}</button>
          </form>
        )}
        {drafts && (
          <div className="flex flex-col gap-3">
            <p className="text-ink-soft">Draft only. Nothing is added until you choose. Every stop was looked up on the map.</p>
            <ul className="flex flex-col gap-2">
              {drafts.map((d, i) => (
                <li key={i} className="flex gap-3 rounded-lg border border-line p-3">
                  <input type="checkbox" id={`draft-${i}`} checked={keep[i] ?? false} disabled={!d.place} onChange={(e) => setKeep(keep.map((k, j) => (j === i ? e.target.checked : k)))} className="mt-1" />
                  <label htmlFor={`draft-${i}`} className="flex-1">
                    <span className="font-semibold">{d.place?.name ?? d.query}</span> · {d.nights} {d.nights === 1 ? "night" : "nights"}
                    {d.place?.address && <span className="block text-xs text-ink-soft">{d.place.address}</span>}
                    {d.why && <span className="block text-ink-soft">{d.why}</span>}
                    {!d.place && <span className="block font-semibold text-accent">Couldn't find "{d.query}" on the map, so it can't be added.</span>}
                  </label>
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <button type="button" onClick={add} disabled={busy || chosen === 0} className="rounded-full bg-accent px-4 py-2 font-semibold text-on-accent disabled:opacity-60">Add {chosen} {chosen === 1 ? "stop" : "stops"}</button>
              <button type="button" onClick={() => setDrafts(null)} disabled={busy} className="rounded-full px-4 py-2 font-semibold text-ink-soft hover:bg-accent-tint">Try again</button>
            </div>
          </div>
        )}
        {error && <p role="alert" className="text-accent">{error}</p>}
      </div>
    </div>
  );
}
