// Test der Umfrage auf /projektarbeit: Prüfung der Antworten, Zusammenfassen, und der Worker (worker/index.js)
// mit einer echten SQLite-Datenbank (node:sqlite) nach dem Schema in migrations/ statt D1.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import {
  FRAGEN, OEFFENTLICH, ENDE, ABRUF_S, CACHE_S, MAX_FREITEXT, MAX_BYTES, pruefeAntwort, zusammenfassen, anteile, mittelwert, anrede, leereZaehlung
} from '../src/lib/projektarbeit/umfrage.js';
import { umfrage } from '../worker/index.js';
import worker from '../worker/index.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let fehler = 0, gesamt = 0;
const ok = (name, bed, info = '') => { gesamt++; if (!bed) fehler++; console.log((bed ? 'OK  ' : 'FAIL') + ' ' + name + (!bed && info ? ' – ' + info : '')); };

const T = '3f2b8c1e-4d5a-4b6c-9d7e-0123456789ab';
const T2 = '11111111-2222-4333-8444-555555555555';

// ---------------------------------------------------------------- Fragen
ok('7 Fragen', FRAGEN.length === 7);
ok('Erste Frage: Rolle', FRAGEN[0].id === 'rolle' && FRAGEN[0].optionen.map(o => o[1]).join('|') === 'Studierende|Dozierende|Andere');
ok('Letzte Frage: Freitext', FRAGEN[6].art === 'text');
ok('Freitext und Bewertung des Vortrags nicht öffentlich', OEFFENTLICH.map(f => f.id).join(',') === 'rolle,ueberraschung,vertrauen,einsatz,verbesserung');
ok('Laufend aktualisiert: Abruf alle 3 s, Server-Cache kürzer', ABRUF_S === 3 && CACHE_S < ABRUF_S);
ok('IDs eindeutig', new Set(FRAGEN.map(f => f.id)).size === FRAGEN.length);
for (const f of FRAGEN) {
  ok('Werte eindeutig: ' + f.id, new Set(f.optionen.map(o => o[0])).size === f.optionen.length);
  ok('Beide Anreden: ' + f.id, f.sie && f.du && (f.du === f.sie || !/\bSie\b|\bIhnen\b/.test(f.du)));
}
ok('Ende Freitag 18.12.2026 24:00 MEZ', ENDE === Date.UTC(2026, 11, 18, 23, 0, 0));
// Zahlen wie im Handout und auf der Seite
const seite = fs.readFileSync(path.join(ROOT, 'src/pages/projektarbeit.astro'), 'utf8');
ok('Zahl im Text der Seite: Stahl 33 % / 1 %', seite.includes('Stahl USA 33&nbsp;%, Schweiz 1&nbsp;%'));
ok('Zahl im Text der Seite: Median 1.47', seite.includes('nur 1.47-mal so hoch'));
ok('Zahl im Text der Seite: 30-mal', seite.includes('rund 30-mal zu hoch'));

// ---------------------------------------------------------------- Prüfung
const gut = (b) => pruefeAntwort(b).ok === true;
ok('Gültig: Rolle', gut({ t: T, f: 'rolle', a: 'studierende' }));
ok('Gültig: Skala', gut({ t: T, f: 'vertrauen', a: '5' }));
ok('Gültig: Sterne', gut({ t: T, f: 'vortrag', a: '1' }));
ok('Gültig: Freitext, getrimmt', pruefeAntwort({ t: T, f: 'anmerkung', a: '  Gute Arbeit!\n ' }).wert === 'Gute Arbeit!');
ok('Gültig: Freitext genau 300 Zeichen (auch mit Emoji)', gut({ t: T, f: 'anmerkung', a: '🙂'.repeat(MAX_FREITEXT) }));
ok('Ungültig: 301 Zeichen', !gut({ t: T, f: 'anmerkung', a: 'x'.repeat(MAX_FREITEXT + 1) }));
ok('Ungültig: leerer Freitext', !gut({ t: T, f: 'anmerkung', a: '   ' }));
ok('Ungültig: Steuerzeichen', !gut({ t: T, f: 'anmerkung', a: 'a\u0000b' }));
ok('Ungültig: unbekannte Option', !gut({ t: T, f: 'rolle', a: 'praxis' }));
ok('Ungültig: Skala 6', !gut({ t: T, f: 'vertrauen', a: '6' }));
ok('Ungültig: Zahl statt Text', !gut({ t: T, f: 'vertrauen', a: 5 }));
ok('Ungültig: unbekannte Frage', !gut({ t: T, f: 'alter', a: '1' }));
ok('Ungültig: Prototyp-Frage', !gut({ t: T, f: '__proto__', a: '1' }));
ok('Ungültig: zusätzliches Feld', !gut({ t: T, f: 'rolle', a: 'andere', ip: '1.2.3.4' }));
ok('Ungültig: fehlendes Feld', !gut({ t: T, f: 'rolle' }));
ok('Ungültig: Kennung kein UUID v4', !gut({ t: 'abc', f: 'rolle', a: 'andere' }) && !gut({ t: T.toUpperCase(), f: 'rolle', a: 'andere' }));
ok('Ungültig: Liste / null / Text', !gut([T, 'rolle', 'andere']) && !gut(null) && !gut('rolle'));

