# Riktig fysik: ergen är gasreglaget

Fysiken ska fungera 1 till 1: man knappar in sin vikt och drar i handtagen, och helikoptern flyger efter verklig aerodynamik. Allt utom en multiplikator, växeln, kommer ur fysiken eller ur riktiga helikoptrars datablad. Den här planen ersätter den förra (rotorn som energilager), som är byggd och finns kvar i modellen nedan.

## Status

Byggt i `physics.js`, `helicopters.js`, `game.js` och `calibration.js`, med tester. Spec §5, §6 och §12 beskriver modellen och gäller före den här planen. Det som återstår är att prova på riktig erg (§7).

## 1. Besluten

| Del | Beslut | Ersätter |
|---|---|---|
| Luften | Standardatmosfären (ISA) | `H_air` |
| Motorn | Ergen är gasreglaget. Motorn andas fjälluft och tappar effekt i takt med luftens täthet | – |
| Växeln, det enda spelvalet | Skolhelikoptern 0,75 W/kg, räddningshelikoptern 1,0 W/kg | `P_ref`, `m_ref` |
| Vikten | Kroppsvikten gånger växeln, inget annat | Det rättvisa viktläget (`k = 2/3`) |
| Tyngdkraften | 9,81 m/s² | `g = 15` |
| Stigförmågan `G` | Från databladet: skol 11, räddning 17,5 | `G = 20` |
| Rotorns tröghet | Från databladet: skol 1 s, räddning 2 s | 0,5 s för båda |
| Nära marken | Markeffekt från rotorns storlek och navhöjd | Luftkudden (`cushion`, `cushionM`) |
| Last | Riktig vikt i kg mot helikopterns vikt | Andel av kroppsvikten |
| Skolhelikopterns tak | Kebnekaise (2 097 m) utom för barn. I fri flygning slutar passet där som godkänt | 1 500 m |
| Passet | 8 minuter som förut, inget bränsle | – |
| Sjunkgräns | Ingen | `maxSinkRate` |

Kvar i `config.js` blir bara tidssteget `dt` och motorns hantering av dragen (`maxStrokeS` och faktorn 1,25 i `engine.js`). De är inte fysik utan signal och numerik.

## 2. Modellen

Kedjan är drag → gasreglaget → motorn → rotorn → lyftkraft mot tyngd.

```
σ(h)    = standardatmosfären                   luftens täthet relativt havsnivån
P_mot   = P · σ                                motorn tappar effekt med tätheten
k(h)    = 1 / (1 − (R / 4z)²)                  markeffekten (Cheeseman–Bennett), z = h + navhöjden
n       = √(E / E0)                            rotorvarv relativt hovringsvarvet vid havsnivån
T / Mg  = k · σ · n² / w                       lyftkraft mot tyngd, w = massa relativt tom helikopter
dE/dt   = P_mot − P0 · σ · n³ − T · v          motor − luftförlust − arbete på helikoptern
dv/dt   = g · (T / Mg − 1)                     g = 9,81 m/s²
dh/dt   = v
```

- `P0 = växeln · kroppsvikten`: effekten på ergen som håller den tomma helikoptern svävande vid havsnivån, högt över marken.
- Tyngden är `Mg = P0 / G`, och `E0 = 1,5 · rotorTauS · P0`.
- Standardatmosfären: `σ = (1 − h / 44 330,8)^4,2559` upp till 11 km, och sedan `0,2971 · e^(−(h − 11 000) / 6 341,6)`.

**Det som följer:**

- **Hovring** på höjden h kräver `P0 · w^1,5 · (σ · k)^−1,5` på ergen. Rotorn kräver `σ^−0,5` (rörelsemängdsteorin) och motorn tappar `σ`.
- **Stadig stigning** ger `v = G · σ · (P − P_req(h)) / (w · P0)`. Överskottet går till lägesenergi, men motorn ger bara σ av ergens effekt.
- **Taket** för en effekt är höjden där `σ = (P / P0)^(−2/3)`. Varje 10 % starkare ger ungefär 500–650 m högre tak, oavsett hur stark man är.
- **Autorotation:** när helikoptern sjunker driver fallet rotorn, och fallet bromsas.
- **Markeffekten är en fjäder, inte en broms.** Mellan ungefär 85 och 100 % av `P0` hittar helikoptern själv en höjd nära marken och stannar där.

| Fjäll | Höjd | Täthet | Krav för att sväva |
|---|---|---|---|
| Havsnivå | 0 m | 100 % | ×1,00 |
| Åreskutan | 1 420 m | 87 % | ×1,23 |
| Kebnekaise | 2 097 m | 81 % | ×1,36 |
| Mont Blanc | 4 806 m | 61 % | ×2,08 |
| Everest | 8 849 m | 39 % | ×4,14 |

## 3. Helikoptrarna

Ungefärliga mått från riktiga helikoptrar. `G` är hovringseffekten per newton tyngd: `√(diskbelastning / 2ρ) / verkningsgrad`.

