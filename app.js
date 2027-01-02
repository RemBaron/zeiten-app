import * as L from "./logik.js";

const VERSION = "0.3";
const SCHLUESSEL = "zeiten-app";   // eigener Name: Auf derselben Adresse können andere Apps liegen
const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------- Speicher
const leer = { server: "", code: "", mitarbeiter: "", name: "", projekte: [], listeGeladen: "", eintraege: [], zuletzt: [],
  skript: 1, plaene: {}, monate: {} };   // monate: {"2026-12": {abgeschlossen, unterschrieben, plan, geladen}} wie zuletzt vom Büro gehört
let daten = laden();
let bearbeitet = null, projekt = null;

function laden() {
  const roh = localStorage.getItem(SCHLUESSEL);
  const d = { ...leer, ...(roh ? JSON.parse(roh) : {}) };
  // Einträge aus der Testversion 0.1 hatten weder Art noch Stand
  d.eintraege = d.eintraege.map((e) => (e.art ? e : { ...e, art: "Arbeit", stand: new Date(0).toISOString() }));
  return d;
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
const knopf = (text, tun) => { const k = el("button", text); k.type = "button"; k.onclick = tun; return k; };
const wochentag = (iso) => new Date(`${iso}T12:00`).toLocaleDateString("de-DE", { weekday: "short" });
const zeitpunkt = (iso) => new Date(iso).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" });
const anzahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;

function zeige(ziel) {
  for (const s of document.querySelectorAll("main > section")) s.hidden = s.id !== `s-${ziel}`;
  for (const k of document.querySelectorAll("nav button")) k.toggleAttribute("aria-current", k.dataset.ziel === ziel);
  scrollTo(0, 0);
  if (ziel === "monat") { monatZeichnen(); monatLaden(true); }
}

// ---------------------------------------------------------------- Verbindung zum Büro
async function anfrage(aktion, mehr = {}, zugang = daten) {
  let r;
  try {
    // Text statt JSON-Kopf: So fragt der Browser nicht vorher nach, was Apps Script nicht beantworten kann
    r = await fetch(L.adresse(zugang.server), { method: "POST", body: JSON.stringify({ aktion, code: zugang.code, ...mehr }),
      credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(45000) });
  } catch { throw new Error(navigator.onLine ? "Das Büro ist gerade nicht erreichbar. Bitte später noch einmal." : "Kein Internet. Bitte später noch einmal."); }
  let a;
  try { a = await r.json(); } catch { throw new Error("Das Büro hat nicht richtig geantwortet. Bitte später noch einmal."); }
  if (!a.ok) throw new Error(a.fehler || "Unbekannter Fehler");
  return a;
}
function listeUebernehmen(a, zugang = {}) {
  const projekte = a.liste ? L.projekteLesen(a.liste) : [];
  sichern({ ...zugang, mitarbeiter: a.kuerzel, name: a.name, projekte, listeGeladen: new Date().toISOString(),
    skript: a.version || 1, plaene: a.plaene || {} });
  if (!bearbeitet && projekt && !projekte.some((p) => p.nr === projekt.nr)) projektSetzen(null);
  zeichnen();
  return projekte.length;
}
async function verbinden(text) {
  const zugang = L.linkLesen(text);
  if (!zugang) { melden("Das ist kein gültiger Link. Bitte den ganzen Link aus der Nachricht einfügen.", true); return; }
  if (zugang.code === daten.code && zugang.server === daten.server && daten.projekte.length) return;
  melden("Verbinde …");
  try {
    const a = await anfrage("liste", {}, zugang);
    const offen = daten.eintraege.filter((e) => !e.sendung).length;
    if (daten.mitarbeiter && daten.mitarbeiter !== a.kuerzel && daten.eintraege.length
      && !confirm(`Die App gehört bisher ${daten.mitarbeiter}. Auf ${a.kuerzel} umstellen?${offen ? ` Noch nicht gesendet: ${anzahl(offen, "Eintrag", "Einträge")} von ${daten.mitarbeiter}.` : ""}\n\nDie bisherigen Einträge werden dabei von diesem Handy gelöscht.`)) return;
    const wechsel = daten.mitarbeiter && daten.mitarbeiter !== a.kuerzel;
    const n = listeUebernehmen(a, { ...zugang, ...(wechsel ? { eintraege: [], zuletzt: [], monate: {} } : {}) });
    if (wechsel) formularLeeren();
    $("link").value = "";
    zeige(n ? "erfassen" : "einstellungen");
    melden(`Verbunden als ${a.name || a.kuerzel}. ${anzahl(n, "Projekt", "Projekte")} geladen.`);
  } catch (f) { zeige("einstellungen"); $("link").value = text; melden(f.message, true); }
}
function linkAusAdresse() {
  if (!location.hash) return;
  const text = location.href;
  history.replaceState(null, "", location.pathname);   // Code nicht in der Adresse stehen lassen
  verbinden(text);
}
addEventListener("hashchange", linkAusAdresse);
$("verbinden").onclick = () => verbinden($("link").value);
async function aktualisieren(still) {
  if (!daten.code) { if (!still) melden("Bitte zuerst den Link aus dem Büro einfügen.", true); return; }
  try {
    const n = listeUebernehmen(await anfrage("liste"));
    if (!still) melden(n ? `${anzahl(n, "Projekt", "Projekte")} geladen` : "Im Büro liegt noch keine Projektliste bereit.", !n);
  } catch (f) { if (!still) melden(f.message, true); }
}
$("aktualisieren").onclick = () => aktualisieren(false);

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
/** Felder je Art: Arbeit mit Projekt und Uhrzeit, sonst Zeitraum oder halber Tag. */
function artZeigen() {
  const arbeit = $("art").value === "Arbeit";
  $("arbeit").hidden = !arbeit;
  $("bis-datum-feld").hidden = arbeit;
  $("halb-feld").hidden = arbeit || !!$("bis-datum").value && $("bis-datum").value !== $("datum").value;
  $("datum").max = arbeit ? L.heute() : "";   // Urlaub darf in der Zukunft liegen
  $("bis-datum").min = $("datum").value;
}
function formularLeeren(e = null) {
  bearbeitet = e;
  const arbeit = daten.eintraege.filter((x) => x.art === "Arbeit" && !x.geloescht), letzter = arbeit.at(-1);
  $("form-titel").textContent = e ? "Eintrag ändern" : "Zeit erfassen";
  $("abbrechen").hidden = !e;
  $("art").value = e?.art || "Arbeit";
  $("datum").value = e ? e.datum : L.heute();
  $("bis-datum").value = e?.bisDatum || "";
  $("halb").checked = !!e?.halb;
  // Neuer Eintrag: übliche Zeiten vom letzten Mal vorschlagen, außer für heute gibt es schon einen Eintrag
  const vorschlag = e || (letzter && !arbeit.some((x) => x.datum === L.heute()) ? letzter : {});
  $("von").value = L.viertel(vorschlag.von);
  $("bis").value = L.viertel(vorschlag.bis, true);
  if (e) gerundetMelden([e.von, $("von").value], [e.bis, $("bis").value]);   // Einträge aus älteren Versionen der App
  $("pause").value = vorschlag.pause ?? 0;
  $("taetigkeit").value = (e?.art === "Arbeit" && e.taetigkeit) || "";
  $("bemerkung").value = e?.bemerkung || "";
  $("projekt-suche").value = "";
  projektSetzen(e?.nr ? { nr: e.nr, bezeichnung: e.bezeichnung, kunde: e.kunde } : null);
  artZeigen();
  dauerZeigen();
}
function gerundetMelden(...paare) {
  const text = paare.filter(([a, b]) => a && a !== b).map(([a, b]) => `${a} auf ${b} gerundet`).join(", ");
  if (text) melden(`Nur Viertelstunden: ${text}`);
}
/** Abgeschlossene Monate und Monate mit Plan aus dem Büro lassen sich nicht mehr ändern. */
function sperrePruefen(...eintraege) {
  for (const e of eintraege) {
    const m = e && L.gesperrt(daten.monate, e);
    if (m) throw new Error(`${L.monatText(m)} ist abgeschlossen. ${daten.monate[m].plan ? "Änderungen bitte im Büro melden." : "Unter „Monat“ kannst du den Abschluss zurücknehmen."}`);
  }
}
function ausFormular() {
  const art = $("art").value, datum = $("datum").value, bemerkung = $("bemerkung").value.trim();
  if (!datum) throw new Error("Bitte das Datum eintragen.");
  const e = { id: bearbeitet?.id || crypto.randomUUID(), stand: L.neuerStand(bearbeitet?.stand), art, datum, bemerkung };
  if (bearbeitet?.gesendet) e.gesendet = true;   // das Büro kennt den Eintrag schon
  if (art !== "Arbeit") {
    const ende = $("bis-datum").value;
    if (ende && ende < datum) throw new Error("„Bis“ liegt vor dem Datum.");
    if (ende && (Date.parse(ende) - Date.parse(datum)) / 864e5 > 100) throw new Error("Der Zeitraum ist zu lang. Bitte aufteilen.");
    if (ende && ende !== datum) e.bisDatum = ende;
    else if ($("halb").checked) e.halb = true;
    return e;
  }
  if (!projekt) throw new Error("Bitte ein Projekt wählen.");
  if (datum > L.heute()) throw new Error("Das Datum liegt in der Zukunft.");
  const pause = Number($("pause").value || 0);
  if (!Number.isInteger(pause) || pause < 0) throw new Error("Bitte die Pause in ganzen Minuten eintragen.");
  Object.assign(e, projekt, { von: $("von").value, bis: $("bis").value, pause, taetigkeit: $("taetigkeit").value.trim() });
  L.arbeitsminuten(e.von, e.bis, e.pause);   // wirft bei fehlenden oder unmöglichen Zeiten
  return e;
}
$("formular").addEventListener("submit", (ev) => {
  ev.preventDefault();
  try {
    if (!daten.code) { zeige("einstellungen"); throw new Error("Bitte zuerst den Link aus dem Büro öffnen."); }
    const e = ausFormular(), k = L.konflikt(daten.eintraege, e);
    sperrePruefen(bearbeitet, e);
    if (k && !confirm(`Dafür gibt es schon einen Eintrag: ${titel(k)}. Trotzdem speichern?`)) return;
    const min = e.art === "Arbeit" ? L.arbeitsminuten(e.von, e.bis, e.pause) : 0;
    if (min > 16 * 60 && !confirm(`Wirklich ${L.stundenText(min)} Stunden?`)) return;
    const liste = laden().eintraege;
    const da = liste.some((x) => x.id === e.id);
    sichern({ eintraege: da ? liste.map((x) => (x.id === e.id ? e : x)) : [...liste, e],
      zuletzt: e.nr ? [e.nr, ...daten.zuletzt.filter((n) => n !== e.nr)].slice(0, 10) : daten.zuletzt });
    const zurueck = !!bearbeitet;
    formularLeeren();
    zeichnen();
    if (zurueck) zeige("eintraege");
    melden(e.gesendet ? "Geändert. Bitte noch einmal senden." : `Gespeichert: ${min ? `${L.stundenText(min)} Stunden` : e.art}`);
  } catch (f) { melden(f.message, true); }
});
$("abbrechen").onclick = () => { formularLeeren(); zeige("eintraege"); };
$("projekt-aendern").onclick = () => { projektSetzen(null); $("projekt-suche").focus(); };
$("projekt-suche").oninput = treffer;
for (const id of ["von", "bis", "pause"]) $(id).oninput = dauerZeigen;

// ---------------------------------------------------------------- Uhr: antippen oder eintippen, nur Viertelstunden
let uhrFeld = null, uhrZeit = "";
function uhrOeffnen(id) {
  uhrFeld = $(id);
  uhrZeit = uhrFeld.value;
  $("uhr-titel").textContent = id === "von" ? "Beginn" : "Ende";
  $("uhr-text").value = uhrZeit;
  uhrZeichnen();
  $("uhr").showModal();
  $("uhr").focus();
}
function uhrZeichnen() {
  const [h, m] = uhrZeit ? uhrZeit.split(":").map(Number) : [-1, -1];
  for (const k of $("blatt").children) k.setAttribute("aria-pressed", Number(k.textContent) === h);
  for (const k of $("viertel").children) k.setAttribute("aria-pressed", Number(k.dataset.m) === m);
}
function uhrSetzen(h, m) {
  uhrZeit = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  $("uhr-text").value = uhrZeit;
  uhrZeichnen();
}
function uhrFertig() {
  try {
    const roh = L.uhrzeit($("uhr-text").value), zeit = L.viertel(roh, uhrFeld.id === "bis");
    uhrFeld.value = zeit;
    $("uhr").close();
    dauerZeigen();
    gerundetMelden([roh, zeit]);
  } catch (f) { melden(f.message, true); }
}
for (let h = 0; h < 24; h++) {
  const aussen = h >= 1 && h <= 12, w = ((h % 12) * 30 - 90) * Math.PI / 180, r = aussen ? 41 : 25;
  const k = knopf(String(h), () => uhrSetzen(h, uhrZeit ? Number(uhrZeit.slice(3)) : 0));
  if (!aussen) k.className = "innen";
  k.style.left = `${50 + r * Math.cos(w)}%`;
  k.style.top = `${50 + r * Math.sin(w)}%`;
  $("blatt").append(k);
}
for (const m of [0, 15, 30, 45]) {
  const k = knopf(`:${String(m).padStart(2, "0")}`, () => { if (uhrZeit) { uhrSetzen(Number(uhrZeit.slice(0, 2)), m); uhrFertig(); } else melden("Bitte zuerst die Stunde antippen."); });
  k.dataset.m = m;
  $("viertel").append(k);
}
$("uhr-text").oninput = () => { try { uhrZeit = L.viertel(L.uhrzeit($("uhr-text").value), uhrFeld.id === "bis"); } catch { uhrZeit = ""; } uhrZeichnen(); };
$("uhr-text").onfocus = () => $("uhr-text").select();
$("uhr-text").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); uhrFertig(); } };
$("uhr-fertig").onclick = uhrFertig;
$("uhr-weg").onclick = () => $("uhr").close();
for (const id of ["von", "bis"]) {
  $(id).onclick = () => uhrOeffnen(id);
  $(id).onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); uhrOeffnen(id); } };
}
for (const id of ["art", "datum", "bis-datum"]) $(id).onchange = artZeigen;

