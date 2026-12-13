import { useEffect, useState } from "react";
import { testKey } from "../ai/claude";
import { clearApiKey, getApiKey, keyStoreAvailable, looksLikeKey, maskKey, saveApiKey } from "../ai/keystore";

/** Settings for the AI features: the person's own Claude API key, kept in the operating system's secure storage. */
export function SettingsDialog({ signedIn, onClose, onKeyChange }: { signedIn: boolean; onClose: () => void; onKeyChange: (hasKey: boolean) => void }) {
  const [saved, setSaved] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const available = keyStoreAvailable();

  useEffect(() => {
    if (available) getApiKey().then(setSaved).catch((e) => setNote({ ok: false, text: String(e) }));
  }, [available]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setNote(null);
    try {
      await fn();
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!looksLikeKey(draft)) return setNote({ ok: false, text: "That doesn't look like a Claude API key. It starts with sk-ant-." });
    const key = draft.trim();
    void run(async () => {
      await testKey(key);
      await saveApiKey(key);
      setSaved(key);
      setDraft("");
      onKeyChange(true);
      setNote({ ok: true, text: "Key works and is saved." });
    });
  };

  const remove = () =>
    run(async () => {
      await clearApiKey();
      setSaved(null);
      onKeyChange(false);
      setNote({ ok: true, text: "Key removed from this computer." });
    });

  const field = "w-full rounded-lg border border-line bg-field px-3 py-2 text-sm text-ink outline-none focus:border-accent";
  return (
    <div role="dialog" aria-modal="true" aria-label="Settings" className="fixed inset-0 z-30 grid place-items-center bg-black/30 p-4">
      <div className="flex w-full max-w-md flex-col gap-4 rounded-[20px] bg-panel p-6 text-sm shadow-card">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Settings</h2>
          <button type="button" onClick={onClose} className="rounded-full px-3 py-1 font-semibold text-ink-soft hover:bg-accent-tint">Close</button>
        </div>
        <section aria-labelledby="ai-heading" className="flex flex-col gap-3">
          <h3 id="ai-heading" className="font-bold">AI planning</h3>
          <p className="text-ink-soft">Packaroo uses your own Claude API key, so you pay Anthropic directly for what you use. Get one at console.anthropic.com. The key stays in this computer's secure storage and is sent only to Anthropic.</p>
          {!signedIn && <p role="status" className="rounded-lg bg-accent-tint p-3">AI features need an account. Sign in from the top bar first.</p>}
          {!available && <p role="status" className="rounded-lg bg-accent-tint p-3">The key can only be stored in the desktop app.</p>}
          {available && saved && (
            <div className="flex items-center justify-between gap-3">
              <p>Saved key: <strong>{maskKey(saved)}</strong></p>
              <button type="button" onClick={remove} disabled={busy} className="rounded-full px-4 py-1.5 font-semibold text-ink-soft hover:bg-accent-tint disabled:opacity-60">Remove</button>
            </div>
          )}
          {available && (
            <form onSubmit={save} className="flex flex-col gap-3">
              <label className="flex flex-col gap-1 font-semibold">{saved ? "Replace key" : "Claude API key"}
                <input type="password" autoComplete="off" spellCheck={false} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="sk-ant-…" className={field} />
              </label>
              <button type="submit" disabled={busy || !draft} className="rounded-full bg-accent px-4 py-2 font-semibold text-on-accent disabled:opacity-60">{busy ? "Checking…" : "Test and save"}</button>
            </form>
          )}
          {note && <p role={note.ok ? "status" : "alert"} className={note.ok ? "text-ink" : "text-accent"}>{note.text}</p>}
        </section>
      </div>
    </div>
  );
}
