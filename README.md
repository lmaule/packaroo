# Packaroo

A desktop travel planner with AI itinerary building. Built with Tauri 2, React and TypeScript.
Targets Windows, macOS and Linux; iOS and Android come in version 2.

## Develop

Requirements: Node 22, Rust (stable), and the [Tauri system prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS.

```
npm install
npm run tauri dev     # run the desktop app
npm test              # unit tests
npm run build         # type-check and build the web UI
```

CI builds unsigned installers for all three systems on every push to `main` and on pull requests.

## Cloud sync and sharing (optional)

Packaroo works fully offline with no account. To enable sign-in, sync, invites and live updates:

1. Create a free [Supabase](https://supabase.com) project. In Authentication → Providers → Email, turn off "Confirm email".
2. Run each file in `supabase/migrations/` once, in order, in the SQL Editor (0001, 0002, 0003), then `notify pgrst, 'reload schema';`.
3. Copy `.env.example` to `.env` and fill in the project URL and anon key (Settings → API). Release builds read the committed `.env.production`. The anon key is public by design.

How it works: every row has a UUID, an `updated_at` time and a `deleted` flag. The app pushes rows changed since its last upload and pulls rows with a higher server `seq` than it has seen. When two people edit the same row, the later `updated_at` wins (whole row, so clocks should be roughly right). Row-level security limits every trip to its members, and Supabase Realtime tells open apps to pull.
