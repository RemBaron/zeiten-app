// Reine Funktionen ohne Oberfläche und Speicher (Tests: node --test tests/)

/** CSV mit Semikolon (oder Komma/Tab) und Anführungszeichen lesen -> Zeilen aus Feldern. */
export function csvLesen(text) {
  text = text.replace(/^\uFEFF/, "");
  const kopf = text.split(/\r?\n/, 1)[0];
  const trenner = [";", "\t", ","].find((z) => kopf.includes(z)) || ";";
  const zeilen = [];
  let feld = "", zeile = [], inText = false;
  for (let i = 0; i < text.length; i++) {
    const z = text[i];
    if (inText) {
      if (z !== '"') feld += z;
      else if (text[i + 1] === '"') { feld += '"'; i++; }
      else inText = false;
    } else if (z === '"' && feld === "") inText = true;
    else if (z === trenner) { zeile.push(feld); feld = ""; }
    else if (z === "\n" || z === "\r") {
      if (z === "\r" && text[i + 1] === "\n") i++;
      zeile.push(feld); zeilen.push(zeile); feld = ""; zeile = [];
    } else feld += z;
  }
  if (feld !== "" || zeile.length) { zeile.push(feld); zeilen.push(zeile); }
  return zeilen.filter((z) => z.some((f) => f.trim() !== ""));
}

/** Projektliste.csv aus dem Büroprogramm -> [{nr, bezeichnung, kunde}]. Wirft bei einer falschen Datei. */
export function projekteLesen(text) {
  const [kopf, ...rest] = csvLesen(text);
  const spalte = (name) => (kopf || []).findIndex((s) => s.trim().toLowerCase() === name);
  const nr = spalte("projektnummer"), bez = spalte("bezeichnung"), kunde = spalte("kunde");
  if (nr < 0 || bez < 0) throw new Error("Das ist keine Projektliste. Bitte im Büro melden.");
  const wert = (z, i) => (i < 0 ? "" : (z[i] || "").trim());
  const liste = rest.map((z) => ({ nr: wert(z, nr), bezeichnung: wert(z, bez), kunde: wert(z, kunde) })).filter((p) => p.nr);
  if (!liste.length) throw new Error("In der Projektliste steht kein Projekt.");
  return liste;
}

const minuten = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Arbeitszeit in Minuten; Ende vor Beginn = über Mitternacht (Regel wie im Programm). */
export function arbeitsminuten(von, bis, pause = 0) {
  if (!/^\d\d:\d\d$/.test(von || "") || !/^\d\d:\d\d$/.test(bis || "")) throw new Error("Bitte Beginn und Ende eintragen.");
  if (von === bis) throw new Error("Beginn und Ende sind gleich.");
  let dauer = minuten(bis) - minuten(von);
  if (dauer < 0) dauer += 24 * 60;
  dauer -= Number(pause) || 0;
  if (dauer <= 0) throw new Error("Die Pause ist länger als die Arbeitszeit.");
  return dauer;
}

/** Gibt es am selben Tag schon einen Eintrag, der sich mit diesem überschneidet? */
export function ueberschneidung(eintraege, neu) {
  const spanne = (e) => { const v = minuten(e.von); let b = minuten(e.bis); if (b <= v) b += 1440; return [v, b]; };
  const [v, b] = spanne(neu);
  return eintraege.find((e) => {
    if (e.id === neu.id || e.datum !== neu.datum) return false;
    const [ev, eb] = spanne(e);
    return v < eb && ev < b;
  });
}

