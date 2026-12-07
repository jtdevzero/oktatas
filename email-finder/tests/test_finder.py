import sys, unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import finder


class T(unittest.TestCase):
    def test_normalize(self):
        self.assertEqual(finder.normalize("Szőke-Nagy"), "szokenagy")
        self.assertEqual(finder.normalize(" Ádám "), "adam")

    def test_clean_domain(self):
        self.assertEqual(finder.clean_domain("https://www.Ceg.hu/rolunk"), "ceg.hu")
        self.assertEqual(finder.clean_domain("info@ceg.hu"), "ceg.hu")

    def test_candidates(self):
        c = finder.candidates("János", "Kovács", "ceg.hu")
        self.assertEqual(c[0], "janos.kovacs@ceg.hu")
        self.assertIn("jkovacs@ceg.hu", c)
        self.assertEqual(len(c), len(set(c)))

    def test_find_without_mx(self):
        with mock.patch.object(finder, "mx_records", return_value=[]):
            r = finder.find("János", "Kovács", "nincs.invalid", None)
        self.assertEqual(r.email, "")
        self.assertFalse(r.mx_ok)

    def test_find_dns_failure_still_guesses(self):
        with mock.patch.object(finder, "mx_records", return_value=None):
            r = finder.find("János", "Kovács", "ceg.hu", None)
        self.assertEqual((r.email, r.confidence), ("janos.kovacs@ceg.hu", 20))
        self.assertIn("nem sikerült", r.note)

    def test_find_pattern(self):
        with mock.patch.object(finder, "mx_records", return_value=["aspmx.l.google.com"]):
            r = finder.find("János", "Kovács", "ceg.hu", None)
        self.assertEqual((r.email, r.method, r.provider), ("janos.kovacs@ceg.hu", "minta", "Google Workspace"))

    def test_find_hunter(self):
        with mock.patch.object(finder, "mx_records", return_value=["mx.ceg.hu"]), \
             mock.patch.object(finder, "hunter_get", return_value={"email": "jkovacs@ceg.hu", "score": 91}):
            r = finder.find("János", "Kovács", "ceg.hu", "kulcs")
        self.assertEqual((r.email, r.confidence, r.method), ("jkovacs@ceg.hu", 91, "hunter"))


if __name__ == "__main__":
    unittest.main()
