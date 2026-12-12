import { useState } from "react";
import { CURRENCIES } from "../domain/extras";
import type { Trip, TripRepo } from "../domain/trips";

export function TripList({ repo, trips, onChange, onOpen }: { repo: TripRepo; trips: Trip[]; onChange: () => void; onOpen: (t: Trip) => void }) {
  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [currency, setCurrency] = useState("USD");
  const [error, setError] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    try {
      const t = await repo.createTrip({ title, startDate, homeCurrency: currency });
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
      <h2 className="text-lg font-bold">Your trips</h2>
      {trips.length === 0 ? (
        <p className="text-ink-soft">No trips yet. Name your first one below.</p>
      ) : (
        <ul className="flex min-h-0 flex-col gap-2 overflow-y-auto">
          {trips.map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => onOpen(t)} className="w-full rounded-xl bg-accent-tint px-4 py-3 text-left font-semibold hover:brightness-95 focus-visible:outline-2 focus-visible:outline-accent">
                {t.title}
                <span className="block text-sm font-normal text-ink-soft">Starts {t.startDate}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={create} className="mt-auto flex flex-col gap-3 border-t border-accent-tint pt-4">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Trip name
          <input value={title} onChange={(e) => setTitle(e.target.value)} className="rounded-lg border border-ink-soft/40 px-3 py-2 font-normal" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Start date
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="rounded-lg border border-ink-soft/40 px-3 py-2 font-normal" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Home currency
          <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="rounded-lg border border-ink-soft/40 px-3 py-2 font-normal">
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        {error && <p role="alert" className="text-sm font-semibold text-accent">{error}</p>}
        <button type="submit" className="rounded-xl bg-accent px-4 py-3 font-semibold text-on-accent">Start a trip</button>
      </form>
    </div>
  );
}