// ---------------------------------------------------------------- Einträge und Senden
function titel(e) {
  const tag = `${wochentag(e.datum)} ${L.datumDe(e.datum)}`;
  if (e.art !== "Arbeit") return `${tag}${e.bisDatum ? ` bis ${L.datumDe(e.bisDatum)}` : ""} · ${e.art}${e.halb ? " (halber Tag)" : ""}`;
  return `${tag} ${e.von}–${e.bis} · ${L.stundenText(L.arbeitsminuten(e.von, e.bis, e.pause))} Std.`;
}
function loeschen(e) {
  if (!confirm(`Diesen Eintrag löschen?${e.gesendet ? "\n\nEr wurde schon gesendet. Bitte danach noch einmal senden, damit das Büro es erfährt." : ""}`)) return;
  const liste = laden().eintraege;
  sichern({ eintraege: e.gesendet ? liste.map((x) => (x.id === e.id ? { ...x, geloescht: true, sendung: "", stand: L.neuerStand(x.stand) } : x))
    : liste.filter((x) => x.id !== e.id) });
  if (bearbeitet?.id === e.id) formularLeeren();
  zeichnen();
}
function zeileFuer(e) {
  const li = el("li"), text = el("div", "", e.geloescht ? "weg" : "");
  text.append(el("strong", titel(e)), ...[[e.nr, e.bezeichnung].filter(Boolean).join(" "), [e.taetigkeit, e.bemerkung].filter(Boolean).join(" · ")]
    .filter(Boolean).map((t) => el("span", t)));
  li.append(text);
  if (e.geloescht) li.append(el("span", "Wird beim nächsten Senden auch im Büro gelöscht."));
  else if (L.gesperrt(daten.monate, e)) li.append(el("span", "Monat abgeschlossen"));
  else {
    const kn = el("div", "", "knoepfe");
    kn.append(knopf("Ändern", () => { formularLeeren(e); zeige("erfassen"); }), knopf("Löschen", () => loeschen(e)));
    li.append(kn);
  }
  return li;
}
let laeuft = false, monatTut = false;
function listenZeichnen() {
  const neueste = (a, b) => (b.datum + (b.von || "")).localeCompare(a.datum + (a.von || ""));
  const offen = daten.eintraege.filter((e) => !e.sendung).sort(neueste), weg = daten.eintraege.filter((e) => e.sendung).sort(neueste);
  $("offen").replaceChildren(...(offen.length ? offen.map(zeileFuer) : [el("li", "Alles gesendet.", "klein")]));
  $("gesendet").replaceChildren(...(weg.length ? weg.slice(0, 60).map(zeileFuer) : [el("li", "Noch nichts gesendet.", "klein")]));
  $("senden").disabled = laeuft || monatTut || !offen.length;
  $("senden").textContent = laeuft ? "Sende …" : "Ans Büro senden";
  $("zaehler").textContent = offen.length;
  $("zaehler").hidden = !offen.length;
}
/** Bis zu 400 offene Einträge senden; Rückgabe: Anzahl. */
async function offeneSenden() {
  const teile = daten.eintraege.filter((e) => !e.sendung).slice(0, 400);
  if (!teile.length) return 0;
  // Schon vor dem Senden vermerken: Geht nur die Antwort verloren, kennt das Büro den Eintrag trotzdem, und ein
  // Löschen muss gemeldet werden. Doppelt Gesendetes erkennt das Büro an Kennung und Stand.
  const stand = new Map(teile.map((e) => [e.id, e.stand])), zeit = new Date().toISOString();
  sichern({ eintraege: laden().eintraege.map((e) => (stand.has(e.id) ? { ...e, gesendet: true } : e)) });
  await anfrage("senden", { eintraege: teile.map(L.zumSenden) });
  // Was während des Sendens geändert wurde (anderer Stand), bleibt offen.
  sichern({ eintraege: laden().eintraege.filter((e) => !(e.geloescht && stand.get(e.id) === e.stand))
    .map((e) => (stand.get(e.id) === e.stand ? { ...e, sendung: zeit } : e)) });
  return teile.length;
}
$("senden").onclick = async () => {
  if (laeuft || monatTut) return;
  if (!daten.code) { zeige("einstellungen"); melden("Bitte zuerst den Link aus dem Büro öffnen.", true); return; }
  laeuft = true;
  listenZeichnen();
  try {
    const n = await offeneSenden();
    if (n) melden(`${anzahl(n, "Eintrag", "Einträge")} gesendet. Danke!`);
  } catch (f) { melden(`Nicht gesendet: ${f.message}`, true); }
  finally { laeuft = false; zeichnen(); }
};

