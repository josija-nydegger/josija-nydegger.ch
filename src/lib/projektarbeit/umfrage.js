// Umfrage zum Vortrag vom 16.12.2026 auf /projektarbeit (vorübergehend, siehe CLAUDE.md).
// Reine Funktionen ohne DOM und ohne Datenbank: Fragen, Prüfung einer Antwort, Zusammenfassen der Zählungen.
// Gebraucht vom Worker (worker/index.js), von der Oberfläche (src/scripts/umfrage.ts) und vom Test (_tests/projektarbeit-umfrage.test.mjs).
// Wortlaut, Antworten und Daten vom Nutzer festgelegt (15.12.2026). Zahlen in den Antworten wie im Handout.

/** Ende der Umfrage: Freitag, 18.12.2026, 24:00 Schweizer Zeit (MEZ). Danach ausgeblendet; der Server nimmt nichts mehr an. */
export const ENDE = Date.parse('2026-12-19T00:00:00+01:00');
/** Spätestens dann wird die Datenbank gelöscht (steht so auf den Datenschutzseiten). */
export const LOESCHEN_BIS = '31.01.2027';
export const MAX_FREITEXT = 300;
/** Grösste angenommene Anfrage in Bytes (eine Antwort ist weit kleiner). */
export const MAX_BYTES = 2048;
/** Höchstens so viele gespeicherte Antworten insgesamt (Schutz gegen Fluten). */
export const MAX_ANTWORTEN = 10000;

const zahlen = (n) => Array.from({ length: n }, (_, i) => [String(i + 1), String(i + 1)]);

/**
 * Fragen in der Reihenfolge der Umfrage. Text in zwei Anreden: zuerst «Sie»; wer «Studierende» wählt, wird ab Frage 2 geduzt.
 * art: wahl (eine Antwort aus einer Liste), skala (1–5), sterne (1–5), text (freiwillig).
 * privat: nur für den Autor, nie in den öffentlichen Ergebnissen (Bewertung des Vortrags und Freitext; so in der Frage angegeben).
 */
export const FRAGEN = [
  { id: 'rolle', art: 'wahl', sie: 'Wer sind Sie?', du: 'Wer sind Sie?',
    optionen: [['studierende', 'Studierende'], ['dozierende', 'Dozierende'], ['andere', 'Andere']] },
  { id: 'ueberraschung', art: 'wahl', sie: 'Was hat Sie am meisten überrascht?', du: 'Was hat dich am meisten überrascht?',
    optionen: [
      ['stahl', 'Stahlbrücken: USA 33\u00a0%, Schweiz 1\u00a0%'],
      ['median', 'Median nur 1.47-mal höher, aber doppelt so viele hohe Werte'],
      ['absolut', 'Absolutwerte rund 30-mal zu hoch'],
      ['staaten', 'Grosse Unterschiede zwischen den Bundesstaaten'],
      ['strafwerte', 'Strafwerte bei fehlenden ASTRA-Angaben']
    ] },
  { id: 'vertrauen', art: 'skala', sie: 'Wie sehr trauen Sie der Methode für einen Vergleich zwischen Betreibern?',
    du: 'Wie sehr traust du der Methode für einen Vergleich zwischen Betreibern?', optionen: zahlen(5), links: 'gar nicht', rechts: 'voll' },
  { id: 'einsatz', art: 'wahl', sie: 'Würden Sie die Methode im Erhaltungsmanagement einsetzen?',
    du: 'Würdest du die Methode im Erhaltungsmanagement einsetzen?',
    optionen: [
      ['priorisierung', 'Ja, zur Priorisierung'],
      ['ergaenzend', 'Nur ergänzend zur Inspektion'],
      ['kalibrierung', 'Erst nach Kalibrierung an echten Einstürzen'],
      ['nein', 'Nein']
    ] },
  { id: 'verbesserung', art: 'wahl', sie: 'Was sollte zuerst verbessert werden?', du: 'Was sollte zuerst verbessert werden?',
    optionen: [
      ['normjahr', 'NBI: Normjahr erfassen'],
      ['astra', 'ASTRA: Überführung und Baustoff vollständig erfassen'],
      ['kalibrieren', 'Methode an Einstürzen kalibrieren'],
      ['k1', 'K₁ mit US-Normgenerationen']
    ] },
  { id: 'vortrag', art: 'sterne', sie: 'Wie fanden Sie den Vortrag?', du: 'Wie fandest du den Vortrag?', optionen: zahlen(5), privat: true },
  { id: 'anmerkung', art: 'text', sie: 'Eine Frage oder Anmerkung?', du: 'Eine Frage oder Anmerkung?', optionen: [], privat: true }
];

