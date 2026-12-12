# Waymark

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
