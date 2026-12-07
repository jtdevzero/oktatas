# Kronolakat (`kronolakat/`)

Kódfejtős tanulókaland: 17 kor az ókortól az RSA-ig, minden korhoz történet, magyarázat, kvíz és megfejtendő zárak. Egyetlen statikus oldal, build nélkül.

Élő oldal (a `main` ágra kerülés után): https://jtdevzero.github.io/oktatas/kronolakat/

## Felépítés

| Fájl | Szerep |
|---|---|
| `index.html` | A teljes app: stílus, tartalom, rejtjelek, 3D (Three.js a cdnjs-ről). |
| `plates/*.jpg` | Archív képek a jelenetekhez (`<kor>.jpg`, `<kor>_o.jpg`, `<kor>_b.jpg`). |

A haladás a böngészőben (`localStorage`) tárolódik. A felhőmentés és a Claude által írt küldetések csak a claude.ai-os artifact-változatban működnek; itt helyi mentés és helyben generált küldetések vannak.

## Képek forrása

Minden kép a Wikimedia Commonsról származik, átméretezve. Az appban sötétítve és színezve jelennek meg.

| Fájl | Kép | Szerző, licenc |
|---|---|---|
| `plates/adfgx.jpg` | Georges Painvin fiatal tisztként. | Közkincs |
| `plates/adfgx_b.jpg` | Lőszerraktár a tavaszi offenzíva idején, 1918. március. | Imperial War Museums, közkincs |
| `plates/adfgx_o.jpg` | A német tavaszi offenzíva, 1918. május. | Imperial War Museums, közkincs |
| `plates/atbash.jpg` | Jeruzsálem, a Betheszda-tó – színezett litográfia, 19. század. | Wellcome Collection, CC BY 4.0 |
| `plates/atbash_b.jpg` | Rembrandt: Jeremiás siratja Jeruzsálem pusztulását (1630). | Közkincs |
| `plates/atbash_o.jpg` | Lákis-levél: cserépre írt üzenet Júdeából, Kr. e. 6. század eleje. | Fotó: Tim Bulkeley, CC SA 1.0 |
| `plates/bacon.jpg` | Francis Bacon – metszet. | Wellcome Collection, CC BY 4.0 |
| `plates/bacon_b.jpg` | Crispijn van de Passe: A lőpor-összeesküvők (1605). | Közkincs |
| `plates/bacon_o.jpg` | Bacon kétféle betűs ábécéje. | Közkincs |
| `plates/caesar.jpg` | Lionel Royer: Vercingetorix Caesar lába elé veti fegyvereit (1899). | Közkincs |
| `plates/caesar_b.jpg` | Az alesiai csata – metszet, 1860 körül. | Közkincs |
| `plates/caesar_o.jpg` | Julius Caesar márványportréja, Vatikáni Múzeumok. | Közkincs |
| `plates/dh.jpg` | Árkádok a Stanford Egyetem főudvarán. | Fotó: Robert Ashworth, CC BY 2.0 |
| `plates/dh_b.jpg` | Kulcscsere krétával: kriptográfia a táblán. | Fotó: David Malone, CC BY 4.0 |
| `plates/dh_o.jpg` | Whitfield Diffie 2017-ben. | Fotó: Duncan Hull, CC BY-SA 4.0 |
| `plates/enigma.jpg` | A Bletchley Park-i kúria, a brit kódfejtők központja. | Fotó: DeFacto, CC BY-SA 4.0 |
| `plates/enigma_b.jpg` | A Turing–Welchman-féle „bomba” újjáépített példánya, Bletchley Park. | Fotó: Sarah Hartwell, CC BY 2.5 |
| `plates/enigma_o.jpg` | Háromtárcsás Enigma az amerikai NSA múzeumában. | Közkincs |
| `plates/freq.jpg` | Jahja al-Vászití: Könyvtár Baszrában – al-Harírí Makámái (1237). | Közkincs |
| `plates/freq_b.jpg` | Julius Köckert: Hárún ar-Rasíd fogadja Nagy Károly követeit (1864). | Közkincs |
| `plates/freq_o.jpg` | Al-Kindi kéziratának első lapja a rejtjelezett üzenetek megfejtéséről. | Közkincs |
| `plates/homophone.jpg` | Mányoki Ádám: II. Rákóczi Ferenc (1712). | Közkincs |
| `plates/homophone_b.jpg` | Georg Philipp Rugendas: Kuruc csatajelenet, 18. század eleje. | Közkincs |
| `plates/homophone_o.jpg` | László Fülöp: II. Rákóczi Ferenc (1896). | Közkincs |
| `plates/morse.jpg` | Samuel Morse a távírójával – Mathew Brady felvétele, 1857. | Közkincs |
| `plates/morse_b.jpg` | Az első távirat: Morse leüti az Annie Ellsworth választotta üzenetet – korabeli illusztráció. | Közkincs |
| `plates/morse_o.jpg` | Samuel Morse: Önarckép (1812). | Közkincs |
| `plates/otp.jpg` | A Washington–Moszkva forródrót távgépírói a Fehér Ház alatt. | White House / NSA, közkincs |
| `plates/otp_b.jpg` | Szovjet rakétaállás Kubában – amerikai felderítőfotó, 1962. | US Department of Defense, közkincs |
| `plates/otp_o.jpg` | Egyszer használatos kulcsfüzet lapja. | CIA, közkincs |
| `plates/pigpen.jpg` | Szabadkőműves-páholy felvételi szertartása – francia metszet, 18. század. | Közkincs |
| `plates/pigpen_o.jpg` | Páholyjelekkel írt lapok. | Fotó: Andie (Nanaimo), CC BY 2.0 |
| `plates/playfair.jpg` | Roger Fenton: A halál árnyékának völgye, Krím, 1855. | Közkincs |
| `plates/playfair_b.jpg` | Richard Caton Woodville: A könnyűlovasság rohama (1894). | Közkincs |
| `plates/playfair_o.jpg` | Charles Wheatstone idős korában. | Közkincs |
| `plates/polybius.jpg` | Leo von Klenze: Az athéni Akropolisz (1846). | Közkincs |
| `plates/polybius_b.jpg` | Tony Robert-Fleury: Korinthosz utolsó napja (1870). | Közkincs |
| `plates/polybius_o.jpg` | Az ókori görög tűzjelző rendszer makettje, Kotsanas Múzeum, Athén. | Fotó: Denexeitelos, CC BY 4.0 |
| `plates/railfence.jpg` | Tábori távírókocsi Petersburgnél, Virginia, 1864. | US National Archives, közkincs |
| `plates/railfence_b.jpg` | Kurz és Allison: A chancellorsville-i csata (1889). | Közkincs |
| `plates/railfence_o.jpg` | A Western Union távirata, 1864. | Indiana State Archives, közkincs |
| `plates/rsa.jpg` | DEC PDP-10 nagyszámítógép, 1970-es évek. | Fotó: Gah4 (szerk. Pittigrilli), CC BY-SA 4.0 |
| `plates/rsa_b.jpg` | Az ARPANET logikai térképe, 1977. március. | Közkincs |
| `plates/scytale.jpg` | Adrien Guignet: A spártai Klearkhosz (19. század, részlet). | Közkincs |
| `plates/scytale_b.jpg` | Lüszandrosz, Spárta hadvezére – metszet, 1553. | Közkincs |
| `plates/scytale_o.jpg` | Szkütalé: botra tekert szíj, modern rekonstrukció. | Fotó: Burkhard Mücke, CC BY-SA 4.0 |
| `plates/vigenere.jpg` | Blaise de Vigenère – rézmetszet, 16. század vége. | Közkincs |
| `plates/vigenere_b.jpg` | Trithemius: Polygraphia, 1518 – az első nyomtatott könyv a rejtjelezésről. | Közkincs |
| `plates/vigenere_o.jpg` | Kulcsszavas rejtjeltábla: huszonhat eltolt ábécé. | Babacama, CC BY-SA 4.0 |
