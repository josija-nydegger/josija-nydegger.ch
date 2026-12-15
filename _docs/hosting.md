# Hosting, domain and deployment

Reference for anything touching the domain, DNS, Cloudflare or the deploy pipeline. History of the move: `_notizen/astro-migration.md` (German, addendum of 26.11.2026).

## Domain and DNS

- Domain `josija-nydegger.ch`, registered at **Infomaniak** (renewal stays there). Infomaniak also hosts the mailbox.
- DNS at **Cloudflare** since November 2026 (zone in the Cloudflare account, Free plan). Nameservers entered at Infomaniak: `jerome.ns.cloudflare.com`, `keyla.ns.cloudflare.com`. The DNS zone at Infomaniak is no longer used.
- **DNSSEC** signed by Cloudflare (key tag 2371, algorithm 13, digest type 2); the DS record is entered at Infomaniak. If DNS ever moves: turn DNSSEC off first, wait until the DS record is gone from the .ch registry plus 1 hour (TTL 3600), then switch nameservers.
- **Email records** (all DNS only, not proxied): MX `mta-gw.infomaniak.ch` (5), SPF `v=spf1 include:spf.infomaniak.ch -all`, DKIM `20261024._domainkey`, DMARC `v=DMARC1; p=reject;`, SRV for imap(s)/pop3(s)/submission(s) → `mail.infomaniak.com`, CNAME `autoconfig`/`autodiscover` → `infomaniak.com`. Infomaniak can no longer update these automatically: if it asks for new records (e.g. a new DKIM key), add them in Cloudflare.
- Other TXT: `google-site-verification=…` (Search Console), `_github-pages-challenge-josija-nydegger` (leftover, harmless).
- `www`: proxied AAAA `100::` as a placeholder; a zone Redirect Rule sends `www.josija-nydegger.ch/*` with 301 to `https://josija-nydegger.ch/*` (query string kept). "Always Use HTTPS" is on.
- Zone settings worth knowing: Email Obfuscation is on (Cloudflare would inject a script if a plain-text email address ever appeared in the HTML; this never happens because of `emailB64`). Bot Fight Mode is off.

## Cloudflare Workers (static assets)

- Worker `josija-nydegger` in the Cloudflare account, configured by `wrangler.jsonc`: Cloudflare serves `dist/` as static assets.
- **Worker code only for `/api/*`** (since December 2026, temporary survey, see "Survey (D1)" below): `main: worker/index.js` with `assets.run_worker_first: ["/api/*"]`. Every other request goes straight to the static assets, exactly as before, without running the Worker (so `html_handling`, `_redirects`, `_headers` and the 404 page are unchanged). Checked with `wrangler dev` and browser headers against the live site: same status codes and redirects for pages, folders, former `.html` URLs, 404 and the Google file. Without `run_worker_first` the Worker would never run (the 404 page answers every unknown URL first).
- `html_handling: "auto-trailing-slash"`: `cv.html` is served at `/cv` (`/cv.html` → `/cv`), `folder/index.html` at `/folder/` (`/folder` and `/folder/index.html` → `/folder/`, each 307).
- `not_found_handling: "404-page"`: unknown URLs get `404.html` with status 404.
- `public/_redirects`: permanent 301 redirects for the former `.html` URLs (`/cv.html`, `/en/cv.html`, `/datenschutz.html`, `/en/privacy.html`, the two QR-tool pages). Cloudflare does not serve the file itself. New pages need no entry.
- `public/_headers`: browser caching (see "Caching").
- Custom domain `josija-nydegger.ch` via `routes` with `custom_domain: true`.
- `workers_dev: false`: no public copy under `*.workers.dev`. `preview_urls: true`: version URLs for previews (see "Previews"), protected by Cloudflare Access.
- `observability` is on: Cloudflare can log requests for up to 7 days (mentioned on the privacy pages). Used only for troubleshooting.
- The Google verification file `google385c59b71b73dd03.html` is redirected (307) to `/google385c59b71b73dd03` with the same content; the DNS TXT record verifies the domain as well.

## Caching

- HTML pages, `/style.css` and the unit converter's `sw.js` have no rule: Cloudflare sends `public, max-age=0, must-revalidate`, so a deploy is visible at once (Cloudflare's edge still serves them from its cache, `CF-Cache-Status: HIT`).
- `/_astro/*` (bundled by Astro, content hash in the file name, including the site design): `max-age=31536000, immutable`. A changed file gets a new name, so this never shows stale content.
- `/images/*`, `/assets/*` (KaTeX), favicons, `apple-touch-icon.png`: no hash in the name, so only `max-age=86400, stale-while-revalidate=604800`. Replacing such a file in place can show the old one for up to a day; for a lasting change, use a new file name.
- Pages are prefetched on hover (`prefetch` in `astro.config.mjs`, about 1 KB of JavaScript on every page): only the HTML, no scripts run, so no extra Umami page views. PDF links are excluded by a line in `Base.astro`.
- Check after a deploy: `curl -sI https://josija-nydegger.ch/_astro/<file>.css` shows `immutable`.
- Measured November 2026 from the owner's laptop: its network has broken IPv6, so every new connection to Cloudflare (which publishes IPv6 addresses) waits ~200 ms for the IPv4 fallback. That is the network, not the site; over IPv4 the first byte arrives after ~80 ms.

## Deployment

- `.github/workflows/deploy.yml`: on every push and pull request: `npm ci`, `npm run check`, `npm test`, `npm run build`. Only on `main`: `npx wrangler deploy`.
- Repo secrets: `CLOUDFLARE_API_TOKEN` (template "Edit Cloudflare Workers" plus Zone → DNS → Edit for `josija-nydegger.ch`, plus Account → D1 → Edit for the survey database binding) and `CLOUDFLARE_ACCOUNT_ID`.
- If a step fails, nothing is deployed and the previous version stays online.

