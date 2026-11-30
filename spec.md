# Helikopterspelet – specifikation

Ett eventspel där en simulerad helikopter drivs av effekten från en Concept2 SkiErg. Målet är att komma så högt som möjligt.

## 1. Koncept

Deltagaren står på en SkiErg. Effekten (watt) läses live från ergens PM5-display via Bluetooth och driver en simulerad helikopter. Helikoptern lättar när effekten överstiger deltagarens personliga lyfteffekt, som beror på kroppsvikten. Ju högre upp, desto tunnare luft och desto mer effekt krävs för att hålla höjden. Om effekten sjunker under det som krävs sjunker helikoptern. Poängen är den högsta höjd man når.

Designmål: flera strategier ska vara gångbara, till exempel explosivt upp, jämnt och länge, eller jämnt med slutspurt. Med standardparametrarna ligger den bästa insatsen runt 3–5 minuter, där både explosiva och uthålliga deltagare har chans.

Spelet heter **Ergcopter**. På startskärmen väljer man grundspelet, "så högt som möjligt", eller **Fjällräddaren** med övningar, karriär och uppdrag. Den här specen beskriver grundspelet; Fjällräddaren beskrivs i `plan.md`. Standardvärdena för blandad publik står i avsnitt 12.

## 2. Plattform

- Webbapp på en enda sida som körs i Chrome eller Edge på en dator kopplad till en storskärm.
- PM5 läses via USB (WebHID) eller Bluetooth (Web Bluetooth). Båda kräver säker kontext (https eller localhost), och anslutningen måste startas av ett användarklick. USB ger även kraftkurvan. Fungerar inte i Firefox; på iPhone/iPad fungerar bara Bluetooth, via appen Bluefy.
- En smart cykeltrainer (till exempel Zwift Ride eller Wahoo KICKR) kan användas i stället för SkiErg, via Bluetooth (avsnitt 3).
- Ingen backend behövs: sidan är statiska filer. Den publiceras på GitHub Pages (https), och `server.js` eller Docker räcker för att köra lokalt. Topplista, inställningar och övningsframsteg sparas lokalt i webbläsaren (localStorage).
- Spelet går att installera som webapp (`manifest.webmanifest`). En service worker (`sw.js`) hämtar alltid från nätet först och sparar svaren, så att spelet startar även utan nät. Ikonerna ligger i `icons/`; PNG-filerna renderas från SVG-filerna och renderas om när de ändras.
- En separat live-dashboard (`dashboard.html`) för operatören visar siffror och kraftkurva från PM via USB, med samma datakälla som spelet, plus medel- och maxeffekt och antal drag. Flyger spelet i en annan flik i samma webbläsare visar dashboarden också höjden och skillnaden mot det som krävs (`shared/live.js`, BroadcastChannel). Krävd effekt i watt skickas bara när råa watt är påslaget (avsnitt 6).
- Allt ritas i Canvas 2D: landskapet, helikoptern, etiketterna, linjerna och höjdskalan. Instrumenten är DOM. Spelet har ingen 3D-grafik (WebGL): den togs bort eftersom sidan blev för tung att ladda och köra.
- Fysiken ska vara helt separerad från rendering och datakälla så att den kan testas och köras headless.

## 3. Datakälla: Concept2 PM5

Spelet kan läsa PM5 via USB (WebHID och CSAFE, `usb.js`) eller Bluetooth (`ble.js`). Resten av avsnittet beskriver Bluetooth.

Officiell referens: *Concept2 PM Bluetooth Smart Communications Interface Definition*, rev 1.30:
http://www.concept2.co.in/files/pdf/us/monitors/PM5_BluetoothSmartInterfaceDefinition.pdf

Alla UUID:er följer basen `CE06xxxx-43E5-11E4-916C-0800200C9A66`.

| Syfte | UUID |
|---|---|
| Discovery-tjänst (filter i `requestDevice`) | `ce060000-43e5-11e4-916c-0800200c9a66` |
| Device Information-tjänst | `ce060010-43e5-11e4-916c-0800200c9a66` |
| Erg Machine Type (läs, 1 byte) | `ce060016-43e5-11e4-916c-0800200c9a66` |
| Control-tjänst | `ce060020-43e5-11e4-916c-0800200c9a66` |
| Rowing-tjänst (livedata) | `ce060030-43e5-11e4-916c-0800200c9a66` |
| Additional stroke data (effekt per drag, notify) | `ce060036-43e5-11e4-916c-0800200c9a66` |
| Multiplexad data (fallback, notify) | `ce060080-43e5-11e4-916c-0800200c9a66` |

Anslutning: `navigator.bluetooth.requestDevice` med filter på discovery-tjänsten och de övriga tjänsterna som `optionalServices`. Starta notiser på 0x0036.

Byteformat för 0x0036 (little-endian):

