import { useState } from "react";
import { CURRENCIES, ExtrasRepo } from "../domain/extras";
import { formatDate } from "../domain/dates";
import type { Trip, TripRepo } from "../domain/trips";

export function TripList({ repo, trips, onChange, onOpen }: { repo: TripRepo; trips: Trip[]; onChange: () => void; onOpen: (t: Trip) => void }) {
  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [currency, setCurrency] = useState("USD");
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  async function remove(t: Trip) {
    try {
      await repo.deleteTrip(t.id);
      setConfirming(null);
      setError(null);
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the trip.");
    }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    try {
      const t = await repo.createTrip({ title, startDate, homeCurrency: currency });
      await new ExtrasRepo(repo.db).seedPackingDefaults(t.id);
      setTitle("");
      setError(null);
      onChange();
      onOpen(t);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the trip.");
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div>
        <p className="eyebrow">Welcome back</p>
        <h2 className="mt-1 text-[22px] font-bold leading-tight">Your trips</h2>
      </div>
      {trips.length === 0 ? (
        <p className="text-sm text-ink-soft">No trips yet. Name your first one below.</p>
      ) : (
        <ul className="-mr-2 flex min-h-0 flex-col gap-1 overflow-y-auto pr-2">
          {trips.map((t) => (
            <li key={t.id}>
              {confirming === t.id ? (
                <div role="group" aria-label={`Delete ${t.title}?`} className="rounded-xl bg-accent-tint p-3 text-sm">
                  <p className="font-semibold">Delete "{t.title}"?</p>
                  <p className="mt-1 text-ink-soft">Its stops, plans, budget and bookings go with it. If you own a shared trip, it disappears for everyone. If someone else owns it, it is only removed from this computer.</p>
                  <div className="mt-2 flex gap-2">
                    <button type="button" onClick={() => remove(t)} className="btn btn-primary">Delete trip</button>
                    <button type="button" onClick={() => setConfirming(null)} className="btn">Keep it</button>
                  </div>
                </div>
              ) : (
                <div className="group/trip flex items-center gap-1">
                  <button type="button" onClick={() => onOpen(t)} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-2 text-left hover:bg-field">
                    <span className="num" aria-hidden="true">{t.title.slice(0, 1).toUpperCase()}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold">{t.title}</span>
                      <span className="block text-[13px] text-ink-soft">Starts {formatDate(t.startDate)}</span>
                    </span>
                  </button>
                  <button type="button" aria-label={`Delete ${t.title}`} onClick={() => setConfirming(t.id)} className="btn btn-quiet opacity-0 focus-visible:opacity-100 group-hover/trip:opacity-100">Delete</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={create} className="mt-auto flex flex-col gap-3 border-t border-line pt-4">
        <label className="label">Trip name
          <input value={title} onChange={(e) => setTitle(e.target.value)} className="field" placeholder="Japan in spring" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="label">Start date
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="field" />
          </label>
          <label className="label">Home currency
            <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="field">
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        {error && <p role="alert" className="text-sm font-semibold text-accent">{error}</p>}
        <button type="submit" className="btn btn-primary">Start a trip</button>
      </form>
    </div>
  );
}
