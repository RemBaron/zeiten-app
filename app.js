import * as L from "./logik.js";

const VERSION = "0.1 (Test)";
const SCHLUESSEL = "zeiten-app";   // eigener Name: Auf derselben Adresse können andere Apps liegen
const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------- Speicher
const leer = { mitarbeiter: "", projekte: [], listeGeladen: "", listeStand: "", eintraege: [], sendungen: [], zuletzt: [] };
let daten = laden();
let bearbeitet = null, projekt = null;

function laden() {
  const roh = localStorage.getItem(SCHLUESSEL);
  return { ...leer, ...(roh ? JSON.parse(roh) : {}) };
}
/** Änderung erst speichern, dann übernehmen: Schlägt das Speichern fehl, bleibt der alte Stand sichtbar. */
function sichern(aenderung) {
  const neu = { ...laden(), ...aenderung };
  localStorage.setItem(SCHLUESSEL, JSON.stringify(neu));
  daten = neu;
}
// zweites offenes Fenster derselben App
addEventListener("storage", (e) => { if (e.key === SCHLUESSEL) { daten = laden(); zeichnen(); } });

// ---------------------------------------------------------------- Hilfen
let meldungZeit;
function melden(text, fehler = false) {
  const m = $("meldung");
  m.textContent = text;
  m.className = fehler ? "fehler" : "";
  m.hidden = false;
  clearTimeout(meldungZeit);
  meldungZeit = setTimeout(() => { m.hidden = true; }, fehler ? 7000 : 3500);
}
function el(art, text = "", klasse = "") {
  const e = document.createElement(art);
  e.textContent = text;
  if (klasse) e.className = klasse;
  return e;
}
const knopf = (text, tun, klasse = "") => { const k = el("button", text, klasse); k.type = "button"; k.onclick = tun; return k; };
const wochentag = (iso) => new Date(`${iso}T12:00`).toLocaleDateString("de-DE", { weekday: "short" });
const zeitpunkt = (iso) => new Date(iso).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" });

function zeige(ziel) {
  for (const s of document.querySelectorAll("main > section")) s.hidden = s.id !== `s-${ziel}`;
  for (const k of document.querySelectorAll("nav button")) k.toggleAttribute("aria-current", k.dataset.ziel === ziel);
  scrollTo(0, 0);
}

// ---------------------------------------------------------------- Erfassen
function projektSetzen(p) {
  projekt = p;
  $("projekt-gewaehlt").hidden = !p;
  $("projekt-suche-block").hidden = !!p;
  $("projekt-text").replaceChildren(...(p ? [el("strong", `${p.nr} ${p.bezeichnung}`), el("span", p.kunde)] : []));
  if (!p) treffer();
}
function treffer() {
  const alle = L.projekteSuchen(daten.projekte, $("projekt-suche").value, daten.zuletzt);
  const zeilen = alle.slice(0, 8).map((p) => {
    const li = el("li"), k = knopf("", () => projektSetzen(p));
    k.append(el("strong", `${p.nr} ${p.bezeichnung}`), el("span", p.kunde));
    li.append(k);
    return li;
  });
  if (alle.length > 8) zeilen.push(el("li", `… und ${alle.length - 8} weitere. Bitte genauer suchen.`, "klein"));
  if (!alle.length && daten.projekte.length) zeilen.push(el("li", "Kein Projekt gefunden.", "klein"));
  $("projekt-treffer").replaceChildren(...zeilen);
}
function dauerZeigen() {
  let text = "";
  if ($("von").value && $("bis").value) {
    try {
      text = `${L.stundenText(L.arbeitsminuten($("von").value, $("bis").value, $("pause").value))} Stunden`;
      if ($("bis").value < $("von").value) text += " (über Mitternacht)";
    } catch (e) { text = e.message; }
  }
  $("dauer").textContent = text;
}
function formularLeeren(e = null) {
  bearbeitet = e;
  const letzter = daten.eintraege.at(-1);
  $("form-titel").textContent = e ? "Eintrag ändern" : "Zeit erfassen";
  $("abbrechen").hidden = !e;
  $("datum").max = L.heute();
  $("datum").value = e ? e.datum : L.heute();
  // Neuer Eintrag: übliche Zeiten vom letzten Mal vorschlagen, außer für heute gibt es schon einen Eintrag
  const vorschlag = e || (letzter && !daten.eintraege.some((x) => x.datum === L.heute()) ? letzter : {});
  $("von").value = vorschlag.von || "";
  $("bis").value = vorschlag.bis || "";
  $("pause").value = vorschlag.pause ?? 0;
  $("taetigkeit").value = e?.taetigkeit || "";
  $("bemerkung").value = e?.bemerkung || "";
  $("projekt-suche").value = "";
  projektSetzen(e ? { nr: e.nr, bezeichnung: e.bezeichnung, kunde: e.kunde } : null);
  dauerZeigen();
}
$("formular").addEventListener("submit", (ev) => {
  ev.preventDefault();
  try {
    if (!daten.mitarbeiter) { zeige("einstellungen"); throw new Error("Bitte zuerst dein Kürzel eintragen."); }
    if (!projekt) throw new Error("Bitte ein Projekt wählen.");
    if (!$("datum").value) throw new Error("Bitte das Datum eintragen.");
    if ($("datum").value > L.heute()) throw new Error("Das Datum liegt in der Zukunft.");
    const pause = Number($("pause").value || 0);
    if (!Number.isInteger(pause) || pause < 0) throw new Error("Bitte die Pause in ganzen Minuten eintragen.");
    const e = { id: bearbeitet?.id || crypto.randomUUID(), datum: $("datum").value, ...projekt, von: $("von").value,
      bis: $("bis").value, pause, taetigkeit: $("taetigkeit").value.trim(), bemerkung: $("bemerkung").value.trim() };
    const min = L.arbeitsminuten(e.von, e.bis, e.pause);
    const doppelt = L.ueberschneidung(daten.eintraege, e);
    if (doppelt && !confirm(`Die Zeit überschneidet sich mit ${doppelt.von}–${doppelt.bis} (${doppelt.nr}). Trotzdem speichern?`)) return;
    if (min > 16 * 60 && !confirm(`Wirklich ${L.stundenText(min)} Stunden?`)) return;
    const liste = laden().eintraege;
    if (bearbeitet && liste.find((x) => x.id === e.id)?.sendung) throw new Error("Der Eintrag wurde schon gesendet.");
    sichern({ eintraege: bearbeitet ? liste.map((x) => (x.id === e.id ? e : x)) : [...liste, e],
      zuletzt: [e.nr, ...daten.zuletzt.filter((n) => n !== e.nr)].slice(0, 10) });
    const zurueck = !!bearbeitet;
    formularLeeren();
    zeichnen();
    if (zurueck) zeige("eintraege");
    melden(`Gespeichert: ${L.stundenText(min)} Stunden`);
  } catch (f) { melden(f.message, true); }
});
$("abbrechen").onclick = () => { formularLeeren(); zeige("eintraege"); };
$("projekt-aendern").onclick = () => { projektSetzen(null); $("projekt-suche").focus(); };
$("projekt-suche").oninput = treffer;
for (const id of ["von", "bis", "pause"]) $(id).oninput = dauerZeigen;

