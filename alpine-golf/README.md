# Alpine Golf 3D

Ett 3D-golfspel i de schweiziska alperna. "Nine holes above the clouds."
Byggt med Vite, TypeScript och Three.js. All grafik och allt ljud skapas med kod.

**Testlänk (privat, dela via Share-menyn):** https://claude.ai/artifact/HKNMZkhk6AtLAt71neWqSf

Hela uppdraget med alla krav finns i [`PLAN.md`](PLAN.md).

## Läget just nu

Klart:

- **Alla 9 hål, par 35** (4-3-4-3-5-4-4-3-5): Meadow Opener, Glacier Drop, Gondola Line,
  Waterfall Gorge, Above the Clouds, Snow Bowl, Lakeside Village, Paraglider Ridge och Summit Finale.
- **Terräng som skapas med kod:** fairway med klippränder, green, fringe, ruff med blommor,
  bunker, snö, klippor, vatten, skog, berg och en ring av avlägsna toppar.
- **Ljus efter tid på dygnet:** morgon på hål 1, solnedgång på hål 9.
- **Vatten:** grunt och djupt vatten, reflektioner, solglitter och skum vid stranden.
- **Molnhav** under de höga hålen.
- **Bollfysik:** luftmotstånd, backspinn, vind och höjdskillnad. Bollen studsar och rullar
  olika på varje underlag, och den kan lippa ur koppen.
- **Straff:** vatten, out of bounds och att falla ner för en klippa ger +1 slag.
- **8 klubbor:** spelet föreslår klubba och styrka genom att simulera slaget.
- **Styrka:** väljs med ↑ ↓ eller ± och slås genom att släppa på den röda linjen.
  Snabba tryck under 0,15 s ignoreras.
- **Förhandsvisning:** landningsring, utrullning och "Look ahead" (F) som flyger
  kameran till landningen.
- **Puttlinje** som visar hur bollen svänger på greenen.
- **HUD** med hål, slag, totalresultat mot par, vind, avstånd, underlag och klubba.
  Med ‹ › bredvid hålnamnet hoppar man mellan hålen.

Kvar enligt planen (se `PLAN.md`):

1. Slice och hook om man släpper fel, draw/fade och hög/låg bana, och att bunker
   och ruff ger kortare slag. Droppa bollen vid senaste säkra punkt i stället för att slå om.
2. Scorekort, pausmeny (Esc), inställningar och svårighetsgrader (Easy, Normal, Pro),
   rundlängd 3/6/9 hål, meter eller yards, sparade rekord.
3. Det speciella på varje hål: gondoler, vattenfall, kor med skällor, byn med
   kyrktorn, skärmflygare och fåglar.
4. Startsidan med stor titel, byline "By ..." och en 3D-bild av hål 1 som roterar.
5. Ljud från Web Audio: sving, träff, putt, plask, koskällor, vind och jubel.
6. Filmisk flygtur över varje hål, slow motion vid koppen och fri kamera.
7. Prestanda och mobil: grafikinställningar, touchkontroller, test på telefon.
8. Finputs, sedan `npm run build` och publicering på Vercel eller GitHub Pages.

## Kontroller

| | |
|---|---|
| Sikta | ← → eller dra med musen (Shift = finjustera) |
| Styrka | ↑ ↓, mushjulet eller − / + |
| Klubba | Q / E eller ‹ › vid klubbnamnet |
| Titta framåt | F |
| Slå | Håll **Space** och släpp på den röda linjen. På mobil håller man i mätaren. |

## Köra själv (kräver Node.js)

```sh
cd alpine-golf
npm install
npm run dev          # öppna adressen som visas
npm run build        # bygger till dist/
```

Testverktyg:

```sh
node tools/playtest.ts            # en bot spelar alla hål och visar slagen
node tools/map.ts <mapp> [hål]    # ritar karta ovanifrån (.ppm) för varje hål
node tools/single-file.mjs ut.html  # packar bygget i en enda html-fil (testlänken)
```

## Hur koden är ordnad

```
src/
  main.ts            start, laddningsskärm, spel-loop
  game.ts            siktning, slag, kamera, poäng
  settings.ts        grafikinställningar
  holes/             ett hål per fil (hole1.ts … hole9.ts), types.ts beskriver formatet
  physics/           course.ts (höjd, underlag, hinder), ball.ts (bollen), clubs.ts
  scene/             world.ts, terrain.ts, sky.ts, water.ts, clouds.ts, trees.ts, props.ts
  ui/hud.ts          HUD
tools/               playtest, karta, single-file-bygge
```

Ett nytt hål görs genom att kopiera en `holeN.ts` och ändra tee, flagga, fairway-linje,
bunkrar och `base`-funktionen som formar marken. Lägg sedan till hålet i `holes/index.ts`.

## Fortsätta nästa lektion

Koden ligger på branchen `claude/vibrant-gates-gvqmw1` i `Peppe119/Spel`. Starta en ny
session på den branchen och be Claude läsa `alpine-golf/README.md` och `alpine-golf/PLAN.md`
och fortsätta med nästa punkt i listan "Kvar enligt planen".
