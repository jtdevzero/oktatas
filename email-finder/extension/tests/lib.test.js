import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../lib.js";

const json = (data, status = 200) => ({ ok: status < 400, status, json: async () => data });

test("splitName: magyar és nyugati sorrend, titulusok", () => {
  assert.deepEqual(L.splitName("Kovács János"), { first: "János", last: "Kovács" });
  assert.deepEqual(L.splitName("János Kovács"), { first: "János", last: "Kovács" });
  assert.deepEqual(L.splitName("Dr. Szőke-Nagy Ádám, MBA"), { first: "Ádám", last: "Szőke-Nagy" });
  assert.deepEqual(L.splitName("John Smith (he/him) 🚀"), { first: "John", last: "Smith" });
});

test("candidates és normalize", () => {
  const c = L.candidates("Ádám", "Szőke-Nagy", "ceg.hu");
  assert.equal(c[0], "adam.szokenagy@ceg.hu");
  assert.ok(c.includes("aszokenagy@ceg.hu"));
  assert.equal(new Set(c).size, c.length);
});

test("companySlug és parseCompanyLine", () => {
  assert.equal(L.companySlug("Példa Szoftver Kft."), "peldaszoftver");
  assert.deepEqual(L.parseCompanyLine("Példa Kft; https://www.pelda.hu/rolunk"), { company: "Példa Kft", domain: "pelda.hu" });
  assert.deepEqual(L.parseCompanyLine("masik.com"), { company: "", domain: "masik.com" });
  assert.deepEqual(L.parseCompanyLine("Harmadik Zrt"), { company: "Harmadik Zrt", domain: "" });
  assert.equal(L.parseCompanyLine("   "), null);
});

test("findEmail mintából, ha nincs kulcs", async () => {
  const f = async url => json({ Status: 0, Answer: [{ type: 15, data: "1 aspmx.l.google.com." }] });
  const r = await L.findEmail({ first: "János", last: "Kovács", domain: "minta1.hu" }, f);
  assert.equal(r.email, "janos.kovacs@minta1.hu");
  assert.equal(r.method, "minta");
  assert.equal(r.provider, "Google Workspace");
  assert.equal(r.confidence, 40);
});

test("findEmail: nincs MX → nincs cím", async () => {
  const f = async () => json({ Status: 3 });
  const r = await L.findEmail({ first: "János", last: "Kovács", domain: "nincs-mx.hu" }, f);
  assert.equal(r.email, "");
  assert.match(r.note, /nem fogad levelet/);
});

test("findEmail Hunterrel, cégnévből domain", async () => {
  const f = async url => url.includes("hunter")
    ? json({ data: { email: "jkovacs@pelda.hu", score: 93, domain: "pelda.hu", verification: { status: "valid" } } })
    : json({ Status: 0, Answer: [{ type: 15, data: "10 pelda-hu.mail.protection.outlook.com." }] });
  const r = await L.findEmail({ first: "János", last: "Kovács", company: "Példa Kft", key: "k" }, f);
  assert.equal(r.email, "jkovacs@pelda.hu");
  assert.equal(r.domain, "pelda.hu");
  assert.equal(r.provider, "Microsoft 365");
  assert.match(r.note, /valid/);
});

test("findPeople: szűrés, vezetők előre", async () => {
  let called = "";
  const f = async url => { called = url; return json({ data: { organization: "Példa", domain: "pelda.hu", pattern: "{first}.{last}", emails: [
    { value: "a@pelda.hu", first_name: "Anna", last_name: "Kiss", position: "Marketing specialist", confidence: 95 },
    { value: "b@pelda.hu", first_name: "Béla", last_name: "Nagy", position: "Ügyvezető igazgató", confidence: 80, linkedin: "nagybela" },
    { value: "c@pelda.hu", first_name: "Csaba", last_name: "Tóth", position: "Sales Director", confidence: 70 },
  ] } }); };
  const all = await L.findPeople({ domain: "pelda.hu", seniority: ["executive"], department: ["management"], key: "k" }, f);
  assert.match(called, /seniority=executive/);
  assert.match(called, /department=management/);
  assert.match(called, /type=personal/);
  assert.equal(all.people[0].email, "b@pelda.hu");
  assert.equal(all.people[0].linkedin, "https://www.linkedin.com/in/nagybela");
  const kw = await L.findPeople({ domain: "pelda.hu", keywords: "director, ügyvezető", key: "k" }, f);
  assert.deepEqual(kw.people.map(p => p.email), ["b@pelda.hu", "c@pelda.hu"]);
});

test("Hunter hiba érthető üzenettel", async () => {
  const f = async () => json({ errors: [{ details: "You have reached your monthly quota" }] }, 429);
  await assert.rejects(L.findPeople({ domain: "x.hu", key: "k" }, f), /monthly quota/);
});

test("tiltólista és CSV", () => {
  assert.ok(L.isSuppressed("a@ceg.hu", "ceg.hu", ["ceg.hu"]));
  assert.ok(L.isSuppressed("a@ceg.hu", "", ["a@ceg.hu"]));
  assert.ok(!L.isSuppressed("a@ceg.hu", "ceg.hu", ["masik.hu"]));
  const csv = L.toCSV([{ name: 'Kiss "Anna"', note: "a;b" }]);
  assert.ok(csv.startsWith("﻿name;note\r\n"));
  assert.ok(csv.includes('"Kiss ""Anna"""'));
});

test("searchLinks", () => {
  const l = L.searchLinks("Példa Kft");
  assert.match(l.linkedin, /^https:\/\/www\.linkedin\.com\/search\/results\/people\/\?keywords=/);
  assert.match(decodeURIComponent(l.google), /site:linkedin\.com\/in "Példa Kft"/);
});
