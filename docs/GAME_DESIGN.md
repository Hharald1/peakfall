# PEAKFALL – speldesign

*Arbetsnamn (byt gärna). Version 1 · december 2026.*

**En mening:** Ett 3D-snowboardspel för iPhone där ett enda obrutet åk tar dig från carving och tricks, ut över klippkanten, genom kanjoner i wingsuit, ner i djup puder – och vidare, utan att någonsin stanna.

**Slogan:** *Ride it. Send it. Fly it. Land it.*

---

## 1. Det perfekta åket (läs detta före varje milstolpe)

> Solen går upp bakom toppen. Du droppar in och carvar genom pudret så att snön sprutar i motljuset. En naturlig kicker kastar upp dig – backside 720 med melon-grab, ren landning. Du håller en nose-press över platån för att hålla kombon vid liv, glider ett räcke och ser de orangea flaggorna vid klippkanten.
>
> Du tuckar, laddar och släpper. Marken försvinner. Allt går i slow motion i ett halvt andetag medan kameran drar ut och visar dalen tvåhundra meter under dig.
>
> **WINGS.** Dräkten slår upp med en smäll. Du dyker ner i kanjonen i 190 km/h, tre meter från klippväggen – **INSANE PROXIMITY x4** – och kondensstrimmor ryker från händerna. Du trär dig genom isbågen, drar upp, landningsmarkören lyser grönt, du sveper upp i exakt rätt ögonblick och sätter landningen i en vägg av puder: **PERFECT FLARE.**
>
> Kombon lever fortfarande. x14. Bakom dig mullrar lavinen. Du rider vidare.

Det där är spelet. Allt vi bygger ska göra just den sekvensen bättre, snyggare och lättare att uppleva.

---

## 2. Designpelare

1. **Obrutet flow.** Åkning → luft → flygning → landning → åkning. Inga laddningsskärmar, inga klipp, ingen paus. Fart och kombo följer med genom alla lägen.
2. **Två tummar, oändligt djup.** Kul redan första minuten, fortfarande nytt efter 20 timmar.
3. **Fart man känner.** Känsla före realism: kamera, FOV, vind, snörök och ljud säljer hastigheten.
4. **Risk lönar sig.** Närmare berget, större tricks, längre kombos = fler poäng. En vurpa kostar kombon – aldrig mer än två sekunder av ditt liv.
5. **Ett åk till.** Åk på 1,5–3 minuter, omstart med ett tryck, alltid ett nytt mål inom räckhåll.

---

## 3. Kontroller

Liggande läge. Vänster halva av skärmen styr, höger halva gör saker. Inga synliga knappar under åket – utom **WINGS** och **SEND** när de behövs.

| Läge | Vänster tumme | Höger tumme |
|---|---|---|
| **Åkning** | Dra i sidled = sväng/carva (flytande joystick: där du sätter tummen är mitten) · Dra bakåt = kasa/bromsa | **Håll** = tucka (mer fart) och ladda hopp · **Släpp** = ollie · Svep upp/ner och håll = nose-/tail-press |
| **I luften** | Lätt luftstyrning | **Svep ←/→** = spin (varje svep +180°, håll kvar för att fortsätta snurra) · **Svep ↑/↓** = front-/backflip · **Tryck och håll** = grab (riktningen väljer vilken) – släpp innan landning! |
| **Räcke/box** | Håll balansen (vänster/höger) | Svep = hoppa av med spin |
| **Wingsuit** | Dra = flyg: sidled lutar och svänger, upp = dra upp, ner = dyk (kan inverteras) | **Håll** = fäll in armarna och dyk snabbare · **Svep ←/→** = barrel roll · **Svep upp** = FLARE inför landning |

- **Fälla ut vingarna:** WINGS-knappen pulserar när du faller fritt med minst 12 m luft under dig. Tryck på den – eller dra isär båda tummarna samtidigt (som att sträcka ut armarna).
- **Tillval i inställningar:** tilt-styrning (gyro), inverterad pitch, känslighet, landningshjälp (vrider dig till närmaste landningsbara läge om du är inom ±30°).
- **På datorn (för test):** WASD/pilar = styr/flyg · B = broms · Mellanslag = tuck/hopp · I J K L = svep upp/vänster/ner/höger · Shift = grab · E = vingar · R = omstart · F1 = debugpanel.

---

## 4. Mekaniken

