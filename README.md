# CodeNote

Private, local-first code snippets & notes with AI refactoring, flashcard review, and a built-in Pomodoro timer.

**Your data never leaves your browser.** CodeNote stores everything in `localStorage` — no accounts, no servers, no tracking.

---

## Features

- **Local-first & private** — snippets, settings, review progress, and pomodoro history all persist in your browser under `codenote:v1:`. Export/import backups keep you in control.
- **Snippet library** — filter by pinned status and language, sort by recency, favorites, or title. Cards load in pages (6 on desktop, 4 on mobile) with a "load more" button.
- **Editor** — code with PrismJS syntax highlighting, auto language detection with manual override, and Markdown notes rendered with `marked` + sanitized with DOMPurify.
- **AI refactoring** — bring your own OpenAI-compatible API key and refactor any snippet with a system-prompted, behavior-preserving rewrite. The key lives only in your settings — nothing is sent to a CodeNote server (there is none).
- **Version history** — every snippet keeps snapshots; revert any past save (manual edits, AI refactors, and reverts are all tracked).
- **Flashcard review** — spaced-repetition queue (`again` ×0.5 / `good` ×1.25 / `easy` ×1.6, clamped to 1–60 days) with a due-count badge in the nav.
- **Pomodoro timer** — focus / short / long modes, auto-start next, long break after N sessions, chime + desktop notification, and a stats dashboard.
- **Trash** — deleted snippets are recoverable, then auto-purged after a configurable retention period.
- **Command palette** — `⌘K` / `Ctrl+K` for navigation, actions, theme toggle, and timer control; `?` shows all shortcuts.
- **Themes** — light, dark, or system, applied before first paint to avoid flash.
- **PWA / offline** — installable manifest + offline-first service worker, so the app opens even without a connection.

## Tech Stack

- [React 18](https://react.dev) + [TypeScript](https://www.typescriptlang.org/) (strict)
- [Vite 5](https://vite.dev)
- [PrismJS](https://prismjs.com) — syntax highlighting
- [marked](https://marked.js.org) + [DOMPurify](https://github.com/cure53/DOMPurify) — Markdown notes
- Hash-based routing (`#/editor/:id`, `#/review`, …) — no server config needed

## Getting Started

```bash
npm install
npm run dev        # start the dev server
npm run build      # typecheck + production build → dist/
npm run preview    # serve the production build locally
npm run typecheck  # tsc --noEmit only
```

## Project Structure

```
src/
├── App.tsx                 # shell: routing, topbar, theme, shortcuts
├── pages/
│   ├── LibraryPage.tsx     # snippet grid + filters + load-more pager
│   ├── EditorPage.tsx      # code editor, notes, versions, AI refactor
│   ├── ReviewPage.tsx      # spaced-repetition flashcards
│   ├── StatsPage.tsx       # pomodoro statistics
│   └── SettingsPage.tsx    # theme, AI key, pomodoro, trash retention
├── components/             # CodeBlock, SnippetCard, PomodoroTimer,
│                           # CommandPalette, toast, confirm, icons, …
├── hooks/                  # useStore, usePomodoro, usePersistedState,
│                           # useReviewSession, useMediaQuery
├── lib/                    # storage, ai, review, pomodoro, versions,
│                           # highlight, trash, share, clipboard, …
├── styles/                 # theme.css, global.css, app.css, …
└── types.ts                # Snippet, Settings, versions, …
```

## Data Model

All data lives in `localStorage` namespaced under `codenote:v1:`:

| Key | Contents |
|---|---|
| `codenote:v1:snippets` | snippet map (id → `Snippet`) + version snapshots |
| `codenote:v1:settings` | theme, AI, pomodoro, trash retention |
| `codenote:v1:...` | trash index, pomodoro history, review state |

Writes are debounced (300 ms) to avoid hammering storage; the current write is flushed before exports or any read that needs to be fresh.

## Deployment

Static SPA — deploy `dist/` anywhere:

- **Netlify** — a `netlify.toml` is included (build `npm run build`, publish `dist`, SPA fallback redirect). Drag-and-drop the `dist` folder also works.
- Vercel / Cloudflare Pages / GitHub Pages — static hosting with SPA fallback enabled.

The PWA manifest, app icon, and service worker ship in `public/`; the service worker is registered only in production builds.

## Privacy

- No analytics, no telemetry, no accounts, no server requests at runtime.
- The only outbound calls are to **your** configured AI provider when you press "Refactor".
- Clear your browser data → CodeNote's data goes with it. Use the export/import backup to move between devices or browsers.