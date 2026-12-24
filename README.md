# Polotno App

Free desktop design editor for Mac, Windows, and Linux. Local-first: designs
are local JSON files, no accounts. Stock media, templates, and Google Fonts
load from the network; a true offline mode is planned for later.

The app has a built-in MCP server. Any AI agent (Claude, Cursor, Codex, …) can
create, edit, see, and export designs while you edit the same designs in the
editor. Agent edits and your edits share one undo stack.

Linux: `.deb`, `.rpm`, `.pacman` and AppImage, see [docs/linux-install.md](docs/linux-install.md).

## Development

Requires Node.js 22.13 or newer (`.nvmrc`).

```bash
npm install
npm run dev          # editor with hot reload
npm run build        # typecheck + build app, MCP server, and .mcpb bundle
npm run build:unpack # packaged app in dist/ for a local smoke test
```

Set `VITE_POLOTNO_KEY` to your Polotno license key. Register the domain
`electron` for that key at https://polotno.com/cabinet — the packaged app runs
on `file://`, which the SDK reports as origin `electron`.

Crash reporting goes to Sentry when the build has `MAIN_VITE_SENTRY_DSN` set
(JS errors in every process plus native crashes; no tracing or replay). Builds
without it report nothing. With `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and
`SENTRY_PROJECT` also set, `npm run build` uploads source maps and deletes them
from `out/`. The release workflow reads the `SENTRY_DSN` and
`SENTRY_AUTH_TOKEN` secrets and the `SENTRY_ORG` / `SENTRY_PROJECT` variables.

Usage counts go to [Plausible](https://plausible.io) when the build has
`MAIN_VITE_PLAUSIBLE_DOMAIN` set (the release workflow reads the
`PLAUSIBLE_DOMAIN` variable). Each install sends `New install` once and
`Daily active`, `Weekly active` and `Monthly active` at most once per period,
with the app version and OS: no ID, nothing about designs or files. Read each
goal's total, not its uniques, and keep the Plausible site's timezone on UTC.

## Connect an AI agent

Open the app and click **Connect AI**. The app runs a local MCP server at
`http://127.0.0.1:41414/mcp`, protected by a per-install token. The app must be
running to serve agents.

| Client | How |
| --- | --- |
| Claude Desktop | **Download for Claude Desktop (.mcpb)**, then double-click the file |
| Claude Code | **Copy Claude Code command**, then paste it in a terminal |
| Codex (CLI, app, IDE) | **Copy Codex config**, then paste it into `~/.codex/config.toml` |
| Cursor | **Add to Cursor** |
| VS Code | **Add to VS Code** |
| Any MCP client | **Copy config JSON** (streamable HTTP + `Authorization: Bearer <token>`) |

Agents get 20 tools (create/edit/place images/render/lint/export) and the bundled
`polotno-design` skill as MCP resources under `polotno://skill/`.

## Headless CLI

The same binary renders and lints without a window:

```bash
polotno render design.json -o out.png [--page 2] [--pixel-ratio 2]
polotno render a.json b.json -o outdir/ [--format png|jpeg|pdf|pdf-flat]
polotno lint design.json [--json]
```

`pdf` keeps text selectable and embeds every font, so a font that cannot load
fails the export. `pdf-flat` rasterizes the pages instead: no selectable text,
but it reproduces the canvas exactly and never fails on a font. The editor's
Export menu and the `export_design` MCP tool use the same two names.

Exit codes: 0 ok, 1 render failure, 2 bad arguments, 3 invalid design JSON,
4 lint found errors.

The CLI renders in a hidden window, so it needs a display. On a Linux machine
without one (SSH, CI) it exits 1 with a hint; run it under Xvfb:
`xvfb-run -a polotno render …`.

## File format

One design = one JSON file (`.polotno`, plain JSON). The content is exactly
`store.toJSON()` from the Polotno SDK. `@polotno/schema` documents and
validates the format. Assets are URLs or data URLs inside the file.

Designs without a file autosave as drafts and come back on the next launch.
File-backed designs autosave to their file (about 1 s after a change).

## Repository layout

- `src/main` — Electron main process: files, tabs registry, bridge router, MCP launcher, CLI
- `src/preload` — typed `window.desktop` IPC bridge
- `src/renderer` — Polotno editor, tabs, executor, lint
- `src/mcp-server` — MCP server (runs as a utilityProcess, bundled by esbuild)
- `src/shared` — IPC + command contracts (single source of truth)
- `mcpb/` — Claude Desktop bundle (stdio proxy + manifest)
- `vendor/skills` — pinned copy of the `polotno-design` skill (`scripts/sync-skills.mjs`)
- `scripts/` — font pack, template previews, MCP/mcpb builds, skill sync
