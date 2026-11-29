# Development

Windows x64, Node.js/npm, Rust with the MSVC toolchain, Visual Studio C++ Build Tools, and WebView2 are required.

## Build

From app/:

```powershell
npm ci
npx tauri build --no-bundle
```

The executable is in app/src-tauri/target/release, or CARGO_TARGET_DIR/release when configured.
Run with npx tauri dev for development. Debug builds default to W:\games-test; release builds default to C:\Games.
Use Settings > Library > Games Folder to choose your library.

## Verify

From app/src-tauri/: cargo test --lib --locked

From the repository root:

```powershell
node tools/app/ui-probe.mjs --query "scene=settings&settings=controllers/0/r/1" tools/app/checks/controller-test.json
node tools/app/ui-probe.mjs --query scene=home tools/app/checks/settings-dim-over-home.json
node tools/app/ui-probe.mjs --query scene=home tools/app/checks/cloud.json
node tools/app/ui-probe.mjs --query scene=home tools/app/checks/gallery.json
node tools/app/ui-probe.mjs --query scene=home tools/app/checks/journal.json
node tools/app/ui-probe.mjs --query "" tools/app/checks/update-toast.json
node tools/app/ui-probe.mjs --query updated=1 tools/app/checks/updated-toast.json
node tools/app/ui-probe.mjs --query "" tools/app/checks/start-cloud.json
node tools/app/ui-probe.mjs --query "scene=home&gameMs=0" tools/app/checks/launch-screen.json
node tools/app/ui-probe.mjs --query "scene=home&gameMs=0" tools/app/checks/launch-failure.json
node tools/app/ui-probe.mjs --query "scene=home&gameMs=0" tools/app/checks/change-program.json
node tools/app/ui-probe.mjs --query scene=home tools/app/checks/copying.json
node tools/app/ui-probe.mjs --query "scene=home&gameMs=0" tools/app/checks/session-recap.json
node tools/app/ui-probe.mjs --query "scene=home&gameMs=0" tools/app/checks/trophies.json
node tools/app/ui-probe.mjs --query users=3 tools/app/checks/users.json
node tools/app/ui-probe.mjs --query "scene=settings&settings=library/1/r&stores=1" tools/app/checks/stores.json
node tools/app/ui-probe.mjs --query "scene=home&gameMs=0" tools/app/checks/play-log.json
node tools/app/ui-probe.mjs --query scene=home tools/app/checks/display-profile.json
node tools/app/ui-probe.mjs --query "scene=home&users=3" tools/app/checks/lists.json
node tools/app/ui-probe.mjs --query "scene=home&users=3&today=2026-11-10T20:00" tools/app/checks/recap.json
node tools/app/ui-probe.mjs --query "today=2026-11-10T20:00" tools/app/checks/recap-notice.json
node tools/app/ui-probe.mjs --query scene=home tools/app/checks/art-tint.json
node tools/app/ui-probe.mjs --query "scene=settings&settings=controllers/0/r/1" tools/app/checks/pad-family.json
```

The UI probe uses headless Edge and mock host data. Set EDGE to your Edge executable; its default path and the capture/input tools target the Windows development laptop.
The optional native test pad is enabled only with PADWAKE_TEST=1; leave it unset for normal runs.

## Portable files

Ship padwake.exe, LICENSE, NOTICE and setup instructions. Include the font license.
Trailers need ffmpeg.exe beside the app or on PATH; include its licenses and build/source provenance if bundling it.
Never include data/, browser profiles, API keys, logs, test libraries or reference recordings.
