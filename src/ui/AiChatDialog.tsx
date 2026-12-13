import { useEffect, useRef, useState } from "react";
import { askAboutTrip, summarizeTrip } from "../ai/chat";
import type { ChatMessage } from "../ai/claude";
import { getApiKey } from "../ai/keystore";
import { ChatText } from "./ChatText";
import { ExtrasRepo } from "../domain/extras";
import type { PlanItem, Stop, Trip, TripRepo } from "../domain/trips";

/** A read-only conversation about the open trip. Claude sees the trip's stops, plans and bookings (not confirmation codes) and cannot change anything. */
export function AiChatDialog({ repo, trip, stops, items, onClose, onNeedKey }: {
  repo: TripRepo; trip: Trip; stops: Stop[]; items: PlanItem[]; onClose: () => void; onNeedKey: () => void;
}) {
  const [key, setKey] = useState<string | null | undefined>(undefined);
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getApiKey().then(setKey).catch(() => setKey(null));
  }, []);
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: "end" });
  }, [history, busy]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = text.trim();
    if (!q || !key || busy) return;
    const next: ChatMessage[] = [...history, { role: "user", content: q }];
    setHistory(next);
    setText("");
    setBusy(true);
    setError(null);
    try {
      const bookings = await new ExtrasRepo(repo.db).listBookings(trip.id);
      const answer = await askAboutTrip(key, summarizeTrip(trip, stops, items, bookings), next);
      setHistory([...next, { role: "assistant", content: answer }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Ask about this trip" className="fixed inset-0 z-30 grid place-items-center bg-black/30 p-4">
      <div className="flex h-[min(640px,calc(100dvh-2rem))] w-full max-w-lg flex-col gap-3 rounded-[20px] bg-panel p-6 text-sm shadow-card">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Ask about {trip.title}</h2>
          <button type="button" onClick={onClose} className="rounded-full px-3 py-1 font-semibold text-ink-soft hover:bg-accent-tint">Close</button>
        </div>
        <p className="text-xs text-ink-soft">Claude can see your stops, plans and bookings, but not confirmation codes, and it can't change anything. The chat isn't saved.</p>
        {key === null && (
          <p role="status" className="rounded-lg bg-accent-tint p-3">Add your Claude API key first. <button type="button" onClick={() => { onClose(); onNeedKey(); }} className="font-semibold underline">Open settings</button></p>
        )}
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto" aria-live="polite">
          {history.length === 0 && <p className="text-ink-soft">Try "What should we do on a rainy day in {stops[0]?.place.name ?? "the first stop"}?" or "Is anything missing from my plan?"</p>}
          {history.map((m, i) => (
            <div key={i} className={m.role === "user" ? "self-end whitespace-pre-wrap rounded-2xl bg-accent-tint px-3 py-2" : "self-start rounded-2xl bg-field px-3 py-2"}>
              <span className="sr-only">{m.role === "user" ? "You: " : "Claude: "}</span>
              {m.role === "user" ? m.content : <ChatText text={m.content} />}
            </div>
          ))}
          {busy && <p className="self-start text-ink-soft">Thinking…</p>}
          <div ref={end} />
        </div>
        {error && <p role="alert" className="text-accent">{error}</p>}
        <form onSubmit={send} className="flex gap-2">
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} aria-label="Your question" placeholder="Ask anything about the trip" className="field flex-1" />
          <button type="submit" disabled={busy || !key || !text.trim()} className="rounded-full bg-accent px-4 py-2 font-semibold text-on-accent disabled:opacity-60">Send</button>
        </form>
      </div>
    </div>
  );
}