| Byte | Innehåll |
|---|---|
| 0–2 | Elapsed time (0,01 s) |
| 3–4 | Stroke power (W, uint16) |
| 5–6 | Stroke calories (cal/h) |
| 7–8 | Stroke count (uint16) |
| 9–14 | Projected work time/distance (används inte) |

```js
const dv = event.target.value;           // DataView
const power = dv.getUint16(3, true);
const strokeCount = dv.getUint16(7, true);
```

Att tänka på:

- PM5 måste vara i anslutningsläge: huvudmenyn → More Options → Turn Wireless ON. Bara en app åt gången kan vara ansluten, så ErgData får inte vara uppkopplad samtidigt.
- Erg Machine Type 128 betyder SkiErg. Spelet fungerar även med RowErg och BikeErg, men parametrarna är trimmade för SkiErg. Visa en varning om det inte är en SkiErg, men blockera inte.
- Om direkta notiser på 0x0036 inte fungerar (vissa Android-enheter begränsar antalet notiser), använd den multiplexade karaktäristiken 0x0080. Enligt dokumentets tabell anger första byten vilken karaktäristik datan kommer från (0x36), och resten är payload med samma layout. Verifiera detta mot en riktig enhet.
- Bygg ett debugläge som loggar råa bytes från alla notiser, så att tolkningen kan verifieras.
- Hantera frånkoppling (`gattserverdisconnected`): pausa fysiken, visa ett överlägg och försök återansluta.

### Abstraktion och mock

Datakällan ska ligga bakom ett gränssnitt så att spelet kan utvecklas och testas utan erg:

```ts
interface Stroke { t: number; power: number; strokeCount: number }

interface PowerSource {
  onStroke(cb: (s: Stroke) => void): void;
  start(): Promise<void>;
  stop(): void;
}
```

Implementationer (`public/shared/sources/`):

- **UsbPm5Source**: USB via WebHID och CSAFE-kommandon. Läser dragfas och kraftbuffert var 50:e ms och ger både drag och kraftsampel.
- **Pm5Source**: Web Bluetooth enligt ovan.
- **BikeSource** (`bike.js`, tolkningen i `bike-data.js`): smart cykeltrainer via Web Bluetooth, valet "Cykel (Bluetooth)". Läser FTMS Indoor Bike Data (0x1826/0x2AD2) i första hand och Cycling Power Measurement (0x1818/0x2A63) som reserv, med kadens ur vevvarven. Bara notiser, inget skrivs till trainern, så Zwift kan styra motståndet samtidigt. Varje avläsning med effekt över 0 och kadens över 0 (när kadens finns) blir ett "drag" med ny `strokeCount`, så motorn (avsnitt 4) håller effekten till nästa avläsning, ungefär varje sekund. Avläsningar när ingen trampar skickas inte vidare, annars skulle en stillastående cykel starta nedräkningen. Parametrarna är trimmade för SkiErg, och det visas som en varning vid anslutning.
- **MockSource**: genererar drag i en inställbar takt (standard 40 drag/min) med aktuell effekt och en påhittad kraftkurva, så att motorn och fysiken körs precis som med riktig erg. Används av `?demo`.
- **ScriptedSource**: spelar upp en fördefinierad effektprofil, till exempel "245 W i 300 s". Används av strategisimulatorn och testerna.

## 4. Motorn

PM5 rapporterar effekt per drag, ungefär var 1,2–2 sekund på en SkiErg. Varje drag redovisar rätt effekt, så spelet räknar inget medelvärde. Motorn (`engine.js`) gör dragen till en motoreffekt `P` som driver rotorn (avsnitt 5):

- Ett nytt drag identifieras på att `strokeCount` har ändrats. Dubbla notiser med samma räknare ignoreras.
- Motoreffekten är senaste dragets effekt. Den gäller tills nästa drag kommer.
- Kommer inget drag inom 1,25 × förra dragperioden stannar motorn och `P = 0`. Första draget, och första draget efter en paus, gäller i `maxStrokeS` sekunder (standard 3).
- Utjämningen mellan dragen kommer från rotorbladens massa, inte från motorn.

## 5. Fysikmodell

Helikoptern är en riktig helikopter, och ergen är gasreglaget (`physics.js`, `physics-plan.md`). Kedjan är drag → gasreglaget → motorn → rotorn → lyftkraft mot tyngd. Allt utom växeln kommer ur fysiken eller ur helikopterns datablad (`helicopters.js`), så det finns inga fysikparametrar att trimma.

All effekt uttrycks relativt deltagarens personliga lyfteffekt `P0`. Då skalar spelet automatiskt med kroppsvikten: alla flyger samma helikopter, skalad efter sin egen vikt.

