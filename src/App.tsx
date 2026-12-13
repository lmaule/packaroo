import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Db } from "./db/types";
import { nextTip } from "./domain/tips";
import type { Tab } from "./domain/tips";
import type { Stop, Trip } from "./domain/trips";
import { Assistant } from "./ui/Assistant";
import { BookingsPanel } from "./ui/BookingsPanel";
import { BudgetPanel } from "./ui/BudgetPanel";
import { IdeasPanel } from "./ui/IdeasPanel";
import { MapView } from "./ui/MapView";
import { Nav } from "./ui/Nav";
import { PackingPanel } from "./ui/PackingPanel";
import { useTheme } from "./ui/theme";
import { TripList } from "./ui/TripList";
import { TripView } from "./ui/TripView";
import { useRepo } from "./ui/useRepo";
import { AiBookingDialog } from "./ui/AiBookingDialog";
import { AiChatDialog } from "./ui/AiChatDialog";
import { AiDayDialog } from "./ui/AiDayDialog";
import { AiImportDialog } from "./ui/AiImportDialog";
import { AiPlanDialog } from "./ui/AiPlanDialog";
import { TodayPanel } from "./ui/TodayPanel";
import { JournalPanel } from "./ui/JournalPanel";
import { SettingsDialog } from "./ui/SettingsDialog";
import { UpdateBanner } from "./updates/UpdateBanner";
import { ShareDialog } from "./ui/ShareDialog";
import { useSync } from "./sync/useSync";
import { useTripData } from "./ui/useTripData";

export function App({ db }: { db?: Db }) {
  const state = useRepo(db);
  const repo = state.status === "ready" ? state.repo : null;
  const [theme, toggleTheme] = useTheme();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [open, setOpen] = useState<Trip | null>(null);
  const [tab, setTab] = useState<Tab>("itinerary");
  const [sharing, setSharing] = useState(false);
  const [settings, setSettings] = useState(false);
  const [aiPlan, setAiPlan] = useState(false);
  const [aiChat, setAiChat] = useState(false);
  const [aiImport, setAiImport] = useState(false);
  const [aiBooking, setAiBooking] = useState(false);
  const [aiDay, setAiDay] = useState<{ stop: Stop; date: string } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const data = useTripData(repo, open);
  const [remoteVersion, setRemoteVersion] = useState(0);
  const reloadAll = useRef(() => {});
  const sync = useSync(state.status === "ready" ? state.db : null, () => reloadAll.current());

  const loadTrips = useCallback(async () => {
    if (repo) setTrips(await repo.listTrips());
  }, [repo]);
  useEffect(() => {
    loadTrips();
  }, [loadTrips]);

  reloadAll.current = () => {
    void loadTrips();
    data.reload();
    setRemoteVersion((v) => v + 1);
  };

  const tip = useMemo(() => (open ? nextTip({ startDate: open.startDate, ...data }) : null), [open, data]);

  const home = () => {
    setAiChat(false);
    setAiImport(false);
    setAiBooking(false);
    setOpen(null);
    setSharing(false);
    setSelected(null);
    setTab("itinerary");
  };

  return (
    <main className="relative h-screen overflow-hidden bg-land">
      <MapView stops={open ? data.stops : []} selectedId={selected} theme={theme} />
      <Nav title={open?.title ?? null} tab={tab} onTab={setTab} onHome={home} theme={theme} onToggleTheme={toggleTheme} sync={sync} onShare={open && sync.email ? () => setSharing(true) : undefined} onSettings={() => setSettings(true)} />
      <UpdateBanner />
      {settings && <SettingsDialog signedIn={sync.email !== null} onClose={() => setSettings(false)} onKeyChange={() => {}} repo={repo} trip={open} sync={sync} onRestored={() => { reloadAll.current(); }} />}
      {sharing && open && <ShareDialog sync={sync} trip={open} onClose={() => setSharing(false)} />}
      {aiPlan && repo && open && <AiPlanDialog repo={repo} trip={open} stops={data.stops} onDone={data.reload} onClose={() => setAiPlan(false)} onNeedKey={() => setSettings(true)} />}
      {aiDay && repo && open && <AiDayDialog repo={repo} trip={open} stop={aiDay.stop} date={aiDay.date} items={data.items.filter((i) => i.date === aiDay.date)} onDone={data.reload} onClose={() => setAiDay(null)} onNeedKey={() => setSettings(true)} />}
      {aiChat && repo && open && <AiChatDialog repo={repo} trip={open} stops={data.stops} items={data.items} onClose={() => setAiChat(false)} onNeedKey={() => setSettings(true)} />}
      {aiImport && repo && open && <AiImportDialog repo={repo} trip={open} onDone={() => setRemoteVersion((v) => v + 1)} onClose={() => setAiImport(false)} onNeedKey={() => setSettings(true)} />}
      {aiBooking && repo && open && <AiBookingDialog repo={repo} trip={open} onDone={() => setRemoteVersion((v) => v + 1)} onClose={() => setAiBooking(false)} onNeedKey={() => setSettings(true)} />}
      <section aria-label="Trip planner" className="absolute bottom-6 left-6 top-[84px] flex w-[360px] max-w-[calc(100%-3rem)] flex-col rounded-[20px] bg-panel p-[22px] shadow-card">
        {state.status === "loading" && <p className="text-ink-soft">Opening your trips…</p>}
        {state.status === "error" && <p role="alert" className="text-accent">{state.message}</p>}
        {repo && !open && <TripList repo={repo} trips={trips} onChange={loadTrips} onOpen={(t) => { setOpen(t); setTab("itinerary"); }} />}
        {repo && open && (
          <>
            {tab === "itinerary" && <TripView repo={repo} trip={open} data={data} selected={selected} onSelect={setSelected} onPlanAi={() => (sync.email ? setAiPlan(true) : setSettings(true))} onAsk={() => (sync.email ? setAiChat(true) : setSettings(true))} onFillDay={(stop, date) => (sync.email ? setAiDay({ stop, date }) : setSettings(true))} />}
            {tab !== "itinerary" && (
              <div className="-mx-2 -my-1 min-h-0 flex-1 overflow-y-auto px-2 py-1">
                {tab === "today" && <TodayPanel repo={repo} trip={open} days={data.days} stops={data.stops} items={data.items} onChange={data.reload} onTab={setTab} />}
                {tab === "journal" && <JournalPanel repo={repo} trip={open} days={data.days} stops={data.stops} items={data.items} version={remoteVersion} today={new Date().toLocaleDateString("sv")} />}
                {tab === "ideas" && <IdeasPanel repo={repo} trip={open} days={data.days} onChange={data.reload} version={remoteVersion} onImport={() => (sync.email ? setAiImport(true) : setSettings(true))} />}
                {tab === "bookings" && <BookingsPanel repo={repo} trip={open} version={remoteVersion} onExtract={() => (sync.email ? setAiBooking(true) : setSettings(true))} />}
                {tab === "packing" && <PackingPanel repo={repo} trip={open} version={remoteVersion} onChange={data.reload} />}
                {tab === "budget" && <BudgetPanel repo={repo} trip={open} version={remoteVersion} />}
              </div>
            )}
          </>
        )}
      </section>
      {tip && <Assistant tip={tip} onGo={(t, stopId) => { setTab(t); if (stopId) setSelected(stopId); }} />}
    </main>
  );
}
