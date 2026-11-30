# Räddningsuppdrag: rutter som Claude bygger

Plan för uppdragen i Fjällräddaren. Den ersätter plan.md §2 (karriären) och §5 (skarpa uppdrag) där de skiljer sig. Idén kommer från anteckningen "Fjällräddaren rebuilt around the green zone" (29 november 2026) och besluten togs i samtal en punkt i taget.

## Status

Planerad. Steg 1 (rekordet) är byggt; resten återstår (§10).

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
| Längd | Lätt 5–6 min, medel 8–10 min, svår 12–15 min. Fler uppdrag i rad för den som vill köra längre |
| Platser | Passager och skuldror under riktiga toppar; dalarnas platser för låga rekord. Jämtland först |
| Landning | Ingen. Uppdraget slutar när man når basen eller sjukhuset |
| Rutterna | Byggs av Claude som data, kontrolleras av koden. Inga handbyggda uppdrag utöver paketen |
| Höjderna | Fasta höjder och riktiga platser. Chefen väljer ur biblioteket det som passar ditt rekord i dag |
| Rösten | ElevenLabs med egen nyckel, annars webbläsarens röst, annars bara text |
| Utan nycklar | Paketen som följer med spelet räcker. Nycklarna ligger bara i webbläsaren och följer aldrig med i ett paket |
| Skolan | Krymps till det uppdragen använder (§8) |
| Svara med dragen | Radion läser larmen ett i taget; ett drag tar det som läses. Ingen taligenkänning |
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
| Lätt | 80–88 % | 0 | 4–7 min |
| Medel | 92–97 % | 1 | 7–11 min |
| Svår | 92–97 % | 3 eller fler | 11–16 min |

- **Valet:** chefen tar för varje nivå det uppdrag i biblioteket som passar bäst och som man inte flugit på länge. Saknas ett och en Claude-nyckel finns, genereras ett nytt. Saknas nyckel tas närmaste uppdrag, och radion säger om det är lite lättare eller tyngre än vanligt.
- **Radion läser de tre larmen ett i taget**, lätt först, i ungefär 6 s vardera, och börjar sedan om. Ett drag tar larmet som läses. Tangenter och tryck på skärmen fungerar som förut. De första 3 sekunderna räknas inga drag (som i menyn i dag).
- **Efter uppdraget** frågar radion "Bra uppdrag?". Ett drag inom 5 s är ja, inget drag är inget svar. Svaret hamnar i flygloggen. Sedan kommer tre nya larm.
- **Uppdragen har ingen tidsgräns på 8 minuter.** Den gäller bara "så högt som möjligt".

## 5. Uppdraget

Ett uppdrag är en lista delar, byggda av stegen som redan finns i övningsmotorn (`exercise.js`):

| Del | Steg | Ansträngning |
|---|---|---|
| Dalflygning | `above` på dalens höjd i 30–90 s | 50–75 % |
| Passet | `above` på passets höjd i 20–60 s | 85 eller 95 % |
| Vinschen | `winch`: band ±50 m i 20–30 s, sedan patienten som last (100 kg) | högst 80 % |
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

**Kontrollen** (ren logik i `core/`, med test):
1. Formatet: kända deltyper, rimliga höjder och tider, varje pass under sin topps höjd i `milestones.js`, och inga träningsord i texterna.
2. Ansträngningen: varje del räknas om till andel av rekordet, och uppdraget får sin nivå efter §4.
3. Provflygning headless: autopiloten flyger uppdraget med effekten begränsad till rekordet. Kommer den inte fram förkastas uppdraget.

## 6. Platser

- **Passager under riktiga toppar:** "Passet under Kebnekaise, 1 900 m". Höjden är fri så länge den ligger under toppen.
- **Låga rekord:** dalarnas platser med sina riktiga höjder över havet: Storsjöns is (cirka 290 m), skogen och byarna i Jämtland.
- **Hem:** basen eller ett sjukhus, till exempel Östersunds sjukhus.
- Jämtland och Härjedalen först. Högre rekord tar uppdragen till Kebnekaise, Norge och Alperna, i takt med topparna i `milestones.js`.

