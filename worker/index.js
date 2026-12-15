// Worker der Website: läuft NUR für /api/* (wrangler.jsonc: assets.run_worker_first). Alle übrigen Adressen liefert
// Cloudflare wie bisher direkt als statische Dateien aus (dist/, _redirects, _headers, 404-Seite), ohne diesen Code.
// Einzige Aufgabe: die vorübergehende Umfrage auf /projektarbeit (bis 18.12.2026, siehe CLAUDE.md und _docs/hosting.md).
//   POST /api/umfrage  eine Antwort speichern { t, f, a }; Antwort: Zählung dieser Frage (private Fragen: nur ok)
//   GET  /api/umfrage  Zählungen aller öffentlichen Fragen (ohne Bewertung des Vortrags und Freitext)
// Gespeichert in D1 (Binding DB): nur Kennung des Geräts (Zufallswert), Frage, Antwort und Minute. Keine IP, kein Browser, keine Cookies.
import { pruefeAntwort, zusammenfassen, leereZaehlung, istOeffentlich, OEFFENTLICH, ENDE, MAX_BYTES, MAX_ANTWORTEN, CACHE_S } from '../src/lib/projektarbeit/umfrage.js';

const PFAD = '/api/umfrage';

function json(daten, status = 200, extra = {}) {
  return new Response(JSON.stringify(daten), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', ...extra }
  });
}
const fehler = (status, text, extra) => json({ ok: false, fehler: text }, status, extra);

/** Zählung aller öffentlichen Fragen (private Fragen werden gar nicht gelesen). */
async function alleZaehlungen(db) {
  const ids = OEFFENTLICH.map(f => f.id);
  const { results } = await db.prepare(`SELECT frage, wert, COUNT(*) AS n FROM antworten WHERE frage IN (${ids.map((_, i) => '?' + (i + 1)).join(', ')}) GROUP BY frage, wert`)
    .bind(...ids).all();
  return zusammenfassen(results);
}

async function speichern(request, env, jetzt) {
  const url = new URL(request.url);
  // Nur von der eigenen Seite (gleicher Ursprung); Skripte anderer Websites können so nichts einschleusen
  if (request.headers.get('Origin') !== url.origin) return fehler(403, 'Fremder Ursprung');
  if (!(request.headers.get('Content-Type') || '').toLowerCase().startsWith('application/json')) return fehler(415, 'Nur JSON');
  if (jetzt >= ENDE) return fehler(410, 'Die Umfrage ist beendet');
  const laenge = Number(request.headers.get('Content-Length'));
  if (laenge > MAX_BYTES) return fehler(413, 'Zu gross');
  const roh = await request.arrayBuffer();
  if (roh.byteLength > MAX_BYTES) return fehler(413, 'Zu gross');
  let body;
  try { body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(roh)); } catch { return fehler(400, 'Ungültiges JSON'); }
  const p = pruefeAntwort(body);
  if (!p.ok) return fehler(400, p.fehler);

  const db = env.DB;
  // Obergrenze aller Antworten (max(rowid) liest nur eine Zeile)
  const voll = await db.prepare('SELECT COALESCE(MAX(rowid), 0) AS n FROM antworten').first();
  if (voll && voll.n >= MAX_ANTWORTEN) return fehler(503, 'Die Umfrage ist voll');
  // Nur auf die Minute genau, ohne Sekunden
  const zeit = new Date(Math.floor(jetzt / 60000) * 60000).toISOString().slice(0, 16) + 'Z';
  // Pro Gerät und Frage zählt die erste Antwort; Wiederholungen ändern nichts
  await db.prepare('INSERT INTO antworten (teilnahme, frage, wert, zeit) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (teilnahme, frage) DO NOTHING')
    .bind(p.teilnahme, p.frage, p.wert, zeit).run();
  if (!istOeffentlich(p.frage)) return json({ ok: true });
  const { results } = await db.prepare('SELECT wert, COUNT(*) AS n FROM antworten WHERE frage = ?1 GROUP BY wert').bind(p.frage).all();
  const zaehlung = leereZaehlung(p.frage);
  for (const z of results) if (Object.hasOwn(zaehlung, z.wert)) zaehlung[z.wert] = Number(z.n);
  return json({ ok: true, frage: p.frage, zaehlung });
}

async function lesen(request, env, ctx) {
  // Kurz zwischengespeichert (CACHE_S pro Rechenzentrum): viele gleichzeitige Abrufe lesen die Datenbank nur einmal
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const schluessel = new Request(new URL(PFAD, request.url).toString(), { method: 'GET' });
  if (cache) {
    const treffer = await cache.match(schluessel);
    if (treffer) return treffer;
  }
  const antwort = json({ ok: true, ...(await alleZaehlungen(env.DB)) }, 200, { 'Cache-Control': `public, max-age=${CACHE_S}` });
  if (cache && ctx) ctx.waitUntil(cache.put(schluessel, antwort.clone()));
  return antwort;
}

export async function umfrage(request, env, ctx, jetzt = Date.now()) {
  try {
    if (request.method === 'POST') return await speichern(request, env, jetzt);
    if (request.method === 'GET' || request.method === 'HEAD') return await lesen(request, env, ctx);
    return fehler(405, 'Methode nicht erlaubt', { Allow: 'GET, HEAD, POST' });
  } catch (e) {
    console.error('Umfrage:', e && e.message);
    return fehler(500, 'Serverfehler');
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === PFAD) return umfrage(request, env, ctx);
    if (url.pathname.startsWith('/api/')) return fehler(404, 'Unbekannte Adresse');
    // Sollte nie vorkommen (nur /api/* erreicht den Worker); sicherheitshalber wie bisher die statischen Dateien
    return env.ASSETS.fetch(request);
  }
};