```
P0       = växeln * bodyMass                    // effekt som håller helikoptern svävande vid havsnivån
σ(h)     = standardatmosfären (ISA)              // luftens täthet relativt havsnivån
P_mot    = P * σ                                 // motorn andas luften och tappar effekt med tätheten
k(h)     = 1 / (1 − (R / 4z)²)                   // markeffekten, z = h + navhöjden
n        = √(E / E0)                             // rotorvarv relativt hovringsvarvet vid havsnivån
T / Mg   = k * σ * n² / w                        // lyftkraft relativt tyngden, w = massa relativt tom helikopter
dE/dt    = P_mot − P0 * σ * n³ − T * v           // motor − luftförlust − arbete på helikoptern
dv/dt    = g * (T / Mg − 1)                      // g = 9,81 m/s²
dh/dt    = v                                     // stig- eller sjunkhastighet (m/s)
P_req(h) = P0 * w^1,5 * (σ * k)^−1,5             // effekt på ergen som håller höjden h
```

med `E0 = 1,5 * rotorTauS * P0` (rotorns energi vid hovringsvarv vid havsnivån) och tyngden `Mg = P0 / G`. Standardatmosfären är `σ = (1 − h / 44 330,8)^4,2559` upp till 11 km och sedan `0,2971 * e^(−(h − 11 000) / 6 341,6)`.

- **Luften** tunnas ut med höjden. Rotorn får tunnare luft att ta spjärn mot och kräver `σ^−0,5`, och motorn får mindre luft att andas och tappar `σ`. Hovringen kräver därför `σ^−1,5`: ×1,23 på Åreskutan, ×1,36 på Kebnekaise, ×2,08 på Mont Blanc och ×4,14 på Everest.
- **Rotorn** är ett energilager, som ergens svänghjul. `E` är rotorbladens rörelseenergi. Bladen har massa, så motoreffekten byter direkt vid ett drag men varvet gör det inte. Vid havsnivån följer varvet motorn med tidskonstanten `rotorTauS` från databladet.
- **Lyftet** följer varvet, inte effekten.
- **Stadig stigning** ger `v = G * σ * (P − P_req(h)) / (w * P0)`, eftersom överskottet går till lägesenergi och motorn bara ger σ av ergens effekt.
- **Taket** för en effekt är höjden där `σ = (P / P0)^(−2/3)`. Varje 10 % starkare ger ungefär 500–650 m högre tak.
- **Farten** följer effekten på några sekunder, eftersom tyngdkraften är jordens.
- **Autorotation:** utan motor bär rotorn en kort stund, sedan faller helikoptern. När den sjunker driver fallet rotorn, eftersom arbetet `T * v` blir negativt, och fallet bromsas: ungefär 11 m/s i skolhelikoptern och 17 m/s i räddningshelikoptern. Drar man grönt i hög fart fortsätter helikoptern nedåt en stund innan den vänder.
- **Markeffekten:** nära marken kommer luften under rotorn inte undan, så samma effekt ger mer lyft (Cheeseman–Bennett). Den märks under en rotordiameter. På marken räcker 82 % av `P0` i skolhelikoptern och 79 % i räddningshelikoptern. Markeffekten är en fjäder och ingen broms: mellan ungefär 85 och 100 % hittar helikoptern själv en höjd nära marken. En mjuk sättning under 1,5 m/s kräver ungefär 77–83 % i skolhelikoptern och 83–85 % i räddningshelikoptern.
- **Last** (sandsäcken, patienten) är riktig vikt i kg mot helikopterns vikt. Sandsäcken på 25 kg kräver 6 % mer i skolhelikoptern, och en patient på 100 kg 2,4 % mer i räddningshelikoptern. Rotorn är densamma, så helikoptern sjunker tills varvet har hunnit upp.
- **Långa insatser** hamnar inom 1 % av den stadiga stigningen. Korta spurter tappar, eftersom rotorn och helikoptern först måste komma upp i fart.

- Integration med fast tidssteg `dt` = 0,05 s (20 Hz), uppdelat i inre steg på 0,01 s. Explicit Euler räcker.
- Rotorn står still när passet börjar.
- Markvillkor: om `h <= 0` och `dh/dt < 0` sätts `h = 0` och `dh/dt = 0`. Helikoptern står då kvar på marken tills lyftkraften är större än tyngden. Vid sättningen sparas farten i nedslaget och farten nollställs. Ett skutt lägre än 0,1 m efter en sättning räknas inte som en ny sättning.
- Taket (`ceiling`) stoppar stigningen.
- `h_max` uppdateras varje tidssteg.

### Helikoptrarnas datablad

