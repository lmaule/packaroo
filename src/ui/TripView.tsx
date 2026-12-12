import { useEffect, useRef, useState } from "react";
import { addDays, stopArrivals, tripDays } from "../domain/dates";
import { searchPlaces } from "../domain/geocode";
import type { NewPlace, PlanItem, Stop, Trip, TripRepo } from "../domain/trips";
import { STOP_COLORS } from "./MapView";

interface Props {
  repo: TripRepo;
  trip: Trip;
  stops: Stop[];
  onChange: () => void;
  onSelect: (stopId: string | null) => void;
}

export function TripView({ repo, trip, stops, onChange, onSelect }: Props) {
  const [items, setItems] = useState<PlanItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    repo.listPlanItems(trip.id).then(setItems, (e) => setError(String(e)));
  }, [repo, trip.id]);

  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      setError(null);
      onChange();
      setItems(await repo.listPlanItems(trip.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
  };

  const arrivals = stopArrivals(trip.startDate, stops);
  const days = tripDays(trip.startDate, stops);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
      <h2 className="text-lg font-bold">{trip.title}</h2>
      {error && <p role="alert" className="text-sm font-semibold text-accent">{error}</p>}
      <PlaceSearch onPick={(p) => run(() => repo.addStop(trip.id, p, 2))} />
      {stops.length === 0 ? (
        <p className="text-ink-soft">Search for a city to add your first stop.</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {stops.map((s, i) => {
            const stopDays = days.filter((d) => d.stopId === s.id);
            return (
              <li key={s.id} className="rounded-xl border border-accent-tint p-3">
                <div className="flex items-center gap-2">
                  <span className="grid h-6 w-6 place-items-center rounded-full text-xs font-bold text-white" style={{ background: STOP_COLORS[i % STOP_COLORS.length] }} aria-hidden="true">{i + 1}</span>
                  <button type="button" onClick={() => onSelect(s.id)} className="flex-1 text-left font-semibold">{s.place.name}</button>
                  <button type="button" aria-label={`Remove ${s.place.name}`} onClick={() => run(() => repo.removeStop(s.id))} className="px-2 text-ink-soft">✕</button>
                </div>
                <div className="mt-2 flex items-center gap-2 text-sm text-ink-soft">
                  <span>Arrive {arrivals.get(s.id)}</span>
                  <label className="ml-auto flex items-center gap-1">
                    Nights
                    <input type="number" min={0} max={365} value={s.nights} aria-label={`Nights in ${s.place.name}`}
                      onChange={(e) => run(() => repo.setNights(s.id, Number(e.target.value)))}
                      className="w-16 rounded-lg border border-ink-soft/40 px-2 py-1 text-ink" />
                  </label>
                </div>
                <ul className="mt-3 flex flex-col gap-2">
                  {stopDays.map((d) => (
                    <DayRow key={d.date} date={d.date} items={items.filter((it) => it.date === d.date)}
                      onAdd={(title) => run(() => repo.addPlanItem(trip.id, d.date, title))}
                      onRemove={(id) => run(() => repo.removePlanItem(id))} />
                  ))}
                </ul>
              </li>
            );
          })}
        </ol>
      )}
      {stops.length > 0 && <p className="text-sm text-ink-soft">Leaves {addDays(trip.startDate, stops.reduce((n, s) => n + s.nights, 0))}</p>}
    </div>
  );
}

function DayRow({ date, items, onAdd, onRemove }: { date: string; items: PlanItem[]; onAdd: (t: string) => void; onRemove: (id: string) => void }) {
  const [text, setText] = useState("");
  return (
    <li>
      <p className="text-sm font-semibold">{date}</p>
      <ul>
        {items.map((it) => (
          <li key={it.id} className="flex items-center justify-between py-0.5 text-sm">
            {it.title}
            <button type="button" aria-label={`Remove ${it.title}`} onClick={() => onRemove(it.id)} className="px-2 text-ink-soft">✕</button>
          </li>
        ))}
      </ul>
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) { onAdd(text); setText(""); } }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add something to do" aria-label={`Add to ${date}`}
          className="w-full rounded-lg border border-ink-soft/30 px-2 py-1 text-sm" />
      </form>
    </li>
  );
}

function PlaceSearch({ onPick }: { onPick: (p: NewPlace) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<NewPlace[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<number>(0);

  function onInput(v: string) {
    setQ(v);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      try {
        setResults(await searchPlaces(v));
        setMsg(null);
      } catch {
        setResults([]);
        setMsg("Place search needs an internet connection.");
      }
    }, 350);
  }

  return (
    <div>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Add a stop
        <input value={q} onChange={(e) => onInput(e.target.value)} placeholder="Search for a city or place" className="rounded-lg border border-ink-soft/40 px-3 py-2 font-normal" />
      </label>
      {msg && <p className="mt-1 text-sm text-ink-soft">{msg}</p>}
      <ul className="mt-1">
        {results.map((p) => (
          <li key={`${p.providerId}-${p.lat}-${p.lon}`}>
            <button type="button" onClick={() => { onPick(p); setQ(""); setResults([]); }} className="w-full rounded-lg px-3 py-2 text-left hover:bg-accent-tint">
              <span className="font-semibold">{p.name}</span>
              {p.address && <span className="block text-sm text-ink-soft">{p.address}</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
