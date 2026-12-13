import { useCallback, useEffect, useState } from "react";
import { formatDate } from "../domain/dates";
import { ExtrasRepo, formatMinor } from "../domain/extras";
import { buildRecap, JournalRepo, recapSummary, type JournalEntry, type Recap } from "../domain/journal";
import type { Stop, Trip, TripRepo, PlanItem } from "../domain/trips";
import { SlideDelete } from "./SlideDelete";

/** Longest side of a stored photo. About 150 KB as a JPEG, so a journal stays small. */
const PHOTO_MAX = 1280;

async function shrink(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error(`${file.name} is not an image.`);
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PHOTO_MAX / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.8);
}

function Photo({ journal, id, onRemove }: { journal: JournalRepo; id: string; onRemove: () => void }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    journal.photo(id).then(setSrc);
  }, [journal, id]);
  if (!src) return <div className="h-[110px] w-[150px] rounded-xl bg-field" />;
  return (
    <span className="group relative">
      <img src={src} alt="Journal photo" className="h-[110px] w-[150px] rounded-xl object-cover" />
      <button type="button" onClick={onRemove} aria-label="Remove photo" className="absolute right-1 top-1 hidden rounded-full bg-panel px-2 text-xs font-semibold group-hover:block focus:block">Remove</button>
    </span>
  );
}

/** The trip journal, the countries visited so far, and the trip recap. */
export function JournalPanel({ repo, trip, days, stops, items, version, today }: {
  repo: TripRepo; trip: Trip; days: string[]; stops: Stop[]; items: PlanItem[]; version?: number; today: string;
}) {
  const journal = new JournalRepo(repo.db);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [countries, setCountries] = useState<{ country: string; trips: number }[]>([]);
  const [recap, setRecap] = useState<Recap | null>(null);
  const [date, setDate] = useState(days.includes(today) ? today : days[0] ?? today);
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const j = new JournalRepo(repo.db);
    const list = await j.list(trip.id);
    setEntries(list);
    setCountries(await j.visitedCountries());
    setRecap(buildRecap({ startDate: trip.startDate, stops, items, expenses: await new ExtrasRepo(repo.db).listExpenses(trip.id), entries: list }));
  }, [repo, trip, stops, items, version]);
  useEffect(() => {
    load();
  }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    try {
      const photos = await Promise.all(files.map(shrink));
      const id = await journal.add(trip.id, date, body);
      for (const p of photos) await journal.addPhoto(trip.id, id, p);
      setBody("");
      setFiles([]);
      setError(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the entry.");
    }
  }

  const money = (m: number) => formatMinor(m, trip.homeCurrency);
  const copySummary = async () => {
    if (!recap) return;
    try {
      await navigator.clipboard.writeText(recapSummary(trip.title, trip.startDate, recap, money));
      setNote("Summary copied.");
    } catch {
      setNote("Could not copy. Select the numbers above instead.");
    }
  };

  return (
    <section aria-label="Journal" className="flex flex-col gap-3">
      <h2 className="text-[22px] font-bold leading-tight">Journal</h2>
      <form onSubmit={add} className="flex flex-col gap-2 text-sm">
        <label className="label">Day
          <select value={date} onChange={(e) => setDate(e.target.value)} className="field">
            {(days.length ? days : [today]).map((d) => <option key={d} value={d}>{formatDate(d)}</option>)}
          </select></label>
        <label className="label">What happened?
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} className="field" /></label>
        <label className="label">Photos
          <input type="file" accept="image/*" multiple onChange={(e) => setFiles([...(e.target.files ?? [])])} className="field" /></label>
        <button type="submit" className="btn btn-primary">Save entry</button>
        {error && <p role="alert" className="font-semibold text-accent">{error}</p>}
        <p className="text-xs text-ink-soft">Text syncs with the family. Photos stay on this computer.</p>
      </form>
      <ul className="flex flex-col">
        {entries.map((en) => (
          <li key={en.id} className="border-b border-line py-2">
            <SlideDelete label={`Remove entry from ${formatDate(en.date)}`} onDelete={async () => { await journal.remove(en.id); load(); }}>
              <div className="py-1 text-sm">
                <p className="font-bold">{formatDate(en.date)}</p>
                <p className="whitespace-pre-wrap">{en.body}</p>
                {en.photoIds.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {en.photoIds.map((id) => <Photo key={id} journal={journal} id={id} onRemove={async () => { await journal.removePhoto(id); load(); }} />)}
                  </div>
                )}
              </div>
            </SlideDelete>
          </li>
        ))}
        {entries.length === 0 && <li className="text-sm text-ink-soft">No entries yet.</li>}
      </ul>
      {recap && (
        <div aria-label="Trip recap" className="flex flex-col gap-2">
          <h3 className="text-base font-bold">Trip recap</h3>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            {[
              [`${recap.days} days`, recap.places.join(", ") || "No stops yet"],
              [`${recap.plansDone} of ${recap.plansTotal}`, "plans done"],
              [money(recap.spentMinor), `${money(recap.perDayMinor)} a day`],
              [`${recap.entries} entries`, `${recap.photos} photos`],
            ].map(([big, small]) => (
              <div key={big} className="rounded-[14px] bg-accent-tint p-3"><dt className="text-lg font-bold text-accent">{big}</dt><dd className="text-xs text-ink-soft">{small}</dd></div>
            ))}
          </dl>
          <button type="button" onClick={copySummary} className="btn">Copy summary</button>
          {note && <p role="status" className="text-xs text-ink-soft">{note}</p>}
        </div>
      )}
      <div aria-label="Countries visited" className="flex flex-col gap-1">
        <h3 className="text-base font-bold">Countries visited</h3>
        <p className="text-sm text-ink-soft">{countries.length === 0 ? "Places with a country in their address will appear here." : `${countries.length} ${countries.length === 1 ? "country" : "countries"} across all your trips`}</p>
        <ul className="text-sm">{countries.map((c) => <li key={c.country}><span className="font-semibold">{c.country}</span> <span className="text-ink-soft">· {c.trips} {c.trips === 1 ? "trip" : "trips"}</span></li>)}</ul>
      </div>
    </section>
  );
}