| Namn | Skolhelikopter | Räddningshelikopter | Betydelse |
|---|---|---|---|
| `liftWkg` | 0,75 | 1,0 | Växeln: W på ergen per kg kroppsvikt som håller helikoptern svävande vid havsnivån. Det enda spelvalet |
| `massKg` | 620 kg | 6 400 kg | Helikopterns vikt, som lasten räknas mot |
| `rotorR`, `hubH` | 3,85 m, 2,7 m | 6,9 m, 4,5 m | Rotorns radie och navets höjd: markeffekten |
| `G` | 11 m/s | 17,5 m/s | Hovringseffekt per newton tyngd, `√(diskbelastning / 2ρ) / verkningsgrad`. Stigfarten när effekten ligger en hel `P0` över det som krävs |
| `rotorTauS` | 1 s | 2 s | Rotorbladens tröghet: tidskonstanten för varvet vid havsnivån |
| `ceiling` | 2 097 m | inget | Taket, Kebnekaise. Barn flyger utan tak (avsnitt 7) |

### Stadig stigning och referensvärden

Från marken med konstant effekt `P > P0`, i gränsen där rotorn och farten ställer in sig direkt (`steadyHeight` i `physics.js`):

```
dh/dt = G * σ(h) * (P / P0 − σ(h)^−1,5)
```

Fysiken ligger inom 1 % av den för insatser från 3 minuter och uppåt. Referenstabellerna står i avsnitt 12.3.

## 6. Kroppsvikt, rättvisa och integritet

- Vikten anges före start, som ett heltal mellan 15 och 200 kg. Rekommendation för eventet: ha en våg vid stationen, eftersom lägre angiven vikt gör det lättare att flyga.
- Det finns en regel: lyfteffekten är kroppsvikten gånger helikopterns växel. Din vikt sitter i helikoptern. Rättvisan mellan barn och vuxna sköts av klasserna (avsnitt 12.2), inte av något viktläge.
- Exempel på `P0`: 60 kg ger 45 W i skolhelikoptern och 60 W i räddningshelikoptern. 100 kg ger 75 W eller 100 W. Tabellen står i avsnitt 12.1.
- Vikten visas aldrig på storskärmen och sparas inte i topplistan.
- `P0` och råa watt visas inte heller på storskärmen som standard. Vikten går att räkna ut direkt från lyfteffekten (vikt = P0 / växeln). Använd relativa mått i stället (se avsnitt 8). Råa watt kan slås på i inställningarna.
- Flygloggen (avsnitt 9.1) har effekten i procent av `P0` och ingen vikt. `P0` i watt tas med bara när råa watt är påslaget.
- Samma regel gäller överallt på storskärmen: inmatningen visar lyfteffekten i watt bara med råa watt (annars "Räknas från vikten"), vikten skrivs i ett dolt fält, instrumenten visar "Din effekt" och "Krävd effekt här" i watt bara med råa watt, och resultatet visar medel- och maxeffekt i procent av lyfteffekten.

## 7. Spelflöde

Tillstånd: `IDLE → SETUP → MENU → READY → COUNTDOWN → FLYING → FINISHED → IDLE`

Läget väljs på startskärmen. "Så högt som möjligt" (det som beskrivs här) går från SETUP direkt till READY. Fjällräddaren går till MENU, där deltagaren väljer en övning, en lektion eller uppflygningen (se `plan.md` §3); efter skolan går FINISHED tillbaka till MENU. Alla flygningar förs in i deltagarens loggbok.

Helikoptern i "så högt som möjligt" (`freeFlightHelicopter` i `helicopters.js`, `physics-plan.md` §4): barn flyger skolhelikoptern utan tak. Ungdomar och vuxna flyger skolhelikoptern upp till Kebnekaise (2 097 m), där den kräver lika mycket som räddningshelikoptern vid havsnivån. Når man taket slutar passet som godkänt, och nästa gång flyger man räddningshelikoptern utan tak. Det sparas i profilen på namnet (`rescue`); anonyma börjar om varje gång. Uppflygningen i Fjällräddaren ger också räddningshelikoptern.

- **IDLE**: startskärmen med loggan ERGCOPTER, "Driv högre. Nå längre." och menyn: Så högt som möjligt, Fjällräddaren, Inställningar, Topplista och Flygloggar, plus Demo (`?demo`) nere till vänster. Enter väljer Så högt som möjligt, piltangenterna flyttar mellan valen. Topplistan visas med knappen, efter en fri flygning och av sig själv när ingen rört spelet på 30 s (20 s topplista, 30 s meny, om och om igen). Bakom flyger helikoptern en demotur (`attract.js`) i kvällsljus: den lyfter, stiger förbi topparna och genom molntäcket till 2 300 m, sjunker och landar, om och om igen. Helikoptern ritas från sidan, och landskapet sjunker undan när den stiger. Demoturen är bara bild, låter inte och påverkar inte topplistan.
- **SETUP** (Ny flygning): operatören matar in namn eller alias (valfritt, tomt blir "Anonym"), ålder och vikt. Åldern ger klassen (avsnitt 12.2) och sparas inte. Ergen måste vara ansluten; anslutningen är en smal rad ovanför startknappen. Bakom formuläret står helikoptern på marken till höger.
- **READY**: ergen är ansluten. Visa "Dra för att lyfta!".
- **COUNTDOWN**: 3-2-1. Drag under nedräkningen ignoreras. Fysiken nollställs.
- **FLYING**: fysik och UI körs, tiden räknas. Passet avslutas vid det första av följande:
  1. Helikoptern har varit i luften och sedan stått på marken med mindre effekt än det krävs för att lätta i `groundEndS` sekunder (standard 5).
  2. Inga drag på `idleEndS` sekunder (standard 10).
  3. `maxSessionS` har uppnåtts (standard 480 s, 0 = av).
  4. Skolhelikopterns tak är nått (inte för barn). Resultatet säger att räddningshelikoptern väntar.
  5. Operatören trycker Esc.
