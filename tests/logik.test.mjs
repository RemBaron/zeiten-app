import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../logik.js";

test("Projektliste aus dem Büroprogramm", () => {
  const p = L.projekteLesen('\uFEFFProjektnummer;Bezeichnung;Kunde\r\n007;Müllanlage;"Bau; ""Süd"" GmbH"\r\nP-2026-001;Halle 3;\r\n');
  assert.deepEqual(p, [{ nr: "007", bezeichnung: "Müllanlage", kunde: 'Bau; "Süd" GmbH' }, { nr: "P-2026-001", bezeichnung: "Halle 3", kunde: "" }]);
  assert.throws(() => L.projekteLesen("Name;Ort\nA;B"), /keine Projektliste/);
  assert.throws(() => L.projekteLesen("Projektnummer;Bezeichnung;Kunde\r\n"), /kein Projekt/);
  assert.throws(() => L.projekteLesen(""), /keine Projektliste/);
});
test("Arbeitszeit", () => {
  assert.equal(L.arbeitsminuten("07:00", "16:15", 45), 510);
  assert.equal(L.arbeitsminuten("22:00", "06:00", 30), 450);
  assert.throws(() => L.arbeitsminuten("07:00", "07:30", 30), /Pause/);
  assert.throws(() => L.arbeitsminuten("07:00", "07:00"), /gleich/);
  assert.throws(() => L.arbeitsminuten("", "07:00"), /Beginn/);
  assert.equal(L.stundenText(510), "8,50");
  assert.equal(L.stundenText(500), "8,33");
});
test("Überschneidung", () => {
  const e = [{ id: "a", datum: "2026-12-01", von: "07:00", bis: "12:00" }];
  const neu = (von, bis, mehr) => ({ id: "b", datum: "2026-12-01", von, bis, ...mehr });
  assert.ok(L.ueberschneidung(e, neu("11:00", "13:00")));
  assert.ok(!L.ueberschneidung(e, neu("12:00", "13:00")));
  assert.ok(!L.ueberschneidung(e, neu("11:00", "13:00", { datum: "2026-12-02" })));
  assert.ok(!L.ueberschneidung(e, neu("11:00", "13:00", { id: "a" })));
});
test("Link, Stand und Datum", () => {
  const s = "AKfy_-" + "x".repeat(40), c = "0a".repeat(32);
  assert.deepEqual(L.linkLesen(` https://x.de/app/#s=${s}&c=${c} `), { server: s, code: c });
  for (const f of ["", "abc", `#s=${s}`, `#s=${s}&c=zz`, `#s=../${s}&c=${c}`]) assert.equal(L.linkLesen(f), null);
  const jetzt = new Date("2026-12-26T10:00:00.000Z");
  assert.equal(L.neuerStand("", jetzt), "2026-12-26T10:00:00.000Z");
  assert.equal(L.neuerStand("2026-12-26T11:00:00.000Z", jetzt), "2026-12-26T11:00:00.001Z");
  assert.equal(L.heute(new Date(2026, 11, 26, 0, 30)), "2026-12-26");
});
test("Konflikte mit Abwesenheiten", () => {
  const u = { id: "u", art: "Urlaub", datum: "2026-12-01", bisDatum: "2026-12-04" }, a = { id: "a", art: "Arbeit", datum: "2026-12-02", von: "07:00", bis: "12:00" };
  assert.equal(L.konflikt([u], a), u); assert.equal(L.konflikt([a], u), a);
  assert.ok(!L.konflikt([{ ...u, geloescht: true }], a)); assert.ok(!L.konflikt([u], { ...a, datum: "2026-12-05" }));
  const halb = { id: "h", art: "Krank", datum: "2026-12-02", halb: true };
  assert.ok(!L.konflikt([halb], a)); assert.ok(!L.konflikt([a], halb)); assert.equal(L.konflikt([u], halb), u);
});
test("Zum Senden", () => {
  assert.equal(L.zumSenden({ id: "1", art: "Urlaub", datum: "2026-12-01", geloescht: true }).art, "Gelöscht");
});
test("Projektsuche", () => {
  const p = [{ nr: "1", bezeichnung: "Halle", kunde: "Süd" }, { nr: "2", bezeichnung: "Keller", kunde: "Süd" }];
  assert.deepEqual(L.projekteSuchen(p, "süd kell").map((x) => x.nr), ["2"]);
  assert.deepEqual(L.projekteSuchen(p, "", ["2"]).map((x) => x.nr), ["2", "1"]);
});
test("Uhrzeit eintippen und auf Viertelstunden runden", () => {
  for (const [ein, aus] of [["7", "07:00"], ["715", "07:15"], ["1630", "16:30"], ["7:5", "07:05"], ["7.30", "07:30"], [" 24:00 ", "00:00"], ["", ""]]) assert.equal(L.uhrzeit(ein), aus);
  for (const f of ["25", "7:60", "abc", "24:15", "7:", "12345"]) assert.throws(() => L.uhrzeit(f), /keine Uhrzeit/);
  for (const [ein, aus, ende] of [["07:07", "07:00"], ["07:08", "07:15"], ["07:53", "08:00"], ["23:55", "23:45"], ["23:55", "00:00", true], ["", ""]]) assert.equal(L.viertel(ein, ende), aus);
});
test("Monate und Sperre", () => {
  assert.equal(L.monatPlus("2026-12", 1), "2027-01"); assert.equal(L.monatPlus("2027-01", -1), "2026-12");
  const u = { datum: "2026-12-21", bisDatum: "2027-01-08" };
  assert.deepEqual(L.monateVon(u), ["2026-12", "2027-01"]); assert.deepEqual(L.monateVon({ datum: "2026-12-31" }), ["2026-12"]);
  assert.equal(L.gesperrt({ "2027-01": { abgeschlossen: "31.01.2027" } }, u), "2027-01"); assert.equal(L.gesperrt({ "2027-01": { abgeschlossen: "" } }, u), "");
  assert.equal(L.gesperrt({ "2026-12": { plan: {} } }, u), "2026-12"); assert.equal(L.monatText("2026-12"), "Dezember 2026");
});
test("Unterschrift ist mehr als ein Punkt", () => {
  assert.ok(!L.genug([])); assert.ok(!L.genug([[[1, 1]], [[500, 2]]])); assert.ok(L.genug([[[100, 100], [300, 50], [500, 200]]]));
});
