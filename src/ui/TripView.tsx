import { Fragment, useRef, useState } from "react";
import { addDays, formatDate, formatRange, stopArrivals, tripDays } from "../domain/dates";
import { searchPlaces } from "../domain/geocode";
import { pathKm, shortestOrder } from "../domain/optimize";
import { LEG_MODES, moveItem } from "../domain/trips";
import type { Leg, LegMode, NewPlace, PlanItem, Stop, Trip, TripRepo } from "../domain/trips";
import type { TripData } from "./useTripData";

interface Props {
  repo: TripRepo;
  trip: Trip;
  data: TripData;
  selected: string | null;
  onSelect: (stopId: string | null) => void;
  onPlanAi?: () => void;
  onAsk?: () => void;
  onFillDay?: (stop: Stop, date: string) => void;
}

const MODE_LABEL: Record<LegMode, string> = { flight: "Flight", train: "Train", bus: "Bus", car: "Car", ferry: "Ferry", walk: "Walk", other: "Other" };

export function TripView({ repo, trip, data, selected, onSelect, onPlanAi, onAsk, onFillDay }: Props) {
  const { stops, items, legs, reload } = data;
  const [dragStop, setDragStop] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [proposal, setProposal] = useState<{ order: number[]; before: number; after: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    try {
      const out = await fn();
      setError(null);
      await reload();
      return out;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      return undefined;
    }
  };

  const arrivals = stopArrivals(trip.startDate, stops);
  const days = tripDays(trip.startDate, stops);
  const totalNights = stops.reduce((n, s) => n + s.nights, 0);
  const moveStop = (from: number, to: number) => run(() => repo.reorderStops(trip.id, moveItem(stops, from, to).map((s) => s.id)));

  const suggestOrder = () => {
    const pts = stops.map((s) => s.place);
    const order = shortestOrder(pts);
    const before = pathKm(pts);
    const after = pathKm(order.map((i) => pts[i]));
    if (before - after < 1) return setError("The stops are already in a good order.");
    setError(null);
    setProposal({ order, before, after });
  };

  return (
    <>
      <header className="mb-3">
        <p className="eyebrow">
          {stops.length === 0 ? "Starts " + formatDate(trip.startDate) : `${days.length} days · ${stops.length} ${stops.length === 1 ? "stop" : "stops"}`}
        </p>
        <h2 className="mt-1 text-[22px] font-bold leading-tight">{trip.title}</h2>
      </header>
      {error && <p role="alert" className="mb-2 text-sm font-semibold text-accent">{error}</p>}
      {proposal && (
        <div role="status" className="mb-3 rounded-lg bg-accent-tint p-3 text-sm">
          <p>Reordering the stops cuts the straight-line distance from {Math.round(proposal.before)} km to {Math.round(proposal.after)} km:</p>
          <p className="mt-1 font-semibold">{proposal.order.map((i) => stops[i].place.name).join(" → ")}</p>
          <div className="mt-2 flex gap-2">
            <button type="button" className="btn btn-primary" onClick={async () => { const o = proposal.order; setProposal(null); await run(() => repo.reorderStops(trip.id, o.map((i) => stops[i].id))); }}>Use this order</button>
            <button type="button" className="btn" onClick={() => setProposal(null)}>Keep mine</button>
          </div>
        </div>
      )}
      <div className="-mr-2 min-h-0 flex-1 overflow-y-auto pr-2">
        {stops.length === 0 ? (
          <p className="text-sm text-ink-soft">Add a city to start building your route. It appears on the map straight away.</p>
        ) : (
          <ol className="flex flex-col">
            {stops.map((s, i) => {
              const open = selected === s.id;
              const end = addDays(arrivals.get(s.id)!, s.nights);
              return (
                <Fragment key={s.id}>
                  {i > 0 && (
                    <LegRow from={stops[i - 1]} to={s} leg={legs.find((l) => l.fromStopId === stops[i - 1].id && l.toStopId === s.id)}
                      onSet={(mode) => run(() => (mode ? repo.setLeg(trip.id, stops[i - 1].id, s.id, mode) : repo.clearLeg(stops[i - 1].id, s.id)))} />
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
                    className={"group rounded-2xl px-2 py-2 " + (open ? "bg-field" : "")}
                  >
                    <div className="flex items-center gap-3">
                      <button type="button" onClick={() => onSelect(open ? null : s.id)} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                        <span className="num">{i + 1}</span>
                        <span className="min-w-0">
                          <span className="block truncate text-[15px] font-semibold">{s.place.name}</span>
                          <span className="block text-[13px] text-ink-soft">
                            {formatRange(arrivals.get(s.id)!, end)} · {s.nights} {s.nights === 1 ? "night" : "nights"}
                          </span>
                        </span>
                      </button>
                      <span className="flex opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                        <button type="button" className="btn btn-quiet" aria-label={`Move ${s.place.name} up`} disabled={i === 0} onClick={() => moveStop(i, i - 1)}>↑</button>
                        <button type="button" className="btn btn-quiet" aria-label={`Move ${s.place.name} down`} disabled={i === stops.length - 1} onClick={() => moveStop(i, i + 1)}>↓</button>
                        <button type="button" className="btn btn-quiet" aria-label={`Remove ${s.place.name}`} onClick={() => run(() => repo.removeStop(s.id))}>✕</button>
                      </span>
                    </div>
                    {open && (
                      <div className="mt-3 flex flex-col gap-3 pl-[52px]">
                        <label className="flex items-center gap-2 text-sm text-ink-soft">
                          Nights
                          <input type="number" min={0} max={365} value={s.nights} aria-label={`Nights in ${s.place.name}`} onChange={(e) => run(() => repo.setNights(s.id, Number(e.target.value)))} className="field !w-20 !bg-panel" />
                        </label>
                        {days.filter((d) => d.stopId === s.id).map((d) => (
                          <DayBlock key={d.date} date={d.date} onFill={onFillDay && (() => onFillDay(s, d.date))} items={items.filter((it) => it.date === d.date)}
                            onAdd={(title) => run(() => repo.addPlanItem(trip.id, d.date, title))}
                            onRemove={(id) => run(() => repo.removePlanItem(id))}
                            onMove={(itemId, beforeId) => run(() => repo.movePlanItem(trip.id, itemId, d.date, beforeId))} />
                        ))}
                      </div>
                    )}
                  </li>
                </Fragment>
              );
            })}
          </ol>
        )}
        {stops.length > 0 && <p className="mt-3 px-2 text-sm text-ink-soft">Leaves {formatDate(addDays(trip.startDate, totalNights))}</p>}
      </div>
      <div className="mt-3 flex flex-col gap-2">
        {adding && <PlaceSearch onPick={async (p) => { const s = await run(() => repo.addStop(trip.id, p, 2)); if (s) { onSelect(s.id); setAdding(false); } }} />}
        <button type="button" onClick={() => setAdding((a) => !a)} className="btn btn-primary">{adding ? "Cancel" : "Add a stop"}</button>
        {stops.length > 2 && <button type="button" onClick={suggestOrder} className="btn">Suggest a shorter route</button>}
        {onPlanAi && <button type="button" onClick={onPlanAi} className="btn">Plan route with AI</button>}
        {onAsk && <button type="button" onClick={onAsk} className="btn">Ask about this trip</button>}
      </div>
    </>
  );
}

function DayBlock({ date, items, onAdd, onRemove, onMove, onFill }: {
  onFill?: () => void; date: string; items: PlanItem[]; onAdd: (t: string) => void; onRemove: (id: string) => void; onMove: (itemId: string, beforeId: string | null) => void;
}) {
  const [text, setText] = useState("");
  const drop = (e: React.DragEvent, beforeId: string | null) => {
    const id = e.dataTransfer.getData("text/plain");
    if (!id.startsWith("plan:")) return;
    e.preventDefault();
    e.stopPropagation();
    onMove(id.slice(5), beforeId);
  };
  return (
    <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => drop(e, null)}>
      <div className="mb-1 flex items-center justify-between">
        <p className="eyebrow normal-case tracking-normal">{formatDate(date)}</p>
        {onFill && <button type="button" onClick={onFill} aria-label={`Fill ${formatDate(date)} with AI`} className="text-xs font-semibold text-accent hover:underline">Fill with AI</button>}
      </div>
      <ul>
        {items.map((it) => (
          <li key={it.id} draggable onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData("text/plain", `plan:${it.id}`); }}
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => drop(e, it.id)}
            className="group/item flex cursor-grab items-center justify-between rounded-lg py-1 text-sm">
            <span className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />{it.title}</span>
            <button type="button" aria-label={`Remove ${it.title}`} onClick={() => onRemove(it.id)} className="btn btn-quiet opacity-0 focus-visible:opacity-100 group-hover/item:opacity-100">✕</button>
          </li>
        ))}
      </ul>
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) { onAdd(text); setText(""); } }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add something to do" aria-label={`Add to ${formatDate(date)}`} className="field !bg-panel !py-2 text-sm" style={{ borderColor: "var(--color-line)" }} />
      </form>
    </div>
  );
}

