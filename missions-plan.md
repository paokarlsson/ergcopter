# Räddningsuppdrag: rutter som Claude bygger

Plan för uppdragen i Fjällräddaren. Den ersätter plan.md §2 (karriären) och §5 (skarpa uppdrag) där de skiljer sig. Idén kommer från anteckningen "Fjällräddaren rebuilt around the green zone" (29 november 2026) och besluten togs i samtal en punkt i taget.

## Status

Byggt (§10). Det som återstår är att prova på riktig erg och att lägga röst på grundpaketet med en riktig ElevenLabs-nyckel. Claude-anropet är provat mot ett fejkat svar i webbläsaren, inte mot det riktiga API:et.

## 1. Idén

Du är inte där för att träna, du är där för att **jobba**. Räddningscentralen vet vad du klarar och erbjuder alltid tre larm: lätt, medel och svår räddning. Ett uppdrag är en rutt över riktiga fjäll, och passen och dalarna är intervaller som ingen behöver nämna. Inga träningsord i spelet, bara jobb, platser och väder.

Claude bygger rutterna och ElevenLabs läser radiobeskeden. Allt som genereras sparas i uppdragspaket som går att ladda ned och lägga in i spelet, så att det fungerar utan API-nycklar.

## 2. Besluten

| Fråga | Beslut |
|---|---|
| Rekordet | Bästa någonsin i W/kg, tappar 2 % i veckan från dagen det sattes |
| Vad sätter rekordet | "Så högt som möjligt" och uppdrag: den högsta höjd man har nått |
| Befordran | Ingen. Uppflygningen eller Kebnekaise ger räddningshelikoptern, inga fler grader |
| Larmen | Alltid tre: lätt, medel och svår |
| Svårighet | Lätt: högsta topp 85 % av rekordet. Medel: en topp på 95 %. Svår: tre toppar på 95 % |
| Längd | Ungefär lätt 5–8 min, medel 8–12 min, svår 15–20 min. Fler uppdrag i rad för den som vill köra längre |
| Starten | Uppdraget börjar i luften vid första platsen: stigningen från basen är inget jobb |
| Platser | Passager och skuldror under riktiga toppar; dalarnas platser för låga rekord. Jämtland först |
| Landning | Ingen. Uppdraget slutar när man når basen eller sjukhuset |
| Rutterna | Byggs av Claude som data, kontrolleras av koden. Inga handbyggda uppdrag utöver paketen |
| Höjderna | Fasta höjder och riktiga platser. Chefen väljer ur biblioteket det som passar ditt rekord i dag |
| Rösten | ElevenLabs med egen nyckel, annars webbläsarens röst, annars bara text |
| Utan nycklar | Paketen som följer med spelet räcker. Nycklarna ligger bara i webbläsaren och följer aldrig med i ett paket |
| Skolan | Krymps till det uppdragen använder (§8) |
| Svara med dragen | Radion läser larmen ett i taget, 8 s vardera; ett drag tar det som läses. Ingen taligenkänning |
| Effekt under draget | Struken, eftersom landningen är borta |

## 3. Rekordet

- **Måttet:** `W/kg = växeln · σ(h)^−1,5`, där h är den högsta höjd man har nått och växeln hör till helikoptern man flög (`physics-plan.md` §2). Det är taket räknat baklänges: den effekt som håller helikoptern svävande på den höjden. Det blir lite försiktigt, eftersom ett pass på 8 minuter inte hinner ända upp till taket, men chefen skickar en aldrig högre än man har varit.
- **Gäller i båda helikoptrarna.** Kebnekaise i skolhelikoptern ger 1,02 W/kg.
- **Tappet:** `värdet nu = W/kg · 0,98^(veckor sedan det sattes)`. Efter tre månaders paus är det 77 % kvar.
- **Nytt rekord:** en flygning som slår det tappade värdet ersätter det, med dagens datum.
- **Sparas i profilen** (`progress.js`) som `{ wkg, ts }`. Anonyma deltagare har inget rekord.
- **Utan rekord** är chefens första jobb "Vi behöver veta vad du klarar: flyg så högt du kan."

