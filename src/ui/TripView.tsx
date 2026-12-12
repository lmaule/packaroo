import { Fragment, useEffect, useRef, useState } from "react";
import { addDays, stopArrivals, tripDays } from "../domain/dates";
import { searchPlaces } from "../domain/geocode";
import { LEG_MODES, moveItem } from "../domain/trips";
import type { Leg, LegMode, NewPlace, PlanItem, Stop, Trip, TripRepo } from "../domain/trips";
import { BookingsPanel } from "./BookingsPanel";
import { BudgetPanel } from "./BudgetPanel";
import { IdeasPanel } from "./IdeasPanel";
import { STOP_COLORS } from "./MapView";
import { PackingPanel } from "./PackingPanel";

interface Props {
  repo: TripRepo;
  trip: Trip;
  stops: Stop[];
  onChange: () => void;
  onSelect: (stopId: string | null) => void;
}

export function TripView({ repo, trip, stops, onChange, onSelect }: Props) {
  const [items, setItems] = useState<PlanItem[]>([]);
  const [legs, setLegs] = useState<Leg[]>([]);
  const [dragStop, setDragStop] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    repo.listPlanItems(trip.id).then(setItems, (e) => setError(String(e)));
    repo.listLegs(trip.id).then(setLegs, (e) => setError(String(e)));
  }, [repo, trip.id]);

  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      setError(null);
      onChange();
      setItems(await repo.listPlanItems(trip.id));
      setLegs(await repo.listLegs(trip.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
  };

  const arrivals = stopArrivals(trip.startDate, stops);
  const days = tripDays(trip.startDate, stops);
  const moveStop = (from: number, to: number) =>
    run(() => repo.reorderStops(trip.id, moveItem(stops, from, to).map((s) => s.id)));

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
              <Fragment key={s.id}>
              {i > 0 && (
                <LegRow
                  from={stops[i - 1]}
                  to={s}
                  leg={legs.find((l) => l.fromStopId === stops[i - 1].id && l.toStopId === s.id)}
                  onSet={(mode) => run(() => (mode ? repo.setLeg(trip.id, stops[i - 1].id, s.id, mode) : repo.clearLeg(stops[i - 1].id, s.id)))}
                />
              )}
              <li
                draggable
                onDragStart={() => setDragStop(s.id)}
                onDragEnd={() => setDragStop(null)}
                onDragOver={(e) => dragStop && e.preventDefault()}
                onDrop={() => {
                  const from = stops.findIndex((x) => x.id === dragStop);
                  setDragStop(null);
                  if (from !== -1 && from !== i) moveStop(from, i);
                }}
                className="rounded-xl border border-accent-tint p-3"
              >
                <div className="flex items-center gap-2">
                  <span className="grid h-6 w-6 place-items-center rounded-full text-xs font-bold text-on-accent" style={{ background: STOP_COLORS[i % STOP_COLORS.length] }} aria-hidden="true">{i + 1}</span>
                  <button type="button" onClick={() => onSelect(s.id)} className="flex-1 text-left font-semibold">{s.place.name}</button>
                  <button type="button" aria-label={`Move ${s.place.name} up`} disabled={i === 0} onClick={() => moveStop(i, i - 1)} className="px-1 text-ink-soft disabled:opacity-30">↑</button>
                  <button type="button" aria-label={`Move ${s.place.name} down`} disabled={i === stops.length - 1} onClick={() => moveStop(i, i + 1)} className="px-1 text-ink-soft disabled:opacity-30">↓</button>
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
                      onRemove={(id) => run(() => repo.removePlanItem(id))}
                      onMove={(itemId, beforeId) => run(() => repo.movePlanItem(trip.id, itemId, d.date, beforeId))} />
                  ))}
                </ul>
              </li>
              </Fragment>
            );
          })}
        </ol>
      )}
      <IdeasPanel repo={repo} trip={trip} days={days.map((d) => d.date)} onChange={async () => setItems(await repo.listPlanItems(trip.id))} />
      <BookingsPanel repo={repo} trip={trip} />
      <PackingPanel repo={repo} trip={trip} />
      <BudgetPanel repo={repo} trip={trip} />
      {stops.length > 0 && <p className="text-sm text-ink-soft">Leaves {addDays(trip.startDate, stops.reduce((n, s) => n + s.nights, 0))}</p>}
    </div>
  );
}

function DayRow({ date, items, onAdd, onRemove, onMove }: { date: string; items: PlanItem[]; onAdd: (t: string) => void; onRemove: (id: string) => void; onMove: (itemId: string, beforeId: string | null) => void }) {
  const [text, setText] = useState("");
  const drop = (e: React.DragEvent, beforeId: string | null) => {
    const id = e.dataTransfer.getData("text/plain");
    if (!id.startsWith("plan:")) return;
    e.preventDefault();
    e.stopPropagation();
    onMove(id.slice(5), beforeId);
  };
  return (
    <li onDragOver={(e) => e.preventDefault()} onDrop={(e) => drop(e, null)}>
      <p className="text-sm font-semibold">{date}</p>
      <ul>
        {items.map((it) => (
          <li key={it.id} draggable onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData("text/plain", `plan:${it.id}`); }}
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => drop(e, it.id)}
            className="flex cursor-grab items-center justify-between py-0.5 text-sm">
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

const MODE_LABEL: Record<LegMode, string> = { flight: "Flight", train: "Train", bus: "Bus", car: "Car", ferry: "Ferry", walk: "Walk", other: "Other" };

function LegRow({ from, to, leg, onSet }: { from: Stop; to: Stop; leg: Leg | undefined; onSet: (mode: LegMode | null) => void }) {
  return (
    <li className="flex items-center gap-2 pl-8 text-sm text-ink-soft" aria-label={`Travel from ${from.place.name} to ${to.place.name}`}>
      <span aria-hidden="true">↓</span>
      <label className="flex items-center gap-2">
        Travel by
        <select value={leg?.mode ?? ""} onChange={(e) => onSet((e.target.value || null) as LegMode | null)}
          aria-label={`Transport from ${from.place.name} to ${to.place.name}`} className="rounded-lg border border-ink-soft/40 px-2 py-1 text-ink">
          <option value="">Not set</option>
          {LEG_MODES.map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}
        </select>
      </label>
    </li>
  );
}
