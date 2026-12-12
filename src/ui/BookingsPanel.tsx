import { useCallback, useEffect, useState } from "react";
import { BOOKING_KINDS, ExtrasRepo } from "../domain/extras";
import type { Booking, BookingKind } from "../domain/extras";
import type { Trip, TripRepo } from "../domain/trips";

export function BookingsPanel({ repo, trip }: { repo: TripRepo; trip: Trip }) {
  const [items, setItems] = useState<Booking[]>([]);
  const [kind, setKind] = useState<BookingKind>("stay");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => new ExtrasRepo(repo.db).listBookings(trip.id).then(setItems), [repo, trip.id]);
  useEffect(() => {
    load();
  }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    try {
      await new ExtrasRepo(repo.db).addBooking(trip.id, { kind, title, date: date || null, confirmation });
      setTitle("");
      setDate("");
      setConfirmation("");
      setError(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the booking.");
    }
  }

  return (
    <section aria-label="Bookings" className="flex flex-col gap-2">
      <h3 className="font-bold">Bookings</h3>
      <ul className="flex flex-col gap-1">
        {items.map((b) => (
          <li key={b.id} className="flex items-center justify-between text-sm">
            <span>
              <span className="font-semibold">{b.title}</span> <span className="text-ink-soft">{b.kind}{b.date ? ` · ${b.date}` : ""}{b.confirmation ? ` · ${b.confirmation}` : ""}</span>
            </span>
            <button type="button" aria-label={`Remove booking ${b.title}`} onClick={async () => { await new ExtrasRepo(repo.db).removeBooking(b.id); load(); }} className="px-2 text-ink-soft">✕</button>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="grid grid-cols-2 gap-2 text-sm">
        <label className="col-span-2 flex flex-col gap-1 font-semibold">Booking
          <input value={title} onChange={(e) => setTitle(e.target.value)} className="rounded-lg border border-ink-soft/40 px-2 py-1 font-normal" /></label>
        <label className="flex flex-col gap-1 font-semibold">Type
          <select value={kind} onChange={(e) => setKind(e.target.value as BookingKind)} className="rounded-lg border border-ink-soft/40 px-2 py-1 font-normal">
            {BOOKING_KINDS.map((k) => <option key={k}>{k}</option>)}
          </select></label>
        <label className="flex flex-col gap-1 font-semibold">Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-lg border border-ink-soft/40 px-2 py-1 font-normal" /></label>
        <label className="col-span-2 flex flex-col gap-1 font-semibold">Confirmation code
          <input value={confirmation} onChange={(e) => setConfirmation(e.target.value)} className="rounded-lg border border-ink-soft/40 px-2 py-1 font-normal" /></label>
        <button type="submit" className="col-span-2 rounded-xl bg-accent px-3 py-2 font-semibold text-on-accent">Add booking</button>
        {error && <p role="alert" className="col-span-2 font-semibold text-accent">{error}</p>}
      </form>
    </section>
  );
}
