import { addDays, stopArrivals } from "../domain/dates";
import type { Booking } from "../domain/extras";
import type { PlanItem, Stop, Trip } from "../domain/trips";

const compact = (iso: string) => iso.replace(/-/g, "");

/** Escapes text per RFC 5545 and keeps lines under 75 bytes by folding. */
export function icsText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

export function fold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > (parts.length ? 74 : 75)) {
      parts.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += n;
  }
  parts.push(cur);
  return parts.join("\r\n ");
}

function event(uid: string, stamp: string, props: string[]): string[] {
  return ["BEGIN:VEVENT", `UID:${uid}@packaroo`, `DTSTAMP:${stamp}`, ...props, "END:VEVENT"];
}

/**
 * An iCalendar file for the trip: one all-day event per stop stay, one per dated booking, and one per plan item
 * (timed items last an hour, in floating local time so they show at the same clock time wherever you are).
 */
export function buildIcs(trip: Trip, stops: Stop[], items: PlanItem[], bookings: Booking[], now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Packaroo//Trip//EN", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${icsText(trip.title)}`];
  const arrivals = stopArrivals(trip.startDate, stops);
  for (const s of stops) {
    const from = arrivals.get(s.id)!;
    const to = addDays(from, Math.max(s.nights, 1));
    lines.push(...event(s.id, stamp, [`SUMMARY:${icsText(`Stay in ${s.place.name}`)}`, `DTSTART;VALUE=DATE:${compact(from)}`, `DTEND;VALUE=DATE:${compact(to)}`, ...(s.place.address ? [`LOCATION:${icsText(s.place.address)}`] : [])]));
  }
  for (const b of bookings) {
    if (!b.date) continue;
    lines.push(...event(b.id, stamp, [`SUMMARY:${icsText(b.title)}`, `DTSTART;VALUE=DATE:${compact(b.date)}`, `DTEND;VALUE=DATE:${compact(addDays(b.date, 1))}`, ...(b.confirmation ? [`DESCRIPTION:${icsText(`Confirmation: ${b.confirmation}`)}`] : [])]));
  }
  for (const i of items) {
    const desc = i.notes ? [`DESCRIPTION:${icsText(i.notes)}`] : [];
    const m = i.startTime && /^(\d{2}):(\d{2})$/.exec(i.startTime);
    if (m) {
      const end = String((Number(m[1]) + 1) % 24).padStart(2, "0");
      // An item at 23:xx ends after midnight, so its end falls on the next day.
      const endDate = Number(m[1]) === 23 ? addDays(i.date, 1) : i.date;
      lines.push(...event(i.id, stamp, [`SUMMARY:${icsText(i.title)}`, `DTSTART:${compact(i.date)}T${m[1]}${m[2]}00`, `DTEND:${compact(endDate)}T${end}${m[2]}00`, ...desc]));
    } else {
      lines.push(...event(i.id, stamp, [`SUMMARY:${icsText(i.title)}`, `DTSTART;VALUE=DATE:${compact(i.date)}`, `DTEND;VALUE=DATE:${compact(addDays(i.date, 1))}`, ...desc]));
    }
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