/** Eingabe wie „7“, „715“, „7:15“ oder „7.15“ -> "07:15"; "" bei leerer Eingabe. Wirft bei unmöglichen Zeiten. */
export function uhrzeit(text) {
  const t = String(text).trim();
  if (!t) return "";
  const m = /^(\d{1,2})(?:[:.,](\d{1,2}))?$/.exec(t) || /^(\d{1,2})(\d\d)$/.exec(t);
  const h = m ? Number(m[1]) : 99, min = m ? Number(m[2] || 0) : 0;
  if (h > 24 || min > 59 || (h === 24 && min)) throw new Error("Das ist keine Uhrzeit. Beispiel: 7:15");
  return `${String(h % 24).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}
/** Auf die nächste Viertelstunde runden (Regel wie im Programm). Ein Beginn bleibt am selben Tag, ein Ende kann 00:00 werden. */
export function viertel(hhmm, ende = false) {
  if (!hhmm) return "";
  let m = Math.floor((minuten(hhmm) + 7) / 15) * 15;
  if (m >= 1440) m = ende ? 0 : 1425;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Monate "JJJJ-MM", die ein Eintrag berührt. */
export function monateVon(e) {
  const erg = [], ende = (e.bisDatum || e.datum).slice(0, 7);
  for (let m = e.datum.slice(0, 7); m <= ende && erg.length < 24; m = monatPlus(m, 1)) erg.push(m);
  return erg;
}
export function monatPlus(monat, n) {
  const d = new Date(Date.UTC(Number(monat.slice(0, 4)), Number(monat.slice(5)) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
export const monatText = (monat) => new Date(`${monat}-15T12:00`).toLocaleDateString("de-DE", { month: "long", year: "numeric" });
/** Erster Monat des Eintrags, der abgeschlossen ist oder für den schon ein Monatsplan vorliegt (dann gilt der Stand im Büro). */
export const gesperrt = (monate, e) => monateVon(e).find((m) => monate[m]?.abgeschlossen || monate[m]?.plan) || "";
/** Ist die Unterschrift mehr als ein Punkt oder ein kurzer Strich? (Regel wie im Google-Skript, etwas strenger) */
export function genug(striche) {
  let weg = 0;
  for (const s of striche) for (let i = 1; i < s.length; i++) weg += Math.abs(s[i][0] - s[i - 1][0]) + Math.abs(s[i][1] - s[i - 1][1]);
  return weg >= 200;
}

export const stundenText = (min) => (Math.round((min / 60) * 100) / 100).toFixed(2).replace(".", ",");
export const datumDe = (iso) => iso.split("-").reverse().join(".");
export function heute(d = new Date()) {   // Ortszeit, nicht toISOString() (das wäre UTC)
  const z = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

export const ARTEN = ["Arbeit", "Urlaub", "Krank", "Kind krank", "Fortbildung", "Freigestellt"];

/** Persönlicher Link (…#s=<Kennung der Annahmestelle>&c=<Code>) -> {server, code} oder null. */
export function linkLesen(text) {
  const teile = new URLSearchParams(String(text).trim().split("#")[1] || "");
  const server = teile.get("s") || "", code = teile.get("c") || "";
  return /^[\w-]{20,200}$/.test(server) && /^[0-9a-f]{64}$/.test(code) ? { server, code } : null;
}
/** Immer Google Apps Script; der Link kann keine andere Adresse vorgeben. */
export const adresse = (server) => `https://script.google.com/macros/s/${server}/exec`;

/** Neuer Änderungszeitpunkt, immer später als der vorige (auch wenn die Uhr am Handy zurückgestellt wurde). */
export function neuerStand(alt = "", jetzt = new Date()) {
  const s = jetzt.toISOString();
  return s > alt ? s : new Date(Date.parse(alt) + 1).toISOString();
}

/** Eintrag, wie ihn die Annahmestelle erwartet. */
export const zumSenden = (e) => ({ id: e.id, stand: e.stand, art: e.geloescht ? "Gelöscht" : e.art, datum: e.datum,
  bisDatum: e.bisDatum || "", nr: e.geloescht ? "" : e.nr || "", von: e.von || "", bis: e.bis || "", pause: e.pause || 0, halb: !!e.halb,
  taetigkeit: e.taetigkeit || "", bemerkung: e.bemerkung || "" });

/** Anderer Eintrag am selben Tag, der nicht dazu passt: Arbeitszeiten überschneiden sich, oder eine Abwesenheit ist im Spiel. */
export function konflikt(eintraege, neu) {
  const da = eintraege.filter((e) => e.id !== neu.id && !e.geloescht);
  if (neu.art === "Arbeit") {
    return ueberschneidung(da.filter((e) => e.art === "Arbeit"), neu)
      || da.find((e) => e.art !== "Arbeit" && !e.halb && e.datum <= neu.datum && neu.datum <= (e.bisDatum || e.datum));
  }
  const ende = neu.bisDatum || neu.datum;
  return da.find((e) => (e.art !== "Arbeit" || !neu.halb) && e.datum <= ende && neu.datum <= (e.bisDatum || e.datum));
}

/** Suche über Nummer, Bezeichnung und Kunde; zuletzt benutzte Projekte zuerst. */
export function projekteSuchen(projekte, suche, zuletzt = []) {
  const worte = suche.toLowerCase().split(/\s+/).filter(Boolean);
  const rang = (p) => { const i = zuletzt.indexOf(p.nr); return i < 0 ? 999 : i; };
  return projekte.filter((p) => { const t = `${p.nr} ${p.bezeichnung} ${p.kunde}`.toLowerCase(); return worte.every((w) => t.includes(w)); })
    .map((p, i) => [p, i]).sort(([a, i], [b, j]) => rang(a) - rang(b) || i - j).map(([p]) => p);
}