### 4.1 Åkning
- Tyngdkraften driver allt: brantare = snabbare. Ingen gasknapp.
- **Carving (som på riktigt):** brädan följer kanten som en räls, så en ren carve kostar ingen fart – men ger inte heller fart, det gör bara lutningen. Kanten håller bara så mycket: i hög fart blir svängen vidare. Fart styrs med svängens form (tvärs över backen = långsammare). Drar du hårt glider brädan lite (sladd, snörök, lite fartförlust). Djup carve böjer brädan och vid kantbytet fjädrar den tillbaka (rebound) – en liten knuff in i nästa sväng.
- **Kasa/bromsa:** dra spaken bakåt – brädan vrids tvärs och sladdar på kanten; ju längre bak, desto hårdare. Spakens sida väljer håll, annars hälkanten.
- **Snötyper** (syns i grafiken): *puder* – mjukt, lite långsammare, förlåtande landningar, enorm snörök · *pist* – snabbt, bra grepp · *is* – halt, sladdar, skrapljud.
- **Tuck & ollie:** håll höger tumme = mindre luftmotstånd och laddat hopp; släpp = ollie (0,8–1,8 m beroende på laddning). Släpp precis vid en kant = extra pop (**PERFECT POP**).
- Terrängen kastar upp dig naturligt över krön, kanter och kickers.

### 4.2 Luft & tricks
- **Spins** 180–1440 i 180-steg, **flips** fram och bak, **grabs:** Indy, Melon, Nose, Tail, Method, Stalefish. Håll grabben längre = tweak-bonus.
- **Landning:** brädan ska peka ungefär längs farten (±35°). Baklänges = **switch** (bonus). Fel vinkel eller kvarhållen grab = vurpa.
- **Trick-namnen byggs automatiskt:** "SWITCH BACKSIDE 900 MELON", "DOUBLE BACKFLIP INDY".
- Skidor (senare) använder samma system med eget språk: "Misty 720", "Cork 1080", "Rodeo".

### 4.3 Räcken, boxar och presses
- Landa på räcke/box = grind med balansmätare. Hoppa av med spin för bonus.
- **Presses** (nose/tail) på marken håller kombon vid liv mellan hindren – nyckeln till riktigt långa kombos.

### 4.4 Klippor & wingsuit – spelets hjärta

**Exit-punkter.** Klippkanter markerade med orangea flaggor och vindstrut. Alla tillräckligt höga drop går att flyga från, men exit-punkterna leder till de bästa flyglinjerna: kanjoner, ringar och isbågar.

**Utfällning.** WINGS pulserar vid fritt fall med ≥ 12 m till marken. Dräkten slår upp med en smäll, en kamerakick och en kort slow motion (första gången per klippa). Brädan sitter kvar på fötterna – det här är arcade, inte verklighet.

**Flygning (arcade).**
- Du väljer glidvinkel: dyk = fart, dra upp = farten blir höjd. Glidtal ungefär 3:1.
- Fart 110–220 km/h. Du svänger genom att luta (bankade svängar).
- **Stall** under ~70 km/h: vinden tystnar, dräkten fladdrar, skärmkanten varnar. Dyk för att rädda dig – annars tumlar du.
- **Barrel roll** och tuck-dyk för stil och fart.

**Proximity – nära ger poäng.**

| Avstånd till terräng, träd eller väggar | Nivå | Multiplikator |
|---|---|---|
| under 15 m | CLOSE | x1 |
| under 7 m | TIGHT | x2 |
| under 3 m | INSANE | x4 |

Från TIGHT och närmare: kondensstrimmor från händer och fötter, fartlinjer i skärmkanten, vindsus och lätt skakning.

**Mål i luften.** Guldringar, "trä nålen"-passager (isbågar, sprickor, smala trädgångar) och hemliga flyglinjer ger stora bonusar.

**Rättvis varning.** När du är på väg rakt in i berget (mindre än ~1,2 s till smäll) blinkar skärmkanten rött och ett pip hörs.

**Landning med FLARE.** Under ~25 m över en landningsbar sluttning visas en landningsmarkör på snön – grön, gul eller röd efter hur bra landningen blir just då. Svep upp i rätt ögonblick för att flara (bromsa fallet):
- **PERFECT FLARE** – låg fallhastighet och rätt vinkel: bonus, fartboost, slow motion, pudersmäll
- **CLEAN** – kombon lever
- **SKETCHY** – kombon lever men ingen bonus
- **BAIL** – vurpa

Puder ger större fönster; sten och is är hårt.

