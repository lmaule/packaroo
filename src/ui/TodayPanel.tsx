import { useMemo } from "react";
import { formatDate } from "../domain/dates";
import { dayPlan, pickDay, upNext } from "../domain/journal";
import type { Stop, Trip, TripRepo, PlanItem } from "../domain/trips";
import type { Tab } from "../domain/tips";

const pad = (n: number) => String(n).padStart(2, "0");
function localToday(d = new Date()): { iso: string; hm: string } {
  return { iso: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, hm: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}

/** What is happening on the trip today: the plans in order, the next one highlighted, and shortcuts for notes, costs and photos. */
export function TodayPanel({ repo, trip, days, stops, items, onChange, onTab }: {
  repo: TripRepo; trip: Trip; days: string[]; stops: Stop[]; items: PlanItem[]; onChange: () => void; onTab: (t: Tab) => void;
}) {
  const now = useMemo(() => localToday(), []);
  const day = pickDay(days, now.iso);
  if (!day) return (
    <section aria-label="Today" className="flex flex-col gap-2">
      <h2 className="text-[22px] font-bold leading-tight">Today</h2>
      <p className="text-sm text-ink-soft">Add a stop in the itinerary and today's plans will show here.</p>
    </section>
  );
  const plan = dayPlan(items, day.date);
  const stopId = (() => {
    let offset = 0;
    for (const s of stops) {
      if (days.indexOf(day.date) < offset + s.nights) return s.id;
      offset += s.nights;
    }
    return stops[stops.length - 1]?.id;
  })();
  const where = stops.find((s) => s.id === stopId)?.place.name;
  const next = upNext(plan, day.status === "during" ? now.hm : null);
  const toggle = async (i: PlanItem) => {
    await repo.setPlanItemDone(i.id, !i.done);
    onChange();
  };
  const left = next && next.minutes !== null ? (next.minutes <= 0 ? "now" : next.minutes < 60 ? `in ${next.minutes} min` : `in ${Math.floor(next.minutes / 60)} h ${next.minutes % 60} min`) : null;
  return (
    <section aria-label="Today" className="flex flex-col gap-3">
      <div>
        <p className="text-xs font-bold tracking-wider text-accent">
          {day.status === "before" ? `TRIP STARTS ${formatDate(days[0]).toUpperCase()} · SHOWING DAY 1` : day.status === "after" ? "TRIP ENDED · SHOWING THE LAST DAY" : `TODAY · DAY ${day.number} OF ${day.total}`}
        </p>
        <h2 className="text-[22px] font-bold leading-tight">{formatDate(day.date)}{where ? ` · ${where}` : ""}</h2>
        <p className="text-sm text-ink-soft">{plan.length === 0 ? "Nothing planned" : `${plan.filter((p) => p.done).length} of ${plan.length} done`}</p>
      </div>
      {next && (
        <div className="rounded-[14px] bg-accent-tint p-3">
          <p className="text-[11px] font-bold text-accent">UP NEXT{left ? ` · ${left.toUpperCase()}` : ""}</p>
          <p className="text-base font-bold">{next.item.title}</p>
          {(next.item.startTime || next.item.notes) && <p className="text-xs text-ink-soft">{[next.item.startTime, next.item.notes].filter(Boolean).join(" · ")}</p>}
          <button type="button" onClick={() => toggle(next.item)} className="btn btn-primary mt-2">Mark done</button>
        </div>
      )}
      <ul className="flex flex-col">
        {plan.map((i) => (
          <li key={i.id} className="flex items-center gap-3 border-b border-line py-2 text-sm">
            <input type="checkbox" checked={i.done} onChange={() => toggle(i)} aria-label={`Done: ${i.title}`} className="h-5 w-5 accent-[var(--color-accent)]" />
            <span className={`flex-1 ${i.done ? "text-ink-soft line-through" : "font-semibold"}`}>{i.title}</span>
            {i.startTime && <span className="text-xs font-semibold text-ink-soft">{i.startTime}</span>}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onTab("journal")} className="btn">Write a note</button>
        <button type="button" onClick={() => onTab("budget")} className="btn">Add an expense</button>
        <button type="button" onClick={() => onTab("bookings")} className="btn">Bookings</button>
      </div>
      <p className="sr-only">{trip.title}</p>
    </section>
  );
}
