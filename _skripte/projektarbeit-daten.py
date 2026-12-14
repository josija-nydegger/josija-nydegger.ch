"""Daten der Seite /projektarbeit aus dem Projektordner der Projektarbeit exportieren.

Liest die Ergebnisse (results/pc/*.parquet, results/**/*.csv) und die Umrisse der
Bundesstaaten (Census Bureau 2024, data/raw/us_states/cb_2024_us_state_20m.zip) und schreibt
nur zusammengefasste Werte nach src/data/projektarbeit/:

  daten.json   Kennwerte, Histogramme pro Variante, Verteilungen, Faktoren, Bundesstaaten
  karte.json   SVG-Pfade der Bundesstaaten (projiziert, vereinfacht), nur beim Build gebraucht

Keine einzelne Brücke wird exportiert. Ausführen mit der Python-Umgebung des Projekts:

  "<Projektordner>/.venv/bin/python" -I _skripte/projektarbeit-daten.py "<Projektordner>"
"""

import json
import math
import sys
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
from shapely.affinity import affine_transform
from shapely.geometry import MultiPolygon, Polygon

PROJEKT = Path(sys.argv[1])
RESULTS = PROJEKT / "results"
ZIEL = Path(__file__).resolve().parent.parent / "src" / "data" / "projektarbeit"
HOCH = 1e-3  # Grenze "hohe Einsturzwahrscheinlichkeit"

# Varianten in der Reihenfolge und mit den Bezeichnungen von Tabelle 22 im Bericht.
VARIANTEN = [
    ("basisfall", "Basisfall", "", ""),
    ("zustand_nur_ueberbau", "Zustand nur Überbau", "Zustand nur aus der Überbaunote statt aus der tiefsten Note aller Bauteile", "NBI"),
    ("stahl_367", "Stahl 3.67", "K9 für Stahl 3.67 gemäss ASTRA-Bericht statt 5.67 gemäss Referenzprogramm", "beide"),
    ("k8_taricska", "K8 nach Taricska", "alle 14 Brückentypen aus Tab. 3.27 des ASTRA-Berichts statt der Gruppen des Referenzprogramms", "NBI"),
    ("teebeam_ohne_k3", "Tee Beam ohne K3", "Tee Beams erhalten kein K3", "NBI"),
    ("k6_kuba_reihenfolge", "K6 Reihenfolge Referenzprogramm", "bei mehreren «Überquert»-Einträgen der erste Eintrag statt des Gewässers", "ASTRA"),
    ("k1_nur_baujahr", "K1 nur Baujahr", "K1 nur aus dem Baujahr, ohne Normjahr", "ASTRA"),
    ("k1_grenzen_minus5", "K1-Grenzen −5 Jahre", "alle Klassengrenzen von K1 fünf Jahre früher", "NBI"),
    ("k1_grenzen_plus5", "K1-Grenzen +5 Jahre", "alle Klassengrenzen von K1 fünf Jahre später", "NBI"),
    ("einfeld_bis_22m", "Einfeldträger bis 22 m", "Balken ohne Angabe zur Durchlaufwirkung ab 22 m Spannweite als Durchlaufträger", "NBI"),
    ("unbekannt_als_balken", "Unbekannt als Balken", "unbekannte Brückentypen mit K8 = 1 statt 0.4", "NBI"),
    ("unbekannt_als_plattenbalken", "Unbekannt als Plattenbalken", "unbekannte Brückentypen mit K8 = 0.5 statt 0.4", "NBI"),
    ("unbekannt_als_platte", "Unbekannt als Platte", "unbekannte Brückentypen mit K8 = 0.5 statt 0.4", "NBI"),
    ("mit_durchlaessen", "mit Durchlässen", "die 147 782 Durchlässe eingeschlossen, Brückentyp unbekannt", "NBI"),
    ("ohne_strafwerte", "ohne Strafwerte", "fehlende Überführung, fehlender Baustoff und fehlende Zustandsklasse erhalten die häufigste bekannte Klasse statt des ungünstigsten Werts", "beide"),
    ("kombiniert_unguenstig", "Kombination ungünstig", "Zustand nur Überbau, K1-Grenzen −5 Jahre, K8 nach Taricska, K1 nur Baujahr, Stahl 3.67 gleichzeitig", "beide"),
    ("kombiniert_unguenstig_ohne_taricska", "Kombination ohne Taricska", "wie Kombination ungünstig, ohne K8 nach Taricska", "beide"),
]


def r(x, n=4):
    """Zahl mit n signifikanten Stellen (für kleine JSON-Dateien)."""
    if x is None or (isinstance(x, float) and math.isnan(x)):
        return None
    x = float(x)
    if x == 0:
        return 0
    return float(f"{x:.{n}g}")


