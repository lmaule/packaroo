import { useCallback, useEffect, useState } from "react";
import { ExtrasRepo } from "../domain/extras";
import type { PackingItem } from "../domain/extras";
import type { Trip, TripRepo } from "../domain/trips";

export function PackingPanel({ repo, trip, onChange, version }: { version?: number; repo: TripRepo; trip: Trip; onChange?: () => void }) {
  const [items, setItems] = useState<PackingItem[]>([]);
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => new ExtrasRepo(repo.db).listPacking(trip.id).then(setItems), [repo, trip.id, version]);
  useEffect(() => {
    load();
  }, [load]);

  async function act(fn: (x: ExtrasRepo) => Promise<unknown>) {
    try {
      await fn(new ExtrasRepo(repo.db));
      setError(null);
      await load();
      onChange?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
  }

  const packed = items.filter((i) => i.checked).length;
  return (
    <section aria-label="Packing" className="flex flex-col gap-2">
      <h2 className="mb-1 text-[22px] font-bold leading-tight">Packing {items.length > 0 && <span className="text-sm font-normal text-ink-soft">({packed} of {items.length} packed)</span>}</h2>
      {error && <p role="alert" className="text-sm font-semibold text-accent">{error}</p>}
      <ul className="flex flex-col gap-1">
        {items.map((i) => (
          <li key={i.id} className="flex items-center gap-2 text-sm">
            <label className="flex flex-1 items-center gap-2">
              <input type="checkbox" checked={i.checked} onChange={(e) => act((x) => x.setPacked(i.id, e.target.checked))} />
              <span className={i.checked ? "text-ink-soft line-through" : ""}>{i.label}</span>
            </label>
            <button type="button" aria-label={`Remove ${i.label} from packing`} onClick={() => act((x) => x.removePacking(i.id))} className="btn btn-quiet">✕</button>
          </li>
        ))}
      </ul>
      <form onSubmit={(e) => { e.preventDefault(); act(async (x) => { await x.addPacking(trip.id, label); setLabel(""); }); }}>
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Add something to pack" aria-label="New packing item" className="field" />
      </form>
    </section>
  );
}
