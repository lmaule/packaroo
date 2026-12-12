export function App() {
  return (
    <main className="flex h-screen items-center justify-center bg-land">
      <div className="rounded-2xl bg-panel p-8 shadow-lg">
        <h1 className="text-2xl font-bold text-ink">Waymark</h1>
        <p className="mt-2 text-ink-soft">Your trip planner is getting set up.</p>
        <button
          type="button"
          className="mt-6 rounded-xl bg-accent px-4 py-3 font-semibold text-white"
        >
          Start a trip
        </button>
      </div>
    </main>
  );
}
