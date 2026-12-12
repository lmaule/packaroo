export interface StopLike {
  id: string;
  nights: number;
}

const DAY_MS = 86_400_000;

/** Adds days to an ISO date (YYYY-MM-DD) in UTC, so DST never shifts the result. */
export function addDays(iso: string, days: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new Error(`Invalid date: ${iso}`);
  const t = Date.parse(`${iso}T00:00:00Z`);
  if (Number.isNaN(t)) throw new Error(`Invalid date: ${iso}`);
  return new Date(t + days * DAY_MS).toISOString().slice(0, 10);
}

/** Arrival date of every stop, in order; each stop starts when the previous stop's nights end. */
export function stopArrivals(startDate: string, stops: StopLike[]): Map<string, string> {
  const out = new Map<string, string>();
  let offset = 0;
  for (const s of stops) {
    out.set(s.id, addDays(startDate, offset));
    offset += s.nights;
  }
  return out;
}

export interface TripDay {
  date: string;
  /** Null when the trip has no stops yet. */
  stopId: string | null;
}

/** One entry per calendar day from the start date to the departure day. The departure day belongs to the last stop. */
export function tripDays(startDate: string, stops: StopLike[]): TripDay[] {
  if (stops.length === 0) return [];
  const days: TripDay[] = [];
  let offset = 0;
  for (const s of stops) {
    for (let i = 0; i < s.nights; i++) days.push({ date: addDays(startDate, offset + i), stopId: s.id });
    offset += s.nights;
  }
  days.push({ date: addDays(startDate, offset), stopId: stops[stops.length - 1].id });
  return days;
}

/** Friendly date such as "Sun 1 Aug" (UTC, so the calendar day never shifts). */
export function formatDate(iso: string, locale?: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );
}

/** "1 Aug – 5 Aug", or one date when both ends match. */
export function formatRange(startIso: string, endIso: string, locale?: string): string {
  const f = (iso: string) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
  return startIso === endIso ? f(startIso) : `${f(startIso)} – ${f(endIso)}`;
}