// ---------------------------------------------------------------- Monat: abschließen, Plan ansehen, unterschreiben
let monat = L.heute().slice(0, 7), striche = [];
$("monat-zurueck").onclick = () => monatWaehlen(-1);
$("monat-vor").onclick = () => monatWaehlen(1);
function monatWaehlen(n) { monat = L.monatPlus(monat, n); striche = []; monatZeichnen(); monatLaden(true); }

function monatMerken(m, neu) {
  const monate = { ...laden().monate, [m]: { ...laden().monate[m], ...neu, geladen: new Date().toISOString() } };
  for (const alt of Object.keys(monate).sort().slice(0, -18)) delete monate[alt];
  sichern({ monate });
}
async function monatLaden(still) {
  const m = monat;
  if (!daten.code) return;
  try {
    if (daten.skript < 2) { listeUebernehmen(await anfrage("liste")); if (daten.skript < 2) return monatZeichnen(); }
    const a = await anfrage("monat", { monat: m });
    const neuerPlan = a.plan?.sha256 !== daten.monate[m]?.plan?.sha256;
    monatMerken(m, { abgeschlossen: a.abgeschlossen, unterschrieben: a.unterschrieben, plan: a.plan });
    if (a.plan) sichern({ plaene: { ...daten.plaene, [m]: a.plan.stand } });
    if (m === monat && neuerPlan) striche = [];
    zeichnen();
  } catch (f) { if (!still) melden(f.message, true); else if (m === monat) monatZeichnen(f.message); }
}
/** Eine Aktion am Monat: gegen doppeltes Tippen gesperrt, Fehler als Meldung. */
async function monatTun(knopfId, text, tun) {
  if (monatTut || laeuft) return;
  const k = $(knopfId), vorher = k.textContent;
  monatTut = true;
  k.disabled = true;
  k.textContent = text;
  listenZeichnen();
  try { await tun(monat); } catch (f) { melden(f.message, true); }
  finally { monatTut = false; k.disabled = false; k.textContent = vorher; zeichnen(); }
}
$("abschliessen").onclick = () => {
  const offen = daten.eintraege.filter((e) => !e.sendung).length;
  const frueh = monat === L.heute().slice(0, 7) && L.monateVon({ datum: L.heute(), bisDatum: morgen() }).length === 1;
  if (!confirm(`${L.monatText(monat)} abschließen?${frueh ? "\n\nDer Monat ist noch nicht zu Ende." : ""}${offen ? `\n\nNoch nicht gesendet: ${anzahl(offen, "Eintrag", "Einträge")}. ${offen === 1 ? "Er wird" : "Sie werden"} jetzt mitgesendet.` : ""}\n\nDanach kannst du die Einträge dieses Monats nicht mehr ändern, außer du nimmst den Abschluss zurück.`)) return;
  monatTun("abschliessen", "Sende …", async (m) => {
    while (await offeneSenden());
    monatMerken(m, { abgeschlossen: (await anfrage("abschluss", { monat: m, ja: true })).abgeschlossen });
    if (bearbeitet && L.gesperrt(daten.monate, bearbeitet)) formularLeeren();
    melden(`${L.monatText(m)} ist abgeschlossen. Danke!`);
  });
};
const morgen = () => { const d = new Date(); d.setDate(d.getDate() + 1); return L.heute(d); };
$("abschluss-zurueck").onclick = () => confirm("Den Abschluss zurücknehmen? Danach kannst du wieder ändern und musst den Monat neu abschließen.")
  && monatTun("abschluss-zurueck", "Sende …", async (m) => {
    await anfrage("abschluss", { monat: m, ja: false });
    monatMerken(m, { abgeschlossen: "" });
    melden("Abschluss zurückgenommen.");
  });

