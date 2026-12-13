import { SlideDelete } from "./SlideDelete";
import { useCallback, useEffect, useRef, useState } from "react";
import { ExtrasRepo, PACKING_DEFAULTS, PACKING_ICONS } from "../domain/extras";
import type { PackingCategory, PackingIcon as IconName, PackingItem } from "../domain/extras";
import type { Trip, TripRepo } from "../domain/trips";
import { PackingIcon } from "./PackingIcon";

const OTHER = "other";
const RING = 19;
const CIRC = 2 * Math.PI * RING;

function Ring({ done, total, icon }: { done: number; total: number; icon: IconName }) {
  const share = total === 0 ? 0 : done / total;
  return (
    <span className="relative flex h-[52px] w-[52px] items-center justify-center text-accent">
      <svg width="52" height="52" viewBox="0 0 52 52" className="absolute inset-0" aria-hidden="true">
        <circle cx="26" cy="26" r={RING} fill="none" stroke="var(--color-line)" strokeWidth="5" />
        <circle cx="26" cy="26" r={RING} fill="none" stroke="var(--color-accent)" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${CIRC * share} ${CIRC}`} transform="rotate(-90 26 26)" />
      </svg>
      <PackingIcon name={icon} />
    </span>
  );
}

export function PackingPanel({ repo, trip, onChange, version }: { version?: number; repo: TripRepo; trip: Trip; onChange?: () => void }) {
  const [items, setItems] = useState<PackingItem[]>([]);
  const [categories, setCategories] = useState<PackingCategory[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newIcon, setNewIcon] = useState<IconName>("extras");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const addRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const x = new ExtrasRepo(repo.db);
    const [i, c] = await Promise.all([x.listPacking(trip.id), x.listPackingCategories(trip.id)]);
    setItems(i);
    setCategories(c);
  }, [repo, trip.id, version]);
  useEffect(() => {
    load();
  }, [load]);

  async function act(fn: (x: ExtrasRepo) => Promise<unknown>): Promise<boolean> {
    try {
      await fn(new ExtrasRepo(repo.db));
      setError(null);
      await load();
      onChange?.();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      return false;
    }
  }

  const hasOther = items.some((i) => i.categoryId === null);
  const tiles: { id: string; name: string; icon: IconName; categoryId: string | null }[] = [
    ...categories.map((c) => ({ id: c.id, name: c.name, icon: c.icon, categoryId: c.id })),
    ...(hasOther ? [{ id: OTHER, name: "Other", icon: "extras" as IconName, categoryId: null }] : []),
  ];
  const current = tiles.find((t) => t.id === selected) ?? tiles[0] ?? null;
  const inCurrent = current ? items.filter((i) => i.categoryId === current.categoryId) : [];
  const packed = items.filter((i) => i.checked).length;
  const missingDefaults = PACKING_DEFAULTS.filter((d) => !categories.some((c) => c.name.toLowerCase() === d.name.toLowerCase()));

  async function addItem(e: React.FormEvent) {
    e.preventDefault();
    if (!current) return;
    const ok = await act((x) => x.addPacking(trip.id, label, current.categoryId));
    if (ok) setLabel("");
    addRef.current?.focus();
  }

  async function createCategory(e: React.FormEvent) {
    e.preventDefault();
    let id = "";
    const ok = await act(async (x) => { id = (await x.addPackingCategory(trip.id, newName, newIcon)).id; });
    if (ok) {
      setSelected(id);
      setCreating(false);
      setNewName("");
    }
  }

  async function addBack(d: (typeof PACKING_DEFAULTS)[number]) {
    let id = "";
    const ok = await act(async (x) => { id = (await x.addPackingCategory(trip.id, d.name, d.icon, d.items)).id; });
    if (ok) setSelected(id);
  }

  return (
    <section aria-label="Packing" className="flex flex-col gap-3">
      <div>
        <p className="eyebrow">{items.length > 0 ? `${packed} of ${items.length} packed` : "Nothing to pack yet"}</p>
        <h2 className="text-[22px] font-bold leading-tight">Packing list</h2>
        {items.length > 0 && (
          <div role="progressbar" aria-label="Packing progress" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={packed} className="mt-2 h-2 overflow-hidden rounded bg-line">
            <div className="h-full bg-accent" style={{ width: `${(packed / items.length) * 100}%` }} />
          </div>
        )}
      </div>
      {error && <p role="alert" className="text-sm font-semibold text-accent">{error}</p>}

      <ul className="grid grid-cols-3 gap-2" aria-label="Categories">
        {tiles.map((t) => {
          const mine = items.filter((i) => i.categoryId === t.categoryId);
          const done = mine.filter((i) => i.checked).length;
          const on = current?.id === t.id;
          return (
            <li key={t.id}>
              <button type="button" aria-pressed={on} aria-label={`${t.name}, ${done} of ${mine.length} packed`} onClick={() => { setSelected(t.id); setConfirmDelete(false); }}
                className={`flex w-full flex-col items-center gap-1 rounded-[18px] px-1 pb-2.5 pt-3 text-ink ${on ? "bg-panel ring-2 ring-accent" : "bg-field"}`}>
                <Ring done={done} total={mine.length} icon={t.icon} />
                <span className="text-[13px] font-bold">{t.name}</span>
                <span className="text-xs font-semibold text-ink-soft">{done} of {mine.length}</span>
              </button>
            </li>
          );
        })}
        <li>
          <button type="button" onClick={() => setCreating(true)} className="flex h-full min-h-[104px] w-full flex-col items-center justify-center gap-1 rounded-[18px] border-2 border-dashed border-line text-accent">
            <span aria-hidden="true" className="text-3xl leading-none">+</span>
            <span className="text-[13px] font-bold">New category</span>
          </button>
        </li>
      </ul>

      {creating && (
        <form onSubmit={createCategory} aria-label="New category" className="flex flex-col gap-3 rounded-[18px] bg-field p-4">
          <label className="label">Name
            <input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} className="field" />
          </label>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="label">Icon</legend>
            <div className="flex flex-wrap gap-2">
              {PACKING_ICONS.map((n) => (
                <label key={n} className={`flex h-11 w-11 cursor-pointer items-center justify-center rounded-full has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${newIcon === n ? "bg-accent text-on-accent" : "bg-panel text-accent"}`}>
                  <input type="radio" name="packing-icon" value={n} checked={newIcon === n} onChange={() => setNewIcon(n)} className="sr-only" aria-label={`${n} icon`} />
                  <PackingIcon name={n} />
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-quiet" onClick={() => { setCreating(false); setNewName(""); setError(null); }}>Cancel</button>
            <button type="submit" className="btn btn-primary">Create category</button>
          </div>
        </form>
      )}

      {current && !creating && (
        <div className="flex flex-col gap-1 rounded-[18px] bg-field p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[17px] font-bold">{current.name}</h3>
            {!confirmDelete && <button type="button" className="btn btn-quiet text-xs" onClick={() => setConfirmDelete(true)}>Delete category</button>}
          </div>
          {confirmDelete && (
            <div role="alertdialog" aria-label={`Delete ${current.name}`} className="flex flex-col gap-2 rounded-xl bg-panel p-3 text-sm">
              <p>Delete “{current.name}” and its {inCurrent.length} {inCurrent.length === 1 ? "item" : "items"}?</p>
              <div className="flex justify-end gap-2">
                <button type="button" className="btn btn-quiet" onClick={() => setConfirmDelete(false)}>Keep it</button>
                <button type="button" className="btn btn-primary" onClick={async () => { if (await act((x) => x.removePackingCategory(trip.id, current.categoryId))) { setConfirmDelete(false); setSelected(null); } }}>Delete category</button>
              </div>
            </div>
          )}
          <ul className="flex flex-col">
            {inCurrent.map((i) => (
              <li key={i.id}><SlideDelete label={`Remove ${i.label} from packing`} onDelete={() => act((x) => x.removePacking(i.id))}><div className="flex min-h-[40px] items-center gap-2 text-sm">
                <label className="flex flex-1 items-center gap-3">
                  <input type="checkbox" className="h-5 w-5 accent-[var(--color-accent)]" checked={i.checked} onChange={(e) => act((x) => x.setPacked(i.id, e.target.checked))} />
                  <span className={i.checked ? "text-ink-soft line-through" : ""}>{i.label}</span>
                </label>
              </div></SlideDelete></li>
            ))}
          </ul>
          <form onSubmit={addItem} className="mt-1">
            <input ref={addRef} value={label} onChange={(e) => setLabel(e.target.value)} placeholder={`Add an item to ${current.name}`} aria-label="New packing item" className="field" />
          </form>
        </div>
      )}

      {!current && !creating && <p className="text-sm text-ink-soft">No categories yet. Add your own, or bring back a suggested one below.</p>}
      {missingDefaults.length > 0 && !creating && (
        <div className="flex flex-col gap-1.5">
          <p className="eyebrow">Suggested</p>
          <div className="flex flex-wrap gap-2">
            {missingDefaults.map((d) => (
              <button key={d.name} type="button" onClick={() => addBack(d)} className="btn bg-field text-ink" aria-label={`Add ${d.name} category`}>+ {d.name}</button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