## 7. Uppdragspaket

- **Ett paket** är en JSON-fil med uppdragen och deras ljud: radiobeskeden som mp3 i base64, så att en enda fil räcker och inget byggsteg behövs.
- **Paketen som följer med spelet** ligger i `public/packs/` och laddas vid start. De täcker rekord från ungefär 0,8 till 5 W/kg, med några uppdrag per nivå och höjdband. Jag skriver det första paketet själv. Rösten läggs på i spelet med ElevenLabs, och paketet exporteras och checkas in.
- **Biblioteket** i webbläsaren sparas i IndexedDB, eftersom ljudet inte får plats i localStorage. Det fylls av inbyggda paket, importerade paket och det som genereras.
- **Importera och exportera** i inställningarna: ladda ned hela biblioteket som ett paket, eller lägg in ett paket från en fil.
- **Nycklarna** (Claude och ElevenLabs) skrivs in i inställningarna och sparas bara lokalt. De följer aldrig med i ett paket, en flyglogg eller en export.
- **Claude** anropas direkt från webbläsaren (`claude-opus-5-5`, huvudet `anthropic-dangerous-direct-browser-access`), utan SDK eftersom spelet saknar byggsteg och beroenden. Strukturerad utdata ger uppdragen som JSON enligt formatet i §5, och kontrollen i §5 körs alltid innan ett uppdrag sparas.
- **ElevenLabs** läser briefingen och radiobeskeden. Om webbläsaren inte får anropa ElevenLabs direkt, behövs ett litet steg i `server.js`, som ändå inte får några beroenden.
- **Utan röst** läser webbläsarens svenska röst (`speechSynthesis`), och utan den visas bara texten.

## 8. Skolan

Skolan krymps till det uppdragen använder:

| Lektion | Övningar | Används i uppdragen som |
|---|---|---|
| 1 Lyft och pass | Första lyftet, Hovring, Trappan | dalflygning och pass |
| 2 Fall och fånga | Fritt fall, Sen hämtning | fall och fånga |
| 3 Vinschen | Sandsäcken | vinschen |

- Uppflygningen: lyft och hovring, fritt fall och vinschen med sandsäcken.
- Struket: Höjdflygning, Hissen, Motorstopp, Följ instruktören, Molnflygning, Patrull och Ringbanan. Godkända övningar ligger kvar i profilerna men syns inte.

## 9. Flygloggen

- **Nu:** uppdragets id och nivå, svaret på "Bra uppdrag?" och bildfrekvensen.
- **Senare, kräver riktig erg:** detaljer om dragen från PM5 (drivtid, återtag, topp- och medelkraft, arbete), damperns dragfaktor, puls och Bluetooth-karakteristiken 0x0035. De rör `usb.js`, `ble.js` och `csafe.js`.

## 10. Byggordning

1. ✅ **Rekordet:** W/kg, tappet och uppdateringen efter fri flygning (`core/record.js`, profilen).
2. **Uppdragsmotorn:** formatet, kontrollen med provflygningen, och uppdragen som program i övningsmotorn med de nya delarna.
3. **Chefen:** nivåerna, valet ur biblioteket, larmen som radion läser ett i taget, och "Bra uppdrag?".
4. **Det första paketet** i `public/packs/`, skrivet för hand av Claude i utvecklingen.
5. **Skolan krymps** (§8).
6. **Biblioteket, import och export** (IndexedDB).
7. **Claude i spelet:** generering med nyckel.
8. **Rösten:** ElevenLabs, webbläsarens röst som reserv, och ljudet i paketen.
9. **Flygloggen** (§9, utom det som kräver erg).

## 11. Öppna frågor

- Tillåter ElevenLabs anrop direkt från webbläsaren?
- Hur många uppdrag behövs per höjdband för att det inte ska bli tjatigt?
- Vilken röst passar räddningscentralen?
