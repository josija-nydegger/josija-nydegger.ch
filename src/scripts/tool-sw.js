// Service Worker der Tools (offline nutzbar, als App installierbar). Vorlage für alle Tools:
// src/pages/tools/[tool]/sw.js.ts setzt __CACHE__ ein und veröffentlicht die Datei als /tools/<slug>/sw.js.
// Er liegt im Tool-Ordner und darf darum nur Seiten unter /tools/<slug>/ steuern; die übrige Website
// und die anderen Tools bleiben unberührt.
//
// Strategie:
// - Die Seite selbst zuerst aus dem Netz (immer die neueste Version). Offline oder ohne Antwort
//   nach 3 Sekunden aus dem Speicher.
// - Gebündelte Dateien unter /_astro/ (Name mit Prüfsumme, ändern sich nie) zuerst aus dem Speicher.
//   Beim Speichern der Seite werden ihre /_astro/-Dateien samt den davon importierten Teilen geladen.
// - Icons, Manifest, Favicons: aus dem Speicher, im Hintergrund aktualisiert.
// Updates brauchen keine Versionsnummer: Jede online geladene Seite ersetzt die gespeicherte, lädt ihre
// neuen /_astro/-Dateien nach und entfernt die alten. Der Name des Speichers enthält eine Prüfsumme dieser
// Vorlage, des Manifests und der Icons; ändert sich etwas davon, ersetzt der Browser den Service Worker
// und löscht beim Aktivieren die alten Speicher dieses Tools.
const CACHE = '__CACHE__';
const PREFIX = CACHE.slice(0, CACHE.lastIndexOf('-') + 1); // "<slug>-"
const SCOPE = new URL('./', self.location.href).pathname; // /tools/<slug>/
const STATIC = [
  SCOPE + 'manifest.webmanifest',
  SCOPE + 'icons/icon-192.png',
  SCOPE + 'icons/icon-512.png',
  SCOPE + 'icons/icon-maskable-192.png',
  SCOPE + 'icons/icon-maskable-512.png',
  SCOPE + 'icons/apple-touch-icon.png',
  '/favicon.ico',
  '/favicon.svg',
  '/favicon-32.png'
];
const TIMEOUT = 3000;

/** Dateien unter /_astro/, die eine Seite einbindet */
const pageAssets = html => [...html.matchAll(/(?:src|href)="(\/_astro\/[^"]+)"/g)].map(m => m[1]);
/** Teile, die ein gebündeltes Skript selbst importiert (import … from "./x.js", import("./x.js")) */
const jsImports = js => [...js.matchAll(/(?:from|import)\s*\(?\s*["']\.\/([^"']+\.js)["']/g)].map(m => '/_astro/' + m[1]);

/** Seite speichern, ihre /_astro/-Dateien nachladen und nicht mehr gebrauchte entfernen */
async function remember(res) {
  const cache = await caches.open(CACHE);
  const html = await res.clone().text();
  await cache.put(SCOPE, res);
  const todo = [...new Set(pageAssets(html))];
  const assets = new Set();
  while (todo.length) {
    const a = todo.pop();
    if (assets.has(a)) continue;
    assets.add(a);
    let hit = await cache.match(a);
    if (!hit) {
      const r = await fetch(a);
      if (!r.ok) throw new Error('Nicht geladen: ' + a);
      await cache.put(a, r.clone());
      hit = r;
    }
    if (a.endsWith('.js')) todo.push(...jsImports(await hit.text()));
  }
  for (const req of await cache.keys()) {
    const path = new URL(req.url).pathname;
    if (path.startsWith('/_astro/') && !assets.has(path)) await cache.delete(req);
  }
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const res = await fetch(SCOPE, { cache: 'no-cache' });
    if (!res.ok) throw new Error('Seite nicht geladen: ' + res.status);
    await remember(res);
    const cache = await caches.open(CACHE);
    await cache.addAll(STATIC);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Die Seite: Netz zuerst, sonst gespeicherte Version
  if (req.mode === 'navigate' && (url.pathname === SCOPE || url.pathname === SCOPE + 'index.html')) {
    const network = fetch(req);
    event.waitUntil(network.then(res => (res.ok ? remember(res.clone()) : undefined)).catch(() => {}));
    event.respondWith((async () => {
      const timeout = new Promise(resolve => setTimeout(resolve, TIMEOUT, null));
      try {
        const res = await Promise.race([network, timeout]);
        if (res) return res;
      } catch (e) { /* offline */ }
      const cached = await caches.match(SCOPE, { cacheName: CACHE });
      return cached || network;
    })());
    return;
  }

  // Gebündelte Dateien: unveränderlich, Speicher zuerst
  if (url.pathname.startsWith('/_astro/')) {
    event.respondWith((async () => {
      const cached = await caches.match(req, { cacheName: CACHE });
      if (cached) return cached;
      const res = await fetch(req);
      if (res.ok) {
        const cache = await caches.open(CACHE);
        await cache.put(req, res.clone());
      }
      return res;
    })());
    return;
  }

  // Icons, Manifest, Favicons: Speicher zuerst, im Hintergrund aktualisieren
  if (STATIC.includes(url.pathname)) {
    const network = fetch(req).then(async res => {
      if (res.ok) await (await caches.open(CACHE)).put(url.pathname, res.clone());
      return res;
    });
    event.waitUntil(network.catch(() => {}));
    event.respondWith((async () => (await caches.match(url.pathname, { cacheName: CACHE })) || network)());
  }
});
