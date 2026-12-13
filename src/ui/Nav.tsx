import type { Tab } from "../domain/tips";
import type { Theme } from "./theme";
import { AccountMenu } from "./AccountMenu";
import type { SyncState } from "../sync/useSync";

const TABS: { id: Tab; label: string }[] = [
  { id: "itinerary", label: "Itinerary" },
  { id: "today", label: "Today" },
  { id: "journal", label: "Journal" },
  { id: "ideas", label: "Ideas" },
  { id: "bookings", label: "Bookings" },
  { id: "packing", label: "Packing" },
  { id: "budget", label: "Budget" },
];

interface Props {
  title: string | null;
  tab: Tab;
  onTab: (t: Tab) => void;
  onHome: () => void;
  theme: Theme;
  onToggleTheme: () => void;
  sync: SyncState;
  onShare?: () => void;
  onSettings: () => void;
}

export function Nav({ title, tab, onTab, onHome, theme, onToggleTheme, sync, onShare, onSettings }: Props) {
  return (
    <nav aria-label="Main" className="absolute left-1/2 top-5 z-10 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-5 rounded-full bg-panel px-[22px] py-2 text-sm shadow-pill">
      <button type="button" onClick={onHome} className="font-bold text-accent">Packaroo</button>
      {title && (
        <>
          <span className="max-w-[180px] truncate font-semibold">{title}</span>
          {onShare && <button type="button" onClick={onShare} className="rounded-full bg-accent-tint px-3 py-1 text-xs font-semibold text-accent">Share</button>}
          {TABS.map((t) => (
            <button key={t.id} type="button" onClick={() => onTab(t.id)} aria-current={tab === t.id ? "page" : undefined}
              className={tab === t.id ? "border-b-2 border-accent py-1 font-semibold" : "py-1 text-ink-soft hover:text-ink"}>
              {t.label}
            </button>
          ))}
        </>
      )}
      <AccountMenu sync={sync} />
      <button type="button" onClick={onSettings} className="text-ink-soft hover:text-ink">Settings</button>
      <button type="button" onClick={onToggleTheme} aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} className="-mr-2 grid h-8 w-8 place-items-center rounded-full text-ink-soft hover:bg-accent-tint hover:text-ink">
        {theme === "dark" ? (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>
        )}
      </button>
    </nav>
  );
}
