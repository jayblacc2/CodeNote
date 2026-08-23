# CodeNote — Development Plan
**Private, local-first code snippet & notes manager with AI-powered refactoring**

A client-side-only web application for storing, formatting, managing, and learning from code snippets and personal notes. 100% of user data lives in the browser's `localStorage`. No backend database. No third-party servers — except explicit, user-initiated AI API calls to OpenAI-compatible endpoints using the user's own key.

---

## 1. Product Overview

### Problem
Existing web snippet apps (Gist, Codepen notes, etc.) mangle pasted code blocks, require accounts/backends, or transmit data to third parties. There is no lightweight private tool where a developer can paste raw code, have it auto-formatted/highlighted, attach learning notes, share it to chat apps in one tap, and optionally refactor it with their own AI key.

### Solution
CodeNote: a zero-backend PWA-style web app.

| Capability | Detail |
|---|---|
| Snippet storage | Auto-detected language, syntax-highlighted, preserved whitespace |
| Mandatory metadata | Custom title + auto timestamp (created / last edited) + free-form notes |
| Inline editing | Title, notes, and code all editable in place |
| Sharing | Web Share API native share sheet → WhatsApp / Telegram / Slack / SMS / email etc. |
| AI refactor | User-provided OpenAI-compatible API key, called directly from the browser |
| Organization | Tags (language / project / topic), full-text search, favorites/pinned |
| Extras | Version history with revert, copy-to-clipboard, Markdown notes, light/dark theme |

### Supported Languages (initial set)
JavaScript (core), **React/JSX**, Vue (SFC), Next.js (JSX/TSX patterns), Python — via Prism.js grammars; extensible to any Prism-supported language (TypeScript, HTML/CSS, SQL, Go, Rust…).

---

## 2. Architecture & Tech Stack

```
┌───────────────────────────────────────────────────────┐
│                  Browser (client only)                │
│                                                       │
│  React 18 + Vite ── UI layer                          │
│      │                                                │
│      ├── Prism.js ── syntax highlighting              │
│      ├── marked + DOMPurify ── Markdown note render   │
│      ├── localStorage adapter ── persistence          │
│      │     • snippets, versions, tags                 │
│      │     • settings (API key, endpoint, theme)      │
│      ├── fetch() ── direct call to user's             │
│      │     OpenAI-compatible endpoint (only network   │
│      │     traffic ever leaves the app)               │
│      └── navigator.share() / clipboard API            │
└───────────────────────────────────────────────────────┘
        ✗ No server  ✗ No DB  ✗ No analytics  ✗ No telemetry
```

**Stack decision**

| Layer | Choice | Rationale |
|---|---|---|
| Framework | **React 18 + TypeScript**, built with **Vite** | Component model fits library/editor/settings views; TS prevents data-model regressions; Vite gives instant dev builds and a static output deployable anywhere (GitHub Pages, Netlify, `file://`-adjacent static hosts) |
| State | React Context + reducers (no Redux/Zustand) | Small app surface; avoids dependency weight |
| Styling | CSS custom properties + CSS Modules | Trivial theme switching via `[data-theme]` attribute |
| Highlighting | **Prism.js** (`prism-react-renderer` alternative) | Broad grammar coverage incl. jsx/tsx/vue/python; works synchronously client-side |
| Markdown | `marked` + `DOMPurify` sanitize | Safe rich-text notes without XSS risk |
| IDs/timestamps | `crypto.randomUUID()` + ISO 8601 strings | Deterministic sort, no deps |

**Privacy invariant (enforced by design):**
- Single `fetch` usage site = AI service module. Everything else is pure client logic.
- No CDN fonts/scripts at runtime if deployed offline-first (bundle everything).
- A visible indicator appears whenever an AI request fires ("Request sent to `<endpoint>`").

---

## 3. Local Storage Data Model

Single namespaced key per concern (`localStorage["codenote:v1:<entity>"]`) to avoid one giant JSON blob:

```ts
// codenote:v1:snippets → Record<id, Snippet>
interface Snippet {
  id: string;                 // uuid
  title: string;              // mandatory, user-set
  code: string;               // raw source, preserved verbatim
  language: string;           // 'javascript' | 'jsx' | 'vue' | 'python' | … (auto-detected)
  languageConfirmed: boolean; // true once user overrides detection
  notes: string;              // free-form, Markdown-rendered
  tags: string[];             // e.g. ['react','hooks','project-x']
  favorite: boolean;          // pinned to top
  createdAt: string;          // ISO 8601 — auto, immutable
  updatedAt: string;          // ISO 8601 — auto on every save
}

// codenote:v1:history → Record<snippetId, Version[]>
interface SnippetVersion {
  versionId: string;
  savedAt: string;            // ISO 8601
  code: string;
  title: string;
  notes: string;
  tags: string[];
  trigger: 'manual-edit' | 'ai-refactor' | 'revert';
}

// codenote:v1:settings → Settings (single object)
interface Settings {
  theme: 'light' | 'dark' | 'system';
  ai: {
    apiKey: string;            // stored locally only; never logged, never synced
    baseUrl: string;           // default https://api.openai.com/v1 — editable for compat providers
    model: string;             // default gpt-4o-mini
  };
}
```