**Övergången är spelets viktigaste ögonblick:** vingarna fälls ihop, brädan slår i pudret, snön exploderar, kameran dippar – och du åker vidare i samma fart. Inget avbrott, ingen meny, ingen paus.

### 4.5 Vurpor
Kort tumling (1–1,5 s) i ett snömoln, sedan tillbaka på senaste säkra punkt med fart nedför. Kombon försvinner, bankade poäng finns kvar. Inget "game over" i fri åkning.

### 4.6 Faror
Träd, stenar, glaciärsprickor, isfläckar – och på vissa banor **laviner** som jagar dig nerför berget. Lavinen mullrar i ljudet och syns i en kort kamerablick bakåt.

### 4.7 SEND-mätaren
Stil fyller SEND-mätaren: tricks, proximity, perfekta landningar, nära-ögat. Full mätare → tryck på den: **SEND MODE** i 8 sekunder – dubbla poäng, musiken drar igång, lite mer fart och snurr, glödande snöspår.

---

## 5. Poäng & kombos

- **Basvärden (startpunkt för tuning):** spin 180 = 100 · 360 = 250 · 540 = 450 · 720 = 700 · 900 = 1 000 · 1080 = 1 400 · 1260 = 1 850 · 1440 = 2 400 · flip 600 per varv · grab 150 + tweak · räcke 100/s · press 50/s · proximity 50–400/s · ring 500 · trä nålen 2 000 · PERFECT FLARE 1 000 · switch-landning +20 %.
- **Kombo:** allt samlas i en pott × multiplikator. Multiplikatorn ökar för varje *ny* trick-typ i kombon. Samma trick igen ger 50 % → 25 % → 10 % – variation lönar sig.
- **Kombotimer:** 2,5 s när du bara åker på marken. Tricks, presses, räcken, flygning och proximity håller den vid liv.
- **Banka:** timern går ut utan vurpa → stor siffra, "cha-ching".
- **Tappa:** vurpa eller BAIL → rött sprickande "BAILED", potten är borta.
- **Per åk:** brons, silver eller guld + tre stjärnutmaningar per linje.

---

## 6. Spelets struktur

### 6.1 Ett åk (1,5–3 min)
Start på toppen → vägval (säker pist eller klipplinjer) → minst 2–3 flygningar → mål i dalen → resultat (poäng, längsta kombo, längsta flygning, medalj, mynt) → **ÅK IGEN** med ett tryck.

### 6.2 Lägen
- **Berg (kampanj):** byggda linjer med mål och stjärnor.
- **Free Ride (oändlig):** genererat berg som aldrig tar slut. Miljöerna roterar, svårigheten stiger, distans + poäng.
- **Daily Drop:** samma berg för alla varje dag (datumet är seed). Ditt bästa resultat sparas. Online-topplista kan komma senare.

### 6.3 Bergen
1. **First Tracks** – solig morgonskål. Lär ut allt: svänga, hoppa, spin, grab, räcke, en liten klippa och första glidflygningen över en jättelik pudersluttning.
2. **Pine Ridge** – tät skog, trädjibbar, naturliga kickers och första kanjonflygningen mellan granarna.
3. **Norrsken** – svenska fjällen på natten. Norrsken på himlen, öppna vidder och spelets längsta glidflygningar.
4. **Glacier Canyon** – isblå sprickor, isbågar och ringar. Proximity-paradiset.
5. **Avalanche Peak** – toppen i storm, enorma klippor och en lavin som jagar dig hela vägen ner.

Varje berg har flera linjer, en hemlig linje och fem gömda gyllene goggles.

### 6.4 Progression
- XP, nivåer och mynt efter varje åk. Inga köp och ingen reklam i första versionen.
- **Sporter:** snowboard först, skidor senare.
- **Utrustning med stats:** brädor (Twin, Freeride, Powder Swallowtail) – fart, grepp, pop, snurr · wingsuits (Glide, Speed, Acro) – glid, fart, smidighet.
- **Kosmetika:** färg på jacka och byxor, mössor, goggles-glas, brädgrafik, snöspårsfärg, landningseffekter, wingsuit-mönster.
- **Utmaningar:** tre stjärnor per linje – t.ex. "Banka 50 000 i en kombo", "Trä isbågen", "PERFECT FLARE efter minst 15 s flygning", "1080 från stora kickern", "Spring ifrån lavinen" – plus tre dagliga uppdrag.

---

## 7. Första minuten