## 4. Chefen och larmen

- **Vem får uppdrag:** den som flyger räddningshelikoptern, och barn i skolhelikoptern utan tak. Övriga får beskedet att nå Kebnekaise eller klara uppflygningen först.
- **Ansträngningen** för en höjd är `behov(h) / rekordet`, där `behov(h) = växeln · σ(h)^−1,5`.
- **Nivåerna**, mätta på uppdragets toppar:

| Nivå | Högsta topp | Toppar på 92–97 % | Längd |
|---|---|---|---|
| Lätt | 78–89 % | 0 | 2–10 min |
| Medel | 92–97,5 % | 1 | 5–15 min |
| Svår | 92–97,5 % | 3 eller fler | 10–24 min |

Längderna är spannen provflygningen godkänner. Uppdragen blir längre än planen först sa, eftersom en stigning från dal till pass tar tid: luften är tunn och marginalen liten nära rekordet. Från 75 till 95 % tar en stigning 4–5 minuter.

- **Valet:** chefen tar för varje nivå det uppdrag i biblioteket som passar bäst och som man inte flugit på länge. Saknas ett och en Claude-nyckel finns, genereras ett nytt. Saknas nyckel tas närmaste uppdrag, och radion säger om det är lite lättare eller tyngre än vanligt.
- **Radion läser de tre larmen ett i taget**, lätt först, i 8 s vardera, och börjar sedan om (`Game.alarmIndex`). Ett drag tar larmet som läses. Tangenter och tryck på skärmen fungerar som förut. De första 3 sekunderna räknas inga drag (som i menyn i övrigt).
- **Efter uppdraget** frågar radion "Bra uppdrag?". Ett drag 2–8 s efter målgången är ja (dragen precis vid målgången räknas inte), inget drag är inget svar. Svaret hamnar i flygloggen och i profilen, och chefen väljer bra uppdrag lite oftare. Sedan kommer tre nya larm.
- **Vem öppnar på uppdragen:** den som har räddningshelikoptern kommer direkt till larmen. Barn börjar i flygskolan och hittar larmen under fliken Räddningsuppdrag.
- **Uppdragen har ingen tidsgräns på 8 minuter.** Den gäller bara "så högt som möjligt".

## 5. Uppdraget

Ett uppdrag är en lista delar, byggda av stegen som redan finns i övningsmotorn (`exercise.js`):

| Del | Steg | Ansträngning |
|---|---|---|
| Dalflygning | `above` på dalens höjd i 30–90 s | 50–75 % |
| Passet | `above` på passets höjd i 20–60 s | 85 eller 95 % |
| Vinschen | `winch`: band ±50 m i 20–30 s, sedan lasten: patienten (100 kg) i räddningshelikoptern, en packning (25 kg) i skolhelikoptern | högst 80 % |
| Fall och fånga | `freefall` ned i dalen, fånga ovanför träden | vila, sedan en kort spurt. Bara medel och svår |
| Framme | `above` vid basen eller sjukhuset i 10 s | lugnt |

Exempel på data, som Claude skriver och koden kontrollerar:

```json
{
  "id": "sylarna-skadad-skidakare",
  "helicopter": "rescue",
  "title": "Skadad skidåkare vid Sylarna",
  "briefing": "Skadad skidåkare vid Sylarna. Ovädret är på väg in.",
  "area": "Sylarna",
  "legs": [
    { "type": "valley", "name": "Handöl", "floor": 560, "holdS": 60 },
    { "type": "pass", "name": "Passet under Storsylen", "floor": 1450, "holdS": 40 },
    { "type": "winch", "name": "Sylstationen", "at": 1100, "holdS": 25, "loadKg": 100 },
    { "type": "home", "name": "Östersunds sjukhus", "floor": 400, "holdS": 10 }
  ],
  "radio": { "pass": "Håll höjden över passet, det blåser.", "winch": "Vinschen går. Lugnt nu." }
}
```

