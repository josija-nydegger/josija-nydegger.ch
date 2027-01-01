# Semester project page `/projektarbeit`

Exception to some of the rules in `CLAUDE.md`, for this page only.

- `src/pages/projektarbeit.astro`, German only (no English page, decided December 2026). QR codes on the slides and the printed handout point here: **never change the URL**. PDFs: `public/arbeiten/projektarbeit-bfh-einsturzwahrscheinlichkeit-bruecken.pdf` and `…-handout.pdf`.
- It is an interactive handout, so the "Look" and "JavaScript" rules are relaxed **for this page only**: more JavaScript than ~50 KB, own page-scoped styles beyond the existing classes, interactive charts, tooltips and functional transitions (respecting `prefers-reduced-motion`) are fine where they make the calculator and the data easier to explore. Prefer vanilla TypeScript; UI frameworks/islands still only after asking.
- Still strict: privacy (no third-party requests, everything bundled locally, npm libraries only after the license check), phone width, dark mode via the CSS variables, readable print. Text, numbers and static charts stay readable without JavaScript; only the controls need it.
- Texts and numbers only from the report, the handout and the aggregated results of the project repo `josija-nydegger/projektarbeit-2`; invent nothing.
- Parts: data `src/data/projektarbeit/*.json` (aggregates only, no single bridge; regenerate with `"<project folder>/.venv/bin/python" -I _skripte/projektarbeit-daten.py "<project folder>"`), calculator core `src/lib/projektarbeit/pc.js` (test `_tests/projektarbeit-pc.test.mjs`), SVG charts `src/lib/projektarbeit/diagramme.js` (drawn at build time and redrawn in the browser), map `src/components/projektarbeit/Karte.astro` (U.S. Census Bureau 2024 outlines), client `src/scripts/projektarbeit.ts`, styles `src/styles/projektarbeit.css`.
