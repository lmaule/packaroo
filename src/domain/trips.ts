import type { Db } from "../db/types";

export interface Trip {
  id: string;
  title: string;
  startDate: string;
  homeCurrency: string;
}
export interface Place {
  id: string;
  providerId: string | null;
  name: string;
  lat: number;
  lon: number;
  category: string | null;
  address: string | null;
}
export interface Stop {
  id: string;
  tripId: string;
  nights: number;
  position: number;
  place: Place;
}
export interface PlanItem {
  id: string;
  tripId: string;
  date: string;
  title: string;
  startTime: string | null;
  notes: string;
  position: number;
  done: boolean;
}
export const LEG_MODES = ["flight", "train", "bus", "car", "ferry", "walk", "other"] as const;
export type LegMode = (typeof LEG_MODES)[number];
export interface Leg {
  id: string;
  tripId: string;
  fromStopId: string;
  toStopId: string;
  mode: LegMode;
  departTime: string | null;
  notes: string;
}

/** Returns a copy of the list with the item at `from` moved to index `to`. Out-of-range moves leave the list unchanged. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const out = [...list];
  if (from < 0 || from >= out.length || to < 0 || to >= out.length) return out;
  const [item] = out.splice(from, 1);
  out.splice(to, 0, item);
  return out;
}

export type NewPlace = Omit<Place, "id">;

const now = () => Date.now();
const uuid = () => crypto.randomUUID();

export function validateTitle(title: string): string {
  const t = title.trim();
  if (!t) throw new Error("A title is required.");
  if (t.length > 120) throw new Error("Titles can be at most 120 characters.");
  return t;
}

export function validateNights(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 365) throw new Error("Nights must be a whole number from 0 to 365.");
  return n;
}

export class TripRepo {
  constructor(readonly db: Db) {}

  async listTrips(): Promise<Trip[]> {
    const rows = await this.db.select<{ id: string; title: string; start_date: string; home_currency: string }>(
      "SELECT id, title, start_date, home_currency FROM trip WHERE deleted = 0 ORDER BY start_date DESC, title",
    );
    return rows.map((r) => ({ id: r.id, title: r.title, startDate: r.start_date, homeCurrency: r.home_currency }));
  }

  async createTrip(input: { title: string; startDate: string; homeCurrency?: string }): Promise<Trip> {
    const title = validateTitle(input.title);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate)) throw new Error("Pick a valid start date.");
    const homeCurrency = (input.homeCurrency ?? "USD").trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(homeCurrency)) throw new Error("Currency must be a 3-letter code like EUR.");
    const trip = { id: uuid(), title, startDate: input.startDate, homeCurrency };
    await this.db.execute("INSERT INTO trip (id, title, start_date, home_currency, updated_at) VALUES (?, ?, ?, ?, ?)", [
      trip.id, trip.title, trip.startDate, trip.homeCurrency, now(),
    ]);
    return trip;
  }

  async deleteTrip(id: string): Promise<void> {
    await this.db.execute("UPDATE trip SET deleted = 1, updated_at = ? WHERE id = ?", [now(), id]);
  }

  async listStops(tripId: string): Promise<Stop[]> {
    const rows = await this.db.select<{
      id: string; trip_id: string; nights: number; position: number;
      place_id: string; provider_id: string | null; name: string; lat: number; lon: number;
      category: string | null; address: string | null;
    }>(
      `SELECT s.id, s.trip_id, s.nights, s.position, p.id AS place_id, p.provider_id, p.name, p.lat, p.lon, p.category, p.address
         FROM stop s JOIN place p ON p.id = s.place_id
        WHERE s.trip_id = ? AND s.deleted = 0 ORDER BY s.position`,
      [tripId],
    );
    return rows.map((r) => ({
      id: r.id, tripId: r.trip_id, nights: r.nights, position: r.position,
      place: { id: r.place_id, providerId: r.provider_id, name: r.name, lat: r.lat, lon: r.lon, category: r.category, address: r.address },
    }));
  }

  async addStop(tripId: string, place: NewPlace, nights: number): Promise<Stop> {
    validateNights(nights);
    validateTitle(place.name);
    if (!(Math.abs(place.lat) <= 90 && Math.abs(place.lon) <= 180)) throw new Error("Place coordinates are out of range.");
    const placeId = uuid();
    const stopId = uuid();
    const [{ next }] = await this.db.select<{ next: number }>(
      "SELECT COALESCE(MAX(position), -1) + 1 AS next FROM stop WHERE trip_id = ? AND deleted = 0",
      [tripId],
    );
    const t = now();
    await this.db.execute(
      "INSERT INTO place (id, trip_id, provider_id, name, lat, lon, category, address, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [placeId, tripId, place.providerId, place.name, place.lat, place.lon, place.category, place.address, t],
    );
    await this.db.execute(
      "INSERT INTO stop (id, trip_id, place_id, nights, position, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
      [stopId, tripId, placeId, nights, next, t],
    );
    return { id: stopId, tripId, nights, position: next, place: { id: placeId, ...place } };
  }

  async setNights(stopId: string, nights: number): Promise<void> {
    validateNights(nights);
    await this.db.execute("UPDATE stop SET nights = ?, updated_at = ? WHERE id = ?", [nights, now(), stopId]);
  }

  async removeStop(stopId: string): Promise<void> {
    await this.db.execute("UPDATE stop SET deleted = 1, updated_at = ? WHERE id = ?", [now(), stopId]);
  }

  /** Rewrites positions to match the given order of stop ids. */
  async reorderStops(tripId: string, orderedIds: string[]): Promise<void> {
    const t = now();
    for (let i = 0; i < orderedIds.length; i++) {
      await this.db.execute("UPDATE stop SET position = ?, updated_at = ? WHERE id = ? AND trip_id = ?", [i, t, orderedIds[i], tripId]);
    }
  }

  async listPlanItems(tripId: string): Promise<PlanItem[]> {
    const rows = await this.db.select<{
      id: string; trip_id: string; date: string; title: string; start_time: string | null; notes: string; position: number; done: number;
    }>(
      "SELECT id, trip_id, date, title, start_time, notes, position, done FROM plan_item WHERE trip_id = ? AND deleted = 0 ORDER BY date, position",
      [tripId],
    );
    return rows.map((r) => ({
      id: r.id, tripId: r.trip_id, date: r.date, title: r.title, startTime: r.start_time, notes: r.notes, position: r.position, done: r.done === 1,
    }));
  }

  async addPlanItem(tripId: string, date: string, title: string, startTime: string | null = null, notes = ""): Promise<PlanItem> {
    const clean = validateTitle(title);
    if (startTime !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) throw new Error("Time must look like 09:30.");
    const [{ next }] = await this.db.select<{ next: number }>(
      "SELECT COALESCE(MAX(position), -1) + 1 AS next FROM plan_item WHERE trip_id = ? AND date = ? AND deleted = 0",
      [tripId, date],
    );
    const id = uuid();
    await this.db.execute(
      "INSERT INTO plan_item (id, trip_id, date, title, start_time, notes, position, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [id, tripId, date, clean, startTime, notes, next, now()],
    );
    return { id, tripId, date, title: clean, startTime, notes, position: next, done: false };
  }

  async setPlanItemDone(id: string, done: boolean): Promise<void> {
    await this.db.execute("UPDATE plan_item SET done = ?, updated_at = ? WHERE id = ?", [done ? 1 : 0, now(), id]);
  }

  async removePlanItem(id: string): Promise<void> {
    await this.db.execute("UPDATE plan_item SET deleted = 1, updated_at = ? WHERE id = ?", [now(), id]);
  }

  /** Moves a plan item to a date, placing it last, or before `beforeId` when given. */
  async movePlanItem(tripId: string, itemId: string, date: string, beforeId: string | null = null): Promise<void> {
    const items = await this.listPlanItems(tripId);
    const moving = items.find((i) => i.id === itemId);
    if (!moving) throw new Error("That item no longer exists.");
    const target = items.filter((i) => i.date === date && i.id !== itemId);
    const at = beforeId ? target.findIndex((i) => i.id === beforeId) : -1;
    target.splice(at === -1 ? target.length : at, 0, moving);
    const t = now();
    for (let i = 0; i < target.length; i++) {
      await this.db.execute("UPDATE plan_item SET date = ?, position = ?, updated_at = ? WHERE id = ? AND trip_id = ?", [
        date, i, t, target[i].id, tripId,
      ]);
    }
  }

  async listLegs(tripId: string): Promise<Leg[]> {
    const rows = await this.db.select<{
      id: string; trip_id: string; from_stop_id: string; to_stop_id: string; mode: LegMode; depart_time: string | null; notes: string;
    }>("SELECT id, trip_id, from_stop_id, to_stop_id, mode, depart_time, notes FROM leg WHERE trip_id = ? AND deleted = 0", [tripId]);
    return rows.map((r) => ({
      id: r.id, tripId: r.trip_id, fromStopId: r.from_stop_id, toStopId: r.to_stop_id, mode: r.mode, departTime: r.depart_time, notes: r.notes,
    }));
  }

  /** Creates or updates the transport between two stops. */
  async setLeg(tripId: string, fromStopId: string, toStopId: string, mode: LegMode, departTime: string | null = null): Promise<void> {
    if (!LEG_MODES.includes(mode)) throw new Error("Unknown transport mode.");
    if (departTime !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(departTime)) throw new Error("Time must look like 09:30.");
    await this.db.execute(
      `INSERT INTO leg (id, trip_id, from_stop_id, to_stop_id, mode, depart_time, updated_at, deleted)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0)
       ON CONFLICT (from_stop_id, to_stop_id) DO UPDATE SET mode = excluded.mode, depart_time = excluded.depart_time, updated_at = excluded.updated_at, deleted = 0`,
      [uuid(), tripId, fromStopId, toStopId, mode, departTime, now()],
    );
  }

  async clearLeg(fromStopId: string, toStopId: string): Promise<void> {
    await this.db.execute("UPDATE leg SET deleted = 1, updated_at = ? WHERE from_stop_id = ? AND to_stop_id = ?", [now(), fromStopId, toStopId]);
  }
}