def lade(name):
    return pd.read_parquet(RESULTS / "pc" / f"{name}.parquet",
                           columns=["pc", "k1", "k3", "k9_gruppe"]
                           + (["STATE_CODE_001", "alter"] if name.startswith("nbi") else []))


# ---------------------------------------------------------------- Histogramme
basis = {"usa": lade("nbi_basisfall"), "ch": lade("astra_basisfall")}
alle = {}
for vid, *_ in VARIANTEN:
    alle[vid] = basis if vid == "basisfall" else {"usa": lade(f"nbi_{vid}"), "ch": lade(f"astra_{vid}")}
log_min = min(np.log10(d["pc"]).min() for v in alle.values() for d in v.values())
log_max = max(np.log10(d["pc"]).max() for v in alle.values() for d in v.values())
BREITE = 0.25
VON = math.floor(log_min / BREITE) * BREITE
BIS = math.ceil(log_max / BREITE) * BREITE
KANTEN = np.arange(VON, BIS + BREITE / 2, BREITE)


def gruppen(d):
    """0: Durchlaufträger, 1: übrige ab 1973 (K1 ≤ 4), 2: übrige vor 1973 (K1 ≥ 6)."""
    durchlauf = d["k3"].fillna(1) < 1
    return np.where(durchlauf, 0, np.where(d["k1"] <= 4, 1, 2))


def histogramm(d):
    g = gruppen(d)
    lg = np.log10(d["pc"].to_numpy())
    return [[r(x, 4) for x in np.histogram(lg[g == k], KANTEN)[0] / len(d)] for k in range(3)]


kennwerte = pd.read_csv(RESULTS / "sensitivitaet" / "kennwerte.csv").set_index(["variante", "datensatz"])
varianten = []
for vid, label, annahme, betrifft in VARIANTEN:
    k_usa, k_ch = kennwerte.loc[(vid, "NBI")], kennwerte.loc[(vid, "ASTRA")]
    varianten.append({
        "id": vid, "label": label, "annahme": annahme, "betrifft": betrifft,
        "usa": {"n": int(k_usa["bruecken"]), "median": r(k_usa["median_pc"]), "anteil": r(k_usa["anteil_ab_1e-3"]),
                "hist": histogramm(alle[vid]["usa"])},
        "ch": {"n": int(k_ch["bruecken"]), "median": r(k_ch["median_pc"]), "anteil": r(k_ch["anteil_ab_1e-3"]),
               "hist": histogramm(alle[vid]["ch"])},
        "medianRatio": r(k_usa["median_nbi_zu_astra"], 3),
        "medianVb": [r(k_usa["median_nbi_zu_astra_vb_von"], 3), r(k_usa["median_nbi_zu_astra_vb_bis"], 3)],
        "anteilRatio": r(k_usa["anteil_nbi_zu_astra"], 3),
        "anteilVb": [r(k_usa["anteil_nbi_zu_astra_vb_von"], 3), r(k_usa["anteil_nbi_zu_astra_vb_bis"], 3)],
    })

# ---------------------------------------------------------------- Perzentile für den Rechner
def perzentile(d):
    """Sortierte P_c-Werte (log10, 2 Nachkommastellen) und Anteil der Brücken mit kleinerem P_c."""
    lg = np.round(np.log10(d["pc"].to_numpy()), 2)
    werte, anzahl = np.unique(lg, return_counts=True)
    unter = np.concatenate([[0], np.cumsum(anzahl)[:-1]]) / len(lg)
    return [[float(w), r(u, 3)] for w, u in zip(werte, unter)]


# ---------------------------------------------------------------- Kennwerte Basisfall
kp = pd.read_csv(RESULTS / "faktorvergleich" / "kennwerte_pc.csv").set_index("kennwert")
basisfall = {k: {"usa": r(kp.loc[k, "NBI"]), "ch": r(kp.loc[k, "ASTRA"]), "ratio": r(kp.loc[k, "nbi_zu_astra"], 3)}
             for k in ["median", "mittel", "anteil_ab_1e-3"]}
basisfall["n"] = {"usa": int(kp.loc["bruecken", "NBI"]), "ch": int(kp.loc["bruecken", "ASTRA"])}

# ---------------------------------------------------------------- Bestand (Datensichtung)
def verteilung(datei, spalte, weglassen=()):
    t = pd.read_csv(RESULTS / "datensichtung" / datei)
    return [{"label": str(z[spalte]), "usa": r(z["anteil_prozent_NBI"], 4), "ch": r(z["anteil_prozent_ASTRA"], 4),
             "nUsa": int(z["anzahl_NBI"]), "nCh": int(z["anzahl_ASTRA"])}
            for _, z in t.iterrows() if str(z[spalte]) not in weglassen]