// ---------------------------------------------------------------- Einträge und Senden
function zeileFuer(e) {
  const li = el("li"), text = el("div");
  text.append(el("strong", `${wochentag(e.datum)} ${L.datumDe(e.datum)}  ${e.von}–${e.bis}  ·  `
    + `${L.stundenText(L.arbeitsminuten(e.von, e.bis, e.pause))} Std.`), el("span", `${e.nr} ${e.bezeichnung}`),
    el("span", [e.taetigkeit, e.bemerkung].filter(Boolean).join(" · ")));
  li.append(text);
  return li;
}
function listenZeichnen() {
  const offen = daten.eintraege.filter((e) => !e.sendung).sort((a, b) => (b.datum + b.von).localeCompare(a.datum + a.von));
  $("offen").replaceChildren(...(offen.length ? offen.map((e) => {
    const li = zeileFuer(e), kn = el("div", "", "knoepfe");
    kn.append(knopf("Ändern", () => { formularLeeren(e); zeige("erfassen"); }), knopf("Löschen", () => {
      if (!confirm("Diesen Eintrag löschen?")) return;
      sichern({ eintraege: laden().eintraege.filter((x) => x.id !== e.id) });
      if (bearbeitet?.id === e.id) formularLeeren();
      zeichnen();
    }));
    li.append(kn);
    return li;
  }) : [el("li", "Alles gesendet.", "klein")]));
  $("senden").disabled = !offen.length;
  $("zaehler").textContent = offen.length;
  $("zaehler").hidden = !offen.length;
  $("gesendet").replaceChildren(...(daten.sendungen.length ? [...daten.sendungen].reverse().map((s) => {
    const li = el("li"), auf = el("details"), teile = daten.eintraege.filter((e) => e.sendung === s.id), ul = el("ul", "", "liste");
    ul.append(...teile.map(zeileFuer));
    auf.append(el("summary", `${zeitpunkt(s.zeit)}: ${teile.length} ${teile.length === 1 ? "Eintrag" : "Einträge"}`), ul,
      knopf("Nochmal senden", () => senden(teile, s)));
    li.append(auf);
    return li;
  }) : [el("li", "Noch nichts gesendet.", "klein")]));
}