| | Skolhelikopter | Räddningshelikopter |
|---|---|---|
| Växel | 0,75 W/kg | 1,0 W/kg |
| Vikt | 620 kg | 6 400 kg |
| Rotor | 7,7 m, navet 2,7 m upp | 13,8 m, navet 4,5 m upp |
| Diskbelastning, verkningsgrad | 132 N/m², 0,65 | 420 N/m², 0,75 |
| `G` | 11 m/s | 17,5 m/s |
| Rotorns tröghet | 1 s | 2 s |
| Sväva på marken | 82 % av `P0` | 79 % av `P0` |
| Tak | Kebnekaise utom för barn | inget |

Skolhelikoptern är lätt byggd och kräver därför mindre per kilo. Den är lugn och förlåtande: ett drag 20 % över hovring lyfter den 3 m. Räddningshelikoptern är en tredjedel tyngre att hålla svävande och svarar trögare, men den lyfter 5 m på samma drag.

## 4. Vem flyger vad

- **Barn** flyger skolhelikoptern utan tak i "så högt som möjligt".
- **Ungdomar och vuxna** flyger skolhelikoptern upp till Kebnekaise. Där kräver den 1,02 W/kg, lika mycket som räddningshelikoptern vid havsnivån. Når man taket slutar passet som godkänt, och profilen får `rescue`. Nästa gång flyger man räddningshelikoptern, utan tak.
- **Uppflygningen** i Fjällräddaren ger också räddningshelikoptern.
- **Övningarna** flygs alltid med skolhelikoptern.
- Anonyma deltagare sparas inte, så de börjar om i skolhelikoptern varje gång.

Tid till Kebnekaise i skolhelikoptern:

| Effekt | Tid |
|---|---|
| 1,2 W/kg | når inte fram på 8 min (1 970 m) |
| 1,33 W/kg | 6:08 |
| 1,57 W/kg | 3:56 |
| 2,25 W/kg | 1:59 |
| 3,75 W/kg | 0:58 |

Gränsen går alltså vid ungefär 1,25 W/kg. Den som knappt orkar lyfta räddningshelikoptern blir kvar i skolan ett tag till.

## 5. Förväntat utfall

Efter 8 minuter jämn effekt, utan tak (`npm run simulate`):

| Person | Vikt | Effekt | Skol | Räddning |
|---|---|---|---|---|
| Barn | 30 kg | 40 W | 2 480 m | 1 479 m |
| Otränad vuxen | 70 kg | 110 W | 3 310 m | 2 385 m |
| Motionär | 80 kg | 180 W | 5 279 m | 4 478 m |
| Stark SkiErg-användare | 80 kg | 300 W | 8 316 m | 7 580 m |
| Elit | 90 kg | 420 W | 9 646 m | 8 899 m |

Det bästa passet blir ungefär hela passet: 8 min @ 270 W ger 6 939 m i räddningshelikoptern, mot 6 470 m på 5 min och 7 030 m på 10 min. Riktig luft närmar sig taket långsammare än den gamla modellen, så långa jämna pass lönar sig.

## 6. Följder

- **Topplistan börjar om** (`skierg.leaderboard.v2`). Höjderna i v1 flögs med en annan modell och ligger kvar orörda.
- **Inställningspanelen** har inga fysikrattar längre. Den visar förväntat utfall i båda helikoptrarna.
- **Landningen är svårare.** Med jämn effekt sätter skolhelikoptern ner under 1,5 m/s mellan ungefär 77 och 83 % av `P0`, och räddningshelikoptern bara kring 83–85 %. Över det svävar den på markeffekten, och under det blir sättningen hård. Med luftkudden räckte allt mellan 30 och 90 %. Autopiloten klarar alla övningar, men den träffar effekten exakt.
- **Lasten märks knappt.** Sandsäcken på 25 kg kräver 6 % mer i skolhelikoptern, och en patient på 100 kg 2,4 % mer i räddningshelikoptern. Det är så i verkligheten också: höjd, vind och väder stoppar en räddningshelikopter, inte patientens vikt.
- **Flygloggen** har helikopterns datablad i huvudet, och uppspelningen använder loggens värden. `--set` i `tools/flightlog.js` och `tools/simulate.js` provar andra värden.

## 7. Öppna frågor

- **Riktig erg:** Känns rotorns tröghet (1 och 2 s) och tyngdkraften rätt i armarna? Det är det första att prova.
- **Landningen:** Går 77–83 % att träffa med ergen, och går räddningshelikopterns smala fönster alls? Markeffekten har ingen dämpning i modellen utöver rotorn. Om det inte går ändras övningen, inte fysiken.
- **Databladen** är uppskattningar. Rotorns tröghet bör kontrolleras mot riktiga siffror.
- **Namnet:** värdena för räddningshelikoptern (6 400 kg) hör till en medeltung tvåmotorig helikopter, men den heter "Lätt räddningshelikopter" i karriären (plan.md §2). En riktig lätt räddningshelikopter (cirka 2 900 kg, rotor 10,2 m) ger nästan samma `G`, men patienten väger mer mot den. Den tunga helikoptern i plan.md §2 kan få dagens värden.
- **Topplistan** blandar helikoptrar inom klassen. En vuxen som når Kebnekaise i skolhelikoptern har 2 097 m kvar på listan, även om räddningshelikoptern sedan ger lägre höjder.