Storage rules:
- Writes debounced (300 ms) during typing; flushed on `beforeunload`.
- Quota guard: catch `QuotaExceededError`, show non-blocking toast.
- Cap version history at 20 versions/snippet (FIFO eviction) to bound quota use.
- Export/Import full backup as a single JSON file download/upload (safety net for localStorage wipes).

---

## 4. Phase Plan

### Phase 1 — Core Infrastructure & UI Setup (Weeks 1–2)

| # | Task | Deliverable |
|---|---|---|
| 1.1 | Scaffold Vite + React + TS project; ESLint/Prettier; folder structure (`components/ features/ lib/ hooks/ types/`) | Running dev server |
| 1.2 | Implement `storage.ts` typed localStorage adapter (get/set/remove, debounce, quota handling) | Persistence layer |
| 1.3 | Define TS types (Snippet, SnippetVersion, Settings); seed/migration strategy (`codenote:v1:` prefix) | Data contracts |
| 1.4 | App shell: responsive layout, sidebar/topbar nav — **Library view** and **Settings view** (hash-based routing, no router dep needed) | Base navigation |
| 1.5 | Theme system: `data-theme` attribute, CSS variables for both palettes tuned for code contrast (WCAG AA), respects `prefers-color-scheme`, persists choice | Light/dark toggle working early |
| 1.6 | Empty states, loading skeletons, mobile breakpoint audit (≤ 480 px single column) | Polished shell |

**Exit criteria:** App loads on desktop + mobile viewport, theme persists across reload, snippets round-trip through localStorage.

---

### Phase 2 — Core Snippet Management (Weeks 3–4)

| # | Task | Deliverable |
|---|---|---|
| 2.1 | Integrate Prism.js with grammars: `javascript, jsx, tsx, vue, python, typescript, html, css, json, bash`; lazy-load extra grammars | Highlighting engine |
| 2.2 | Paste capture: intercept paste into editor textarea → strip smart quotes/invisible chars → preserve indentation exactly → run **language auto-detection** heuristics (`def `/`import` → python; `=>`/`const` → js; `<template>` SFC → vue; JSX tags + imports from react → jsx; `nuxt/next` config patterns → nextjs label) → highlight preview live | "Paste just works" flow |
| 2.3 | Language override dropdown (auto-detect as placeholder) when detection misses | Manual control |
| 2.4 | Snippet CRUD: create modal/page, inline editing of title/code/notes, delete with undo toast; auto-stamp `createdAt`/`updatedAt` on every mutation | Full management workflow |
| 2.5 | Library list: cards showing title, language badge, tag chips, relative timestamps, code preview (first ~4 lines, highlighted) | Browse UX |
| 2.6 | Tag system: add/remove chips per snippet; tag filter bar with counts derived from library | Categorization |
| 2.7 | Full-text search: case-insensitive match over title + notes + code, debounced input, combined with tag filter AND language filter AND favorites filter | Retrieval |
| 2.8 | Unit tests for storage adapter, detector heuristics, search reducer | Test coverage |

**Exit criteria:** Paste Python/React/Vue/plain-JS samples → correct highlighting, correct metadata, searchable/filterable, survives reload.

---

### Phase 3 — Sharing & Quality-of-Life (Weeks 5–6)

| # | Task | Deliverable |
|---|---|---|
| 3.1 | Share button per snippet: build formatted payload — title, fenced code block with detected language tag, rendered-as-text notes — then `navigator.share({title, text})`; feature-detect and fall back to copy-to-clipboard + toast on unsupported browsers (desktop Firefox/Safari quirks) | Native share sheet → chat apps |
| 3.2 | Copy-to-clipboard button on every card + detail view (`navigator.clipboard.writeText`, fallback `execCommand`); visual confirmation state | One-tap copy |
| 3.3 | Markdown rendering for notes (`marked` + `DOMPurify`), toggle between edit/raw-preview split and rendered view | Rich notes |
| 3.4 | Favorites: star toggle, pinned section above library list, favorites-only filter | Prioritization |
| 3.5 | Sort options: recently updated / created / title A–Z / favorites first | Library control |
| 3.6 | Keyboard shortcuts (N = new, / = focus search, Esc = close modals); accessible labels/ARIA on all icon buttons | Power-user polish |
| 3.7 | Cross-browser QA pass: Chrome, Edge, Firefox, Safari (+ iOS Safari share/copy behavior specifically) | Compatibility report |

**Exit criteria:** On a phone, tapping Share opens the OS share sheet and the message lands in WhatsApp/Telegram/Slack with intact code fences; copy button works everywhere.

