import { useState } from "react";
import { CURRENCIES } from "../domain/extras";
import { formatDate } from "../domain/dates";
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
              <button type="button" onClick={() => onOpen(t)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-field">
                <span className="num" aria-hidden="true">{t.title.slice(0, 1).toUpperCase()}</span>
                <span>
                  <span className="block text-[15px] font-semibold">{t.title}</span>
                  <span className="block text-[13px] text-ink-soft">Starts {formatDate(t.startDate)}</span>
                </span>
              </button>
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
