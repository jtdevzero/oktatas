import test from "node:test";
import assert from "node:assert/strict";
import * as S from "../scan.js";

const SITE = {
  "https://pelda.hu/": `<html><body><nav><a href="/rolunk">Rólunk</a> <a href="/impresszum">Impresszum</a>
    <a href="https://facebook.com/x">FB</a> <a href="/blog">Blog</a></nav>
    <footer>Írjon: <a href="mailto:info@pelda.hu">info@pelda.hu</a></footer></body></html>`,
  "https://pelda.hu/impresszum": `<h1>Impresszum</h1><p>Cégnév: Példa Szoftver Kft.<br>Cégjegyzékszám: 01-09-123456<br>
    Adószám: 12345678-2-43<br>Képviseli: Dr. Kov&aacute;cs János ügyvezető<br>Tárhelyszolgáltató: Valami Hosting Zrt.</p>`,
  "https://pelda.hu/rolunk": `<h2>Csapatunk</h2><div><h3>Nagy Eszter</h3><p>Kereskedelmi igazgató</p>
    <p>nagy.eszter [kukac] pelda [pont] hu</p></div><div><h3>Szabó Péter</h3><p>CTO</p></div>
    <script>var x = "Fake Name ügyvezető";</script>`,
  "https://pelda.hu/robots.txt": "User-agent: *\nDisallow: /blog\n",
};
const fakeFetch = async url => (SITE[url] ? [url, SITE[url]] : null);

test("scanDomain: nevek, szerepek, azonosítók, minta", async () => {
  const res = await S.scanDomain("pelda.hu", { fetchFn: fakeFetch, delay: 0 });
  const people = Object.fromEntries(res.people.map(p => [p.name, p.role]));
  assert.equal(people["Kovács János"].toLowerCase(), "ügyvezető");
  assert.equal(people["Nagy Eszter"], "Kereskedelmi igazgató");
  assert.equal(people["Szabó Péter"], "CTO");
  assert.ok(!Object.keys(people).some(n => /Fake|ügyvezető/.test(n)));
  assert.equal(res.cg, "01-09-123456");
  assert.equal(res.tax, "12345678-2-43");
  assert.equal(res.pattern, "{l}.{f}");
  assert.ok(!res.pages.some(p => p.includes("/blog")), "robots.txt");
  assert.equal(S.peopleRows(res)[0].name, "Kovács János"); // ügyvezető elöl
  const rows = Object.fromEntries(S.peopleRows(res).map(r => [r.name, r]));
  assert.equal(rows["Nagy Eszter"].email, "nagy.eszter@pelda.hu");
  assert.equal(rows["Nagy Eszter"].confidence, 95);
  assert.equal(rows["Kovács János"].email, "kovacs.janos@pelda.hu");
  assert.equal(rows["Kovács János"].confidence, 75);
  assert.deepEqual(rows["Kovács János"].generic, ["info@pelda.hu"]);
});

test("extractPeople: további megfogalmazások", () => {
  const txt = "Ügyvezető: Tóth Anna\nAdatkezelő neve: Példa Kft.\nKapcsolattartó: Horváth Gábor\nBudapest Fő Utca\n" +
    "Kiss Béla, a cég alapítója\nManaging Director - John Smith\nWeboldalt készítette: Webstúdió Bt";
  assert.deepEqual(S.extractPeople(txt).map(p => p.name).sort(), ["Horváth Gábor", "John Smith", "Kiss Béla", "Tóth Anna"]);
});

test("nincs név → általános cím; elérhetetlen oldal", async () => {
  const site = { "https://ures.hu/": '<a href="mailto:hello@ures.hu">x</a>' };
  const res = await S.scanDomain("ures.hu", { fetchFn: async u => (site[u] ? [u, site[u]] : null), delay: 0 });
  assert.equal(S.peopleRows(res)[0].email, "hello@ures.hu");
  const none = await S.scanDomain("nincs.hu", { fetchFn: async () => null, delay: 0 });
  assert.equal(S.peopleRows(none)[0].method, "a weboldal nem érhető el");
});

test("segédfüggvények", () => {
  assert.equal(S.inferPattern("kovacs.janos"), "{l}.{f}");
  assert.equal(S.inferPattern("janos.kovacs"), "{f}.{l}");
  assert.deepEqual(S.splitHuName("Kovács János"), ["János", "Kovács"]);
  assert.deepEqual(S.robotsDisallow("User-agent: Googlebot\nDisallow: /x\nUser-agent: *\nDisallow: /admin\n"), ["/admin"]);
  assert.equal(S.deobfuscate("a.b (at) c (dot) hu"), "a.b@c.hu");
  assert.deepEqual(S.originsFor(["a.hu"]).length, 4);
});