- **FINISHED**: resultatet till vänster i kvällsljus, och till höger spelas landningen upp snabbspolad på högst 3 sekunder. Överst vilket rekord det blev (`core/results.js`): nytt rekord i klassen, dagens rekord i klassen (minst två flygningar) eller nytt personligt rekord (samma namn och klass, inte anonyma) med en guldkrona, annars "Bra flygat, <namn>!" med en medalj. Sedan maxhöjden, en mening om topparna ("Du flög högre än Helags men nådde inte helt till Kebnekaise."), tid, medel- och maxeffekt, antal drag och placering i klassen, och de två senast passerade topparna plus nästa. Knapparna "Flyg igen" och "Till topplistan" står sist som två lika breda, tjocka knappar; på bred skärm börjar raden en bit in och sträcker sig förbi panelerna åt höger, med fältet till vänster tomt (placeringen och tangenttipset visas bara på smal skärm, under knapparna). "Flyg igen" går till READY med samma deltagare. "Till topplistan", tangenttryck eller `resultDisplayS` sekunder (standard 15) går till IDLE med topplistan.

Poäng: `h_max`. Spara namn, `h_max`, tid till `h_max`, klass och tidsstämpel.

## 8. UI (storskärm)

Utseendet följer en mockup: mörka glaspaneler ovanpå scenen, rubriker och siffror i Barlow Condensed (SIL OFL, i `public/fonts/` så att spelet fungerar utan nät), blå knapp för huvudvalet och grön för att starta. Panelerna är mörka i både ljust och mörkt tema; bara inställningspanelen följer temat.

- **Höjdskala** till vänster från marken till en bit över det man siktar på, i fasta steg (2 000, 3 000, 5 000 m …; i skolan 250–1 500 m). Aktuell höjd står i en blå ruta till höger om skalan, vid en cyan markör, som en mekanisk räknare där siffrorna rullar; över 15 m/s byts de direkt, eftersom de ändå inte hinner rulla klart. Höjden hittills lyser cyan längs skalan och tonar ut mot marken; siffrorna bakom rutan döljs. Skalan visar också nästa fjälltopp (en liten bergssiluett), dagens rekord och maxhöjden i passet som små markeringar. En smal, mjuk skugga utan färgton längs vänsterkanten gör att skalan syns mot ljus himmel och moln, och linjerna för rekord och maxhöjd tonar in först till höger om skalan. Kameran följer helikoptern och visar marken när höjden är låg.
- **Effekt (relativ)** uppe till höger (det centrala elementet): `P / P_req(h) − 1` i procent, där `P` är motoreffekten, alltså senaste dragets effekt. Den ändras vid varje drag, så att man direkt ser om draget var för lätt eller för hårt. ±0 % betyder att draget håller höjden när rotorn och farten har ställt in sig. På marken räknas det mot det som krävs för att lätta med markeffekten, och under nedräkningen visas `P / P0 − 1`. Stapeln har ett vitt streck för att hålla höjden en tredjedel in; grönt växer åt höger upp till +200 % och rött åt vänster ned till −100 %, tätare nära strecket. Från +100 % lyser stapeln. Bredvid står maxhöjden i passet och dagens rekord, eller "Din effekt" och "Krävd effekt här" i watt när råa watt är påslaget. Under övningarna tar övningens panel stapelns plats, och samma procent står där som raden Effekt.
- **Variometer** nere till höger: en rund mätare för stig- och sjunkhastighet med noll klockan nio och stigning uppåt, tätare skala nära noll (0, 10, 20, 50 m/s). I övningarna visar panelen effekten och grafen i stället.
- Tid sedan start nere till vänster, som 02:14.
- Rotorns animation följer fysikens rotorvarv under flygningen. Före lyftet följer den ergen (kraftkurvan, eller `P / P0` utan kraftdata), så att deltagaren ser respons redan innan helikoptern lättar.
- Horisontella linjer för dagens rekord och maxhöjden i passet: mjuka, streckade höjdband som tonar in efter skalan och ut mot högerkanten, med etiketten ovanför.
- Milstolpar (konfigurerbara): verkliga toppar från Jämtland och Härjedalen via Norge och Europa upp till Mount Everest, tätare där de flesta pass slutar (800–2 500 m). Listan med källor finns i `milestones.js`. Varje topp får en etikett i glas ovanför: namn, höjd och en bock när toppen är passerad; etiketten lyfts över helikoptern när den kommer nära. Når man en topp sprutar det konfetti, och en banderoll ("Topp passerad") visas.
  - Topparna ritas som berg med snö och skugga som passerar under helikoptern, med samma etiketter. En topp högt över helikoptern ritas genomskinlig, som om den låg långt bort.
