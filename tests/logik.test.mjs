import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../logik.js";

test("Projektliste aus dem Büroprogramm", () => {
  const p = L.projekteLesen('\uFEFFProjektnummer;Bezeichnung;Kunde\r\n007;Müllanlage;"Bau; ""Süd"" GmbH"\r\nP-2026-001;Halle 3;\r\n');
  assert.deepEqual(p, [{ nr: "007", bezeichnung: "Müllanlage", kunde: 'Bau; "Süd" GmbH' }, { nr: "P-2026-001", bezeichnung: "Halle 3", kunde: "" }]);
  assert.throws(() => L.projekteLesen("Name;Ort\nA;B"), /keine Projektliste/);
  assert.throws(() => L.projekteLesen("Projektnummer;Bezeichnung;Kunde\r\n"), /kein Projekt/);
  assert.throws(() => L.projekteLesen(""), /keine Projektliste/);
  assert.equal(L.dekodieren(new Uint8Array([0x4d, 0xfc])), "Mü");
  assert.equal(L.dekodieren(new TextEncoder().encode("Mü")), "Mü");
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
test("Datei fürs Büro", () => {
  const t = L.zeitenCsv([{ id: "2", datum: "2026-12-02", nr: "007", von: "07:00", bis: "12:00", pause: 0, taetigkeit: "Rohre; DN 50", bemerkung: "a\nb" },
    { id: "1", datum: "2026-12-01", nr: "007", von: "07:00", bis: "16:00", pause: 30, taetigkeit: "", bemerkung: "" }], "MM");
  assert.equal(t, "\uFEFFKennung;Mitarbeiter;Datum;Projektnummer;Von;Bis;Pause;Stunden;Tätigkeit;Bemerkung\r\n"
    + "1;MM;01.12.2026;007;07:00;16:00;30;8,50;;\r\n" + '2;MM;02.12.2026;007;07:00;12:00;0;5,00;"Rohre; DN 50";a b\r\n');
  assert.equal(L.dateiname("Müller, Max", new Date(2026, 11, 26, 7, 5, 9)), "Zeiten_Müller-Max_2026-12-26_070509.csv");
  assert.equal(L.heute(new Date(2026, 11, 26, 0, 30)), "2026-12-26");
});
test("Projektsuche", () => {
  const p = [{ nr: "1", bezeichnung: "Halle", kunde: "Süd" }, { nr: "2", bezeichnung: "Keller", kunde: "Süd" }];
  assert.deepEqual(L.projekteSuchen(p, "süd kell").map((x) => x.nr), ["2"]);
  assert.deepEqual(L.projekteSuchen(p, "", ["2"]).map((x) => x.nr), ["2", "1"]);
});
