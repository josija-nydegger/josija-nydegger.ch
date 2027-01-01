# CLAUDE.md

Personal website of Josija Nydegger (civil engineering, BIM, digital construction).
Live: <https://josija-nydegger.ch> · static site built with [Astro](https://astro.build), deployed by a GitHub Action to Cloudflare Workers (static assets only, no Worker code). Repo: `josija-nydegger/josija-nydegger.ch`.

Read the reference docs when a task touches their topic:

| File | Contents |
|---|---|
| `_docs/hosting.md` | Domain, DNS, email records, Cloudflare configuration, deployment, history and lessons learned |
| `_docs/tools.md` | How a tool is built (shared layout, CSS, app/PWA), new tool step by step, approved norm values, the unit converter |
| `_docs/blog.md` | Blog posts: file names, front matter, images, formulas, typography, translations |
| `_docs/projektarbeit.md` | The page `/projektarbeit`: relaxed rules, data, calculator, charts |
| `_docs/navigation.md` | Menu and search |
| `_docs/structure.md` | Every folder and file that matters |
| `_tests/README.md` | What each test checks |
| `_notizen/` | Working notes in German: tool ideas and status (`tool-ideen.md`), log of the Jekyll → Astro migration |

## Working autonomously

Pick a sensible default for routine decisions and mention it in the report. Work without stopping up to an open PR with passing checks, then report with the preview link (see "Previews" in `_docs/hosting.md`). **Merge only when asked:** merging publishes the site.

Interrupt the user only for:

- anything destructive or hard to undo: deleting content or unmerged branches, force-pushing, rewriting git history;
- changes to domain, DNS, email or Cloudflare settings;
- anything that costs money or creates a new paid service;
- secrets only the user can enter: ask with T3 Code's private secret card (`request_secret`), never in the chat;
- publishing personal data that is not on the site yet;
- content or design decisions that are unclear and expensive to undo if guessed wrong, and everything marked "ask first" below;
- being blocked after a couple of attempts.

## Principles

### Privacy (strict, unchanged)

- **No third-party requests.** No CDNs, external fonts, embeds or scripts from other domains. Libraries, fonts and assets are bundled locally (npm + Astro build, or `public/`). Approved exceptions only: Umami Cloud (below) and the QR-Reader copy in `public/QR-tool/` (loads libraries from jsDelivr).
- **No tracking beyond Umami**, no cookies for statistics or advertising, so no cookie banner.
- **Tool inputs never leave the device.** No server, no API calls with user data. Inputs are stored only in the URL hash (`#` + JSON) and in `localStorage`.
- **Personal data:** no street address, phone number or date of birth. Published on request: place of residence Lyss and "married to Prisca since 2024" (CV, personal section, and the first sentence of the home page). Contact via LinkedIn and email.
- **Email never in plain text** in HTML, code or the repo (the repo is public). It exists only Base64-encoded as `emailB64` in `src/data/site.ts`; an inline script in `src/layouts/Base.astro` inserts it into every `<a class="email">`. Surrounding text sits in `<span class="email-wrap" hidden>` and stays hidden without JavaScript. Currently used in: contact section of both home pages, header of both CVs, "Verantwortlich"/"Controller" on both privacy pages. `npm test` checks repo and build.
- **Privacy pages** `/datenschutz` and `/en/privacy`: any new third party, new collected data or new Umami event is added to both in the same change.

**Visitor statistics (Umami Cloud, EU region, explicitly requested November 2026):** one script line in `src/components/Umami.astro` (used by `Base.astro` and `Tool.astro`; a test checks the exact wording on every page). It counts only on the own domain and drops `?`/`#` from URLs, so tool inputs are never sent; "Do Not Track" is respected. Custom events: `data-umami-event="Name"` on buttons (not on same-tab links, Umami intercepts their click), otherwise `window.umami && window.umami.track("Name", {…})`. Current events: "URL kopieren" (all tools, with `data-umami-event-tool`), "PDF-Download" (all `.pdf` links, inline script in `Base.astro`), "Lebenslauf als PDF", "Ins Balken-Tool übernommen" (load combinations), "App installiert" (all tools, with `tool`).

### Look (strict, unchanged)

