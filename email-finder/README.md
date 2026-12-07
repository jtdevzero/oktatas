# Email-cím kereső hidegmegkereséshez

Névből és cég domainből megtalálja a valószínű céges email címet. A LinkedInről nem tölt le semmit:
a neveket és a cégeket te adod meg (kézzel vagy CSV-ben), így nem sérted a LinkedIn felhasználási feltételeit.

## Hogyan dolgozik

1. **Hunter API** (ha a `HUNTER_API_KEY` be van állítva): a Hunter megkeresi és ellenőrzi a címet, és 0–100 közötti pontszámot ad.
2. **Mintából becsülve** (ha nincs kulcs, vagy a Hunter nem talált címet): a gyakori minták közül a legvalószínűbbet adja vissza
   (`janos.kovacs@`, `janoskovacs@`, `jkovacs@` …), mellette pedig 3 alternatívát. A magyar ékezeteket eltávolítja.
3. **MX ellenőrzés:** megnézi, fogad-e levelet a domain. Ha nem, nem ad vissza címet.

Az SMTP-szervereket szándékosan nem kérdezi le közvetlenül: így kerülhető el, hogy feketelistára kerüljön az IP-d.
Az ellenőrzést bízd egy szolgáltatóra (Hunter, ZeroBounce stb.).

## Használat

Csak Python 3.10 vagy újabb kell, külső csomag nem. A `pip install dnspython` gyorsabb DNS-lekérdezést ad, de nem kötelező.

Egy személy:

```bash
python3 finder.py --first János --last Kovács --domain ceg.hu
```

CSV-ből (oszlopok: `first_name,last_name,domain[,linkedin_url]`, a magyar oszlopnevek is működnek):

```bash
python3 finder.py -i pelda.csv -o eredmeny.csv
```

Hunter-kulccsal (havonta 25 ingyenes keresés jár hozzá):

```bash
HUNTER_API_KEY=a_kulcsod python3 finder.py -i lista.csv
```

A kimeneti CSV oszlopai: email, megbízhatóság (`confidence`), módszer (`hunter` vagy `minta`), MX állapot,
levelezőszolgáltató (Google/Microsoft), alternatívák, megjegyzés, forrás, a lekérdezés időpontja.

**Ökölszabály:** a `minta` módszerrel kapott címek ellenőrizetlenek. Kiküldés előtt futtasd át őket egy ellenőrzőn,
különben megugrik a visszapattanó levelek aránya, és rontod a domained hírnevét.

## Vezetők keresése a cégek weboldaláról (ingyenes, Hunter nélkül)

```bash
python3 finder.py -c cegek.csv --scan -o vezetok.csv
```

Cégenként ezt csinálja:
1. Beolvassa a főoldalt, és az onnan linkelt vagy szokásos oldalakat: impresszum, kapcsolat, rólunk, csapat,
   adatkezelési tájékoztató. Legfeljebb 8 oldalt, betartja a `robots.txt`-t, és az oldalak között vár.
2. Kiszedi a vezetők nevét és szerepkörét („Ügyvezető: Kovács János”, „Képviseli: …”,
   „Kiss Béla, a cég alapítója”, csapatkártyák), a cégjegyzékszámot, az adószámot és a weboldalon szereplő
   email címeket (az olyan írásmódokat is, mint a `nev [kukac] ceg [pont] hu`).
3. A személyes címekből megtanulja a cég email mintáját. Ha például `nagy.eszter@` szerepel az oldalon,
   és Nagy Eszter is, akkor a minta `vezeteknev.keresztnev`.
4. Képezi a vezetők címét. Megbízhatóság:
   - **95%:** a cím szó szerint szerepel a weboldalon.
   - **75%:** a megtanult mintából képeztük.
   - **35%:** az alapmintából képeztük.

   Az ügyvezető kerül előre. Ha nem talál nevet, az általános címet (info@, office@) adja vissza.

Ha csak a cégnév van meg, a domaint a cégnévből próbálja kitalálni (`.hu`, `.com` …, MX alapján).
A 75%-os és a 35%-os címeket kiküldés előtt érdemes ellenőrzőn átfuttatni.

## Vezetők keresése céglistából Hunterrel (parancssor)

Bemenet egy CSV `company,domain` oszlopokkal (bármelyik maradhat üres, lásd `cegek-pelda.csv`):

```bash
HUNTER_API_KEY=a_kulcsod python3 finder.py -c cegek.csv -o vezetok.csv
```