const paare = (ziel, liste) => $(ziel).replaceChildren(...liste.map(([a, b]) => { const d = el("div"); d.append(el("dt", a), el("dd", b)); return d; }));
function planZeichnen(plan) {
  const p = plan.inhalt;
  paare("plan-konto", p.konto || []);
  $("plan-hinweise").textContent = (p.hinweise || []).join(" · ");
  $("plan-tage").replaceChildren(...(p.zeilen || []).map(([klasse, datum, tag, von, bis, pause, std, was, taetigkeit]) => {
    const li = el("li", "", klasse);
    if (klasse === "woche") li.append(el("span", [was, taetigkeit].filter(Boolean).join(" · "), "was"), el("b", std));
    else li.append(el("span", datum ? `${tag} ${datum.slice(0, 6)}` : ""), el("span", von ? `${von}–${bis}${pause ? ` · Pause ${pause}` : ""}` : was),
      el("b", std), ...[von ? was : "", taetigkeit].filter(Boolean).length ? [el("span", [von ? was : "", taetigkeit].filter(Boolean).join(" · "), "was")] : []);
    return li;
  }));
  paare("plan-summen", p.summen || []);
  paare("plan-jahr", p.jahr || []);
  $("plan-jahr-titel").textContent = `Jahr ${monat.slice(0, 4)}`;
}
function monatZeichnen(fehler = "") {
  const s = daten.monate[monat] || {}, heute = L.heute().slice(0, 7), altesSkript = daten.skript < 2;
  $("monat-titel").textContent = L.monatText(monat);
  $("monat-vor").disabled = monat >= heute;
  const eigene = daten.eintraege.filter((e) => !e.geloescht && L.monateVon(e).includes(monat)).sort((a, b) => (a.datum + (a.von || "")).localeCompare(b.datum + (b.von || "")));
  const text = !daten.code ? "Bitte zuerst den Link aus dem Büro öffnen."
    : s.plan ? (s.unterschrieben ? `Unterschrieben am ${s.unterschrieben}. Alles erledigt.` : "Der Monatsplan aus dem Büro ist da. Bitte prüfen und unten unterschreiben.\nStimmt etwas nicht, bitte nicht unterschreiben, sondern im Büro melden.")
      : s.abgeschlossen ? `Abgeschlossen am ${s.abgeschlossen}. Das Büro prüft deine Zeiten und schickt dir dann den Monatsplan zum Unterschreiben.`
        : altesSkript ? "Abschließen und Unterschreiben sind noch nicht freigeschaltet. Das Büro muss dafür einmal das Google-Skript aktualisieren."
          : "Noch nicht abgeschlossen. Wenn alle Zeiten eingetragen sind, bitte den Monat abschließen.";
  $("monat-stand").textContent = text + (fehler ? `\n\nGerade nicht aktualisiert: ${fehler}` : "");
  $("monat-stand").className = `hinweis${s.unterschrieben || (s.abgeschlossen && !s.plan) ? " gut" : ""}`;
  $("abschliessen").hidden = !daten.code || altesSkript || !!s.plan || !!s.abgeschlossen;
  $("abschluss-zurueck").hidden = !s.abgeschlossen || !!s.plan;
  $("plan").hidden = !s.plan;
  $("unterschrift").hidden = !s.plan || !!s.unterschrieben;
  $("pdf").hidden = !s.plan;
  $("eigene").hidden = !!s.plan;
  if (s.plan) planZeichnen(s.plan);
  const min = eigene.reduce((n, e) => n + (e.art === "Arbeit" ? L.arbeitsminuten(e.von, e.bis, e.pause) : 0), 0);
  $("eigene-summe").textContent = eigene.length ? `${anzahl(eigene.length, "Eintrag", "Einträge")}, ${L.stundenText(min)} Arbeitsstunden` : "Auf diesem Handy gibt es für diesen Monat keine Einträge.";
  $("eigene-liste").replaceChildren(...eigene.map((e) => {
    const li = el("li");
    li.append(el("span", `${wochentag(e.datum)} ${L.datumDe(e.datum).slice(0, 6)}`), el("span", e.art === "Arbeit" ? `${e.von}–${e.bis}` : `${e.art}${e.halb ? " (halb)" : ""}${e.bisDatum ? ` bis ${L.datumDe(e.bisDatum)}` : ""}`),
      el("b", e.art === "Arbeit" ? L.stundenText(L.arbeitsminuten(e.von, e.bis, e.pause)) : ""), ...(e.nr ? [el("span", `${e.nr} ${e.bezeichnung}`, "was")] : []));
    return li;
  }));
  feldZeichnen();
}