- Clean and calm: one column, generous whitespace, lines instead of cards. No decorative animations; small functional transitions are fine if they respect `prefers-reduced-motion`.
- The whole site design lives in `src/styles/style.css` (imported in `Base.astro`, published fingerprinted under `/_astro/`; the former URL `/style.css` stays via `src/pages/style.css.ts`): colors as CSS variables (light `#fcfcfb`, dark `#151515`, `--text`, `--muted`, `--border`, `--tag-bg` …), dark mode via system setting and `data-theme`, print view. Reuse existing classes instead of inventing new styles. No CSS frameworks (no Tailwind, no Bootstrap).
- Every page must work at phone width and in dark mode.

### JavaScript (allowed, with rules)

- **Own JavaScript/TypeScript is welcome**, on tools and on regular pages: Astro `<script>` (bundled into `/_astro/`, preferred for anything non-trivial) or inline scripts. Inline scripts in `Base.astro` use `is:inline` or `define:vars` so Astro does not bundle them.
- **Progressive enhancement:** text pages (home, CV, blog, privacy) must be fully readable without JavaScript. Controls that need JavaScript are hidden without it (pattern: theme switcher and "Als PDF speichern" in the CV). Tools may require JavaScript.
- **npm libraries** are fine after a license check (MIT, BSD, Apache-2.0, ISC without asking; anything else ask first). Exact versions in `package.json`, bundled locally, loaded only on the pages that use them.
- **UI frameworks and Astro islands** (`client:*`, e.g. Preact or Svelte) only when a tool needs real state management, and only after asking. Not for regular pages.
- **Keep it light:** regular pages ideally under ~50 KB of JavaScript (Umami excluded); larger tools as needed.
- **Stay static:** no SSR, no server functions, no new Astro integrations or adapters without asking.
- **Testable logic:** calculation code as pure functions without DOM, with tests in `_tests/`.

### Languages

- German is the main language (Swiss spelling: always `ss`, never `ß`), English uses American spelling (`en_US`). Titles of works stay in their original language.
- **Keep both languages in sync:** every change to bio, CV, works or projects goes into `src/pages/index.astro`/`src/pages/cv.astro` **and** `src/pages/en/index.astro`/`src/pages/en/cv.astro`. Point this out to me.
- Blog posts may exist in only one language.
- Instructions and docs for Claude are in English; working notes in `_notizen/`, commit messages and website content stay in their language.

### Working style

- Keep changes small. Reuse components and helpers (`src/components/`, `src/lib/`) and existing CSS classes.
- Work on a branch and open a PR, never push to `main` directly: a push to `main` deploys.
- Commit messages short and in German, e.g. `Blog: Beitrag zu IfcOpenShell` or `Arbeiten: PDF Projektarbeit BFH`.

## Structure

Full file list: `_docs/structure.md`. The main places:

- `src/pages/`: all pages and endpoints, path = URL; `src/layouts/` and `src/components/`: shared parts
- `src/content/blog/`: posts; `src/data/`: site data, page pairs, tool list, shared texts in both languages
- `src/lib/` (calculation cores in `src/lib/tools/`), `src/scripts/` (client code), `src/styles/` (`style.css` is the whole site design)
- `public/`: published unchanged. `public/QR-tool/` is an unchanged copy from the repo `QR-tool`: change it there and copy it here; it is exempt from the site rules. Do not delete or change `google385c59b71b73dd03.html`.

Only what Astro builds from `src/pages/` plus the contents of `public/` is published. Everything else (`_docs/`, `_tests/`, `_notizen/`, Markdown files in the root) is not.

## URLs

- `build.format: 'preserve'`: `src/pages/foo.astro` → file `foo.html`, served by Cloudflare as `/foo`; `src/pages/foo/index.astro` → `/foo/`.
- Always link pages without `.html` (`/cv`, `/datenschutz`, `/en/privacy`). `pagePath()` strips `.html` for canonical and hreflang, the sitemap does too. Former `.html` URLs redirect via `public/_redirects`; new pages need no entry there.
- New page: new file in `src/pages/` wrapped in `<Base lang="…" ref="…" title="…" description="…">`. If it has a counterpart in the other language, add both URLs under one `ref` in `src/data/pages.ts`. The sitemap picks up new pages automatically.
- Internal links and asset paths always absolute (`/images/...`, `/tools/...`). Absolute URLs always with `https://josija-nydegger.ch` (or `absoluteUrl()` from `src/data/site.ts`).
- In `.astro` files, curly braces in text are code: write `&#123;` / `&#125;`.

