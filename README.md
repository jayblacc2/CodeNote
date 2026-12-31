# CodeNote

Private, local-first code snippets & notes with AI refactoring, flashcard review, and a built-in Pomodoro timer.

**Your snippets stay in your browser.** CodeNote stores your library in `localStorage`. Built-in AI refactoring runs through a secure serverless proxy with sign-in and daily quotas — no AI provider API key is ever stored in your browser.

---

## Features

- **Local-first & private** — snippets, settings, review progress, and pomodoro history all persist in your browser under `codenote:v1:`. Export/import backups keep you in control.
- **Snippet library** — filter by pinned status and language, sort by recency, favorites, or title. Cards load in pages (6 on desktop, 4 on mobile) with a "load more" button.
- **Editor** — code with PrismJS syntax highlighting, auto language detection with manual override, and Markdown notes rendered with `marked` + sanitized with DOMPurify.
- **AI refactoring (built-in, keyless in browser)** — refactor any snippet with a server-side system prompt and behavior-preserving rewrite. The OpenAI key lives only in a Vercel serverless function (`api/refactor.ts`); callers authenticate with Supabase Auth and are rate-limited by a daily per-user quota.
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
- [Vercel Serverless Functions](https://vercel.com/docs/functions) (`api/refactor.ts`) — OpenAI proxy with JWT verification and quota enforcement
- [Supabase Auth](https://supabase.com/auth) — email magic links + Google OAuth (session JWT only, dynamically imported)
- [Upstash Redis](https://upstash.com) / Vercel KV — atomic daily per-user usage quotas
- [PrismJS](https://prismjs.com) — syntax highlighting
- [marked](https://marked.js.org) + [DOMPurify](https://github.com/cure53/DOMPurify) — Markdown notes
- Hash-based routing (`#/editor/:id`, `#/review`, …)

## Getting Started

```bash
npm install
npm run dev          # plain Vite dev server (no serverless AI proxy)
vercel env pull      # pull server env vars into .env.local (requires Vercel CLI login)
npm run dev:vercel   # run Vite + /api serverless functions locally via `vercel dev`
npm run build        # typecheck client + api and build production bundle → dist/
npm run preview      # serve the production build locally (static only)
npm run typecheck    # tsc --noEmit for both client and api
```

## AI Proxy Setup (one-time)

The AI key never ships to the browser — it lives in server environment variables. To enable AI refactoring:

1. **Supabase Auth:** create a project at [supabase.com](https://supabase.com). Under **Authentication → Providers**, enable Email (magic link) and optionally Google. Add your deployment URL (e.g. `https://your-app.vercel.app/**` and `http://localhost:3000/**`) under **Authentication → URL Configuration → Redirect URLs**.
2. **Upstash Redis / Vercel KV:** in your Vercel project, open **Storage → Connect Database → Upstash Redis** (or create a free database at upstash.com). This provides quota keys so users can't exceed their daily allowance.
3. **AI provider:** use OpenAI or **any OpenAI-compatible provider** (OpenRouter, Groq, DeepSeek, Together, Moonshot, Mistral, local Ollama/LM Studio, etc.). Create an API key for that provider and set a **monthly spend/budget cap** if your provider supports one.
4. **Environment variables** — set these in Vercel Project Settings → Environment Variables (and in `.env.local` for local dev; see `.env.example`):

| Variable | Scope | Purpose |
|---|---|---|
| `AI_API_KEY` (or `OPENAI_API_KEY`) | Server only | Provider secret. **Never** prefix with `VITE_` |
| `AI_BASE_URL` | Server only (optional) | OpenAI-compatible base URL, e.g. `https://openrouter.ai/api/v1`, `https://api.groq.com/openai/v1`, `https://api.deepseek.com/v1`. Defaults to `https://api.openai.com/v1`. Must be HTTPS (HTTP allowed only for localhost). Full `…/chat/completions` URLs are normalized automatically. |
| `AI_MODEL` | Server only (optional) | Model ID your provider expects (e.g. `openai/gpt-4o-mini` on OpenRouter, `llama-3.3-70b-versatile` on Groq). Defaults to `gpt-4o-mini` |
| `AI_DAILY_LIMIT` | Server only (optional) | Daily refactors per user. Defaults to `20` |
| `VITE_SUPABASE_URL` | Public client + server | Supabase project URL (also read by the server function) |
| `VITE_SUPABASE_ANON_KEY` | Public client + server | Supabase anon/publishable key for verifying user JWTs |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Server only | Quota database credentials (or `KV_REST_API_URL` / `KV_REST_API_TOKEN` set automatically by Vercel's KV integration) |

Without Supabase or quota storage configured, `/api/refactor` fails closed (returns `503`) rather than allowing unthrottled requests.

### Security headers

`vercel.json` sets a strict `Content-Security-Policy` (`script-src 'self'`, restricted `connect-src` allowing only same-origin and Supabase Auth, no `frame-ancestors`, etc.), plus `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, and `Cache-Control: no-store` for `/api/*`. The theme pre-paint script lives in `public/theme-init.js` so no inline script exception is needed. (If you deploy to Netlify instead, use a Netlify Function and configure `netlify.toml` headers — `_headers` is included as a fallback.)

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
| `codenote:v1:settings` | theme, pomodoro, trash retention (legacy `ai` credentials are automatically purged on load) |
| `codenote:v1:...` | trash index, pomodoro history, review state |

Writes are debounced (300 ms) to avoid hammering storage; the current write is flushed before exports or any read that needs to be fresh.

## Deployment

Static SPA — deploy `dist/` anywhere:

- **Netlify** — a `netlify.toml` is included (build `npm run build`, publish `dist`, SPA fallback redirect). Drag-and-drop the `dist` folder also works.
- Vercel / Cloudflare Pages / GitHub Pages — static hosting with SPA fallback enabled.

The PWA manifest, app icon, and service worker ship in `public/`; the service worker is registered only in production builds.

## Privacy

- Snippets, notes, version history, and review progress are stored in `localStorage` on your device — never uploaded to a CodeNote database. Export/import backups never include API keys.
- Signing in uses Supabase Auth (a revocable session token is kept under `codenote:auth` in `localStorage` so you stay signed in).
- When you press **Refactor with AI**, that snippet is sent over HTTPS to CodeNote's serverless proxy (`/api/refactor`), which verifies your session, checks your daily quota, and forwards the snippet to your configured OpenAI-compatible AI provider (OpenAI, OpenRouter, Groq, DeepSeek, etc.). The proxy does not log or persist your code, and the provider API key never touches your browser.
- Clear your browser data → CodeNote's local data goes with it. Use the export/import backup to move between devices or browsers.