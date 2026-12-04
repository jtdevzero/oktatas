# Időjárás – Open-Meteo

Végpont (kulcs nélkül, nem kereskedelmi célra; CC BY 4.0, feltüntetendő: „Open-Meteo”):

```
https://api.open-meteo.com/v1/forecast?latitude=47.4979&longitude=19.0402
 &current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,is_day
 &hourly=temperature_2m,precipitation_probability&forecast_hours=14&timezone=Europe%2FBudapest
```

* `current.time` a modell 15 perces időlépése, helyi időben (`timezone` miatt) – ezt mutasd „adat időpontja”-ként.
* `hourly` sorozatból csak a `current.time` óráját és az utána következőket mutasd (a múltbeli órák nem előrejelzés).
* A `weather_code` WMO-kód; magyar szöveggel fordítsd (0 Derült, 1 Többnyire derült, 2 Változóan felhős, 3 Borult, 45/48 Köd, 51–57 szitálás, 61–67 eső/ónos eső, 71–77 havazás, 80–82 zápor, 85–86 hózápor, 95–99 zivatar).
* Modellalapú adat, nem állomási mérés – írd ki.
* Megosztott IP (felhős futtató, sandbox) napi kvótát kaphat: `{"error":true,"reason":"Daily API request limit exceeded"}` HTTP 429-cel. Ezért érdemes a böngészőből is élőben lekérni, és az ügynök pillanatképét csak tartaléknak használni, a módot jelölve („élő” / „pillanatkép”).
* Hivatalos figyelmeztetéshez linkeld a HungaroMet veszélyjelzést: https://www.met.hu/idojaras/veszelyjelzes/