/** Fragen, deren Zählungen öffentlich sind (alle ausser den privaten: Bewertung des Vortrags und Freitext). */
export const OEFFENTLICH = FRAGEN.filter(f => !f.privat);
/** Ist die Zählung dieser Frage öffentlich? */
export const istOeffentlich = (frageId) => OEFFENTLICH.some(f => f.id === frageId);
/** Wie lange der Server die Zählungen zwischenspeichert, und wie oft die Seite sie neu lädt (Sekunden). */
export const CACHE_S = 2;
export const ABRUF_S = 3;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
// Steuerzeichen ausser Zeilenumbruch und Tabulator
const STEUERZEICHEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029]/;

/**
 * Prüft eine Antwort streng. Erwartet genau { t, f, a }:
 * t = zufällige Kennung des Geräts (UUID v4, kleingeschrieben), f = Frage-ID, a = Wert einer Option bzw. Freitext.
 * @returns {{ ok: true, teilnahme: string, frage: string, wert: string } | { ok: false, fehler: string }}
 */
export function pruefeAntwort(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, fehler: 'Kein Objekt' };
  const keys = Object.keys(body).sort().join(',');
  if (keys !== 'a,f,t') return { ok: false, fehler: 'Unerwartete Felder' };
  const { t, f, a } = body;
  if (typeof t !== 'string' || !UUID.test(t)) return { ok: false, fehler: 'Ungültige Kennung' };
  if (typeof f !== 'string') return { ok: false, fehler: 'Unbekannte Frage' };
  const frage = FRAGEN.find(q => q.id === f);
  if (!frage) return { ok: false, fehler: 'Unbekannte Frage' };
  if (typeof a !== 'string') return { ok: false, fehler: 'Ungültige Antwort' };
  if (frage.art === 'text') {
    const text = a.normalize('NFC').trim();
    if (!text) return { ok: false, fehler: 'Leerer Text' };
    if ([...text].length > MAX_FREITEXT) return { ok: false, fehler: 'Text zu lang' };
    if (STEUERZEICHEN.test(text)) return { ok: false, fehler: 'Ungültige Zeichen' };
    return { ok: true, teilnahme: t, frage: f, wert: text };
  }
  if (!frage.optionen.some(([wert]) => wert === a)) return { ok: false, fehler: 'Unbekannte Antwort' };
  return { ok: true, teilnahme: t, frage: f, wert: a };
}

/** Leere Zählung einer Frage: jede Option mit 0. */
export function leereZaehlung(frageId) {
  const frage = FRAGEN.find(q => q.id === frageId);
  return Object.fromEntries((frage ? frage.optionen : []).map(([wert]) => [wert, 0]));
}

/**
 * Fasst Zeilen der Datenbank ({ frage, wert, n }) zu Zählungen je öffentlicher Frage zusammen.
 * Unbekannte Fragen und Werte sowie private Fragen werden übergangen.
 * @returns {{ teilnehmende: number, fragen: Record<string, Record<string, number>> }}
 */
export function zusammenfassen(zeilen) {
  const fragen = Object.fromEntries(OEFFENTLICH.map(q => [q.id, leereZaehlung(q.id)]));
  for (const z of zeilen || []) {
    const zaehlung = fragen[z && z.frage];
    const n = Number(z && z.n);
    if (!zaehlung || !Object.hasOwn(zaehlung, z.wert) || !Number.isInteger(n) || n < 0) continue;
    zaehlung[z.wert] += n;
  }
  // Jede Teilnahme beginnt mit der Rolle
  const teilnehmende = Object.values(fragen.rolle).reduce((s, n) => s + n, 0);
  return { teilnehmende, fragen };
}

/** Anteile in Prozent (ganzzahlig gerundet) und Summe einer Zählung. */
export function anteile(zaehlung) {
  const summe = Object.values(zaehlung).reduce((s, n) => s + n, 0);
  const prozent = Object.fromEntries(Object.entries(zaehlung).map(([k, n]) => [k, summe ? Math.round(n / summe * 100) : 0]));
  return { summe, prozent };
}

/** Mittelwert einer Skala 1–5 (null ohne Antworten), auf eine Stelle gerundet. */
export function mittelwert(zaehlung) {
  let summe = 0, n = 0;
  for (const [k, anzahl] of Object.entries(zaehlung)) { summe += Number(k) * anzahl; n += anzahl; }
  return n ? Math.round(summe / n * 10) / 10 : null;
}

/** Anrede für eine Teilnahme: «du», wenn als Rolle «Studierende» gewählt wurde, sonst «Sie». */
export function anrede(antworten) {
  return antworten && antworten.rolle === 'studierende' ? 'du' : 'sie';
}