// ---------------------------------------------------------------- Zusammenfassen
const z = zusammenfassen([
  { frage: 'rolle', wert: 'studierende', n: 3 }, { frage: 'rolle', wert: 'dozierende', n: 1 },
  { frage: 'vortrag', wert: '5', n: 2 }, { frage: 'vortrag', wert: '4', n: 1 },
  { frage: 'anmerkung', wert: 'geheim', n: 1 }, { frage: 'rolle', wert: 'erfunden', n: 9 }, { frage: 'x', wert: 'y', n: 1 },
  { frage: 'rolle', wert: 'toString', n: 1 }
]);
ok('Teilnehmende = Antworten auf die Rolle', z.teilnehmende === 4);
ok('Alle öffentlichen Fragen mit allen Optionen', OEFFENTLICH.every(f => Object.keys(z.fragen[f.id]).length === f.optionen.length));
ok('Freitext und Bewertung nie in der Zusammenfassung', !('anmerkung' in z.fragen) && !('vortrag' in z.fragen) && !JSON.stringify(z).includes('geheim'));
ok('Unbekannte Werte übergangen', z.fragen.rolle.andere === 0 && !('erfunden' in z.fragen.rolle));
ok('Anteile', JSON.stringify(anteile(z.fragen.rolle)) === JSON.stringify({ summe: 4, prozent: { studierende: 75, dozierende: 25, andere: 0 } }));
ok('Anteile ohne Antworten', anteile(leereZaehlung('rolle')).summe === 0 && anteile(leereZaehlung('rolle')).prozent.andere === 0);
ok('Mittelwert', mittelwert({ 1: 0, 2: 0, 3: 0, 4: 1, 5: 2 }) === 4.7);
ok('Mittelwert ohne Antworten', mittelwert(leereZaehlung('vortrag')) === null);
ok('Anrede', anrede({ rolle: 'studierende' }) === 'du' && anrede({ rolle: 'dozierende' }) === 'sie' && anrede({}) === 'sie' && anrede(null) === 'sie');

// ---------------------------------------------------------------- Worker mit SQLite statt D1
function neueDb() {
  const sqlite = new DatabaseSync(':memory:');
  for (const f of fs.readdirSync(path.join(ROOT, 'migrations')).sort()) sqlite.exec(fs.readFileSync(path.join(ROOT, 'migrations', f), 'utf8'));
  // Kleiner Nachbau der D1-Schnittstelle (prepare, bind, first, all, run)
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => sqlite.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
    run: async () => { sqlite.prepare(sql).run(...args); return { success: true }; }
  });
  return { prepare: (sql) => stmt(sql), sqlite };
}
const db = neueDb();
const env = { DB: db, ASSETS: { fetch: async () => new Response('asset') } };
const URL0 = 'https://josija-nydegger.ch/api/umfrage';
const VOR = Date.UTC(2026, 11, 16, 14, 5, 42);
const post = (body, { origin = 'https://josija-nydegger.ch', type = 'application/json', jetzt = VOR, roh } = {}) =>
  umfrage(new Request(URL0, { method: 'POST', headers: { Origin: origin, 'Content-Type': type }, body: roh ?? JSON.stringify(body) }), env, null, jetzt);