let laeuft = false;
async function senden(teile, alt = null) {
  if (laeuft || !teile.length) return;
  if (!daten.mitarbeiter) { zeige("einstellungen"); melden("Bitte zuerst dein Kürzel eintragen.", true); return; }
  laeuft = true;
  try {
    const wer = alt?.mitarbeiter || daten.mitarbeiter;
    const name = alt?.datei || L.dateiname(wer);
    const datei = new File([L.zeitenCsv(teile, wer)], name, { type: "text/csv" });
    if (navigator.canShare?.({ files: [datei] })) {
      await navigator.share({ files: [datei], title: name });
    } else {   // kein „Teilen“ mit Dateien: herunterladen und von Hand weitergeben
      const a = el("a"), url = URL.createObjectURL(datei);
      a.href = url; a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      if (!confirm(`Teilen geht auf diesem Gerät nicht. Die Datei „${name}“ liegt bei den Downloads.\n\nAls gesendet markieren?`)) return;
    }
    if (!alt) {
      const s = { id: crypto.randomUUID(), zeit: new Date().toISOString(), datei: name, mitarbeiter: wer }, stand = laden();
      const ids = new Set(teile.map((e) => e.id));
      sichern({ sendungen: [...stand.sendungen, s], eintraege: stand.eintraege.map((e) => (ids.has(e.id) ? { ...e, sendung: s.id } : e)) });
      if (bearbeitet) formularLeeren();   // gesendete Einträge lassen sich nicht mehr ändern
    }
    zeichnen();
    melden("Übergeben. Bitte in Google Drive nachsehen, ob die Datei angekommen ist.");
  } catch (f) {
    if (f.name === "AbortError") melden("Nicht gesendet. Die Einträge bleiben hier.");
    else melden(`Senden hat nicht geklappt: ${f.message}`, true);
  } finally { laeuft = false; }
}
$("senden").onclick = () => senden(daten.eintraege.filter((e) => !e.sendung));

// ---------------------------------------------------------------- Einstellungen
$("datei").onchange = async (ev) => {
  const datei = ev.target.files[0];
  if (!datei) return;
  try {
    if (datei.size > 5e6) throw new Error("Das ist keine Projektliste. Bitte die Datei „Projektliste.csv“ wählen.");
    const projekte = L.projekteLesen(L.dekodieren(await datei.arrayBuffer()));
    sichern({ projekte, listeGeladen: new Date().toISOString(), listeStand: datei.lastModified ? new Date(datei.lastModified).toISOString() : "" });
    if (!bearbeitet && projekt && !projekte.some((p) => p.nr === projekt.nr)) projektSetzen(null);
    zeichnen();
    melden(`${projekte.length} ${projekte.length === 1 ? "Projekt" : "Projekte"} geladen`);
  } catch (f) { melden(f.message, true); }
  finally { ev.target.value = ""; }   // dieselbe Datei muss sich noch einmal wählen lassen
};
$("mitarbeiter-speichern").onclick = () => {
  const m = $("mitarbeiter").value.replace(/\s+/g, " ").trim();
  if (!m) { melden("Bitte dein Kürzel eintragen.", true); return; }
  try { sichern({ mitarbeiter: m }); zeichnen(); melden("Gespeichert"); } catch (f) { melden(f.message, true); }
};

function zeichnen() {
  $("wer").textContent = daten.mitarbeiter;
  if (document.activeElement !== $("mitarbeiter")) $("mitarbeiter").value = daten.mitarbeiter;
  $("listenstand").textContent = daten.projekte.length
    ? `${daten.projekte.length} ${daten.projekte.length === 1 ? "Projekt" : "Projekte"}, geladen am ${zeitpunkt(daten.listeGeladen)}` : "Noch keine Projektliste geladen.";
  const fehlt = [!daten.mitarbeiter && "dein Kürzel eintragen", !daten.projekte.length && "die Projektliste laden"].filter(Boolean);
  $("hinweis-start").hidden = !fehlt.length;
  $("hinweis-start").textContent = `Bitte zuerst unter „Einstellungen“ ${fehlt.join(" und ")}.`;
  $("taetigkeiten").replaceChildren(...[...new Set(daten.eintraege.map((e) => e.taetigkeit).filter(Boolean).reverse())].slice(0, 15)
    .map((t) => { const o = el("option"); o.value = t; return o; }));
  if (!projekt) treffer();
  listenZeichnen();
}
for (const k of document.querySelectorAll("nav button")) k.onclick = () => zeige(k.dataset.ziel);

// Nach Mitternacht oder langem Schlaf der App: Datum nachziehen, solange nichts eingetragen ist
let tag = L.heute();
document.addEventListener("visibilitychange", () => {
  if (document.hidden || tag === L.heute()) return;
  if (!bearbeitet && !projekt && $("datum").value === tag) formularLeeren();
  $("datum").max = L.heute();
  tag = L.heute();
});

async function technik() {
  const probe = new File(["x"], "probe.csv", { type: "text/csv" });
  const teilen = navigator.canShare?.({ files: [probe] }) ? "ja" : "nein";
  const fest = await navigator.storage?.persist?.().catch(() => false);
  let offline = "nein";
  if ("serviceWorker" in navigator) {
    try { await navigator.serviceWorker.register("sw.js"); await navigator.serviceWorker.ready;
      const da = await Promise.all(["./", "style.css", "app.js", "logik.js"].map((d) => caches.match(d)));
      if (da.every(Boolean)) offline = "ja";
    } catch { /* bleibt nein */ }
  }
  $("technik").textContent = `Version ${VERSION}. Offline bereit: ${offline}. Dateien teilen: ${teilen}. Speicher geschützt: ${fest ? "ja" : "nein"}.`;
}
formularLeeren();
zeichnen();
zeige(daten.mitarbeiter && daten.projekte.length ? "erfassen" : "einstellungen");
technik();
