import { useState } from "react";
import type { SyncState } from "../sync/useSync";

const LABEL = { off: "Sync off", syncing: "Syncing…", synced: "Synced", error: "Sync problem" } as const;

/** Nav pill plus a small panel for the optional account. Without an account the app is entirely local. */
export function AccountMenu({ sync }: { sync: SyncState }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (!sync.configured) return null;
  const signedIn = sync.email !== null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await (mode === "in" ? sync.signIn(email, password) : sync.signUp(email, password));
      setPassword("");
      setOpen(false);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const field = "w-full rounded-lg border border-line bg-field px-3 py-2 text-sm text-ink outline-none focus:border-accent";
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="dialog"
        className="flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold text-ink-soft hover:bg-accent-tint hover:text-ink">
        <span aria-hidden="true" className={`h-2 w-2 rounded-full ${sync.status === "error" ? "bg-red-600" : sync.status === "off" ? "bg-ink-soft/40" : "bg-emerald-600"}`} />
        {signedIn ? LABEL[sync.status] : "Sign in"}
      </button>
      {open && (
        <div role="dialog" aria-label="Account" className="absolute right-0 top-full z-20 mt-3 w-72 rounded-[16px] bg-panel p-4 text-sm shadow-card">
          {signedIn ? (
            <div className="flex flex-col gap-3">
              <p className="text-ink-soft">Signed in as <strong className="break-all text-ink">{sync.email}</strong></p>
              {sync.error && <p role="alert" className="text-accent">{sync.error}</p>}
              <div className="flex gap-2">
                <button type="button" onClick={sync.syncNow} className="rounded-full bg-accent px-4 py-1.5 font-semibold text-on-accent">Sync now</button>
                <button type="button" onClick={() => { void sync.signOut(); setOpen(false); }} className="rounded-full px-4 py-1.5 font-semibold text-ink-soft hover:bg-accent-tint">Sign out</button>
              </div>
              <p className="text-xs text-ink-soft">Signing out keeps your trips on this computer.</p>
            </div>
          ) : (
            <form onSubmit={submit} className="flex flex-col gap-3">
              <p className="text-ink-soft">An account is optional. It lets you back up trips and plan together.</p>
              <label className="flex flex-col gap-1 font-semibold">Email
                <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
              </label>
              <label className="flex flex-col gap-1 font-semibold">Password
                <input type="password" required minLength={8} autoComplete={mode === "in" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
              </label>
              {message && <p role="alert" className="text-accent">{message}</p>}
              <button type="submit" disabled={busy} className="rounded-full bg-accent px-4 py-2 font-semibold text-on-accent disabled:opacity-60">
                {mode === "in" ? "Sign in" : "Create account"}
              </button>
              <button type="button" onClick={() => { setMode(mode === "in" ? "up" : "in"); setMessage(null); }} className="text-xs font-semibold text-ink-soft hover:text-ink">
                {mode === "in" ? "New here? Create an account" : "Have an account? Sign in"}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