## Conventions

### Blog posts
- Read `_docs/blog.md` before writing or changing posts. File: `src/content/blog/YYYY-MM-DD-title-with-hyphens.md`, English translation in `src/content/blog/en/` with the **same `ref`**. Template: `_drafts/vorlage.md`.

### Works (`src/pages/index.astro`, section "Arbeiten")
- Newest first. One entry is an `<li class="item">` with `item-head`, `item-title`, `item-year`, `item-sub`.
- PDF in `public/arbeiten/`, linked with `<div class="tags"><a class="tag" href="/arbeiten/FILE.pdf" target="_blank" rel="noopener">PDF</a></div>`. PDFs exist only in the original; before uploading, check for personal data (e.g. student numbers on the title page) and redact it properly, not just cover it.
- Always add to `src/pages/en/index.astro` too: title in the original, only the description translated.

### Semester project page `/projektarbeit` (exception to some rules)
- **Never change the URL:** QR codes on the slides and the printed handout point to it.
- The "Look" and "JavaScript" rules are relaxed for this page only; privacy, phone width, dark mode and print stay strict. Texts and numbers only from the report, the handout and the aggregated results; invent nothing. Read `_docs/projektarbeit.md` before changing it.

### Projects (`src/pages/index.astro`, section "Projekte")
- Same structure as works; tags for links (`Code`, `Demo`) and technologies. Links always `<a class="tag">` (get border and ↗ automatically), pure info tags `<span class="tag">`.
- Project icon: round, 160×160 px, in `public/images/projekte/`, before the title: `<img class="item-icon" src="/images/projekte/NAME.png" alt="" width="40" height="40" loading="lazy">`.

### Menu and search
- Read `_docs/navigation.md` before changing them. New main pages get a `ref` in `src/data/pages.ts` and, if they belong in the menu, an entry in `src/components/Nav.astro` (both languages); findable pages and home sections also go into the `pages` list in `src/components/Search.astro`.

### CV and structured data
- The CV has its own print view (`@media print` in `src/styles/style.css`): always light, no navigation, no page breaks inside an entry.
- Changes to employer, studies or place of residence also go into `src/components/PersonJsonLd.astro` (currently Baukonstrukt AG since November 2026; BSB + Partner 2024 to October 2026 with `endDate`).

### Bilingual setup
- German at `/`, `/cv`, `/blog/:slug/`; English at `/en/`, `/en/cv`, `/en/blog/:slug/`.
- Language switch "DE | EN" (plain links in `Base.astro`) looks for the counterpart with the same `ref`: first in `src/data/pages.ts`, then among posts (`counterpartUrl()` in `src/lib/posts.ts`); without a counterpart → home page of the other language (for posts: its blog overview).
- `hreflang` links (`de`, `en`, `x-default` → German) only when a real counterpart exists.
- `src/data/i18n.ts` only for texts that shared layouts and components need, always in both languages. Texts of a single page go directly into that page.
- Date format: German `3.11.2026`, English `3 Nov 2026` (`formatDate()` in `src/data/i18n.ts`).
- Atom feeds `/feed.xml` (DE) and `/en/feed.xml` (EN) from `src/lib/feed.ts`; formulas in feeds only as MathML.
- **Translation:** natural, not literal. Fixed terms: Werkstudent → *working student*, Sozialpädagoge HF → *Social Pedagogue (Swiss College of Higher Education)*, Tragwerke → *structural engineering*, Zivildienst → *Swiss civilian service*, Matura → *Swiss Matura (university entrance qualification)*, Tiefbau → *infrastructure engineering*, Hochbau → *structural engineering for buildings*, Projektarbeit → *semester project*. List uncertain translations for me to review. Titles of works (including the Matura thesis) stay in the original. Proper names without an official English name stay in the original (e.g. ICP Höhere Fachschule für Sozialpädagogik, HOPE Sozialwerk, Chrischtehüsli, Gymnasium Interlaken, UGZ Stadt Zürich).