## Previews

- Every pull request from a branch of this repo also runs `npx wrangler versions upload --preview-alias <branch>`: a new version is uploaded but not deployed. The alias is the branch name (lowercase, other characters → `-`, at most 40 characters), so each branch keeps the same URL: `https://<alias>-josija-nydegger.<account subdomain>.workers.dev`.
- The links are in the job summary of the Action run (PR → Checks → run → Summary). Deliberately not posted as a PR comment, so GitHub sends no email.
- **Cloudflare Access protects all version URLs** (dashboard: Workers & Pages → `josija-nydegger` → tab **Domains** → Worker URL → **Preview** (turn on, then enable Cloudflare Access; policy: only the owner's email address). Cloudflare also sends `X-Robots-Tag: noindex` on `workers.dev` previews automatically. The setting `preview_urls` takes effect with `wrangler deploy`, not with `versions upload`). Sign-in with a one-time code by email, then valid for the session duration set in Access. Search engines cannot reach the previews, so no duplicate content. Without Access the previews would be public: never remove it.
- Umami does not count previews (`data-domains` allows only the own domain). Cloudflare is already the host, so the privacy pages need no change.
- Previews use the same build and the same routing as production.

## Survey (D1)

Temporary audience survey on `/projektarbeit` (talk of 16.12.2026, open until 18.12.2026 24:00 Swiss time). Overview and removal steps: `CLAUDE.md`, "Semester project page".

- D1 database `projektarbeit-umfrage` (id in `wrangler.jsonc`), created December 2026 with `npx wrangler d1 create projektarbeit-umfrage --jurisdiction eu` (data stays in the EU). Binding `DB`. Schema: `migrations/0001_umfrage.sql`, applied with `npx wrangler d1 migrations apply projektarbeit-umfrage --remote` (locally: `--local`, for `wrangler dev`).
- Table `antworten`: `teilnahme` (random UUID per device, from `localStorage`), `frage`, `wert`, `zeit` (minute, UTC); one row per device and question, the first answer counts. No IP, user agent or cookies.
- `POST /api/umfrage` `{t, f, a}`: same origin only (`Origin` header), JSON only, at most 2 KB, strict validation (`src/lib/projektarbeit/umfrage.js`), refused after the end date, at most 10 000 rows in total. Answer: counts of that question (private questions, i.e. talk rating and free text: only `ok`). No IP-based rate limit on purpose (the site does not process IPs itself).
- `GET /api/umfrage`: counts of the public questions only (not the talk rating, not the free text), cached 2 s per data center (Cache API). The page polls every 3 s while visible (answer screen and end screen); since the audience in one room hits the same data center, D1 is read at most once per 2 s regardless of the number of phones (roughly 1 M rows read per hour at 100 participants, within the free 5 M per day).
- Previews of pull requests use the same database: answers given there count. Delete test answers before the talk.
- Test locally without touching the real data: `npm run build`, `npx wrangler d1 migrations apply projektarbeit-umfrage --local`, `npx wrangler dev` (local D1). Projector view of the results: `/projektarbeit#live`.

Read the results (from the repo folder, logged in with `npx wrangler login`):

```
npx wrangler d1 execute projektarbeit-umfrage --remote --command "SELECT frage, wert, COUNT(*) AS n FROM antworten WHERE frage != 'anmerkung' GROUP BY frage, wert ORDER BY frage, n DESC"
npx wrangler d1 execute projektarbeit-umfrage --remote --command "SELECT zeit, wert FROM antworten WHERE frage = 'anmerkung' ORDER BY zeit"
npx wrangler d1 execute projektarbeit-umfrage --remote --command "SELECT r.wert AS rolle, v.wert AS sterne, COUNT(*) AS n FROM antworten r JOIN antworten v ON v.teilnahme = r.teilnahme AND v.frage = 'vortrag' WHERE r.frage = 'rolle' GROUP BY 1, 2"
```

Delete test answers (before the talk) and, by 31.01.2027, the whole database:

```
npx wrangler d1 execute projektarbeit-umfrage --remote --command "DELETE FROM antworten"
npx wrangler d1 delete projektarbeit-umfrage
```

Keep only aggregated results after 31.01.2027 (the privacy pages promise deletion by then).

## Testing like a browser

Cloudflare answers page requests from browsers (`Sec-Fetch-Mode: navigate`) differently from plain requests. Always test with browser headers:

```
curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" -H "Sec-Fetch-Mode: navigate" -H "Sec-Fetch-Dest: document" https://josija-nydegger.ch/tools/
```

Locally: `npm run build`, then `npx wrangler dev` (same routing as live). `node _tests/live-pruefung.js` checks the live site with these headers: all former URLs (directly or via redirect), the 301 redirects, Google file, `/en` → `/en/`, www, http → https, no copy on github.io, 404 page.

## GitHub

- Repo `josija-nydegger/josija-nydegger.ch` (until November 2026 `josija-nydegger.github.io`; GitHub redirects the old repo URL).
- GitHub Pages is **off** in this repo and in the repo QR-tool. URLs under `josija-nydegger.github.io` no longer exist (404).

## Lessons learned (November 2026 move)

- GitHub Pages also served other repos with Pages enabled under the custom domain (`/QR-tool/…`). Before any hosting change, list them: `gh api users/josija-nydegger/repos --paginate -q '.[] | select(.has_pages) | .name'`.
- With a Worker script and `not_found_handling: "404-page"`, browser navigation requests for folder URLs got 404 while curl got 200. Pure static assets avoid this; always test with browser headers. The survey Worker (December 2026) therefore runs only for `/api/*` via `run_worker_first`; all other requests never reach it.
