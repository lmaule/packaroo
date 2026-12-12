import { useCallback, useEffect, useState } from "react";
import type { Idea } from "../domain/extras";
import { ExtrasRepo } from "../domain/extras";
import type { Trip, TripRepo } from "../domain/trips";

export function IdeasPanel({ repo, trip, days, userId, onChange }: { repo: TripRepo; trip: Trip; days: string[]; userId: string | null; onChange: () => void }) {
  const extras = new ExtrasRepo(repo.db);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => new ExtrasRepo(repo.db).listIdeas(trip.id).then((l) => setIdeas([...l].sort((a, b) => b.votes.length - a.votes.length))), [repo, trip.id]);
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
          <li key={i.id} className="flex items-center gap-2 text-sm">
            <span className="flex-1">{i.title}</span>
            {userId && (
              <button type="button" aria-pressed={i.votes.includes(userId)} aria-label={`Vote for ${i.title}`} onClick={() => act(() => extras.toggleVote(trip.id, i.id, userId))}
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${i.votes.includes(userId) ? "bg-accent text-on-accent" : "bg-accent-tint text-accent"}`}>
                ▲ {i.votes.length}
              </button>
            )}
            {!userId && i.votes.length > 0 && <span className="text-xs text-ink-soft">▲ {i.votes.length}</span>}
            {days.length > 0 && (
              <select aria-label={`Add ${i.title} to a day`} value="" className="field"
                onChange={(e) => e.target.value && act(async () => { await repo.addPlanItem(trip.id, e.target.value, i.title); await extras.removeIdea(i.id); })}>
                <option value="">Add to day…</option>
                {days.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            )}
            <button type="button" aria-label={`Remove idea ${i.title}`} onClick={() => act(() => extras.removeIdea(i.id))} className="btn btn-quiet">✕</button>
          </li>
        ))}
      </ul>
      <form onSubmit={(e) => { e.preventDefault(); act(async () => { await extras.addIdea(trip.id, title); setTitle(""); }); }}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add an idea" aria-label="New idea" className="field" />
      </form>
    </section>
  );
}
