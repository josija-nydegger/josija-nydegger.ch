# Repo structure

Every folder and file that matters. Keep it up to date when files are added, moved or removed.

```
astro.config.mjs     Astro: domain, output format 'preserve', prefetch on hover (PDF links excluded in Base.astro), Markdown (remark/rehype, KaTeX, typography)
wrangler.jsonc       Cloudflare: name, domain, static assets from dist/, see _docs/hosting.md
package.json         Dependencies (exact versions) and scripts: dev, build, preview, check, test
.github/workflows/deploy.yml  Type check, tests, build, deploy (see "Checking" in `CLAUDE.md`)
src/
  content.config.ts  Collection "blog": folder, file names, required front matter
  content/blog/      German blog posts (→ /blog/:slug/), English ones in content/blog/en/ (→ /en/blog/:slug/)
  data/site.ts       Title, description, domain, emailB64, social links, absoluteUrl(), pagePath()
  data/i18n.ts       Fixed texts of shared layouts/components in DE and EN, date format
  data/pages.ts      Pages with a counterpart in the other language (ref → URL per language)
  data/tools.ts      Tool list for /tools/ and /en/tools/ (title, description, tags in DE and EN)
  layouts/Base.astro Shared layout: <head>, hreflang, menu, language switch, footer, inline scripts
  layouts/Post.astro Blog post layout (date, reading time, older/newer)
  layouts/Tool.astro Layout of every tool: head, top bar, footer, manifest; behavior from scripts/tool-page.ts
  components/        Nav, Seo (title, link preview, JSON-LD), BlogList (3 newest on the home page), PersonJsonLd, Umami, Search (Ctrl/⌘ K palette, see `_docs/navigation.md`)
  lib/posts.ts       Posts: date/language/URL from the file name, reading time, older/newer, counterpart, postUrl()
  lib/feed.ts        Atom feeds
  lib/einheiten.ts   Calculation core of the unit converter (pure TypeScript functions)
  lib/tools/<name>.js Calculation cores of the other tools (pure functions, tested in _tests/)
  lib/tool-app.ts    Manifest and service worker of each tool (PWA), from data/tools.ts
  scripts/           Client code: tool-page.ts (shared tool behavior), tool-sw.js (service worker template), tools/<name>.js (UI of each tool)
  lib/remark-math-extras.mjs  $$…$$ alone in a paragraph = block formula; remembers whether a post has formulas
  styles/style.css   The whole site design
  styles/tool.css, tool-form.css  Shared design of the tools (frame; form components)
  pages/             All pages and endpoints, path = URL (see "URLs" in `CLAUDE.md`)
    index, cv, datenschutz, 404, tools/index, blog/index, blog/[slug]     German (404 in English, one for all)
    en/index, en/cv, en/privacy, en/tools/index, en/blog/index, en/blog/[slug]   English
    feed.xml.ts, en/feed.xml.ts, sitemap.xml.ts                         Feeds and sitemap
    style.css.ts                                                        Former URL /style.css (same content as src/styles/style.css)
    tools/<name>/index.astro                                            One tool each (Tool layout, German only)
    tools/[tool]/manifest.webmanifest.ts, sw.js.ts                      App manifest and service worker of every tool
public/              Published unchanged
  tools/<name>/icons/  Icons of one tool: icon.svg and the PNGs from _skripte/icons.mjs (home screen, app)
  QR-tool/           Unchanged copy of QR-Reader.html and QR-Streamer.html from the repo QR-tool; change them there and copy here. Exempt from the site rules (CDN libraries, no Umami, no privacy footer); the tests skip this folder
  assets/katex/      KaTeX 0.16.47 (MIT): only katex.min.css and .woff2 fonts
  images/            profil.jpg, og-image.jpg, projekte/ (project icons), blog/ (post images)
  arbeiten/          PDFs of academic works, original only
  favicon.svg, favicon.ico, favicon-32.png, apple-touch-icon.png   Site icon "Statik & Code" (source: Google Drive, `personal_website/favicon 3.0`)
  _redirects         Cloudflare: 301 from the former .html URLs (/cv.html → /cv …)
  _headers           Cloudflare: browser caching (/_astro/ one year immutable; images, icons, KaTeX one day), see _docs/hosting.md
  robots.txt, google385c59b71b73dd03.html   Sitemap pointer; Google Search Console verification (do not delete or change)
_docs/               Reference docs for Claude (English), see table above
_notizen/            Working notes (German)
_drafts/vorlage.md   Template for new posts
_tests/              Tests (Node.js), see _tests/README.md
_skripte/icons.mjs   Exports tool icons from icons/icon.svg to PNG (local Chrome/Edge, no dependency; `node _skripte/icons.mjs <name>`)
ANLEITUNG.md         PDF upload guide (German)
README.md            Repo description (German)
```
