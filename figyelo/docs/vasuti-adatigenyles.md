# Vasúti késésadatok – adatigénylési levélminták

A dashboard vasúti szekciója addig a korlátot mutatja, amíg nincs engedélyezett adatforrás. Az alábbi leveleket a saját nevedben küldd el; kulcsot vagy jelszót soha ne tegyél a repóba vagy csevegésbe, csak a repó *Settings → Secrets and variables → Actions* menüjébe.

## 1. MÁV-csoport

Címzett: a MÁV GTFS-igénylő űrlapja (https://www.mavcsoport.hu/gtfs-igenybejelento), illetve az ügyfélszolgálat (https://www.mavcsoport.hu/kapcsolat).

**Tárgy:** Adatigénylés – valós idejű késésadatok (GTFS-RT) nem kereskedelmi, tájékoztató célú felhasználásra

Tisztelt MÁV-csoport!

Egy nem kereskedelmi, nyilvános, budapesti közlekedési tájékoztató oldalt üzemeltetek (https://jtdevzero.github.io/oktatas/figyelo/). Az oldal kizárólag engedélyezett forrásból származó adatot jelenít meg, a forrás és az adat időpontjának feltüntetésével.

Szeretném megkérdezni:

1. Elérhető-e a személyszállító vonatok valós idejű késésadata dokumentált formában (GTFS-RT TripUpdates vagy más API)? Ha igen, milyen feltételekkel és hogyan igényelhető hozzáférés?
2. Ha nincs ilyen szolgáltatás, adnak-e írásos engedélyt a vonatinfo.mav.hu mögötti adatok ritka (kb. 10 percenkénti), azonosítható klienssel történő lekérdezésére?
3. Milyen forrásmegjelölést és felhasználási feltételeket kérnek?

A tervezett használat: kb. 10 percenként egy lekérdezés a budapesti fejpályaudvarok (Keleti, Nyugati, Déli) érkező és induló vonataira; a 30 percet meghaladó késések összesített megjelenítése. Engedély nélkül semmilyen belső végpontot nem használok.

Köszönettel:
[név, e-mail]

## 2. GYSEV Zrt.

Címzett: https://www.gysev.hu/ – ügyfélszolgálat / kapcsolat.

**Tárgy:** Adatigénylés – valós idejű késésadatok nem kereskedelmi tájékoztató oldalhoz

Tisztelt GYSEV Zrt.!

Egy nem kereskedelmi, nyilvános közlekedési tájékoztató oldalt üzemeltetek (https://jtdevzero.github.io/oktatas/figyelo/). Szeretném megkérdezni, hogy elérhető-e a GYSEV vonatainak valós idejű késésadata dokumentált, gépileg olvasható formában (pl. GTFS-RT), illetve milyen feltételekkel és forrásmegjelöléssel használható fel. Engedély nélkül semmilyen belső végpontot nem használok.

Köszönettel:
[név, e-mail]

## Ha megjön az engedély

Jelezd, és a kulcsot add meg repótitokként (javasolt név: `MAV_API_KEY`, `GYSEV_API_KEY`). Ezután bővíthető az ügynök egy `rail` csoporttal; a légi késésekkel csak azonos kör, időszak és mérési mód mellett vethető össze.