- Landskapet visar höjden utan siffror (`scenery.js`): taggiga fjällkedjor i tre lager med snö och skuggsida som sjunker undan när man stiger, en sjö i dalen och helikopterplattan med gul cirkel, ett molntäcke vid 1 900–2 040 m och norrsken högt upp.
- Helikoptern är en räddningshelikopter i vitt och rött som en H135 (`heli-draw.js`): välvd vindruta, skjutdörr, motorkåpa med luftintag, vinsch, sökarljus, stabilisator och inbyggd stjärtrotor (fenestron) i fenan. Lacken skuggas som en rundad kropp med blank högdager och rutorna speglar himlen, varmare i kvällsljus. Rotorbladen syns när rotorn går sakta och blir en skiva i fart.
- Helikoptern ritas från sidan i 2D på alla skärmar. I hovringen visas bandet och en lysande ring runt helikoptern.
- Fartkänsla (`effects.js`): fartstreck och en lätt utzoomning när man stiger eller faller fort, damm från rotorvinden nära marken, och helikoptern gungar i luften och skakar i full stigning. Allt detta är bara bild och påverkar inte fysiken.
- Topplista per klass på startskärmen med namn och höjd, aldrig vikt eller watt (avsnitt 12.2).
- Valfritt ljud: helikopterljud som följer motoreffekten `P / P0`. Hovring (100 %) ger fullt rotorvarv; över 100 % låter det mer (bladslag, dunk, volym) upp till taket 300 %, med tydlig skillnad vid 200 %.

## 9. Inställningar och data

- Alla parametrar ligger i ett samlat konfigurationsobjekt.
- Inställningspanelen har också en del för räddningsuppdragen (`missions-plan.md` §7): bibliotekets status, export och import av uppdragspaket, röst till biblioteket och nycklarna till Claude och ElevenLabs. Nycklarna sparas bara i webbläsaren (`skierg.keys.v1`) och följer aldrig med i ett paket eller en flyglogg.
- Inställningspanel för operatören (tangent S, kugghjulet eller Inställningar på startskärmen) med redigering och återställning till standard. Sparas i localStorage.
- Topplistan kan exporteras som JSON eller CSV och rensas (med bekräftelse).

### 9.1 Flygloggen

Varje flygning spelas in (`flightlog.js`), så att man i efterhand kan se vilka moment som är svåra och varför. Loggen är text som går att klistra in i en chatt för analys.

