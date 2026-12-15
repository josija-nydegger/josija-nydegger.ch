// Website als Ganzes: mit Astro bauen und das Ergebnis prüfen.
// Start: node _tests/website.test.js   (braucht einmalig "npm install" im Hauptordner)
// Baut zweimal in temporäre Ordner (dist/ bleibt unberührt):
//   A) mit den echten Inhalten: Seiten, Adressen der Referenz, E-Mail, Sprachumschalter, Links, Feeds, Sitemap
//   B) mit den Testbeiträgen aus _tests/fixtures/blog: Blog-Funktionen (Formeln, Datum, Lesezeit, älter/neuer, Feeds, Sitemap)
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');
const { JSDOM } = require('jsdom');
// E-Mail kodiert, wie in src/data/site.ts (für die Prüfung der Suche)
const siteEmailB64 = fs.readFileSync(path.join(__dirname, '..', 'src', 'data', 'site.ts'), 'utf8').match(/emailB64: '([^']+)'/)[1];

const ROOT = path.join(__dirname, '..');
// Besucherstatistik, gleiche Zeile wie src/components/Umami.astro (Website und Tools)
const UMAMI = '<script defer src="https://cloud.umami.is/script.js" data-website-id="a01c13a5-a222-435b-afdf-eaf312d81a40" data-domains="josija-nydegger.ch" data-exclude-search="true" data-exclude-hash="true" data-do-not-track="true"></script>';
const ASTRO = path.join(ROOT, 'node_modules', 'astro', 'bin', 'astro.mjs');

// Adressen der bisherigen Website (referenz/dateien.txt), die bewusst entfallen sind (siehe _notizen/astro-migration.md)
// CNAME: nur für GitHub Pages, seit dem Umzug auf Cloudflare und dem Umbenennen des Repos (November 2026) entfernt
const REMOVED = ['assets/katex/katex.min.js', 'assets/katex/contrib/auto-render.min.js', 'CNAME'];

function build(env = {}) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'));
  // Inhalts-Cache löschen, sonst mischt Astro Beiträge aus dem vorherigen Build ein
  fs.rmSync(path.join(ROOT, 'node_modules', '.astro', 'data-store.json'), { force: true });
  execFileSync(process.execPath, [ASTRO, 'build', '--outDir', out, '--silent'], { cwd: ROOT, env: { ...process.env, ...env }, stdio: 'pipe' });
  return out;
}

let fails = 0;
const ok = (name, cond, info) => { if (!cond) fails++; console.log((cond ? 'OK  ' : 'FAIL') + ' ' + name + (cond || info === undefined ? '' : ': ' + info)); };
// Alle Dateien unter dir (relativ), Ordner, auf die skip passt, werden gar nicht erst betreten
const walk = (dir, base = '', skip = null) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
  const rel = base + e.name;
  if (!e.isDirectory()) return [rel];
  return skip && skip.test(rel + '/') ? [] : walk(path.join(dir, e.name), rel + '/', skip);
});
const site = out => ({
  has: p => fs.existsSync(path.join(out, p)),
  read: p => fs.readFileSync(path.join(out, p), 'utf8'),
  doc: p => new JSDOM(fs.readFileSync(path.join(out, p), 'utf8')).window.document,
  xml: p => new JSDOM(fs.readFileSync(path.join(out, p), 'utf8'), { contentType: 'application/xml' }).window.document
});

