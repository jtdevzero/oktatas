# Jelenleg nem elérhető források – és mi kellene hozzájuk

## MÁV / GYSEV késések

* A MÁV-nak nincs nyilvános, dokumentált valós idejű késés-API-ja. A vonatinfo.mav.hu és a MÁV+ app háttere (`emma.mav.hu` → `mavplusz.hu/otp2-backend/.../graphql`) belső végpont: írásos engedély nélkül ne használd. Egy nem hivatalos npm-csomag (`build-mav-gtfs`) szerzője is azt kéri, hogy éles használat előtt kérj engedélyt a MÁV-tól.
* A MÁV GTFS menetrendje díjmentes, igénylőűrlappal: https://www.mavcsoport.hu/gtfs-igenybejelento (ez a menetrend, nem a késés).
* A gysev.hu a vizsgálatkor HTTP 500-at adott; nyílt adatforrást nem találtunk.
* **Teendő:** igénylés a MÁV-tól és a GYSEV-től (GTFS-RT TripUpdates vagy engedélyezett API, illetve írásos engedély). Kulcs csak titokként tárolható. Amíg nincs, a dashboard írja ki a korlátot, és linkeljen a vonatinfo.mav.hu-ra.
* Vasúti és légi késést csak azonos kör, időszak és mérési mód mellett szabad összevetni.

## Forgalmi kamerák

* utinform.hu (Magyar Közút): HTTP 403 automatizált kérésre; főként az országos hálózatot fedi le.
* A Budapest Közút és a BKK nem tesz közzé nyilvános, gépileg elérhető Hungária körúti kameraképet.
* Lehetőség: a Windy Webcams API v3 (ingyenes kulcs: https://api.windy.com/keys; `GET https://api.windy.com/webcams/api/v3/webcams?nearby=lat,lon,km&include=images,location,urls`, fejléc: `x-windy-api-key`). Az ingyenes szinten a képlinkek rövid ideig érvényesek – a kamera Windy-oldalára is linkelj. A mezőneveket az első valódi válasz alapján ellenőrizd.
* A kameraképből soha ne következtess forgalmi helyzetre vagy sérülések súlyosságára; csak a képet és az időbélyegét mutasd.

## BKK valós idejű zavarok

A BKK FUTÁR API kulcsot igényel (https://opendata.bkk.hu). Kulcs nélkül csak az előre tervezett változások listája használható.