Uppdraget börjar i luften på första delens höjd (`startH`), och delarna blir steg i övningsmotorn med platsens namn först i instruktionen. Om man inte hämtar upp i tid tar andrepiloten över.

**Kontrollen** (`mission.js` och `sim.js checkMission`, med test):
1. Formatet: kända deltyper, rimliga höjder och tider, varje pass under sin topps höjd i `milestones.js` (och minst halvvägs upp), en vinsch, hem sist och inga träningsord i texterna.
2. Ansträngningen: varje del räknas om till andel av rekordet, och uppdraget ska få sin nivå efter §4 vid det rekord där det ligger mitt på nivån.
3. Provflygning headless: autopiloten flyger uppdraget med effekten begränsad till 110 % av rekordet. Rekordet är försiktigt, eftersom ett pass på 8 minuter inte når taket; en spelares verkliga 8-minuterseffekt är ungefär 15 % högre. Kommer autopiloten inte fram, eller blir längden fel, förkastas uppdraget.

## 6. Platser

- **Passager under riktiga toppar:** "Passet under Kebnekaise, 1 900 m". Höjden är fri så länge den ligger under toppen och minst halvvägs upp.
- **Terrängen:** dalar, vinschplatser och fångstzoner ligger alltid över marken. Dalbotten är ungefär 40 % av topphöjden, 55 % kring de högsta bergen (över 5 000 m). Det gör att svaga spelare får uppdrag i låglandet och starka i fjällen, vilket stämmer med fysiken: att hovra högt kostar.
- **Låga rekord:** kusten vid havet (isen utanför Sundsvall, havet vid Höga kusten) och Storsjöns is (292 m) och skogen öster om Östersund.
- **Hem:** Östersunds sjukhus i Jämtland och Härjedalen, Kiruna sjukhus vid Kebnekaise, Sundsvalls sjukhus vid kusten, annars basen nedanför toppen.
- **Berättelserna passar trakten:** ingen skoteråkare på Kilimanjaro, höjdsjuka bara på de högsta bergen.
- Jämtland och Härjedalen först. Högre rekord tar uppdragen till Kebnekaise, Norge och Alperna, i takt med topparna i `milestones.js`.

## 7. Uppdragspaket

- **Ett paket** är en JSON-fil med uppdragen och deras ljud: radiobeskeden som mp3 i base64, så att en enda fil räcker och inget byggsteg behövs.
- **Paketen som följer med spelet** ligger i `public/packs/` (listade i `index.json`) och laddas vid start. Grundpaketet byggs med `npm run pack` (`tools/pack.js`): handskrivna berättelser läggs på riktiga toppar och höjder för 16 rekord mellan 1,15 och 4,5 W/kg i räddningshelikoptern, och varje uppdrag går igenom hela kontrollen. Det blir 44 uppdrag; de lättaste nivåerna vid 1,15 och de svåraste vid 4,5 saknas, eftersom de inte går att bygga inom reglerna. Rösten läggs på i spelet med ElevenLabs, och biblioteket exporteras och checkas in som ett paket.
- **Biblioteket** i webbläsaren sparas i IndexedDB, eftersom ljudet inte får plats i localStorage. Det fylls av inbyggda paket, importerade paket och det som genereras.
- **Importera och exportera** i inställningarna: ladda ned hela biblioteket som ett paket, eller lägg in ett paket från en fil.
- **Nycklarna** (Claude och ElevenLabs) skrivs in i inställningarna och sparas bara lokalt. De följer aldrig med i ett paket, en flyglogg eller en export.
- **Claude** anropas direkt från webbläsaren (`claude-opus-5-5`, huvudet `anthropic-dangerous-direct-browser-access`, reserv vid avböjande med `fallbacks: "default"`), utan SDK eftersom spelet saknar byggsteg och beroenden (`view/ai.js`). Koden räknar fram kraven (passens höjd, dalarnas och vinschens spann, topparna att välja bland; `core/generate.js`), och Claude väljer plats, berättelse och radiobesked. Strukturerad utdata ger uppdraget som JSON. Kontrollen i §5 körs alltid innan det sparas; underkänns det får Claude ett försök till med felen.
- **När Claude bygger:** när chefen saknar ett uppdrag som passar på en nivå och det finns en nyckel, i bakgrunden medan spelaren står i menyn. Varje nivå prövas en gång per deltagare och rekord.
- **ElevenLabs** läser briefingen, radiobeskeden och radions fasta fraser ("Medel räddning.", "Bra uppdrag? …"), så att de bara spelas in en gång. Webbläsaren får anropa både Claude och ElevenLabs direkt (CORS), så servern behöver inget eget steg. "Lägg röst på biblioteket" spelar in allt som saknar ljud; nya uppdrag från Claude får röst direkt.
- **Utan röst** läser webbläsarens svenska röst (`speechSynthesis`), och utan den visas bara texten. Radion kan stängas av i inställningarna.

