# Tests

Lokale Prüfungen für die Website und die Tools. Der Ordner beginnt mit `_` und liegt ausserhalb von `src/` und `public/`, er wird deshalb nicht veröffentlicht.

## Einmalig einrichten

Node.js muss installiert sein. Dann im Hauptordner:

```
npm install
```

## Alle Tests starten

Im Hauptordner:

```
npm test
```

Jede Datei endet mit «Alle Tests bestanden» oder «n FEHLER» (dann mit Exit-Code 1). Fehlgeschlagene Prüfungen sind mit `FAIL` markiert.

| Datei | Prüft |
|---|---|
| `balken-momente.test.js` | Balken-Tool (`src/lib/tools/balken.js`): Stütz- und Feldmomente gegen Tabellenwerte, Auflagerkräfte gegen eine unabhängige FE-Rechnung |
| `balken-querkraft-durchbiegung.test.js` | Balken-Tool: Querkraft und Durchbiegung gegen Formeln (5qL⁴/384EI usw.) und die FE-Rechnung |
| `querschnittswerte.test.js` | Querschnittswerte-Tool (`src/lib/tools/querschnittswerte.js`): A, I, W<sub>pl</sub>, Hauptachsen gegen geschlossene Formeln und numerische Integration |
| `biegebemessung.test.js` | Biegebemessung-Tool (`src/lib/tools/biegebemessung.js`): f<sub>cd</sub> gegen SIA 262 Tabelle 8, A<sub>s</sub> und A<sub>s</sub>' gegen Handrechnungen, Mindestbewehrung gegen das Rissmoment, Rückrechnung M<sub>Rd</sub> = M<sub>d</sub> für über 400 Kombinationen, M<sub>Rd</sub> gegen eine unabhängige Faserintegration (Rechteckblock und Parabel-Rechteck), Eingabeprüfung |
| `lastkombinationen.test.mjs` | Lastkombinationen-Tool (`src/lib/tools/lastkombinationen.js`): Normwerte im Code (SIA 260 Tabellen 1 und 2), Tragsicherheit und Gebrauchstauglichkeit gegen Handrechnungen (nur G, eine Q, kleinere Q massgebend, günstiges G, Schnee nach h<sub>0</sub>, Lasteinzugsbreite), Schneelast nach SIA 261 (s<sub>k</sub>, μ<sub>1</sub> nach Figur 2, 5.3.4 und Figur 4, C<sub>e</sub>, C<sub>T</sub>), ungültige Eingaben |
| `einheiten.test.mjs` | Einheiten-Umrechner: Rechenkern `src/lib/einheiten.ts` (Node führt die TypeScript-Datei direkt aus). Bekannte Paare (1 kN/cm² = 10 MPa, 1 N/mm² = 1000 kN/m², 1 cm⁴ = 10'000 mm⁴, 1 kNm = 10⁶ Nmm, 25 kN/m³ = 2548 kg/m³), alle Kategorien hin und zurück, Masse ↔ Kraft mit g = 9.81 und 10, Gross-/Kleinschreibung (mN ≠ MN), Schreibweisen (1'250,5, m2/m^2/m², kNm/kN·m/kN*m, in/->/to), Rechnen (3.5 kN/m * 6 m = 21 kN), Temperatur absolut und als Differenz, Neigung (100 % = 45°, 1:n), Hinweise bei gleicher Dimension, Rundung und wissenschaftliche Schreibweise, Fehlermeldungen; Zeit, Geschwindigkeit, Durchfluss, Frequenz, Hektar, Energie und Bauphysik (λ, U, R = d/λ, c), Bewehrung (d12 s15 = π·d²/4·1000/s, 4 d16, Summen), π und Potenzen auf Klammern, ans |
| `projektarbeit-pc.test.mjs` | Rechner der Seite `/projektarbeit` (`src/lib/projektarbeit/pc.js`): die beiden Beispielbrücken des Vortrags (P<sub>c</sub> und alle Faktoren wie in der Projektarbeit gerechnet), Klassengrenzen von K<sub>1</sub>, H<sub>2</sub> und K<sub>7</sub>, Faktorwerte des Handouts, Strafwerte für unbekannte Angaben, ungültige Eingaben, Perzentile (Median ≈ 50 %, Anteile ab 10⁻³ = 23.3 % und 11.8 %), Formatierung, und dass `src/data/projektarbeit/daten.json` die Zahlen des Handouts enthält |
| `projektarbeit-umfrage.test.mjs` | Vorübergehende Umfrage auf `/projektarbeit` (bis 18.12.2026): Fragen und Anreden (`src/lib/projektarbeit/umfrage.js`), Enddatum, strenge Prüfung jeder Antwort (nur bekannte Fragen und Optionen, Freitext höchstens 300 Zeichen, keine zusätzlichen Felder), Zusammenfassen ohne Freitext, und der Worker (`worker/index.js`) mit einer SQLite-Datenbank nach `migrations/` statt D1: gespeicherte Spalten, Zeit nur auf die Minute, erste Antwort pro Gerät und Frage zählt, fremder Ursprung, falscher Typ, zu gross, nach dem Ende, Obergrenze, GET ohne Freitext und Kennungen, übrige Adressen gehen an die statischen Dateien |
| `website.test.js` | Ganze Website, mit Astro zweimal gebaut (in temporäre Ordner, `dist/` bleibt unberührt). **A) echte Inhalte:** alle Seiten entstehen, keine Adresse der bisherigen Website fehlt (`referenz/dateien.txt`), keine Vorlagen-Reste, keine E-Mail im Klartext (Repo und Build), Sprachumschalter und hreflang, interne Links, Feeds und Sitemap gültig, Suchindex pro Sprache (alle Ziele und Abschnitte vorhanden, Schnellaktionen zuoberst, E-Mail nur kodiert), Zwischentitel in Beiträgen mit id für die #-Links, Design mit Prüfsumme unter /_astro/ (frühere Adresse /style.css bleibt; `/projektarbeit` zusätzlich mit eigenem Stylesheet), Cache-Regeln in `_headers`, Vorladen (PDFs ausgenommen), robots.txt, jedes Tool aus `src/data/tools.ts` als App (gemeinsames Layout, `tool.css` vor dem eigenen CSS, Manifest mit Scope des Tools, vier Icons, Service Worker aus der Vorlage mit eigenem Speichername, übrige Seiten ohne Manifest und Service Worker), eigenes iOS-Home-Bildschirm-Symbol pro Tool (180×180 PNG ohne Alphakanal, Name höchstens 12 Zeichen). **B) Testbeiträge** aus `fixtures/blog/`: welche Beiträge erscheinen (Zukunft, Entwurf), Formeln, Dollar als Text, Typografie, Datum, Lesezeit, älter/neuer, Sprachumschalter, Blog-Liste, Link-Vorschau, Feeds, Sitemap |

