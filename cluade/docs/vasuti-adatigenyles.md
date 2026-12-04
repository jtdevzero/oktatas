# Vasúti adatigénylés – levélminták

A dashboardra csak engedélyezett, dokumentált forrásból kerülhet vasúti késésadat. Az alábbi szövegek ehhez kérnek hozzáférést.

* **MÁV:** először töltsd ki a GTFS-igénybejelentő űrlapot: https://www.mavcsoport.hu/gtfs-igenybejelento. A megjegyzés rovatba, vagy külön e-mailben az ügyfélszolgálatnak / adatgazdának, menjen az 1. levél.
* **GYSEV:** a 2. levél a GYSEV ügyfélszolgálatának (elérhetőség: https://gysev.hu/).

A `[…]` közötti részeket töltsd ki. Ha a válaszban API-kulcsot kapsz, **ne írd be a repóba**. Vedd fel GitHub-titokként (Settings → Secrets and variables → Actions), és szólj, hogy beépítsem.

---

## 1. levél – MÁV-csoport

**Tárgy:** Nyílt adathozzáférés kérése – GTFS menetrend és valós idejű késésadat, nem kereskedelmi utastájékoztató felülethez

Tisztelt Hölgyem / Uram!

[Név] vagyok. Egy nem kereskedelmi, magyar nyelvű közlekedési információs oldalt üzemeltetek (https://jtdevzero.github.io/oktatas/cluade/). Az oldal Budapest közlekedési helyzetéről ad áttekintést: időjárás, közúti korlátozások, hajózási hirdetmények, repülőjáratok. Szeretném kiegészíteni az országos vasúti közlekedés késési helyzetével.

Kérem, szíveskedjenek hozzáférést biztosítani az alábbiakhoz:

1. **GTFS menetrendi adatbázis.** A GTFS-igénybejelentő űrlapot kitöltöttem / ezzel egy időben töltöm ki.
2. **Valós idejű késésadat** (például GTFS-Realtime *TripUpdates*, vagy más, harmadik fél számára engedélyezett API), amely vonatonként tartalmazza a vonatszámot, a viszonylatot és az aktuális késést, az adat időbélyegével együtt.
3. Ha ilyen nyilvános interfész jelenleg nincs: **írásos engedélyt** arra, hogy a MÁV utastájékoztató felületei (vonatinfo.mav.hu, MÁV+ / mavplusz.hu) által használt adatkapcsolatot alacsony gyakorisággal lekérdezzem. A lekérdezés legfeljebb 10 percenként, egyetlen kéréssel történne, azonosítható User-Agent mellett. Az adatot összesítve, a MÁV mint forrás megjelölésével és az adat időpontjával tenném közzé.

A tervezett felhasználás:
* kb. 10 percenkénti frissítés egy automatikus ügynökkel (GitHub Actions);
* megjelenítés: a jelentősen késő vonatok listája (vonatszám, viszonylat, késés, az adat időpontja), valamint összesített mutatók;
* a forrás megjelölése, és a MÁV által előírt feltételek (licenc, attribúció, frissítési korlátok) betartása;
* az adatok továbbértékesítése, kereskedelmi célú felhasználása nincs tervben.

Kérdéseim:
* Milyen felhasználási feltételek és licenc vonatkoznak az adatokra?
* Tartalmazza-e az adat a GYSEV által üzemeltetett vonatokat is?
* Van-e lekérdezési korlát, illetve szükséges-e API-kulcs?

Válaszukat előre is köszönöm.

Üdvözlettel:
[Név]
[E-mail-cím]
[Telefonszám – opcionális]

---

## 2. levél – GYSEV

**Tárgy:** Valós idejű késésadat elérhetősége nem kereskedelmi utastájékoztató felülethez

Tisztelt Hölgyem / Uram!

[Név] vagyok. Egy nem kereskedelmi, magyar nyelvű közlekedési információs oldalt üzemeltetek (https://jtdevzero.github.io/oktatas/cluade/), amelyen az országos vasúti késési helyzetet is szeretném bemutatni, a GYSEV vonataival együtt.

Szeretném megkérdezni:
1. Elérhető-e a GYSEV menetrendje GTFS formátumban, illetve a valós idejű késésadat (például GTFS-Realtime vagy más, harmadik fél számára engedélyezett API)?
2. Ha igen, milyen feltételekkel (licenc, attribúció, lekérdezési gyakoriság, API-kulcs)?
3. Ha a GYSEV-vonatok adatai a MÁV adatszolgáltatásában is megtalálhatók, melyik forrást javasolják?

Az adatot legfeljebb 10 percenként kérdezném le, a GYSEV mint forrás és az adat időpontjának feltüntetésével, kereskedelmi felhasználás nélkül.

Köszönöm a segítségüket.

Üdvözlettel:
[Név]
[E-mail-cím]
