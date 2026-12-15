# Packaroo: developer guide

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
2. Run each file in `supabase/migrations/` once, in order, in the SQL Editor (0001 to 0005), then `notify pgrst, 'reload schema';`.
3. Copy `.env.example` to `.env` and fill in the project URL and anon key (Settings → API). Release builds read the committed `.env.production`. The anon key is public by design.

How it works: every row has a UUID, an `updated_at` time and a `deleted` flag. The app pushes rows changed since its last upload and pulls rows with a higher server `seq` than it has seen. When two people edit the same row, the later `updated_at` wins (whole row, so clocks should be roughly right). Row-level security limits every trip to its members, and Supabase Realtime tells open apps to pull.

## Releases and auto-update

Installed copies check GitHub Releases at launch and offer "Update and restart" when a newer version exists. Installers are unsigned (Windows SmartScreen and macOS Gatekeeper warn on the first install), but updates are verified with a signing key so only you can publish them.

### One-time setup

1. Generate the key pair on your computer (PowerShell on Windows). Pick a password when asked:
   ```
   npx tauri signer generate -w $HOME\.tauri\packaroo.key
   ```
   This writes `packaroo.key` (private, never commit or share it) and `packaroo.key.pub` (public). Keep a backup of the private key and password: if you lose them, installed apps can no longer be updated and everyone must reinstall.
2. In GitHub, open the repo's Settings → Secrets and variables → Actions:
   - Secrets tab, new repository secret `TAURI_SIGNING_PRIVATE_KEY`: the full contents of `packaroo.key`.
   - Secrets tab, new repository secret `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: the password you chose.
   - Variables tab, new repository variable `UPDATER_PUBKEY`: the full contents of `packaroo.key.pub`.
3. In Settings → Actions → General, set Workflow permissions to "Read and write permissions".

### Publishing a version

Push a tag; the version in the tag becomes the app version (it must be higher than the installed one):

```
git tag v0.2.0
git push origin v0.2.0
```

The Release workflow builds Windows, macOS and Linux installers, signs the update files and publishes a release with `latest.json`, which installed apps read. The very first release has to be installed by hand from the Releases page; releases made before this feature cannot update themselves.
