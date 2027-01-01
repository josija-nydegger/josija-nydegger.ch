# Blog posts

Reference for writing, translating and changing blog posts. General rules are in `CLAUDE.md`.

- File: `src/content/blog/YYYY-MM-DD-title-with-hyphens.md` (lowercase, no umlauts). The date is the publication date, the rest the URL (`/blog/title-with-hyphens/`). Files without a leading date are not posts. Markdown `.md`, not `.mdx` (curly braces in formulas).
- Required front matter (the build stops with a message otherwise): `title`, `description` (one sentence for blog overview and link preview), `ref` (short id). Optional: `image` (own link preview with large image, ideally 1200×630), `tags: [A, B]` (shown in the blog overview), `last_modified_at` (feed and sitemap), `slug`, `date`, `published: false`. Template: `_drafts/vorlage.md`.
- English translation: `src/content/blog/en/YYYY-MM-DD-english-title.md` with the **same `ref`**. Without a counterpart, the language switch leads to the other language's blog overview.
- Posts dated in the future appear with the first build on or after that day (next push to `main`, or run the Action manually).
- The layout adds reading time (~200 words/minute), links to the older/newer post in the same language, and a grey `#` left of every h2–h4, in the page margin (visible on hover; click sets the URL to the heading and copies it, without a message; on touch devices no `#`, tapping the heading jumps to it; added by a script, so not in feeds or without JavaScript). Heading ids come from Astro.
- Blog overview `/blog/` and `/en/blog/`: all posts of the language, newest first, with description and tags (built like `/tools/`). The home page shows only the 3 newest (title and date, `BlogList.astro`) with "Alle Beiträge →".
- Images with fixed width as HTML: `<img src="/images/blog/bild.png" alt="…" width="480" loading="lazy">`. Images go to `public/images/blog/`.
- Link from a project on the home page to a post: `postUrl(ref, lang)` from `src/lib/posts.ts`, and show the tag only once the post is published (see QR-tool), otherwise the link test fails before the publication date.
- Formulas (LaTeX, typeset by KaTeX at build time, no KaTeX JavaScript in the browser; stylesheet only on posts with formulas): inline `$…$`, block `$$…$$` alone in a paragraph (or `$$` on separate lines). A literal dollar sign: `\$` or `<span class="nomath">$</span>`. Broken formulas render red instead of failing the build, so check the preview.
- Automatic typography: `"…"` → “…”, `--` → –, `---` → —, `...` → …. Not applied to title and description in the front matter.
- Posts written in Obsidian: convert wikilinks `[[...]]` to normal Markdown links, move images to `public/images/blog/` and link them absolutely.
