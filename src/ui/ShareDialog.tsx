import { useCallback, useEffect, useState } from "react";
import { inviteMember, loadSharing, removeMember, type Sharing } from "../sync/sharing";
import type { SyncState } from "../sync/useSync";
import type { Trip } from "../domain/trips";

/** Lists who can edit a trip and lets its owner invite or remove people. Needs an account, because sharing goes through the cloud. */
export function ShareDialog({ sync, trip, onClose }: { sync: SyncState; trip: Trip; onClose: () => void }) {
  const { client, userId } = sync;
  const [sharing, setSharing] = useState<Sharing | null>(null);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!client) return;
    try {
      await sync.flush();
      setSharing(await loadSharing(client, trip.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [client, sync, trip.id]);
  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip.id, client]);

  if (!client) return null;
  const isOwner = sharing?.members.some((m) => m.userId === userId && m.role === "owner") ?? false;

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const result = await inviteMember(client, trip.id, email);
      setNote(result === "joined" ? `${email.trim()} can now edit this trip.` : `${email.trim()} will get access when they sign up and sign in.`);
      setEmail("");
      setSharing(await loadSharing(client, trip.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (memberId: string) => {
    setError(null);
    try {
      await removeMember(client, trip.id, memberId);
      setSharing(await loadSharing(client, trip.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div role="dialog" aria-label="Share trip" className="absolute left-1/2 top-[84px] z-20 w-[360px] max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-[20px] bg-panel p-5 text-sm shadow-card">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-bold">Share “{trip.title}”</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="grid h-7 w-7 place-items-center rounded-full text-ink-soft hover:bg-accent-tint">✕</button>
      </div>
      {!sharing && !error && <p className="text-ink-soft">Uploading the trip…</p>}
      {sharing && (
        <ul className="mb-4 flex flex-col gap-2">
          {sharing.members.map((m) => (
            <li key={m.userId} className="flex items-center justify-between gap-2">
              <span className="min-w-0 break-all">{m.email}{m.userId === userId ? " (you)" : ""}</span>
              <span className="flex shrink-0 items-center gap-2 text-xs text-ink-soft">
                {m.role === "owner" ? "Owner" : "Can edit"}
                {isOwner && m.role !== "owner" && (
                  <button type="button" onClick={() => remove(m.userId)} aria-label={`Remove ${m.email}`} className="font-semibold text-accent">Remove</button>
                )}
              </span>
            </li>
          ))}
          {sharing.pending.map((p) => (
            <li key={p} className="flex items-center justify-between gap-2 text-ink-soft"><span className="break-all">{p}</span><span className="text-xs">Invited</span></li>
          ))}
        </ul>
      )}
      {isOwner && (
        <form onSubmit={invite} className="flex gap-2">
          <input type="email" required aria-label="Invite by email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-line bg-field px-3 py-2 outline-none focus:border-accent" />
          <button type="submit" disabled={busy} className="rounded-full bg-accent px-4 py-2 font-semibold text-on-accent disabled:opacity-60">Invite</button>
        </form>
      )}
      {sharing && !isOwner && <p className="text-ink-soft">Only the owner can invite people.</p>}
      {note && <p role="status" className="mt-3 text-ink-soft">{note}</p>}
      {error && <p role="alert" className="mt-3 text-accent">{error}</p>}
    </div>
  );
}
