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
