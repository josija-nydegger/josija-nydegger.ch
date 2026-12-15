-- Umfrage zum Vortrag vom 16.12.2026 auf /projektarbeit (D1-Datenbank projektarbeit-umfrage, siehe _docs/hosting.md).
-- Gespeichert wird nur, was zur Auswertung nötig ist: keine IP-Adresse, kein Browser, keine Cookies.
CREATE TABLE antworten (
  teilnahme TEXT NOT NULL, -- Zufallswert pro Gerät (crypto.randomUUID im Browser); verbindet nur die Antworten derselben Teilnahme
  frage TEXT NOT NULL,     -- Frage-ID aus src/lib/projektarbeit/umfrage.js
  wert TEXT NOT NULL,      -- gewählte Option bzw. Freitext (höchstens 300 Zeichen)
  zeit TEXT NOT NULL,      -- Minute der Antwort (UTC), z. B. 2026-12-16T14:05Z
  PRIMARY KEY (teilnahme, frage)
);
CREATE INDEX antworten_frage_wert ON antworten (frage, wert);