// Unterschriftsfeld: Punkte in Tausendstel der Feldbreite, damit sie auf jedem Handy gleich ankommen
function feldZeichnen() {
  const c = $("feld"), b = c.clientWidth, h = c.clientHeight, f = devicePixelRatio || 1;
  if (!b) return;
  if (c.width !== Math.round(b * f)) { c.width = Math.round(b * f); c.height = Math.round(h * f); }
  const g = c.getContext("2d");
  g.setTransform(f, 0, 0, f, 0, 0);
  g.clearRect(0, 0, b, h);
  Object.assign(g, { lineWidth: 2.4, lineCap: "round", lineJoin: "round", strokeStyle: "#0d1a73" });
  for (const s of striche) {
    g.beginPath();
    g.moveTo(s[0][0] * b / 1000, s[0][1] * b / 1000);
    for (const p of s.length > 1 ? s.slice(1) : s) g.lineTo(p[0] * b / 1000, p[1] * b / 1000);
    g.stroke();
  }
}
let stift = null;
const punkt = (e) => { const r = $("feld").getBoundingClientRect(), g = (n, max) => Math.round(Math.min(Math.max(n, 0), max) * 10000 / r.width) / 10; return [g(e.clientX - r.left, r.width), g(e.clientY - r.top, r.height)]; };
$("feld").onpointerdown = (e) => {
  if (stift !== null || (e.pointerType === "mouse" && e.button)) return;
  stift = e.pointerId;
  $("feld").setPointerCapture(stift);
  striche.push([punkt(e)]);
  feldZeichnen();
};
$("feld").onpointermove = (e) => {
  if (e.pointerId !== stift) return;
  const s = striche.at(-1);
  for (const x of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
    const p = punkt(x), l = s.at(-1);
    if (Math.hypot(p[0] - l[0], p[1] - l[1]) >= 4) s.push(p);
  }
  feldZeichnen();
};
$("feld").onpointerup = $("feld").onpointercancel = (e) => { if (e.pointerId === stift) stift = null; };
$("feld-leeren").onclick = () => { striche = []; feldZeichnen(); };
addEventListener("resize", feldZeichnen);
$("unterschreiben").onclick = () => {
  const plan = daten.monate[monat]?.plan;
  if (!plan) return;
  if (!L.genug(striche)) { melden("Bitte zuerst im Feld unterschreiben.", true); return; }
  if (!confirm(`Den Monatsplan ${L.monatText(monat)} unterschreiben und ans Büro senden?\n\nDamit bestätigst du die Stunden. Das lässt sich nicht zurücknehmen.`)) return;
  monatTun("unterschreiben", "Sende …", async (m) => {
    try {
      const a = await anfrage("unterschreiben", { monat: m, sha256: plan.sha256, striche });
      monatMerken(m, { unterschrieben: a.unterschrieben });
      striche = [];
      melden("Unterschrieben und gesendet. Danke!");
    } catch (f) { monatLaden(true); throw f; }      // z. B. neuer Plan: gleich anzeigen
  });
};
$("pdf").onclick = () => monatTun("pdf", "Lade …", async (m) => {
  const a = await anfrage("pdf", { monat: m }), roh = atob(a.pdf), url = URL.createObjectURL(new Blob([Uint8Array.from(roh, (z) => z.charCodeAt(0))], { type: "application/pdf" }));
  const l = el("a");
  l.href = url;
  l.download = a.name;
  l.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  melden("Gespeichert unter „Downloads“.");
});