- **Huvud:** övning eller uppdrag, helikopter med databladet (`liftWkg`, `massKg`, `rotorR`, `hubH`, `G`, `rotorTauS`, `ceiling`), tidssteget, motorn, resultat och de slumpvärden övningen drog (när motorn stannar). För ett räddningsuppdrag också nivån, svaret på "Bra uppdrag?" (`betyg`) och uppdragets data på en rad (`uppdrag`), så att det går att spela upp. Bildfrekvensen i snitt (`bildfrekvens`), eftersom en hackig scen känns som en trög helikopter.
- **Sammanfattning** per moment och steg: tid och utfall, antal drag, snitteffekt och hur mycket effekten ändras från drag till drag, höjder, vändningar (farten byter riktning) och sättningar. Kraftkurvan sammanfattas med toppkraft och hur lång tid det tar från att kraften börjar tills effekten når motorn.
- **Händelser:** steg, instruktörens besked, lyft, sättningar med fart, motorstopp, övertagande, paus och slut.
- **Drag:** flygtiden då motorn fick draget, effekten, höjd och fart, effekten mot det som krävs (`P / P_req` i %, instrumentet visar samma minus 100), stigfarten draget leder till, om draget drev motorn (ok, dubblett, paus eller motorstopp) och kraftkurvan i N med tiden från första sampel (USB och demo).
- **Spår:** höjd, fart, lyftkraft mot tyngd och motoreffekt var 0,5 s, och var 0,1 s under 25 m och när farten ändras fort (fall och hämtningar).
- **Integritet (avsnitt 6):** effekten står i procent av lyfteffekten `P0` utan last, aldrig i watt, och vikten finns inte med.
- **Uppspelning:** fysiken räknas relativt `P0`, så dragen och slumpvärdena räcker för att flyga samma pass igen genom spelet (`replayLog` i `sim.js`), med loggens datablad. `npm run flightlog -- logg.txt` skriver ut sammanfattningen, de sista dragen före varje sättning och hur väl uppspelningen följer loggen. Med `--set rotorTauS=1` provas samma drag med andra parametrar; spelaren hade förstås flugit annorlunda, så det är en fingervisning.
- **I gränssnittet:** Flygloggar på startskärmen (tangent L) listar de 10 senaste flygningarna med Spela upp, Kopiera och Ladda ned. De sparas i localStorage (`skierg.flightlog.v1`); blir lagringen full släpps de äldsta. Går urklippet inte att använda visas loggen markerad, så att man kan kopiera den själv.
- **Uppspelning** (`logplayer.js`): höjden över tiden som en linje över fjälltopparna man passerade, med toppen där linjen nådde höjden. Himmel och fjäll ritas i 2D. Linjen är grön när helikoptern stiger, gul när den håller höjden och röd när den sjunker; sättningar är vita prickar vid marken och helikoptern ritas där den var. Spela och pausa (mellanslag), spola med reglaget eller piltangenterna och välj fart 1–16×. Spela upp (eller ett klick på raden i listan) visar uppspelningen i helskärm: kartan fyller skärmen med rubriken och rutan med namn, höjd, tid och datum överst och uppspelningsraden nederst. Esc eller listknappen går tillbaka till listan, Esc en gång till stänger. Scenen bakom ritas inte medan uppspelningen täcker den. Topparna och sättningarna läses ur loggens händelser (`logTimeline` i `flightlog.js`).
- En övning på ett par minuter ger 20–60 kB, mest spåret nära marken och kraftkurvorna.

## 10. Tester

**Fysik** (`test/physics.test.js`)
- Standardatmosfären: tätheten på Kebnekaise, Mont Blanc, Everest och 15 km, och omvänt höjden från tätheten.
- Hovringen kräver `σ^−1,5` högt över marken, och hovring på höjden h står still på `P_req(h)` i båda helikoptrarna, även nära marken.
- Markeffekten: på marken räcker 82 % och 79 % av `P0`. Den är en fjäder: under hovringseffekten hittar helikoptern en höjd nära marken.
- Stadig stigning ger `G * σ * (P − P_req) / P0`, jämviktshöjden är där hovringen kräver effekten, och fysiken ligger inom 1 % av den stadiga stigningen från 3 minuter.
- Rotorns tröghet: varvet följer motorn, och räddningshelikoptern är trögare. Utan motor faller helikoptern med 9,81 m/s² tills autorotationen bromsar fallet.
- Last i kg mot helikopterns vikt. Taket stoppar stigningen.
- 80 kg och 45 W i skolhelikoptern: lättar aldrig. Höjden blir aldrig negativ. En mjuk sättning mäts med farten i första nedslaget.

**Viktskalning** (tolerans ±0,1 W)
- Lyfteffekten är vikten gånger växeln: 60 kg → 45 / 60 W, 100 kg → 75 / 100 W i skol- och räddningshelikoptern.

**Motorn**
- Varje drag gäller för sig, utan medelvärde, och hålls tills nästa drag.
- Motorn stannar när nästa drag dröjer mer än 1,25 × förra perioden.
- Dubbletter av samma `strokeCount` ignoreras.

**Flygloggen** (`test/flightlog.test.js`)
- Dragen, spåret, stegen och sättningarna spelas in. Spåret är tätt nära marken och glest högre upp.
- Effekten står i % av `P0`; `P0` i watt bara med råa watt påslaget.
- Drag som inte driver motorn märks: dubblett, paus och motorstopp. Kraftkurvan hör till nästa drag.
- Texten går att läsa tillbaka, även med annan text runt omkring.
- Uppspelningen flyger samma pass: samma utfall och sättningar, och höjden skiljer under 0,1 m.
- De 10 senaste loggarna sparas; blir lagringen full släpps de äldsta.

**Resultatet** (`test/results.test.js`)
- Topparna kring maxhöjden, meningen om höjden och vilket rekord det blev: i klassen, i dag eller personligt.

**Topparna i scenen** (`test/flyover.test.js`)
- Bergen passerar strax under helikoptern när den når toppens höjd.

**Strategisimulator** (utvecklarverktyg)
Ett headless-skript (`npm run simulate`) som kör `ScriptedSource`-profiler genom samma motor och fysik och skriver ut `h_max`. Används för trimning. Profilerna står i avsnitt 12.3.

## 11. Byggordning

1. Fysikkärna, konfiguration, enhetstester och strategisimulator.
2. MockSource och grundläggande UI.
3. Pm5Source med Web Bluetooth och debugläge för råa bytes.
4. Spelflöde, topplista och inställningspanel.
5. Finputs: milstolpar, ljud och animationer.

