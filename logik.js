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
  if (nr < 0 || bez < 0) throw new Error("Das ist keine Projektliste. Bitte die Datei „Projektliste.csv“ wählen.");
  const wert = (z, i) => (i < 0 ? "" : (z[i] || "").trim());
  const liste = rest.map((z) => ({ nr: wert(z, nr), bezeichnung: wert(z, bez), kunde: wert(z, kunde) })).filter((p) => p.nr);
  if (!liste.length) throw new Error("In der Datei steht kein Projekt.");
  return liste;
}

/** Bytes der Datei -> Text. UTF-8, ersatzweise Windows-1252 (falls die Liste in Excel neu gespeichert wurde). */
export function dekodieren(bytes) {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { return new TextDecoder("windows-1252").decode(bytes); }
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

export const stundenText = (min) => (Math.round((min / 60) * 100) / 100).toFixed(2).replace(".", ",");
export const datumDe = (iso) => iso.split("-").reverse().join(".");
export function heute(d = new Date()) {   // Ortszeit, nicht toISOString() (das wäre UTC)
  const z = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

export const SPALTEN = ["Kennung", "Mitarbeiter", "Datum", "Projektnummer", "Von", "Bis", "Pause", "Stunden", "Tätigkeit",
  "Bemerkung"];

/** Datei für „Stundenzettel importieren“ im Büroprogramm. */
export function zeitenCsv(eintraege, mitarbeiter) {
  const feld = (w) => {
    const t = String(w ?? "").replace(/\s+/g, " ").trim();
    return /[;"]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
  };
  const sortiert = [...eintraege].sort((a, b) => (a.datum + a.von).localeCompare(b.datum + b.von));
  const zeilen = sortiert.map((e) => [e.id, mitarbeiter, datumDe(e.datum), e.nr, e.von, e.bis, e.pause || 0,
    stundenText(arbeitsminuten(e.von, e.bis, e.pause)), e.taetigkeit, e.bemerkung].map(feld).join(";"));
  return "\uFEFF" + [SPALTEN.join(";"), ...zeilen].join("\r\n") + "\r\n";
}

/** Eindeutiger Dateiname je Mitarbeiter und Sendung: Zwei Handys schreiben nie dieselbe Datei. */
export function dateiname(mitarbeiter, zeit = new Date()) {
  const z = (n) => String(n).padStart(2, "0");
  const wer = mitarbeiter.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "unbekannt";
  return `Zeiten_${wer}_${heute(zeit)}_${z(zeit.getHours())}${z(zeit.getMinutes())}${z(zeit.getSeconds())}.csv`;
}

/** Suche über Nummer, Bezeichnung und Kunde; zuletzt benutzte Projekte zuerst. */
export function projekteSuchen(projekte, suche, zuletzt = []) {
  const worte = suche.toLowerCase().split(/\s+/).filter(Boolean);
  const rang = (p) => { const i = zuletzt.indexOf(p.nr); return i < 0 ? 999 : i; };
  return projekte.filter((p) => { const t = `${p.nr} ${p.bezeichnung} ${p.kunde}`.toLowerCase(); return worte.every((w) => t.includes(w)); })
    .map((p, i) => [p, i]).sort(([a, i], [b, j]) => rang(a) - rang(b) || i - j).map(([p]) => p);
}