## 8. Skolan

Skolan krymps till det uppdragen använder:

| Lektion | Övningar | Används i uppdragen som |
|---|---|---|
| 1 Lyft och pass | Första lyftet, Hovring, Trappan | dalflygning och pass |
| 2 Fall och fånga | Fritt fall, Sen hämtning | fall och fånga |
| 3 Vinschen | Sandsäcken | vinschen |

- Uppflygningen: lyft och hovring, fritt fall och vinschen med sandsäcken.
- Struket: Höjdflygning, Hissen, Motorstopp, Följ instruktören, Molnflygning, Patrull och Ringbanan. Godkända övningar ligger kvar i profilerna men syns inte. Stegtyperna för motorstopp, följ, ringar och moln finns kvar i övningsmotorn.

## 9. Flygloggen

- **Byggt:** uppdragets nivå och data (så att `npm run flightlog` kan spela upp det), svaret på "Bra uppdrag?" och bildfrekvensen.
- **Senare, kräver riktig erg:** detaljer om dragen från PM5 (drivtid, återtag, topp- och medelkraft, arbete), damperns dragfaktor, puls och Bluetooth-karakteristiken 0x0035. De rör `usb.js`, `ble.js` och `csafe.js`.

## 10. Byggordning

1. ✅ **Rekordet:** W/kg, tappet och uppdateringen efter fri flygning (`core/record.js`, profilen).
2. ✅ **Uppdragsmotorn:** formatet, kontrollen med provflygningen, och uppdragen som program i övningsmotorn (`core/mission.js`, `sim.js`).
3. ✅ **Chefen:** nivåerna, valet ur biblioteket, larmen som radion läser ett i taget, och "Bra uppdrag?" (`core/chief.js`, `game.js`, `view/career.js`).
4. ✅ **Grundpaketet** i `public/packs/`, byggt med `tools/pack.js`.
5. ✅ **Skolan krymps** (§8).
6. ✅ **Biblioteket, import och export** (`core/library.js`, `view/library-store.js`).
7. ✅ **Claude i spelet:** generering med nyckel (`core/generate.js`, `view/ai.js`).
8. ✅ **Rösten:** ElevenLabs, webbläsarens röst som reserv, och ljudet i paketen (`view/radio.js`).
9. ✅ **Flygloggen** (§9, utom det som kräver erg).

## 11. Öppna frågor

- Riktig erg: känns uppdragen som jobb, och är längderna rätt? Svåra uppdrag på 15–20 minuter är långa.
- Hur många uppdrag behövs per höjdband för att det inte ska bli tjatigt? Grundpaketet har ett per nivå och rekord.
- Vilken röst passar räddningscentralen, och hur låter ElevenLabs på svenska? Standardrösten är en av deras färdiga röster.
- Lägsta rekorden: under ungefär 1,2 W/kg i räddningshelikoptern finns inga lätta uppdrag, eftersom redan hovringen vid havet tar nästan allt.