Einzelne Tests: `node _tests/balken-momente.test.js` usw. Die Tool-Tests importieren den Rechenkern direkt aus `src/lib/tools/<name>.js` (Node 24 lädt die ES-Module auch mit `require`).

## Testbeiträge

`fixtures/blog/` enthält Beiträge, die jede Blog-Funktion einmal benutzen. `website.test.js` baut damit zusätzlich (`BLOG_DIR=./_tests/fixtures/blog`, siehe `src/content.config.ts`). Wer eine Blog-Funktion ändert, passt Beitrag und Prüfung gemeinsam an.

## Referenz: Adressen der früheren Website

`referenz/` enthält aus dem Stand vom 26.10.2026 (kurz vor dem Wechsel von Jekyll zu Astro) die Liste aller veröffentlichten Adressen (`dateien.txt`) und die damalige Sitemap (`live/sitemap.xml`). Diese Adressen dürfen nie verschwinden: `website.test.js` prüft das bei jedem Build. Wird eine Adresse bewusst entfernt, gehört sie in die Liste `REMOVED` in `website.test.js` und `live-pruefung.js`.

Die Werkzeuge, mit denen beim Wechsel Seitenköpfe und Inhalte 1:1 verglichen wurden, sind mit der Umstellung entfallen (in der Git-Geschichte bis Commit `1839758` vorhanden).

## Live-Prüfung

```
node _tests/live-pruefung.js
```

braucht Internet. Ruft alle Adressen der Referenz auf <https://josija-nydegger.ch> ab und prüft Umleitungen (www, http, .html, /en), Google-Bestätigung und 404-Seite. Sinnvoll nach Änderungen an Domain, DNS oder der Cloudflare-Konfiguration.

## Neue Tools

Jedes neue Tool bekommt eine eigene Testdatei nach demselben Muster: Rechenkern aus `src/lib/tools/<name>.js` importieren, gegen Formeln, Tabellenwerte oder eine unabhängige Rechnung prüfen und in `package.json` (Hauptordner) bei `test` ergänzen. Layout, Manifest, Icons und Service Worker prüft `website.test.js` für jedes Tool in `src/data/tools.ts` von selbst.