## 12. Standardvärden för blandad publik

Fysiken har inga rattar (avsnitt 5). Det som skiljer ett event med barn, otränade och elit från en hemmaträning är bara spelflödet nedan och helikoptern: barn flyger skolhelikoptern utan tak, övriga börjar i skolhelikoptern och tar sig till räddningshelikoptern via Kebnekaise.

### 12.1 Standardvärden

| Namn | Standard |
|---|---|
| `maxSessionS` | 480 s |
| `dt` | 0,05 s |
| `maxStrokeS` | 3 s |
| Växeln | 0,75 W/kg (skol), 1,0 W/kg (räddning) |

- Vikten anges som heltal mellan 15 och 200 kg.
- Sparade inställningar med de gamla fysikparametrarna (`P_ref`, `H_air`, `G`, `g`, `rotorTauS`, `weightMode`, `cushion`, `cushionM`, `maxSinkRate`) rensas bort av `sanitize`. Allt annat som operatören har ändrat behålls.

`P0`:

| Vikt | 15 kg | 30 kg | 60 kg | 80 kg | 120 kg |
|---|---|---|---|---|---|
| Skolhelikopter | 11,25 W | 22,5 W | 45 W | 60 W | 90 W |
| Räddningshelikopter | 15 W | 30 W | 60 W | 80 W | 120 W |

### 12.2 Klasser och topplista per klass

- Klasserna är **Barn** (till och med 12 år), **Ungdom** (13–17 år) och **Vuxen** (18 år och äldre). Inmatningen frågar efter åldern och räknar fram klassen (`classForAge` i `config.js`). Bara klassen sparas, aldrig åldern.
- För barn visas en påminnelse till operatören: spjäll 3–5, och pall vid behov om barnet inte når handtagen.
- Topplistan visas per klass. Startskärmen bläddrar själv mellan klasserna (var 8:e sekund) så att publiken ser alla. En sammanlagd lista kan slås på som extra flik i inställningarna.
- Placering och dagens rekord räknas inom deltagarens klass.
- Topplistan sparas som `skierg.leaderboard.v2`. Höjderna i v1 flögs med den gamla modellen och ligger kvar orörda.

### 12.3 Förväntat utfall och balanskontroll

Förväntad maxhöjd efter 8 min jämn effekt, utan tak:

| Person | Vikt | Effekt | Skolhelikopter | Räddningshelikopter |
|---|---|---|---|---|
| Barn | 30 kg | 40 W | 2 480 m | 1 479 m |
| Otränad vuxen | 70 kg | 110 W | 3 310 m | 2 385 m |
| Motionär | 80 kg | 180 W | 5 279 m | 4 478 m |
| Stark SkiErg-användare | 80 kg | 300 W | 8 316 m | 7 580 m |
| Elit | 90 kg | 420 W | 9 646 m | 8 899 m |

I spelet når vuxna högst Kebnekaise i skolhelikoptern.

Balanskontroll för en stark person på 80 kg i räddningshelikoptern. Det bästa passet är ungefär hela passet, eftersom riktig luft närmar sig taket långsamt:

| Insats | Maxhöjd |
|---|---|
| 30 s @ 450 W | 2 107 m |
| 3 min @ 320 W | 5 485 m |
| 5 min @ 295 W | 6 470 m |
| 8 min @ 270 W | 6 939 m |
| 10 min @ 260 W | 7 030 m |
| 60 min @ 200 W | 5 927 m |

Strategisimulatorn (`npm run simulate`) skriver ut tabellerna för båda helikoptrarna, med stadig stigning, fysiken, spelet och taket, plus slutspurt (7 min @ 260 W + 1 min @ 350 W) och för hård start (2 min @ 350 W + 6 min @ 240 W). `--set rotorTauS=1` provar ett annat datablad.

### 12.4 Förväntat utfall i inställningspanelen

Inställningspanelen visar testpersonerna i båda helikoptrarna, med taket i skolhelikoptern, och balanskontrollen (`calibration.js`). Det finns inget att kalibrera på plats.

### 12.5 Tester

`test/defaults.test.js` kontrollerar standardvärdena, `P0`-tabellen, förväntat utfall och balanskontrollen (stadig stigning ±0,5 %, fysiken ±1 %), att det bästa passet är ungefär hela passet, förhandsvisningen med taket, viktgränserna 15–200 kg, klasserna och topplistan per klass.

## 13. Öppna punkter

- Databladen är uppskattningar från riktiga helikoptrar. Rotorns tröghet ska provas på riktig erg (`physics-plan.md` §7).
- Topplistan blandar skol- och räddningshelikoptern inom klassen.
- Om vågen ska kopplas direkt till spelet.