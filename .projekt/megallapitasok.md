# Megállapítások

- A repó neve „oktatas”, de oktatási tartalom nincs benne. Két játék (Néma Állomás, Istenek Ostroma) és három közlekedési figyelő van benne.
- A közlekedési figyelőből három változat fut: a gyökér `index.html` (Codex, kézzel frissítve, 2026-12-05 óta áll), a `figyelo/` és a `cluade/`. Az utóbbi kettőnek saját GitHub Actions ügynöke van, amely kb. 10 percenként közvetlenül a main ágra commitol. Ez nem a projektvezető ügynök műve, és nem is érinti. A PR-ágakat merge előtt frissíteni kell, mert a main gyorsan halad.
- A `cluade` mappanév szándékos (a README is így hívja), nem elírás.
- A git-napló utolsó ~30 commitja szinte csak adatfrissítés. A tényleges fejlesztés a lezárt PR-ekben (#2–#20, mind a Néma Állomás) és a közvetlen main-commitokban van (Istenek Ostroma).
- A Néma Állomás mentése verziózott (`SAVE_VERSION = 1`). Ha a verzió eltér, a mentés alapértékekre áll vissza, vagyis verzióemelésnél a játékos haladása elveszik. Ezért ehhez nem szabad automatikusan hozzányúlni.
- A nagyítás tiltása (`user-scalable=no`) a játékokban szándékos döntés volt (v18, telefonos visszajelzés alapján).
- A `jatek-verziok/` minden verziót teljes másolatként tárol (`uj-verzio.sh`), a 19 verzió kb. 61 MB.
- Döntés: a kiadási definíció elsősorban a Néma Állomásra vonatkozik, mert erre jutott a legtöbb PR. Ezt JT hagyja jóvá.