// ---------------------------------------------------------------- Anzeige
function zeichnen() {
  $("wer").textContent = daten.name || daten.mitarbeiter;
  $("verbindung").textContent = daten.code ? `Verbunden als ${[daten.mitarbeiter, daten.name].filter(Boolean).join(" · ")}` : "Noch nicht verbunden.";
  $("aktualisieren").hidden = !daten.code;
  $("listenstand").textContent = daten.projekte.length ? `${anzahl(daten.projekte.length, "Projekt", "Projekte")}, Stand ${zeitpunkt(daten.listeGeladen)}`
    : daten.code ? "Noch keine Projekte geladen." : "";
  $("hinweis-start").hidden = !!daten.code;
  $("hinweis-start").textContent = "Bitte zuerst den persönlichen Link antippen, den du vom Büro bekommen hast.";
  $("taetigkeiten").replaceChildren(...[...new Set(daten.eintraege.map((e) => e.taetigkeit).filter(Boolean).reverse())].slice(0, 15)
    .map((t) => { const o = el("option"); o.value = t; return o; }));
  if (!projekt) treffer();
  listenZeichnen();
  // Hinweis am Reiter: ein Plan, den diese App noch nicht oder noch nicht unterschrieben gesehen hat
  $("monat-neu").hidden = !Object.entries(daten.plaene).some(([m, stand]) => stand !== daten.monate[m]?.plan?.stand || !daten.monate[m].unterschrieben);
  if (!$("s-monat").hidden) monatZeichnen();
}
for (const k of document.querySelectorAll("nav button")) k.onclick = () => zeige(k.dataset.ziel);

