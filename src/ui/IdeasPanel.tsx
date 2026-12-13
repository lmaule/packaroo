import { SlideDelete } from "./SlideDelete";
import { useCallback, useEffect, useState } from "react";
import type { Idea } from "../domain/extras";
import { ExtrasRepo } from "../domain/extras";
import type { Trip, TripRepo } from "../domain/trips";

export function IdeasPanel({ repo, trip, days, onChange, onImport, version }: { version?: number; repo: TripRepo; trip: Trip; days: string[]; onChange: () => void; onImport?: () => void }) {
  const extras = new ExtrasRepo(repo.db);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => new ExtrasRepo(repo.db).listIdeas(trip.id).then(setIdeas), [repo, trip.id, version]);
  useEffect(() => {
    load();
  }, [load]);

  async function act(fn: () => Promise<unknown>) {
    try {
      await fn();
      setError(null);
      await load();
      onChange();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
  }

  return (
    <section aria-label="Ideas" className="flex flex-col gap-2">
      <h2 className="mb-1 text-[22px] font-bold leading-tight">Ideas</h2>
      <p className="text-sm text-ink-soft">Places and things to maybe do. Move one to a day when you decide.</p>
      {error && <p role="alert" className="text-sm font-semibold text-accent">{error}</p>}
      <ul className="flex flex-col gap-1">
        {ideas.map((i) => (
          <li key={i.id}><SlideDelete label={`Remove idea ${i.title}`} onDelete={() => act(() => extras.removeIdea(i.id))}><div className="flex items-center gap-2 py-1 text-sm">
            <span className="flex-1">{i.title}</span>
            {days.length > 0 && (
              <select aria-label={`Add ${i.title} to a day`} value="" className="field"
                onChange={(e) => e.target.value && act(async () => { await repo.addPlanItem(trip.id, e.target.value, i.title); await extras.removeIdea(i.id); })}>
                <option value="">Add to day…</option>
                {days.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            )}
          </div></SlideDelete></li>
        ))}
      </ul>
      <form onSubmit={(e) => { e.preventDefault(); act(async () => { await extras.addIdea(trip.id, title); setTitle(""); }); }}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add an idea" aria-label="New idea" className="field" />
      </form>
      {onImport && <button type="button" onClick={onImport} className="btn">Import places from text</button>}
    </section>
  );
}