## Tools

Small web tools for structures, statics and BIM under `/tools/`, German only for now (`/en/tools/` says so). Every tool is an Astro page on the shared layout `src/layouts/Tool.astro` and an installable offline app (manifest and service worker generated per tool from `src/data/tools.ts`). Current tools: `balken` (beam with cantilever, simply supported and continuous), `querschnittswerte` (section properties), `biegebemessung` (bending design of rectangular sections per SIA 262:2025), `lastkombinationen` (load combinations per SIA 260:2013, hands q_d to the beam tool via its hash format `#{"t":"einfeld","e":{...}}`) and `einheiten` (unit converter, installable app). Ideas and order: `_notizen/tool-ideen.md`.

Non-negotiable for every tool (details and the full checklist in `_docs/tools.md`):
- Built on the shared parts: `Tool` layout, `src/styles/tool.css` (+ `tool-form.css`), core in `src/lib/tools/<name>.js`, UI in `src/scripts/tools/<name>.js`, icons via `_skripte/icons.mjs`. Do not copy head, footer, theme switch or PWA code into a tool.
- Looks like the website, works at phone width and in dark mode, prints light with the worked solution open.
- Inputs in the URL hash, validated before use; "Zurücksetzen" button; clear messages instead of wrong results.
- Collapsible worked solution ("Rechenweg"), section "Annahmen und Grenzen" with sources and tested cases, footer with the disclaimer "Hilfsmittel für Studium und Vordimensionierung. Es ersetzt keine Prüfung durch eine fachkundige Person."
- No norm values except the approved ones listed in `_docs/tools.md`. Licensed standards live in `_normen/` (gitignored, **never commit**).
- Calculation core as a pure function with its own test file in `_tests/`, added to the `test` script.

## Checking

- **Once:** install Node.js 24, then `npm install`.
- **Preview:** `npm run dev` (<http://localhost:4321>). Built site exactly as on Cloudflare: `npm run build`, then `npx wrangler dev`; with curl send `-H "Sec-Fetch-Mode: navigate"`, because Cloudflare treats browser page requests differently.
- **Look at visual changes yourself**, in light and dark: phone width in the iOS Simulator (T3 Code device tools), desktop in a browser. If the simulator isn't available, use a browser at phone width and say so in the report.
- **Before every commit:** `npm run check` (types) and `npm test` (tool calculation cores against formulas, tables and FE; the unit converter; two full builds checking all pages, former URLs, email not in plain text, language switch, internal links, feeds, sitemap, formulas, redirects, app/PWA of every tool). Details: `_tests/README.md`. When a blog feature changes, update the test post in `_tests/fixtures/blog` and its check together.
- **Deploy:** push to `main` runs `.github/workflows/deploy.yml` (types, tests, build, `wrangler deploy`, ~1–2 minutes). If a step fails, the previous site stays online; errors are in the **Actions** tab. Pull requests are built and checked, and uploaded as a preview protected by Cloudflare Access, not published (`_docs/hosting.md`). After changes to domain, DNS or Cloudflare settings: `node _tests/live-pruefung.js`.
- **Cache:** after changing the Markdown plugins (`astro.config.mjs`, `src/lib/remark-math-extras.mjs`), delete `.astro/` and `node_modules/.astro/`.
- **Dependencies:** exact versions. When updating `katex`, also copy `katex.min.css` and the `.woff2` fonts from `node_modules/katex/dist/` to `public/assets/katex/` and update `VERSION.txt`.
- Check links and file names for exact spelling.

## Maybe later
- **Baukontrolle web app** once finished: standalone file `public/projekte/baukontrolle/index.html` and first entry under "Projekte" with a Demo button (`target="_blank"`). Sample models only (e.g. FZK-Haus), never client data. Fonts local.
- **Newsletter** via Buttondown (free plan, manual sending): needs a sign-up form, double opt-in and an update of the privacy pages.
- IFC viewer (That Open Engine), more engineering tools.
- Markdown processor Sätteri (Astro 7 default) instead of remark/rehype once there is an official KaTeX solution. Affects only `astro.config.mjs` and `src/lib/remark-math-extras.mjs`; then check the test posts in `_tests/fixtures/blog`.
