import { useCallback, useEffect, useState } from "react";
import type { Db } from "./db/types";
import type { Stop, Trip } from "./domain/trips";
import { MapView } from "./ui/MapView";
import { TripList } from "./ui/TripList";
import { TripView } from "./ui/TripView";
import { useRepo } from "./ui/useRepo";

export function App({ db }: { db?: Db }) {
  const state = useRepo(db);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [open, setOpen] = useState<Trip | null>(null);
  const [stops, setStops] = useState<Stop[]>([]);
  const [selected, setSelected] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (state.status !== "ready") return;
    setTrips(await state.repo.listTrips());
    if (open) setStops(await state.repo.listStops(open.id));
  }, [state, open]);

  useEffect(() => {
    reload();
  }, [reload]);

  return (
    <main className="relative h-screen overflow-hidden bg-land">
      <MapView stops={stops} selectedId={selected} />
      <section aria-label="Trip planner" className="absolute bottom-4 left-4 top-4 flex w-[400px] max-w-[calc(100%-2rem)] flex-col gap-4 rounded-2xl bg-panel p-5 shadow-xl">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">Waymark</h1>
          {open && (
            <button type="button" onClick={() => { setOpen(null); setStops([]); setSelected(null); }} className="text-sm font-semibold text-accent">
              All trips
            </button>
          )}
        </header>
        {state.status === "loading" && <p className="text-ink-soft">Opening your trips…</p>}
        {state.status === "error" && <p role="alert" className="text-accent">{state.message}</p>}
        {state.status === "ready" &&
          (open ? (
            <TripView repo={state.repo} trip={open} stops={stops} onChange={reload} onSelect={setSelected} />
          ) : (
            <TripList repo={state.repo} trips={trips} onChange={reload} onOpen={setOpen} />
          ))}
      </section>
    </main>
  );
}