- Inga menyer före första åket: titelbild där en AI-åkare åker i bakgrunden → **TRYCK FÖR ATT DROPPA IN** → du åker direkt.
- Tips dyker upp exakt när de behövs och försvinner när du klarat dem två gånger: första svängen, första krönet ("håll för att ladda hopp"), första kickern ("svep för att snurra"), första klippan ("WINGS!"), första landningen ("svep upp för att flara").
- Första flygningen har ett generöst landningsfönster så att den nästan alltid blir PERFECT.
- Första resultatskärmen visar mynt och något nytt att låsa upp → ett åk till.

---

## 8. Känsla – checklista

- **Kamera:** följer mjukt bakom och ovanför · FOV 60° → 82° med farten · sänks och kommer närmare i hög fart · drar ut med slow motion (0,35x i 0,6 s) vid klippexit och PERFECT FLARE · lätt skak vid hårda landningar · lutar med i svängarna under flygning · tittar lite framåt i färdriktningen.
- **Partiklar:** snörök vid carving (mängd = fart × kant), pudersmäll vid landning, kondensstrimmor i flygning, fartlinjer, fallande snö, snö som lossnar från granar du susar förbi.
- **Ljud:** vind som stiger med farten, kantskrap, pop, duns vid landning, whoosh vid nära-ögat, stigande pling för varje trick i kombon, ackord när du bankar, krasch vid vurpa.
- **Haptik** (i den riktiga iPhone-appen): lätt vid landning, mer vid PERFECT, kraftig vid vurpa.
- **UI:** stora, feta siffror · trick-flöde längst ner i mitten · fart uppe till vänster · höjd och proximity-mätare under flygning · minimalt · respekterar notch och hemindikator.
- **Läsbarhet:** exit-punkter och landningszoner syns tydligt (orangea flaggor, mjukt sken). Faror syns i tid även i hög fart.

---

## 9. Grafisk stil

- Stiliserad low-poly med rena former: kritvit snö med blå skuggor, varmt solljus, gradienthimlar och dimma som ger djup.
- Färger per berg: soluppgång (persika/guld) · skog (teal/grön) · norrsken (violett/grön) · glaciär (cyan/turkos) · storm (grått/vitt).
- **Åkaren tills den riktiga modellen kommer:** en low-poly-figur byggd i kod i Alfreds färger – orange jacka med grå axlar och underarmar, mörkgrå cargobyxor, mörk mössa, orange goggles och en blå bräda med vita berg. Den riktiga modellen (från referensbilden) byts in i M10.
- **Wingsuit:** tygmembran mellan armar och ben som fladdrar i farten.

---

## 10. Ljud & musik

- Först procedurellt (genererat i kod), så att allt fungerar utan ljudfiler. Riktiga ljud och musik kan läggas in senare via en enkel ljudlista.
- Musik: luftig i menyer, drivande när du är i en lång kombo eller SEND MODE.

---

## 11. Känslomål i siffror (startvärden att tuna)

| Sak | Mål |
|---|---|
| Fart på marken | 45–70 km/h, max ~95 km/h i tuck |
| Sväng | full carve på ~0,25 s |
| Ollie | 0,8–1,8 m |
| Luft från kicker | 2–6 m, 1–3 s |
| Spin | ~540°/s (utrustning ändrar) |
| Flip | ~0,7 s per varv |
| Wingsuit | 110–220 km/h, glidtal ~3:1, flygningar på 6–25 s |
| Stall | under ~70 km/h |
| Flare-fönster | sista ~1,5 s / 25 m · PERFECT om fallhastighet < 4 m/s och vinkelfel < 12° |
| Tillbaka efter vurpa | under 2 s |
| Ett åk | 90–180 s |
| Bildfrekvens | 60 fps på iPhone 12 eller nyare |

---

## 12. Inte nu (version 1)

Multiplayer, online-topplistor, köp i appen, reklam, licensierad musik, riktiga varumärken och skidorter.

## 13. Originalitet

Allt är eget: namn, banor, figurer, logotyper, ljud och musik. Inspireras gärna av genren, men kopiera aldrig andra spels namn, figurer, UI eller musik.

---

## Appendix – technical direction (for Claude Code)

**A. Space & units.** Meters and seconds. +Y is up. The course runs downhill toward −Z. Physics uses m/s; the HUD shows km/h.

