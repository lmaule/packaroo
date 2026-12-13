import type { Db } from "../db/types";
import { addDays } from "./dates";
import type { Expense } from "./extras";
import type { PlanItem, Stop } from "./trips";

export interface JournalEntry {
  id: string;
  tripId: string;
  date: string;
  body: string;
  photoIds: string[];
}

const now = () => Date.now();
const MAX_BODY = 5000;
/** A resized photo is about 150 KB; this guards the local database against anything wildly larger. */
const MAX_PHOTO_CHARS = 2_000_000;

export class JournalRepo {
  constructor(private db: Db) {}

  async list(tripId: string): Promise<JournalEntry[]> {
    const rows = await this.db.select<{ id: string; trip_id: string; date: string; body: string }>(
      "SELECT id, trip_id, date, body FROM journal_entry WHERE trip_id = ? AND deleted = 0 ORDER BY date DESC, updated_at DESC",
      [tripId],
    );
    const photos = await this.db.select<{ id: string; entry_id: string }>("SELECT id, entry_id FROM journal_photo WHERE trip_id = ? ORDER BY created_at", [tripId]);
    return rows.map((r) => ({ id: r.id, tripId: r.trip_id, date: r.date, body: r.body, photoIds: photos.filter((p) => p.entry_id === r.id).map((p) => p.id) }));
  }

  async add(tripId: string, date: string, body: string): Promise<string> {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Pick a valid date.");
    const text = body.trim();
    if (!text) throw new Error("Write something first.");
    if (text.length > MAX_BODY) throw new Error(`Entries can be at most ${MAX_BODY} characters.`);
    const id = crypto.randomUUID();
    await this.db.execute("INSERT INTO journal_entry (id, trip_id, date, body, updated_at) VALUES (?, ?, ?, ?, ?)", [id, tripId, date, text, now()]);
    return id;
  }

  async remove(id: string): Promise<void> {
    await this.db.execute("UPDATE journal_entry SET deleted = 1, updated_at = ? WHERE id = ?", [now(), id]);
    await this.db.execute("DELETE FROM journal_photo WHERE entry_id = ?", [id]);
  }

  async addPhoto(tripId: string, entryId: string, dataUrl: string): Promise<void> {
    if (!dataUrl.startsWith("data:image/")) throw new Error("That is not an image.");
    if (dataUrl.length > MAX_PHOTO_CHARS) throw new Error("That photo is too large.");
    await this.db.execute("INSERT INTO journal_photo (id, entry_id, trip_id, data, created_at) VALUES (?, ?, ?, ?, ?)", [crypto.randomUUID(), entryId, tripId, dataUrl, now()]);
  }

  async photo(id: string): Promise<string | null> {
    const [r] = await this.db.select<{ data: string }>("SELECT data FROM journal_photo WHERE id = ?", [id]);
    return r?.data ?? null;
  }

  async removePhoto(id: string): Promise<void> {
    await this.db.execute("DELETE FROM journal_photo WHERE id = ?", [id]);
  }

  /** Countries of every place on every trip, from the last part of the address ("Lisbon, Portugal" gives Portugal). */
  async visitedCountries(): Promise<{ country: string; trips: number }[]> {
    const rows = await this.db.select<{ address: string | null; trip_id: string }>(
      "SELECT p.address, s.trip_id FROM stop s JOIN place p ON p.id = s.place_id JOIN trip t ON t.id = s.trip_id WHERE s.deleted = 0 AND t.deleted = 0",
    );
    return tallyCountries(rows.map((r) => ({ address: r.address, tripId: r.trip_id })));
  }
}

export function countryOf(address: string | null): string | null {
  if (!address) return null;
  const parts = address.split(",").map((s) => s.trim()).filter(Boolean);
  // A lone segment is a place name (a street, a city), not a country, unless Photon had only a country to give.
  return parts.length >= 2 ? parts[parts.length - 1] : null;
}

export function tallyCountries(places: { address: string | null; tripId: string }[]): { country: string; trips: number }[] {
  const byCountry = new Map<string, Set<string>>();
  for (const p of places) {
    const c = countryOf(p.address);
    if (!c) continue;
    byCountry.set(c, (byCountry.get(c) ?? new Set()).add(p.tripId));
  }
  return [...byCountry].map(([country, t]) => ({ country, trips: t.size })).sort((a, b) => b.trips - a.trips || a.country.localeCompare(b.country));
}

export type DayStatus = "before" | "during" | "after";

/** Which trip day "today" is. Before the trip it shows day 1, after it the last day. `days` are ISO dates in order. */
export function pickDay(days: string[], todayIso: string): { date: string; number: number; total: number; status: DayStatus } | null {
  if (days.length === 0) return null;
  if (todayIso < days[0]) return { date: days[0], number: 1, total: days.length, status: "before" };
  if (todayIso > days[days.length - 1]) return { date: days[days.length - 1], number: days.length, total: days.length, status: "after" };
  const i = days.indexOf(todayIso);
  const idx = i >= 0 ? i : 0;
  return { date: days[idx], number: idx + 1, total: days.length, status: "during" };
}

/** Plans for a day in time order (untimed ones last), as the Today view lists them. */
export function dayPlan(items: PlanItem[], date: string): PlanItem[] {
  return items.filter((i) => i.date === date).sort((a, b) => (a.startTime ?? "99:99").localeCompare(b.startTime ?? "99:99") || a.position - b.position);
}

/** The first plan not yet done, with the minutes until its start when it has a time and the day is today. */
export function upNext(plan: PlanItem[], nowHm: string | null): { item: PlanItem; minutes: number | null } | null {
  const item = plan.find((p) => !p.done);
  if (!item) return null;
  if (!nowHm || !item.startTime) return { item, minutes: null };
  const m = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
  return { item, minutes: m(item.startTime) - m(nowHm) };
}

export interface Recap {
  days: number;
  places: string[];
  countries: string[];
  plansDone: number;
  plansTotal: number;
  entries: number;
  photos: number;
  spentMinor: number;
  perDayMinor: number;
}

export function buildRecap(input: { startDate: string; stops: Stop[]; items: PlanItem[]; expenses: Expense[]; entries: JournalEntry[] }): Recap {
  const nights = input.stops.reduce((n, s) => n + s.nights, 0);
  const days = input.stops.length ? nights + 1 : 0;
  const spentMinor = input.expenses.reduce((n, e) => n + e.homeMinor, 0);
  return {
    days,
    places: input.stops.map((s) => s.place.name),
    countries: tallyCountries(input.stops.map((s) => ({ address: s.place.address, tripId: s.tripId }))).map((c) => c.country),
    plansDone: input.items.filter((i) => i.done).length,
    plansTotal: input.items.length,
    entries: input.entries.length,
    photos: input.entries.reduce((n, e) => n + e.photoIds.length, 0),
    spentMinor,
    perDayMinor: days ? Math.round(spentMinor / days) : 0,
  };
}

export function recapSummary(title: string, startDate: string, r: Recap, money: (minor: number) => string): string {
  const end = r.days ? addDays(startDate, r.days - 1) : startDate;
  return [
    `${title} (${startDate} to ${end})`,
    `${r.days} days in ${r.places.join(", ") || "no places"}${r.countries.length ? ` (${r.countries.join(", ")})` : ""}`,
    `${r.plansDone} of ${r.plansTotal} plans done, ${r.entries} journal entries, ${r.photos} photos`,
    `Spent ${money(r.spentMinor)}, about ${money(r.perDayMinor)} a day`,
  ].join("\n");
}

