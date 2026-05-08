# Memereact

Windows-only Tauri app for triggering stream overlay media through hotkeys.

## Current v1 Scope

- Tauri + React control console
- AppData project initialization
- Project config read/write
- Media import into project assets
- Local Overlay HTTP server
- Overlay WebSocket playback commands
- DOM based image/GIF/video/audio runtime
- Internal audio tracks: Master, SFX, Music, Video, Voice
- Windows `WH_KEYBOARD_LL` hook module
- `requireAdministrator` Windows manifest resource

## Development

Install Node dependencies:

```powershell
npm install
```

Run frontend checks:

```powershell
npm run build
npm run lint
```

Run the Tauri app after Rust is installed:

```powershell
npm run tauri dev
```

The overlay URL defaults to:

```text
http://127.0.0.1:17890/overlay
```

## Rust Requirement

This project needs Rust and Cargo in `PATH`. On a fresh Windows machine, install Rust through rustup, then reopen the terminal:

```powershell
winget install Rustlang.Rustup
```

After that, verify:

```powershell
rustc --version
cargo --version
npm run tauri info
```