bestand = {
    "baujahr": verteilung("verteilung_baujahr.csv", "baujahr_klasse"),
    "baustoff": verteilung("verteilung_baustoff.csv", "baustoff"),
    "brueckentyp": verteilung("verteilung_brueckentyp.csv", "brueckentyp"),
    "tragsystem": verteilung("verteilung_tragsystem.csv", "tragsystem"),
    "zustand": verteilung("verteilung_zustand.csv", "zustandsklasse"),
    "ueberfuehrung": verteilung("verteilung_ueberfuehrung.csv", "ueberfuehrung"),
    "spannweite": verteilung("verteilung_spannweite_klassen.csv", "spannweite_klasse"),
}

# ---------------------------------------------------------------- Faktoren
fk = pd.read_csv(RESULTS / "faktorvergleich" / "faktoren.csv").set_index("faktor")
an = pd.read_csv(RESULTS / "faktorvergleich" / "anteile.csv")
faktoren = []
for fid in ["pf_k4", "k1", "k3", "k6", "k7", "k8", "k9"]:
    quelle = "zustandsklasse" if fid == "pf_k4" else fid
    werte = [{"wert": (None if pd.isna(z["wert"]) else r(z["wert"])), "usa": r(z["NBI"]), "ch": r(z["ASTRA"])}
             for _, z in an[an["faktor"] == quelle].iterrows()]
    faktoren.append({"id": fid, "ratio": r(fk.loc[fid, "geo_mittel_nbi_zu_astra"], 3), "anteile": werte})
faktor_total = r(fk.loc["pc", "geo_mittel_nbi_zu_astra"], 3)

# ---------------------------------------------------------------- Gleicher Baustoff, Plausibilisierung
gb = pd.read_csv(RESULTS / "auswertung_gruppen" / "gruppen_baustoff.csv")
gleicher_baustoff = [{"gruppe": z["gruppe"], "nUsa": (None if pd.isna(z["bruecken_NBI"]) else int(z["bruecken_NBI"])),
                      "nCh": int(z["bruecken_ASTRA"]), "usa": r(z["median_NBI"]), "ch": r(z["median_ASTRA"]),
                      "ratio": r(z["median_nbi_zu_astra"], 3)} for _, z in gb.iterrows()]
pl = pd.read_csv(RESULTS / "plausibilisierung" / "vergleich.csv")
plausi = [{"gruppe": z["gruppe"], "beobachtet": r(z["beobachtet_pro_jahr"]), "mittel": r(z["berechnet_mittel"]),
           "median": r(z["berechnet_median"]), "faktorMittel": r(z["faktor_mittel"], 3),
           "faktorMedian": r(z["faktor_median"], 3), "einstuerze": r(z["einstuerze"], 4), "jahre": int(z["jahre"])}
          for _, z in pl.iterrows()]
plausi_gesamt = pl.iloc[3]
einstuerze = {"beobachtet": r(plausi_gesamt["einstuerze_pro_jahr_beobachtet"], 3),
              "berechnet": r(plausi_gesamt["einstuerze_pro_jahr_berechnet"], 3)}

# ---------------------------------------------------------------- Beispielbrücken
bsp = pd.read_csv(RESULTS / "praesentation" / "beispiel_bruecken.csv")
beispiele = [{k: (None if pd.isna(v) else (v if isinstance(v, str) else float(v))) for k, v in z.items()}
             for _, z in bsp.iterrows()]

# ---------------------------------------------------------------- Bundesstaaten
st = pd.read_csv(RESULTS / "auswertung_bundesstaaten" / "bundesstaaten.csv", dtype={"state_code": str})
sk = json.loads((RESULTS / "auswertung_bundesstaaten" / "kennwerte.json").read_text())
shapes = gpd.read_file(PROJEKT / "data" / "raw" / "us_states" / "cb_2024_us_state_20m.zip")
namen = dict(zip(shapes["STATEFP"], shapes["NAME"]))
kuerzel = dict(zip(shapes["STATEFP"], shapes["STUSPS"]))
namen.update({"66": "Guam", "78": "Virgin Islands"})
kuerzel.update({"66": "GU", "78": "VI"})
staaten = [{"fips": z["state_code"], "name": namen[z["state_code"]], "abk": kuerzel[z["state_code"]],
            "n": int(z["bruecken"]), "median": r(z["median"]), "ratio": r(z["median_zu_astra"], 3),
            "anteil": r(z["anteil_ab_1e_3"], 3), "alter": r(z["median_alter"], 3), "vor1973": r(z["anteil_vor_1973"], 3),
            "durchlauf": r(z["anteil_durchlauftraeger"], 3), "stahl": r(z["anteil_stahl"], 3)}
           for _, z in st.iterrows()]

baujahre = pd.read_parquet(RESULTS / "pc" / "nbi_basisfall.parquet", columns=["baujahr"])["baujahr"].dropna()