// Beim Zurückkehren: Datum nachziehen (nach Mitternacht) und eine ältere Projektliste still auffrischen
const veraltet = () => daten.code && navigator.onLine && Date.now() - Date.parse(daten.listeGeladen || 0) > 3600e3;
let tag = L.heute();
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  if (veraltet()) aktualisieren(true);
  if (tag === L.heute()) return;
  if (!bearbeitet && !projekt && $("datum").value === tag) formularLeeren();
  artZeigen();
  tag = L.heute();
});

async function technik() {
  const fest = await navigator.storage?.persist?.().catch(() => false);
  let offline = "nein";
  if ("serviceWorker" in navigator) {
    try {
      await navigator.serviceWorker.register("sw.js");
      await navigator.serviceWorker.ready;
      const da = await Promise.all(["./", "style.css", "app.js", "logik.js"].map((d) => caches.match(d)));
      if (da.every(Boolean)) offline = "ja";
    } catch { /* bleibt nein */ }
  }
  $("technik").textContent = `Version ${VERSION}. Offline bereit: ${offline}. Speicher geschützt: ${fest ? "ja" : "nein"}.`;
}
$("art").replaceChildren(...L.ARTEN.map((a) => { const o = el("option", a); o.value = a; return o; }));
formularLeeren();
zeichnen();
zeige(daten.code && daten.projekte.length ? "erfassen" : "einstellungen");
if (location.hash) linkAusAdresse(); else if (veraltet()) aktualisieren(true);
technik();