**B. Terrain.**
- `height(x, z, seed)` is a pure, deterministic function. Meshes are built from it in chunks (e.g. 128 × 128 m, 1–2 m grid near the player, coarser far away), streamed ahead and disposed behind.
- Layers: base fall-line slope (≈ 20–30°) → a valley shaped around a seeded, gently winding course spine (the rider is funneled; side walls rise) → macro rolls → small noise → *stamps* for set pieces.
- **Cliff stamp:** near-vertical drop of 30–150 m over a few meters (smoothstep), steep powder landing slope (35–40°) below, run-out that blends back to the base slope. Cover cliff faces with rock wall meshes so stretched triangles never show.
- **Canyon stamp:** a carved channel with high walls that branches from an exit – the proximity playground.
- Surface type and color from slope, height and biome: snow, powder, ice, rock (> ~50°).
- Trees and rocks via InstancedMesh, seeded placement that avoids the spine and landing zones; colliders in a spatial hash. Features (kickers, rails, rings, arches, exit flags, gates) come from a registry keyed by distance along the spine.

**C. Riding physics (fixed 60 Hz step).**
- Ground contact from bilinear height + normal sampling. Velocity projected onto the tangent plane; gravity along the slope; surface friction μ; air drag ∝ v² (less in tuck).
- Carving (`src/player/edge.ts`): the edge turns the velocity onto the board without loss while it can hold (sidecut radius and a g-limit per surface); beyond that the board slides and the scraped sideways speed is lost. Steering keeps the board within a few degrees of its path (a slight skid at the limit); the brake swings it ~80° across so it scrapes. A deep clean carve stores flex that's released as a small push at the edge change.
- Leave the ground when the terrain drops away faster than the rider can follow, or on ollie. Air: ballistic + drag.
- Landing: compare board direction to velocity (±35°, switch allowed) and impact speed along the normal → absorb (squash animation) or crash.

**D. Tricks.** Accumulate yaw/pitch rotation in the air; snap counted rotation to 180° steps on landing; grabs are held input states with a timer. A name builder composes stance, direction, rotation, flips and grab. Unit-test naming and scoring.

**E. Wingsuit – energy-based arcade glider.**
- State: speed `s`, flight-path angle `γ`, heading `ψ`, bank `φ`. Pitch input sets a target γ in [−60°, +8°]; horizontal input sets bank.
- `ds/dt = −g·sin(γ) − k_drag·s²` (+ tuck dive bonus) · turn rate `dψ/dt = g·tan(φ)/s` · γ eases toward its target with authority ∝ s / s_ref.
- Below s_stall the authority fades and γ drifts toward a steep dive; pulling up while stalled → tumble.
- Tune a glide ratio of ≈ 3:1 at best-glide pitch. Check terrain under and ahead of the rider every step.

**F. Proximity.** Every step cast ~7 short rays (down, down-left, down-right, left, right, forward, forward-down; ≤ 20 m) by marching the heightfield and checking nearby obstacle colliders. Minimum distance → tier → points per second × speed factor; drive contrails, audio and shake from the same value. Time-to-impact = distance along velocity ÷ speed.

**G. Landing grading.** Predict the touchdown point (short forward integration) to place the marker; grade by vertical speed relative to the slope, angle between flight path and slope tangent, surface type and flare timing. PERFECT/CLEAN/SKETCHY/BAIL thresholds live in `tuning.ts`. Carry horizontal speed into riding.

**H. Camera.** Critically damped spring follow; look-ahead along velocity; speed-based FOV; never below the terrain (+ clearance); in flight: more distance and roll with bank (≤ 15°); scripted beats (exit slow-mo pull-out, landing dip).

**I. Rendering & performance.** Low-poly with flat/vertex colors; Lambert/Toon materials where possible; fog matched to the sky; one directional shadow light that follows the player; InstancedMesh; merged static geometry per chunk; DPR ≤ 2 with dynamic resolution; quality presets; pause when hidden. Budget: ≤ 150 draw calls, ≤ ~500k visible triangles, 60 fps on an iPhone 12-class phone.

**J. Rider visual.** A `RiderVisual` interface (`setPose(state)`, `update(dt)`) with a primitive low-poly implementation now and a GLB implementation later (M10). The wingsuit is a separate membrane mesh deformed by the pose.

**K. Testing.** Vitest for pure logic (terrain determinism, scoring, combo, naming, landing grading). A `?autopilot` bot rides, jumps, deploys wings and flares; it powers `npm run smoke` (Playwright, headless: catches console errors and saves screenshots) and the menu background.