// Gemeinsame Prüfungen für beide Builds: interne Links, Feeds, Sitemap
function common(label, out) {
  const s = site(out);
  const built = walk(out);
  const exists = url => {
    const rel = decodeURIComponent(url.split('#')[0].split('?')[0].replace(/^\//, ''));
    // Cloudflare liefert seite.html unter /seite aus (html_handling "auto-trailing-slash")
    return [rel, rel + '.html', rel + 'index.html', rel.replace(/\/$/, '') + '/index.html', rel || 'index.html'].some(s.has);
  };
  for (const p of built.filter(p => p.endsWith('.html'))) {
    const html = s.read(p).replace(/<!--[\s\S]*?-->/g, '');   // Beispiel-Links in HTML-Kommentaren ignorieren
    for (const m of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
      if (m[1].startsWith('//')) continue;
      ok(`${label}: Link vorhanden: ${m[1]} (in ${p})`, exists(m[1]));
    }
  }
  // Suche (src/components/Search.astro): Index pro Sprache, alle Ziele vorhanden, Abschnitte mit passender id
  for (const [p, en] of [['index.html', false], ['en/index.html', true]]) {
    const doc = s.doc(p);
    const el = doc.getElementById('search-index');
    let entries = [];
    try { entries = JSON.parse(el ? el.textContent : ''); } catch (e) { /* unten als Fehler gemeldet */ }
    ok(`${label}: Suche hat einen Index (${p})`, entries.length > 0 && !!doc.querySelector('dialog.search') && !!doc.querySelector('.search-button[hidden]'));
    const acts = ['copy-link', 'cv-pdf', 'theme-light', 'theme-dark', 'theme-system', 'mail', 'copy-mail'];
    ok(`${label}: Suche hat alle Schnellaktionen, zuoberst (${p})`, acts.every((x, i) => entries[i] && entries[i].a === x));
    const dlg = doc.querySelector('dialog.search');
    ok(`${label}: Suche kennt die E-Mail nur kodiert (${p})`, !!dlg && dlg.dataset.mail === siteEmailB64 && !dlg.outerHTML.includes('@'));
    for (const e of entries) {
      if (e.a) { ok(`${label}: Schnellaktion ohne Adresse: ${e.a} (${p})`, typeof e.t === 'string' && e.t && !e.u); continue; }
      if (e.x) { ok(`${label}: Externer Link aus site.ts: ${e.u} (${p})`, /^https:\/\/(www\.linkedin\.com|github\.com)\//.test(e.u)); continue; }
      ok(`${label}: Suchziel vorhanden: ${e.u} (${p})`, typeof e.t === 'string' && e.t && exists(e.u));
      const hash = e.u.split('#')[1];
      if (hash) ok(`${label}: Suchziel-Abschnitt #${hash} vorhanden (${p})`, !!doc.getElementById(hash));
      if (!e.u.startsWith('/tools/')) ok(`${label}: Suchziel in der Sprache der Seite: ${e.u} (${p})`, e.u.startsWith('/en/') === en);
    }
  }
  for (const f of ['feed.xml', 'en/feed.xml', 'sitemap.xml']) {
    ok(`${label}: ${f} beginnt mit XML-Deklaration`, s.has(f) && s.read(f).startsWith('<?xml'));
    ok(`${label}: ${f} ist gültiges XML`, s.has(f) && !s.xml(f).querySelector('parsererror'));
  }
  const locs = s.has('sitemap.xml') ? [...s.xml('sitemap.xml').getElementsByTagName('loc')].map(l => l.textContent) : [];
  for (const loc of locs) ok(`${label}: Sitemap-Adresse vorhanden: ${loc}`, loc.startsWith('https://josija-nydegger.ch/') && exists(loc.slice('https://josija-nydegger.ch'.length)));
  return locs;
}

// ===== A) Echte Inhalte =====
const A = build();
try {
  const a = site(A);
  const builtA = walk(A);

  // 1. Alle wichtigen Seiten entstehen
  for (const p of ['index.html', 'cv.html', 'en/index.html', 'en/cv.html', 'tools/index.html', 'en/tools/index.html', 'feed.xml', 'en/feed.xml', 'sitemap.xml', 'robots.txt', '404.html', 'datenschutz.html', 'en/privacy.html'])
    ok('Seite gebaut: ' + p, a.has(p));

  // 2. Keine Adresse der bisherigen Website geht verloren
  const refFiles = fs.readFileSync(path.join(__dirname, 'referenz', 'dateien.txt'), 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split('\t')[1]);
  for (const f of refFiles.filter(f => !REMOVED.includes(f))) ok('Adresse der Referenz vorhanden: ' + f, a.has(f));
  for (const f of REMOVED) ok('Bewusst entfernt: ' + f, !a.has(f));

  // 2b. Frühere Adressen mit .html: dauerhafte Weiterleitung (301) in _redirects auf eine vorhandene Seite
  ok('_redirects gebaut', a.has('_redirects'));
  const redirects = new Map((a.has('_redirects') ? a.read('_redirects') : '').split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => l.trim().split(/\s+/)).map(([from, to, code]) => [from, { to, code }]));
  for (const [from, { to, code }] of redirects) ok(`Weiterleitung ${from} → ${to}`, code === '301' && a.has(from.slice(1)) && a.has(to.slice(1) + '.html'));
  for (const u of ['/cv.html', '/en/cv.html', '/datenschutz.html', '/en/privacy.html', '/QR-tool/QR-Reader.html', '/QR-tool/QR-Streamer.html']) ok('Weiterleitung vorhanden: ' + u, redirects.has(u));
  // Eigener Worker-Code nur für /api/* (Umfrage auf /projektarbeit); alle anderen Adressen bleiben reine statische Dateien
  const wrangler = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  const mains = wrangler.match(/"main"\s*:\s*"([^"]*)"/);
  ok('Worker-Code nur für /api/* (run_worker_first)', !mains || (mains[1] === 'worker/index.js' && /"run_worker_first"\s*:\s*\[\s*"\/api\/\*"\s*\]/.test(wrangler)));
  ok('Statische Dateien wie bisher: 404-Seite und Schrägstrich-Regel', /"not_found_handling"\s*:\s*"404-page"/.test(wrangler) && /"html_handling"\s*:\s*"auto-trailing-slash"/.test(wrangler));

  // 3. Keine Reste aus Vorlagen (ohne die unveränderten Dateien aus public/, z. B. Tools mit eigenem JavaScript)
  const generated = builtA.filter(p => /\.(html|xml)$/.test(p) && !fs.existsSync(path.join(ROOT, 'public', p)));
  for (const p of generated) {
    const text = a.read(p);
    ok('Keine Vorlagen-Reste: ' + p, !/\bundefined\b|\[object Object\]|\bNaN\b|\{\{|\{%/.test(text), (text.match(/.{0,40}(\bundefined\b|\[object Object\]|\bNaN\b|\{\{|\{%).{0,40}/) || [''])[0]);
  }

  // 4. E-Mail nie im Klartext (weder im Repo noch in der gebauten Seite)
  const mailRe = /[A-Za-z0-9._%+-]+@josija-nydegger\.ch|josija\.nydegger@gmail\.com/;
  const repoFiles = walk(ROOT, '', /^(\.git|\.astro|node_modules|dist|_tests\/node_modules|public\/assets\/katex)\//).filter(p => /\.(html|md|yml|xml|txt|css|js|mjs|cjs|ts|astro|json)$/.test(p));
  for (const p of repoFiles) ok('Keine E-Mail im Klartext: ' + p, !mailRe.test(fs.readFileSync(path.join(ROOT, p), 'utf8')));
  for (const p of builtA.filter(p => /\.(html|xml|txt)$/.test(p))) ok('Keine E-Mail im Klartext (gebaut): ' + p, !mailRe.test(a.read(p)));
  ok('E-Mail kodiert eingebunden', /atob\(emailB64\)/.test(a.read('index.html')) && /const emailB64 = "[A-Za-z0-9+/=]+"/.test(a.read('index.html')));

  // 5. Sprachumschalter und hreflang: Gegenstücke verweisen aufeinander
  const pairs = [['index.html', 'en/index.html', '/', '/en/'], ['cv.html', 'en/cv.html', '/cv', '/en/cv'], ['tools/index.html', 'en/tools/index.html', '/tools/', '/en/tools/'], ['datenschutz.html', 'en/privacy.html', '/datenschutz', '/en/privacy']];
  for (const [de, en, deUrl, enUrl] of pairs) {
    ok('Umschalter DE → EN: ' + de, a.read(de).includes('href="' + enUrl + '" hreflang="en"'));
    ok('Umschalter EN → DE: ' + en, a.read(en).includes('href="' + deUrl + '" hreflang="de"'));
    ok('hreflang x-default: ' + de, a.read(de).includes('hreflang="x-default" href="https://josija-nydegger.ch' + deUrl + '"'));
  }
  ok('404 ohne hreflang', !/hreflang="x-default"/.test(a.read('404.html')));

  // 6. Feeds, Sitemap, robots.txt
  const locsA = common('A', A);
  const liveLocs = [...new JSDOM(fs.readFileSync(path.join(__dirname, 'referenz', 'live', 'sitemap.xml'), 'utf8'), { contentType: 'application/xml' }).window.document.getElementsByTagName('loc')].map(l => l.textContent);
  // Frühere .html-Adressen erscheinen unter der Adresse, auf die _redirects weiterleitet
  const served = loc => { const p = loc.replace('https://josija-nydegger.ch', ''); return redirects.has(p) ? 'https://josija-nydegger.ch' + redirects.get(p).to : loc; };
  for (const loc of liveLocs) ok('Sitemap enthält weiterhin: ' + served(loc), locsA.includes(served(loc)));
  ok('Sitemap ohne .html-Adressen', !locsA.some(l => l.endsWith('.html')));
  ok('Sitemap ohne 404 und Google-Datei', !locsA.some(l => /404|google/.test(l)));
  ok('robots.txt verweist auf Sitemap', a.has('robots.txt') && a.read('robots.txt').trim() === 'Sitemap: https://josija-nydegger.ch/sitemap.xml');
  ok('Kein KaTeX-Stylesheet ohne Formeln', !generated.some(p => a.read(p).includes('katex.min.css')));

  // 7. Jedes Tool ist eine App (PWA) mit gemeinsamem Layout: Manifest, Icons und Service Worker im Tool-Ordner,
  //    die übrige Website bleibt ohne Manifest und Service Worker
  const toolsTs = fs.readFileSync(path.join(ROOT, 'src', 'data', 'tools.ts'), 'utf8');
  const TOOLS = [...toolsTs.matchAll(/slug: '([a-z0-9-]+)'/g)].map(m => m[1]);
  ok('Tools in src/data/tools.ts gefunden', TOOLS.length >= 5, TOOLS.join(' '));
  ok('Kein Service Worker und kein Manifest im Hauptordner', !builtA.some(p => /^(sw|service-worker|registerSW)\.js$|^manifest\.(webmanifest|json)$/.test(p)));
  const swTemplate = fs.readFileSync(path.join(ROOT, 'src', 'scripts', 'tool-sw.js'), 'utf8');
  const toolPageTs = fs.readFileSync(path.join(ROOT, 'src', 'scripts', 'tool-page.ts'), 'utf8');
  ok('Service Worker wird mit dem Scope des Tools registriert', /register\(scope \+ 'sw\.js', \{ scope \}\)/.test(toolPageTs) && toolPageTs.includes("const scope = '/tools/' + slug + '/';"));
  const caches = new Set();
  for (const t of TOOLS) {
    const dir = 'tools/' + t + '/';
    const html = a.has(dir + 'index.html') ? a.read(dir + 'index.html') : '';
    ok(`Tool ${t}: Seite gebaut`, html.length > 0);
    ok(`Tool ${t}: kein Rest der früheren Einzeldatei in public/`, !fs.existsSync(path.join(ROOT, 'public', dir, 'index.html')));
    ok(`Tool ${t}: in der Sitemap`, locsA.includes('https://josija-nydegger.ch/' + dir));
    ok(`Tool ${t}: in der Tool-Liste`, a.read('tools/index.html').includes('href="/' + dir + '"') && a.read('en/tools/index.html').includes('href="/' + dir + '"'));
    ok(`Tool ${t}: gemeinsames Layout (data-tool)`, html.includes(`<html lang="de-CH" data-tool="${t}">`));
    ok(`Tool ${t}: Hinweis in der Fusszeile`, html.includes('Hilfsmittel für Studium und Vordimensionierung. Es ersetzt keine Prüfung durch eine fachkundige Person.'));
    // Gemeinsames Design zuerst, damit die eigenen Regeln des Tools gewinnen (Astro setzt Layout-CSS sonst ans Ende)
    let css = '';
    for (const m of html.matchAll(/<link rel="stylesheet" href="(\/_astro\/[^"]+)">|<style>([\s\S]*?)<\/style>/g)) css += m[1] ? a.read(m[1].slice(1)) : m[2];
    ok(`Tool ${t}: Design aus src/styles/tool.css zuerst`, css.startsWith(':root{color-scheme:light dark') && /footer\{/.test(css), css.slice(0, 60));
    // Manifest
    const man = a.has(dir + 'manifest.webmanifest') ? JSON.parse(a.read(dir + 'manifest.webmanifest')) : {};
    ok(`Tool ${t}: Manifest eingebunden`, html.includes(`<link rel="manifest" href="/${dir}manifest.webmanifest">`));
    ok(`Tool ${t}: Manifest scope, start_url und id auf das Tool`, man.scope === '/' + dir && man.start_url === '/' + dir && man.id === '/' + dir, JSON.stringify([man.scope, man.start_url, man.id]));
    ok(`Tool ${t}: Manifest Name, Kurzname (wie Home-Bildschirm) und standalone`, man.name && man.short_name && man.short_name.length <= 12 && man.display === 'standalone' && html.includes(`<meta name="apple-mobile-web-app-title" content="${man.short_name}">`));
    for (const icon of man.icons || []) ok(`Tool ${t}: Icon vorhanden ${icon.src}`, icon.src.startsWith('/' + dir) && a.has(icon.src.slice(1)));
    for (const [size, purpose] of [['192x192', 'any'], ['512x512', 'any'], ['192x192', 'maskable'], ['512x512', 'maskable']])
      ok(`Tool ${t}: Icon ${size} ${purpose}`, (man.icons || []).some(i => i.sizes === size && i.purpose === purpose));
    // Service Worker
    const sw = a.has(dir + 'sw.js') ? a.read(dir + 'sw.js') : '';
    const cache = (sw.match(/const CACHE = '([^']+)';/) || [])[1] || '';
    ok(`Tool ${t}: Service Worker im Tool-Ordner aus der Vorlage`, sw === swTemplate.replace("'__CACHE__'", `'${cache}'`));
    ok(`Tool ${t}: eigener Speichername mit Prüfsumme`, new RegExp('^' + t + '-[0-9a-f]{10}$').test(cache), cache);
    caches.add(cache);
    ok(`Tool ${t}: keine externen Skripte ausser der Statistik`, !/<script[^>]+src="https?:/.test(html.replace(UMAMI, '')));
  }
  ok('Service Worker: verschiedene Speicher pro Tool', caches.size === TOOLS.length);
  ok('Service Worker speichert das eigene Symbol', swTemplate.includes("SCOPE + 'icons/apple-touch-icon.png'"));
  ok('Service Worker fängt keine fremden Adressen ab (Statistik)', swTemplate.includes('if (url.origin !== self.location.origin) return;'));
  ok('Service Worker löscht nur alte Speicher des eigenen Tools', swTemplate.includes('key.startsWith(PREFIX) && key !== CACHE'));
  // Skripte, die jede Seite hat (Vorladen von Links, astro.config.mjs), zählen nicht als eigenes Skript eines Tools
  const moduleScripts = html => [...html.matchAll(/<script type="module" src="(\/_astro\/[^"]+\.js)"/g)].map(m => m[1]);
  const shared = moduleScripts(a.read('index.html'));
  // Alles JavaScript einer Seite: eingebettet und gebündelt unter /_astro/
  const pageJs = p => { const h = a.read(p); return [...h.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n') + moduleScripts(h).map(s => a.read(s.slice(1))).join('\n'); };
  const toolPages = TOOLS.map(t => 'tools/' + t + '/index.html');
  const others = builtA.filter(p => p.endsWith('.html') && !toolPages.includes(p));
  ok('Übrige Seiten ohne Manifest', !others.some(p => /rel="manifest"/.test(a.read(p))), others.filter(p => /rel="manifest"/.test(a.read(p))).join(' '));
  const withSw = others.filter(p => /serviceWorker|data-tool=/.test(a.read(p)));
  ok('Übrige Seiten ohne Service Worker', withSw.length === 0, withSw.join(' '));

  // 8. Eigenes iOS-Home-Bildschirm-Symbol pro Tool: 180×180, PNG ohne Alphakanal, mit Namen
  for (const t of TOOLS) {
    const html = a.read('tools/' + t + '/index.html');
    const icon = 'tools/' + t + '/icons/apple-touch-icon.png';
    ok(`Tool ${t}: eigenes apple-touch-icon`, html.includes(`<link rel="apple-touch-icon" href="/${icon}">`) && !html.includes('href="/apple-touch-icon.png"'));
    ok(`Tool ${t}: Name für den Home-Bildschirm`, /<meta name="apple-mobile-web-app-title" content="[^"]{1,12}">/.test(html));
    const png = a.has(icon) ? fs.readFileSync(path.join(A, icon)) : Buffer.alloc(0);
    ok(`Tool ${t}: Symbol 180×180 PNG ohne Alphakanal`, png.length > 33 && png.readUInt32BE(16) === 180 && png.readUInt32BE(20) === 180 && png[25] === 2);
    ok(`Tool ${t}: SVG-Quelle vorhanden`, a.has('tools/' + t + '/icons/icon.svg'));
  }

  // 9. Besucherstatistik (Umami) und Datenschutz: auf allen Seiten und Tools dieselbe Zeile, sonst kein fremdes Skript
  // Ausnahme QR-tool/: unveränderte Kopie des eigenen Repos QR-tool, früher von GitHub Pages unter der Domain ausgeliefert (siehe CLAUDE.md)
  for (const p of ['QR-tool/QR-Reader.html', 'QR-tool/QR-Streamer.html']) ok('QR-tool erreichbar wie früher: /' + p, builtA.includes(p));
  const pages = builtA.filter(p => p.endsWith('.html') && !/^google[0-9a-f]+\.html$/.test(p) && !p.startsWith('QR-tool/'));
  for (const p of pages) {
    const html = a.read(p);
    ok('Statistik genau einmal eingebunden: ' + p, html.split(UMAMI).length === 2);
    ok('Kein weiteres externes Skript: ' + p, !/<script[^>]+src="(https?:)?\/\//.test(html.replace(UMAMI, '')));
    ok('Datenschutz in der Fusszeile: ' + p, /<footer[\s\S]*href="\/(datenschutz|en\/privacy)"[\s\S]*<\/footer>/.test(html));
  }
  ok('Google-Bestätigung unverändert ohne Statistik', !a.read(builtA.find(p => /^google[0-9a-f]+\.html$/.test(p))).includes('umami'));
  ok('Statistik: ohne ? und # der Adresse (Eingaben der Tools), nur auf der eigenen Domain', ['data-exclude-hash="true"', 'data-exclude-search="true"', 'data-domains="josija-nydegger.ch"'].every(x => UMAMI.includes(x)));
  for (const t of TOOLS)
    ok(`Tool ${t}: Event "URL kopieren"`, a.read('tools/' + t + '/index.html').includes(`id="copy-url" data-umami-event="URL kopieren" data-umami-event-tool="${t}"`));
  ok('Event: PDF-Downloads', a.read('index.html').includes('window.umami.track("PDF-Download"'));
  ok('Event: Lebenslauf als PDF', ['cv.html', 'en/cv.html'].every(p => a.read(p).includes('data-umami-event="Lebenslauf als PDF"')));
  ok('Event: Übergabe ans Balken-Tool', pageJs('tools/lastkombinationen/index.html').includes('Ins Balken-Tool übernommen'));
  ok('Event: App installiert (alle Tools)', toolPages.every(p => pageJs(p).includes('App installiert')));
  ok('Datenschutz: E-Mail kodiert eingebunden', ['datenschutz.html', 'en/privacy.html'].every(p => a.read(p).includes('<a class="email"></a>')));
  // Ladezeit: Design mit Prüfsumme unter /_astro/, frühere Adresse /style.css bleibt, Cache-Regeln, Vorladen
  const basePages = pages.filter(p => !p.startsWith('tools/') || p === 'tools/index.html');
  const cssLinks = p => [...a.read(p).matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m => m[1]).filter(h => !h.includes('katex'));
  for (const p of basePages) {
    const l = cssLinks(p);
    // /projektarbeit hat zusätzlich ein eigenes Stylesheet (Ausnahme, siehe CLAUDE.md)
    const anzahl = p === 'projektarbeit.html' ? 2 : 1;
    ok('Design über /_astro/ mit Prüfsumme eingebunden: ' + p, l.length === anzahl && l.every(h => /^\/_astro\/[\w.-]+\.css$/.test(h) && a.has(h.slice(1))), l.join(' '));
  }
  const srcCss = fs.readFileSync(path.join(__dirname, '..', 'src', 'styles', 'style.css'), 'utf8');
  ok('Frühere Adresse /style.css liefert das ganze Design', a.has('style.css') && a.read('style.css') === srcCss);
  const headers = a.has('_headers') ? a.read('_headers') : '';
  ok('_headers: /_astro/ ein Jahr und unveränderlich', /^\/_astro\/\*\r?\n\s+Cache-Control: public, max-age=31536000, immutable\r?$/m.test(headers));
  ok('_headers: keine Regel für HTML, Service Worker oder /style.css', !/^\/(\*|tools|style\.css|[^\n]*\.html)/m.test(headers));
  ok('Vorladen: Skript auf jeder Seite', shared.length === 1 && basePages.every(p => a.read(p).includes(shared[0])));
  ok('Vorladen: PDFs ausgenommen', a.read('index.html').includes('a.dataset.astroPrefetch = "false"'));

  // 10. Blogbeiträge: Zwischentitel mit id (für die # zum Kopieren des Abschnitt-Links, src/layouts/Post.astro)
  for (const p of builtA.filter(p => /^(en\/)?blog\/[^/]+\/index\.html$/.test(p))) {
    const doc = a.doc(p);
    const art = doc.querySelector('article[data-heading-link]');
    const hs = [...doc.querySelectorAll('article h2, article h3, article h4')];
    ok('Beitrag: Zwischentitel mit id und Texte für # (' + p + ')', !!art && hs.every(h => h.id) && !doc.querySelector('.heading-anchor'));
  }
  ok('Datenschutz: in der Sitemap', ['/datenschutz', '/en/privacy'].every(u => locsA.includes('https://josija-nydegger.ch' + u)));
} catch (e) { ok('A: Prüfung ohne Absturz', false, e.message); }

// ===== B) Testbeiträge =====
const B = build({ BLOG_DIR: './_tests/fixtures/blog' });
try {
  const b = site(B);

  // 7. Welche Beiträge erscheinen
  for (const p of ['blog/formeln/', 'blog/text/', 'blog/eigener-slug/', 'en/blog/formulas/', 'en/blog/only-english/']) ok('Beitrag gebaut: /' + p, b.has(p + 'index.html'));
  for (const p of ['blog/zukunft/', 'blog/entwurf/', 'blog/aaa/', 'blog/readme/']) ok('Beitrag nicht gebaut: /' + p, !b.has(p + 'index.html'));

  // 8. Formeln (KaTeX beim Build)
  const formeln = b.read('blog/formeln/index.html');
  const fdoc = b.doc('blog/formeln/index.html');
  ok('Formeln: 1 Block-Formel', fdoc.querySelectorAll('.katex-display').length === 1, fdoc.querySelectorAll('.katex-display').length);
  ok('Formeln: 4 Formeln insgesamt', fdoc.querySelectorAll('.katex').length === 4, fdoc.querySelectorAll('.katex').length);
  ok('Formeln: \\{1, 2, 3\\} unverändert', formeln.includes('<annotation encoding="application/x-tex">\\{1, 2, 3\\}</annotation>'));
  ok('Formeln: a * b * c unverändert', formeln.includes('<annotation encoding="application/x-tex">a * b * c</annotation>'));
  ok('Formeln: KaTeX-Stylesheet geladen', formeln.includes('href="/assets/katex/katex.min.css"'));
  ok('Ohne Formeln: kein KaTeX-Stylesheet', !b.read('blog/text/index.html').includes('katex.min.css'));
  ok('Kein KaTeX-JavaScript', !walk(B).filter(p => p.endsWith('.html') && !p.startsWith('QR-tool/')).some(p => /katex[^"]*\.js/.test(b.read(p))));
  ok('Dollar als Text (\\$ und .nomath)', fdoc.querySelector('article').textContent.includes('Ein Preis von $5 und $10 bleibt Text.'));
  ok('Dollar im Code unverändert', formeln.includes('<code>$x$</code>') && formeln.includes('print("$HOME")'));
  ok('Typografie wie kramdown', fdoc.querySelector('article').textContent.includes('“Anführungszeichen” – Strich — Geviert … Punkte.'));

  // 9. Datum, Lesezeit, älter/neuer, Sprachumschalter
  const date = p => b.doc(p).querySelector('.date').textContent;
  ok('Datum und Lesezeit DE', date('blog/formeln/index.html') === '20.10.2026 · 1 Min. Lesezeit', date('blog/formeln/index.html'));
  ok('Lesezeit 2 Min. bei rund 450 Wörtern', date('blog/text/index.html') === '10.10.2026 · 2 Min. Lesezeit', date('blog/text/index.html'));
  ok('Datum und Lesezeit EN', date('en/blog/formulas/index.html') === '21 Oct 2026 · 1 min read', date('en/blog/formulas/index.html'));
  const nav = p => [...b.doc(p).querySelectorAll('.post-nav a')].map(x => x.className + ' ' + x.getAttribute('href')).join(', ');
  ok('Älter/neuer: neuester Beitrag', nav('blog/formeln/index.html') === 'prev /blog/text/', nav('blog/formeln/index.html'));
  ok('Älter/neuer: gleicher Tag nach Dateiname', nav('blog/text/index.html') === 'prev /blog/eigener-slug/, next /blog/formeln/', nav('blog/text/index.html'));
  ok('Älter/neuer: nur gleiche Sprache', nav('en/blog/formulas/index.html') === 'prev /en/blog/only-english/', nav('en/blog/formulas/index.html'));
  ok('Umschalter zum Gegenstück', formeln.includes('href="/en/blog/formulas/" hreflang="en"') && formeln.includes('hreflang="en" href="https://josija-nydegger.ch/en/blog/formulas/"'));
  ok('Umschalter ohne Gegenstück → Blog-Übersicht', b.read('blog/text/index.html').includes('href="/en/blog/" hreflang="en"') && !b.read('blog/text/index.html').includes('x-default'));
  ok('Umschalter EN ohne Gegenstück → Blog-Übersicht', b.read('en/blog/only-english/index.html').includes('href="/blog/" hreflang="de"'));
  ok('Beitrag: Zurück-Link zur Blog-Übersicht', b.doc('blog/text/index.html').querySelector('a.back').getAttribute('href') === '/blog/');

  // 10. Blog-Liste auf den Startseiten
  const list = p => [...b.doc(p).querySelectorAll('#blog a.item')].map(x => x.getAttribute('href')).join(' ');
  ok('Blog-Liste DE', list('index.html') === '/blog/formeln/ /blog/text/ /blog/eigener-slug/', list('index.html'));
  ok('Blog-Liste EN', list('en/index.html') === '/en/blog/formulas/ /en/blog/only-english/', list('en/index.html'));
  ok('Blog-Liste Startseite: knapp, ohne Beschreibung', b.doc('index.html').querySelectorAll('#blog .item-sub').length === 0);
  ok('Blog-Liste Startseite: Link zur Übersicht', b.doc('index.html').querySelector('#blog .page-note a')?.getAttribute('href') === '/blog/' && b.doc('en/index.html').querySelector('#blog .page-note a')?.getAttribute('href') === '/en/blog/');

  // 10b. Blog-Übersicht /blog/ und /en/blog/: alle Beiträge, mit Beschreibung und Tags
  const overview = p => [...b.doc(p).querySelectorAll('.item-title a')].map(x => x.getAttribute('href')).join(' ');
  ok('Blog-Übersicht DE', overview('blog/index.html') === '/blog/formeln/ /blog/text/ /blog/eigener-slug/', overview('blog/index.html'));
  ok('Blog-Übersicht EN', overview('en/blog/index.html') === '/en/blog/formulas/ /en/blog/only-english/', overview('en/blog/index.html'));
  ok('Blog-Übersicht: Beschreibung', b.doc('blog/index.html').querySelectorAll('.item-sub').length === 3);
  ok('Blog-Übersicht: Tags aus dem Front Matter', [...b.doc('blog/index.html').querySelectorAll('.tags .tag')].map(x => x.textContent).join(',') === 'Test,Formeln');
  ok('Blog-Übersicht: Umschalter und hreflang', b.read('blog/index.html').includes('href="/en/blog/" hreflang="en"') && b.read('blog/index.html').includes('hreflang="en" href="https://josija-nydegger.ch/en/blog/"'));
  const navBlog = p => b.doc(p).querySelector('.nav a[href$="/blog/"]');
  ok('Menü: Blog → Übersicht, aktiv', navBlog('blog/index.html')?.getAttribute('aria-current') === 'page' && navBlog('en/index.html')?.getAttribute('href') === '/en/blog/');
  ok('Menü: Blog aktiv im Beitrag', navBlog('blog/text/index.html')?.getAttribute('aria-current') === 'page');

  // 11. Link-Vorschau und JSON-LD der Beiträge
  const meta = (d, k) => d.querySelector(`meta[property="${k}"], meta[name="${k}"]`)?.getAttribute('content');
  ok('Beitrag: og:type article', meta(fdoc, 'og:type') === 'article');
  ok('Beitrag: og:image absolut', meta(fdoc, 'og:image') === 'https://josija-nydegger.ch/images/og-image.jpg');
  ok('Beitrag: twitter:card gross mit Bild', meta(fdoc, 'twitter:card') === 'summary_large_image');
  ok('Beitrag ohne Bild: twitter:card summary', meta(b.doc('blog/text/index.html'), 'twitter:card') === 'summary');
  const ld = JSON.parse(fdoc.querySelector('script[type="application/ld+json"]').textContent);
  ok('Beitrag: JSON-LD BlogPosting', ld['@type'] === 'BlogPosting' && ld.datePublished === '2026-10-20T00:00:00+02:00' && ld.dateModified === '2026-10-22T00:00:00+02:00', JSON.stringify(ld));

  // 12. Feeds und Sitemap mit Beiträgen
  const feed = b.xml('feed.xml');
  const entries = [...feed.getElementsByTagName('entry')];
  ok('Feed DE: 3 Beiträge', entries.length === 3, entries.length);
  ok('Feed DE: updated = neuester Beitrag', feed.querySelector('feed > updated').textContent === '2026-10-20T00:00:00+02:00');
  ok('Feed DE: Titel richtig maskiert', entries[0].getElementsByTagName('title')[0].textContent === 'Formeln & "Zeichen"');
  ok('Feed DE: updated aus last_modified_at', entries[0].getElementsByTagName('updated')[0].textContent === '2026-10-22T00:00:00+02:00');
  const content = entries[0].getElementsByTagName('content')[0].textContent;
  ok('Feed DE: Formeln nur als MathML', content.includes('<math') && !content.includes('katex-html'));
  ok('Feed EN: 2 Beiträge', b.xml('en/feed.xml').getElementsByTagName('entry').length === 2);
  const locsB = common('B', B);
  ok('Sitemap: Beiträge enthalten, Zukunft/Entwurf nicht', ['/blog/formeln/', '/blog/text/', '/en/blog/formulas/'].every(u => locsB.includes('https://josija-nydegger.ch' + u)) && !locsB.some(l => /zukunft|entwurf/.test(l)));
  ok('Sitemap: lastmod aus last_modified_at', /<loc>https:\/\/josija-nydegger\.ch\/blog\/formeln\/<\/loc>\n<lastmod>2026-10-22T00:00:00\+02:00<\/lastmod>/.test(b.read('sitemap.xml')));
} catch (e) { ok('B: Prüfung ohne Absturz', false, e.message); }
for (const dir of [A, B]) fs.rmSync(dir, { recursive: true, force: true });
fs.rmSync(path.join(ROOT, 'node_modules', '.astro', 'data-store.json'), { force: true });
console.log(fails ? fails + ' FEHLER' : 'Alle Tests bestanden');
process.exitCode = fails ? 1 : 0;
