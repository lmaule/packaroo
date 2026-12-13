import type { Tab, Tip } from "../domain/tips";

export function Assistant({ tip, onGo }: { tip: Tip; onGo: (tab: Tab, stopId?: string) => void }) {
  return (
    <aside aria-label="Trip tip" className="absolute bottom-6 right-6 w-[340px] rounded-[20px] border border-assistant-line bg-assistant p-5 text-white shadow-card">
      <p className="text-sm font-bold text-assistant-hi">Trip tip</p>
      <p className="mb-4 mt-2 text-sm leading-snug">{tip.text}</p>
      <button type="button" onClick={() => onGo(tip.tab, tip.stopId)} className="btn w-full bg-white text-[#2B1710] hover:brightness-95">{tip.action}</button>
    </aside>
  );
}