let r = await post({ t: T, f: 'rolle', a: 'studierende' });
let j = await r.json();
ok('POST: 200 und Zählung der Frage', r.status === 200 && j.ok && j.zaehlung.studierende === 1 && j.zaehlung.andere === 0, JSON.stringify(j));
r = await post({ t: T, f: 'rolle', a: 'andere' });
j = await r.json();
ok('POST: zweite Antwort derselben Teilnahme ändert nichts', j.zaehlung.studierende === 1 && j.zaehlung.andere === 0);
r = await post({ t: T2, f: 'rolle', a: 'andere' });
ok('POST: andere Teilnahme zählt', (await r.json()).zaehlung.andere === 1);
r = await post({ t: T, f: 'vortrag', a: '5' });
j = await r.json();
ok('POST Bewertung: gespeichert, aber nur ok, keine Zählung', r.status === 200 && j.ok && !('zaehlung' in j));
r = await post({ t: T, f: 'anmerkung', a: 'Nur für den Autor' });
j = await r.json();
ok('POST Freitext: nur ok, keine Zählung', r.status === 200 && j.ok && !('zaehlung' in j));
const zeilen = db.sqlite.prepare('SELECT * FROM antworten').all();
ok('Gespeichert: genau 4 Zeilen', zeilen.length === 4);
ok('Gespeichert: nur teilnahme, frage, wert, zeit', zeilen.every(z => Object.keys(z).sort().join(',') === 'frage,teilnahme,wert,zeit'));
ok('Gespeichert: Zeit nur auf die Minute', zeilen.every(z => z.zeit === '2026-12-16T14:05Z'), zeilen[0].zeit);

ok('POST: fremder Ursprung 403', (await post({ t: T, f: 'rolle', a: 'andere' }, { origin: 'https://boese.example' })).status === 403);
ok('POST: ohne Ursprung 403', (await umfrage(new Request(URL0, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }), env, null, VOR)).status === 403);
ok('POST: kein JSON-Typ 415', (await post({ t: T, f: 'rolle', a: 'andere' }, { type: 'text/plain' })).status === 415);
ok('POST: ungültiges JSON 400', (await post(null, { roh: '{kaputt' })).status === 400);
ok('POST: ungültige Antwort 400', (await post({ t: T, f: 'rolle', a: 'praxis' })).status === 400);
ok('POST: zu gross 413', (await post(null, { roh: JSON.stringify({ t: T, f: 'anmerkung', a: 'x'.repeat(MAX_BYTES) }) })).status === 413);
ok('POST: nach dem Ende 410', (await post({ t: T2, f: 'vortrag', a: '3' }, { jetzt: ENDE })).status === 410);
ok('PUT: 405', (await umfrage(new Request(URL0, { method: 'PUT', body: 'x' }), env, null, VOR)).status === 405);

r = await umfrage(new Request(URL0), env, null, VOR);
j = await r.json();
ok('GET: Zählungen ohne Freitext und Bewertung', r.status === 200 && j.teilnehmende === 2 && j.fragen.rolle.andere === 1 && !JSON.stringify(j).includes('Nur für den Autor') && !('anmerkung' in j.fragen) && !('vortrag' in j.fragen), JSON.stringify(j));
ok('GET: keine Kennungen', !JSON.stringify(j).includes(T) && !JSON.stringify(j).includes(T2));
ok('GET: JSON, kurz zwischengespeichert', /application\/json/.test(r.headers.get('Content-Type')) && r.headers.get('Cache-Control') === 'public, max-age=2');

// Obergrenze
const voll = neueDb();
voll.sqlite.exec(`INSERT INTO antworten (rowid, teilnahme, frage, wert, zeit) VALUES (10000, 'x', 'rolle', 'andere', 'z')`);
r = await umfrage(new Request(URL0, { method: 'POST', headers: { Origin: 'https://josija-nydegger.ch', 'Content-Type': 'application/json' }, body: JSON.stringify({ t: T, f: 'rolle', a: 'andere' }) }), { DB: voll }, null, VOR);
ok('POST: Umfrage voll 503', r.status === 503);

// Weiterleitung im Worker
r = await worker.fetch(new Request('https://josija-nydegger.ch/api/anderes'), env, null);
ok('Unbekannte /api/-Adresse 404', r.status === 404);
r = await worker.fetch(new Request('https://josija-nydegger.ch/cv'), env, null);
ok('Andere Adressen gehen an die statischen Dateien', (await r.text()) === 'asset');

console.log(fehler ? fehler + ' FEHLER' : `Alle Tests bestanden (${gesamt})`);
process.exitCode = fehler ? 1 : 0;