function LegRow({ from, to, leg, onSet }: { from: Stop; to: Stop; leg: Leg | undefined; onSet: (mode: LegMode | null) => void }) {
  return (
    <li className="flex items-center gap-2 py-1 pl-[28px] text-[13px] text-ink-soft" aria-label={`Travel from ${from.place.name} to ${to.place.name}`}>
      <span aria-hidden="true" className="ml-[1px] h-5 w-px bg-line" />
      <select value={leg?.mode ?? ""} onChange={(e) => onSet((e.target.value || null) as LegMode | null)}
        aria-label={`Transport from ${from.place.name} to ${to.place.name}`} className="cursor-pointer rounded-full border-0 bg-transparent px-2 py-1 text-[13px] text-ink-soft hover:bg-field">
        <option value="">How do you get there?</option>
        {LEG_MODES.map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}
      </select>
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
      <label className="label">Add a stop
        <input autoFocus value={q} onChange={(e) => onInput(e.target.value)} placeholder="Search for a city or place" className="field" />
      </label>
      {msg && <p className="mt-1 text-sm text-ink-soft">{msg}</p>}
      <ul className="mt-1 max-h-48 overflow-y-auto">
        {results.map((p) => (
          <li key={`${p.providerId}-${p.lat}-${p.lon}`}>
            <button type="button" onClick={() => { onPick(p); setQ(""); setResults([]); }} className="w-full rounded-lg px-3 py-2 text-left hover:bg-accent-tint">
              <span className="block text-sm font-semibold">{p.name}</span>
              {p.address && <span className="block text-[13px] text-ink-soft">{p.address}</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
