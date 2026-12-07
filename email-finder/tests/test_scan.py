import sys, unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import scan

SITE = {
    "https://pelda.hu/": """<html><head><meta charset="utf-8"></head><body>
        <nav><a href="/rolunk">Rólunk</a> <a href="/impresszum">Impresszum</a> <a href="https://facebook.com/x">FB</a>
        <a href="/blog">Blog</a></nav><p>Szoftverfejlesztés KKV-knak.</p>
        <footer>Írjon nekünk: <a href="mailto:info@pelda.hu">info@pelda.hu</a></footer></body></html>""",
    "https://pelda.hu/impresszum": """<html><body><h1>Impresszum</h1>
        <p>Cégnév: Példa Szoftver Kft.<br>Székhely: 1111 Budapest, Fő utca 1.<br>
        Cégjegyzékszám: 01-09-123456<br>Adószám: 12345678-2-43<br>
        Képviseli: Dr. Kovács János ügyvezető<br>Tárhelyszolgáltató: Valami Hosting Zrt.</p></body></html>""",
    "https://pelda.hu/rolunk": """<html><body><h2>Csapatunk</h2>
        <div class="card"><h3>Nagy Eszter</h3><p>Kereskedelmi igazgató</p>
        <p>nagy.eszter [kukac] pelda [pont] hu</p></div>
        <div class="card"><h3>Szabó Péter</h3><p>CTO</p></div>
        <script>var x = "Fake Name ügyvezető";</script></body></html>""",
    "https://pelda.hu/robots.txt": "User-agent: *\nDisallow: /blog\n",
}


def fake_fetch(url):
    body = SITE.get(url)
    return (url, body) if body else None


class ScanTest(unittest.TestCase):
    def setUp(self):
        self.res = scan.scan_domain("pelda.hu", fetch=fake_fetch, delay=0)

    def test_people_and_roles(self):
        people = {p["name"]: p["role"] for p in self.res["people"]}
        self.assertEqual(people.get("Kovács János", "").lower(), "ügyvezető")
        self.assertIn("Nagy Eszter", people)
        self.assertEqual(people.get("Szabó Péter"), "CTO")
        self.assertNotIn("Fake Name", people)
        self.assertFalse(any("ügyvezető" in n for n in people), people)

    def test_more_phrasings(self):
        txt = ("Ügyvezető: Tóth Anna\nAdatkezelő neve: Példa Kft.\nKapcsolattartó: Horváth Gábor\n"
               "Budapest Fő Utca\nKiss Béla, a cég alapítója\nManaging Director - John Smith\n"
               "Weboldalt készítette: Webstúdió Bt")
        names = [p["name"] for p in scan.extract_people(txt)]
        self.assertEqual(sorted(names), ["Horváth Gábor", "John Smith", "Kiss Béla", "Tóth Anna"])

    def test_company_ids_and_emails(self):
        self.assertEqual(self.res["cg"], "01-09-123456")
        self.assertEqual(self.res["tax"], "12345678-2-43")
        self.assertIn("nagy.eszter@pelda.hu", self.res["emails"])
        self.assertIn("info@pelda.hu", self.res["emails"])

    def test_pattern_learned_and_applied(self):
        self.assertEqual(self.res["pattern"], "{l}.{f}")
        self.assertEqual(scan.people_rows(self.res)[0]["name"], "Kovács János")  # ügyvezető elöl
        rows = {r["name"]: r for r in scan.people_rows(self.res)}
        self.assertEqual(rows["Nagy Eszter"]["email"], "nagy.eszter@pelda.hu")
        self.assertEqual(rows["Nagy Eszter"]["confidence"], 95)
        self.assertEqual(rows["Kovács János"]["email"], "kovacs.janos@pelda.hu")
        self.assertEqual(rows["Kovács János"]["confidence"], 75)
        self.assertEqual(rows["Szabó Péter"]["email"], "szabo.peter@pelda.hu")
        self.assertEqual(rows["Kovács János"]["generic_emails"], "info@pelda.hu")

    def test_robots_respected(self):
        self.assertFalse(any("/blog" in p for p in self.res["pages"]))

    def test_split_name_orders(self):
        self.assertEqual(scan.split_name("Kovács János"), ("János", "Kovács"))
        self.assertEqual(scan.split_name("János Kovács"), ("János", "Kovács"))
        self.assertEqual(scan.split_name("John Smith"), ("Smith", "John"))  # ismeretlen: magyar sorrendet feltételez

    def test_no_people_falls_back_to_generic(self):
        site = {"https://ures.hu/": '<a href="mailto:hello@ures.hu">x</a>'}
        res = scan.scan_domain("ures.hu", fetch=lambda u: (u, site[u]) if u in site else None, delay=0)
        rows = scan.people_rows(res)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["email"], "hello@ures.hu")

    def test_unreachable(self):
        res = scan.scan_domain("nincs.hu", fetch=lambda u: None, delay=0)
        self.assertEqual(scan.people_rows(res)[0]["method"], "a weboldal nem érhető el")

    def test_infer_pattern(self):
        self.assertEqual(scan.infer_pattern("kovacs.janos"), "{l}.{f}")
        self.assertEqual(scan.infer_pattern("janos.kovacs"), "{f}.{l}")
        self.assertIsNone(scan.infer_pattern("info"))


if __name__ == "__main__":
    unittest.main()
