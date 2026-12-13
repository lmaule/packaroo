import { tripDays } from "./dates";
import type { PackingItem } from "./extras";
import type { Leg, PlanItem, Stop } from "./trips";

export type Tab = "itinerary" | "today" | "journal" | "ideas" | "bookings" | "packing" | "budget";
export interface Tip {
  text: string;
  action: string;
  tab: Tab;
  /** Stop to expand in the itinerary so the gap is visible. */
  stopId?: string;
}

/** One plain, rule-based nudge about the trip (not AI): the first gap found, most important first. */
export function nextTip(input: { startDate: string; stops: Stop[]; legs: Leg[]; items: PlanItem[]; packing: PackingItem[] }): Tip | null {
  const { stops, legs, items, packing } = input;
  for (let i = 1; i < stops.length; i++) {
    if (!legs.some((l) => l.fromStopId === stops[i - 1].id && l.toStopId === stops[i].id)) {
      return { text: `How are you getting from ${stops[i - 1].place.name} to ${stops[i].place.name}?`, action: "Set transport", tab: "itinerary" };
    }
  }
  const emptyDays = tripDays(input.startDate, stops).filter((d) => !items.some((it) => it.date === d.date));
  const empty = emptyDays.length;
  if (empty > 0) {
    return { text: `${empty} ${empty === 1 ? "day has" : "days have"} nothing planned yet.`, action: "Plan the days", tab: "itinerary", stopId: emptyDays.find((d) => d.stopId)?.stopId ?? undefined };
  }
  const left = packing.filter((p) => !p.checked).length;
  if (left > 0) return { text: `${left} ${left === 1 ? "thing is" : "things are"} still to pack.`, action: "Open packing", tab: "packing" };
  return null;
}