daten = {
    "rechenjahr": int(sk["rechenjahr"]),
    # Bereich des Baujahrs im Rechner: älteste bis jüngste Brücke im NBI
    "baujahre": {"von": int(baujahre.min()), "bis": int(baujahre.max())},
    "basisfall": basisfall,
    "bins": {"von": VON, "breite": BREITE, "anzahl": len(KANTEN) - 1},
    "varianten": varianten,
    "perzentile": {"usa": perzentile(basis["usa"]), "ch": perzentile(basis["ch"])},
    "bestand": bestand,
    "faktoren": faktoren, "faktorTotal": faktor_total,
    "gleicherBaustoff": gleicher_baustoff,
    "plausi": plausi, "einstuerze": einstuerze,
    "beispiele": beispiele,
    "staaten": staaten,
    "staatenKennwerte": {"medianAstra": r(sk["median_astra"]), "unterAstra": sk["anzahl_unter_astra"],
                         "anteilBrueckenUnterAstra": r(sk["anteil_bruecken_unter_astra"], 3),
                         "korrelation": sk["rangkorrelation_mit_median"]},
}

# ---------------------------------------------------------------- Karte (SVG-Pfade)
B, H = 960, 620  # Zeichenfläche
INSETS = {"02": ("EPSG:3338", (10, 430, 230, 170)), "15": ("ESRI:102007", (250, 500, 150, 100)),
          "72": ("EPSG:32161", (420, 540, 70, 40))}


def einpassen(geom, box):
    """Geometrie in das Rechteck (x, y, b, h) einpassen, y nach unten (SVG)."""
    x0, y0, x1, y1 = geom.bounds
    bx, by, bb, bh = box
    s = min(bb / (x1 - x0), bh / (y1 - y0))
    return affine_transform(geom, [s, 0, 0, -s, bx - s * x0 + (bb - s * (x1 - x0)) / 2, by + s * y1 + (bh - s * (y1 - y0)) / 2]), s


def pfad(geom):
    polys = geom.geoms if isinstance(geom, MultiPolygon) else [geom]
    teile = []
    for p in polys:
        if p.area < 2:  # winzige Inseln weglassen
            continue
        for ring in [p.exterior, *p.interiors]:
            pts = [(round(x, 1), round(y, 1)) for x, y in ring.coords[:-1]]
            teile.append("M" + "L".join(f"{x:g},{y:g}" for x, y in pts) + "Z")
    return "".join(teile)


haupt = shapes[~shapes["STATEFP"].isin(INSETS)].to_crs("EPSG:5070")
x0, y0, x1, y1 = haupt.total_bounds
bx, by, bb, bh = (0, 0, B, 530)
sh = min(bb / (x1 - x0), bh / (y1 - y0))
matrix = [sh, 0, 0, -sh, bx - sh * x0 + (bb - sh * (x1 - x0)) / 2, by + sh * y1]
karte = []
for _, z in haupt.iterrows():
    g = affine_transform(z.geometry.simplify(2500), matrix)
    pt = g.representative_point()
    karte.append({"fips": z["STATEFP"], "d": pfad(g), "lx": round(pt.x, 1), "ly": round(pt.y, 1), "flaeche": round(g.area)})
for fips, (crs, box) in INSETS.items():
    teil = shapes[shapes["STATEFP"] == fips].to_crs(crs).explode(index_parts=False)
    if fips == "02":
        teil = teil[teil.geometry.centroid.x > -1.4e6]  # Aleuten westlich der Datumsgrenze weglassen
    geom = teil.union_all().simplify(2500 if fips != "72" else 500)
    g, _ = einpassen(geom, box)
    pt = g.representative_point()
    karte.append({"fips": fips, "d": pfad(g), "lx": round(pt.x, 1), "ly": round(pt.y, 1), "flaeche": round(g.area),
                  "inset": [*box]})
dc = next(k for k in karte if k["fips"] == "11")
karte_json = {"breite": B, "hoehe": H, "staaten": karte, "dc": [dc["lx"], dc["ly"]],
              "gebiete": [{"fips": "66", "x": 520, "y": 560}, {"fips": "78", "x": 560, "y": 560}]}

ZIEL.mkdir(parents=True, exist_ok=True)
(ZIEL / "daten.json").write_text(json.dumps(daten, ensure_ascii=False, separators=(",", ":")) + "\n")
(ZIEL / "karte.json").write_text(json.dumps(karte_json, ensure_ascii=False, separators=(",", ":")) + "\n")
print("geschrieben:", *(f"{p.name} {p.stat().st_size / 1024:.0f} KB" for p in ZIEL.glob("*.json")))
print("Histogramm von", VON, "bis", BIS, "Breite", BREITE)
