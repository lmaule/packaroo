import { useCallback, useEffect, useState } from "react";
import { ExtrasRepo } from "../domain/extras";
import type { PackingItem } from "../domain/extras";
import { tripDays } from "../domain/dates";
import type { Leg, PlanItem, Stop, Trip, TripRepo } from "../domain/trips";

export interface TripData {
  stops: Stop[];
  items: PlanItem[];
  legs: Leg[];
  packing: PackingItem[];
  /** Every calendar day of the trip, as ISO dates. */
  days: string[];
  reload: () => Promise<void>;
}

/** Everything the open trip shows, loaded together so the panels and the assistant card stay in step. */
export function useTripData(repo: TripRepo | null, trip: Trip | null): TripData {
  const [data, setData] = useState<Omit<TripData, "reload" | "days">>({ stops: [], items: [], legs: [], packing: [] });
  const reload = useCallback(async () => {
    if (!repo || !trip) return setData({ stops: [], items: [], legs: [], packing: [] });
    const [stops, items, legs, packing] = await Promise.all([
      repo.listStops(trip.id),
      repo.listPlanItems(trip.id),
      repo.listLegs(trip.id),
      new ExtrasRepo(repo.db).listPacking(trip.id),
    ]);
    setData({ stops, items, legs, packing });
  }, [repo, trip]);
  useEffect(() => {
    reload();
  }, [reload]);
  const days = trip ? tripDays(trip.startDate, data.stops).map((d) => d.date) : [];
  return { ...data, days, reload };
}