---

### Phase 4 — AI Integration, Version History & Final Polish (Weeks 7–8)

| # | Task | Deliverable |
|---|---|---|
| 4.1 | Settings page: password-masked API key field, base URL field (OpenAI / Azure-compatible / Ollama / LM Studio / any OpenAI-compatible host), model name, **Test connection** button (models-list probe), clear-key action | BYO-key settings UI |
| 4.2 | Key handling: stored under `codenote:v1:settings` only; masked display; excluded from export file by default (opt-in checkbox); no console logging | Privacy-safe key storage |
| 4.3 | `aiClient.ts`: single module performing `POST {baseUrl}/chat/completions` directly from browser with system prompt engineered for refactoring ("return ONLY refactored code, preserve language, explain changes briefly after a separator") | Refactor engine |
| 4.4 | Refactor UX: "Refactor with AI" button in editor → diff-style before/after view → Accept (creates new version) / Discard; streaming response display | In-app improved code |
| 4.5 | Error handling matrix: 401 invalid key → inline message; 429 rate limit → retry countdown hint; network failure/offline → friendly banner; timeout (30 s) → abort controller; malformed response → raw text shown | Robust failures |
| 4.6 | Version history: snapshot pushed on every manual save and every accepted AI refactor; history drawer listing versions w/ timestamps + trigger labels; preview + **Revert** (revert itself snapshots current state first so nothing is lost) | Edit tracking |
| 4.7 | Export/import backup JSON; optional "wipe all data" with double confirmation | Data ownership |
| 4.8 | E2E testing (Playwright): paste→save→reload→persist; search/tag/favorite flows; share fallback; AI mock-server happy path + error paths; revert flow; theme persistence | Automated regression suite |
| 4.9 | Privacy audit: grep network calls — verify only `aiClient.ts` issues requests; confirm no analytics/beacons; document in README privacy section | Verified guarantee |
| 4.10 | Performance pass: memoized highlighting for large snippets, virtualized list if >200 snippets, Lighthouse ≥ 90 perf/accessibility | Production quality |

**Exit criteria:** Full success-criteria checklist below passes in Chrome + Firefox + Safari, desktop + mobile.

---

## 5. Milestones & Timeline

```
Week  1  ██  Scaffold, storage adapter, types
Week  2  ██  App shell, routing, theming            → M1: persistent shell demo
Week  3  ██  Prism integration, paste capture, detection
Week  4  ██  CRUD, timestamps, tags, search         → M2: usable library
Week  5  ██  Web Share, clipboard, Markdown notes
Week  6  ██  Favorites, sorting, shortcuts, browser QA → M3: daily-driver quality
Week  7  ██  Settings UI, AI client, refactor UX, errors
Week  8  ██  Version history, export/import, E2E tests, privacy audit → M4: v1.0 release
```

---

## 6. Risk Register

| Risk | Impact | Mitigation |
|---|---|---|
| `navigator.share` unsupported (desktop) | Share button dead | Feature detect → clipboard fallback with pre-formatted fenced block |
| localStorage quota (~5 MB) exceeded | Silent save failure | Debounced writes, 20-version cap, quota toast, JSON export escape hatch |
| Language misdetection | Wrong highlighting | Always show detection result as editable dropdown; `languageConfirmed` flag stops re-detecting |
| CORS blocks on some third-party AI endpoints | Refactor fails | Document compatible providers; surface precise CORS error message suggesting allowed hosts |
| XSS via pasted content / notes | Security | DOMPurify on all Markdown; code rendered as text nodes inside Prism, never innerHTML'd raw |
| Key leakage via export/devtools | Privacy | Key excluded from exports by default; documented that localStorage is readable by anyone with device access |

---

## 7. Success Criteria Checklist (v1.0 gate)

- [ ] Zero backend: app is a static bundle; only outbound request ever made is the user-triggered AI call to the user-specified endpoint
- [ ] Snippets, notes, tags, versions, theme, and API key persist across reload/browser restarts via localStorage only
- [ ] Pasted JS, React/JSX, Vue, Next.js-flavored JSX, and Python code keep exact formatting with correct highlighting
- [ ] Every entry has title + created/updated timestamps + notes; all three inline-editable
- [ ] Share button opens OS share sheet on mobile and reaches chat apps with fenced, structure-preserving code
- [ ] Copy-to-clipboard one-tap works on all major browsers
- [ ] AI refactor functions with arbitrary OpenAI-compatible base URL + user key; no hardcoded credentials anywhere in the bundle
- [ ] Invalid-key / rate-limit / offline errors produce clear, recoverable messages
- [ ] Version history records every edit; revert restores prior code without losing current state
- [ ] Search filters by title, note text, and code keywords; tags and favorites organize retrieval
- [ ] Fully usable at 360 px width (mobile) and on desktop; light/dark modes meet WCAG AA contrast on code surfaces