Szűrők:
- `--seniority executive,senior`: szint
- `--department executive,management,sales`: terület
- `--keywords "ceo,ügyvezető,sales director"`: a beosztásban keresett szavak
- `--limit 10`: legfeljebb hány fő cégenként

A vezetői beosztásúak (CEO, ügyvezető, igazgató, founder …) kerülnek előre.
Hunter-kulcs nélkül a kimenet cégenként egy LinkedIn- és egy Google-keresési link, ezeket te nyitod meg.

## Chrome-bővítmény

Az `extension/` mappában van. Telepítés (fejlesztői módban):

1. Nyisd meg a `chrome://extensions` oldalt, és kapcsold be a **Fejlesztői módot** (jobb felső sarok).
2. Kattints a **Kicsomagolt bővítmény betöltése** gombra, és válaszd ki az `email-finder/extension` mappát.
3. Tűzd ki a bővítményt az eszköztárra, majd a ⚙ fülön add meg a Hunter API kulcsot (nem kötelező).

Fülek:
- **Profil:** ha megnyitott LinkedIn profilon kattintasz a bővítményre, kitölti a nevet és a céget
  (a magyar névsorrendet felismeri, a ⇄ gombbal megcserélheted). Az **Email keresése** gomb megadja a címet.
  Domain nélkül a Hunter vagy a cégnév alapján találja ki. Ha a cím csak alapmintából jött, a
  **Minta a cég weboldaláról** gomb átnézi a cég oldalát, és a megtanult mintával pontosítja a címet.
- **Vezetők:** cégek listája (soronként: `Cég Kft; ceg.hu`, csak domain vagy csak név). Két forrásból dolgozhat:
  - **Weboldal (alapértelmezett, ingyenes):** ugyanaz az impresszum- és kapcsolatkeresés, mint a `--scan`.
    Az első keresésnél a Chrome engedélyt kér a listában szereplő domainekhez, és csak azokhoz.
    Ha valamelyik sorban nincs domain, előbb kitalálja és kitölti, te ellenőrzöd, és újra kattintasz.
  - **Hunter:** szint- és területszűrővel cégenként visszaadja a releváns embereket. Kulcs nélkül keresési linkeket ad.
  Ha egy LinkedIn **cégoldalon** nyitod meg a bővítményt, a céget automatikusan hozzáadja a listához.
- **Lista:** a mentett kapcsolatok. Letöltheted őket CSV-ben (pontosvesszős, Excelben közvetlenül megnyitható).
- **⚙:** Hunter-kulcs és tiltólista. Mindkettő csak a böngésződben tárolódik (`chrome.storage.local`).

**Mit csinál és mit nem a LinkedInen:** csak az éppen megnyitott oldalt olvassa ki, és csak akkor,
amikor rákattintasz a bővítményre (`activeTab` jogosultság). Nem lapoz, nem nyit meg más profilokat,
és nem tölti le a keresési találatokat. A tömeges letöltés miatt a LinkedIn letiltja a fiókokat.
A vezetők listája a Hunter adatbázisából jön, nem a LinkedInről.

A LinkedIn időnként átalakítja az oldalt. Ha a név vagy a cég nem töltődik ki, írd be kézzel,
a kiolvasást pedig az `extension/extract.js` fájlban lehet javítani.

## Tiltólista

A `tiltolista.txt` fájlba soronként egy címet vagy domaint írhatsz. Az ezekre illeszkedő sorok kimaradnak az eredményből.
Ide kerüljön mindenki, aki leiratkozott vagy kérte, hogy ne keresd meg.

## Hidegmegkeresés és GDPR (röviden, nem jogi tanács)

- **Jogalap:** B2B megkeresésnél jellemzően a jogos érdek, ha az ajánlat összefügg a címzett munkakörével.
  Készíts róla rövid érdekmérlegelési tesztet.
- **Tájékoztatás:** már az első levélben írd meg, honnan van a címe, ki vagy, és hogyan tud leiratkozni (14. cikk).
- **Leiratkozás:** egy válasszal lehessen, és azonnal kerüljön a tiltólistára.
- **Adattakarékosság:** csak a szükséges adatokat tárold, és töröld azokat, akik nem válaszoltak.
  A kimenetben a `source` és a `checked_at` oszlop ezt dokumentálja.
- **Ne használd** magánszemélyek privát címeire (gmail stb.), és ne küldj tömeges, személyre nem szabott leveleket.

## Tesztek

```bash
python3 -m unittest discover -s tests -v
```

```bash
node --test extension/tests/*.test.js
```
