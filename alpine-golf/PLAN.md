# Build "ALPINE GOLF 3D" — a polished browser golf game in the Swiss Alps

The original brief for the project, kept here as written.

## Goal
Build a beautiful, polished 3D golf game that runs in the browser and can be shared as a public link
(it will be featured on my teacher's game website next to his own 3D kart racer, so the bar is high).
Quality and "feel" matter more than feature count: every feature you ship must feel finished.
Byline on the landing page: "By YOUR NAME".

## Tech stack
- Vite + vanilla TypeScript + Three.js (latest stable). No heavy game engine.
- Builds to a static `dist/` folder, deployable to Vercel, Netlify or GitHub Pages.
- All art is procedural (Three.js geometry, shaders, canvas textures) or CC0. No copyrighted assets,
  no real brand logos.
- All sound is synthesized with the Web Audio API (no audio files needed).
- Target: 60 fps on a normal school laptop. Use InstancedMesh for trees/rocks/grass tufts,
  fog for draw distance, and graphics quality presets.
- Clean structure: `src/scene/`, `src/physics/`, `src/ui/`, `src/audio/`, `src/holes/` (one data file per hole).

## 1. Landing page (first thing the player sees)
A poster-style start screen, same quality as a real indie game page:
- Huge bold title "ALPINE GOLF 3D", tagline: "Nine holes above the clouds."
- Left: title, byline, 2–3 sentence description, big "Play" button.
- Right: a live, slowly rotating 3D render of hole 1 (not a static image) as the cover art.
- Below: "How to play" section with 3 numbered steps, and a controls cheat-sheet.
- Strong, committed colours: glacier blue, alpine green, snow white, one sharp accent (Swiss red).
- Fully responsive (works on phone and laptop).

## 2. The world — "crazy views"
Every hole should make the player say "wow" on the first flyover. Build 9 holes around one alpine
massif, each with a signature view:
1. **Meadow Opener** (par 4) — wide fairway, wildflowers, grazing cows with cowbells, chalets.
2. **Glacier Drop** (par 3) — tee on a cliff edge, green 60 m below next to a turquoise glacier lake.
3. **Gondola Line** (par 4) — a cable car with moving gondolas crosses above the fairway.
4. **Waterfall Gorge** (par 3) — hit over a deep gorge with a waterfall and mist particles.
5. **Above the Clouds** (par 5) — tee box above a sea of clouds, peaks poking through.
6. **Snow Bowl** (par 4) — snowfield acts as a hazard (ball plugs, heavy penalty to lie).
7. **Lakeside Village** (par 4) — dogleg along a lake with a small village and church spire.
8. **Paraglider Ridge** (par 3) — narrow ridge green, paragliders drifting past, huge drop both sides.
9. **Summit Finale** (par 5) — climbs to a summit green with a flag and a giant panorama at sunset.

World requirements:
- Procedural terrain (heightmap with noise) with distinct materials: fairway (mowed stripes), rough,
  bunker sand, green, fringe, snow, rock, water.
- Distant mountain ring with snow caps, layered atmospheric fog, volumetric-looking clouds (sprites),
  sun with soft shadows, sky gradient.
- Time of day per hole (morning → sunset across the round); optional dynamic option in settings.
- Ambient life: cows, birds, gondolas, paragliders, swaying flags, mist — subtle but alive.

## 3. Gameplay
- **Aim**: rotate aim with mouse/arrow keys; a dotted aim line shows the target direction.
- **Swing**: hold-and-release power meter with an accuracy zone (classic golf-game feel).
  Release too early/late → slice/hook. Meter speed depends on difficulty.
- **Clubs**: Driver, 3-Wood, 5-Iron, 7-Iron, 9-Iron, Pitching Wedge, Sand Wedge, Putter.
  Each has max distance, launch angle, spin and accuracy. Auto-suggest a club based on distance,
  but the player can switch freely (Q/E or a club picker UI). Show the selected club's carry distance.
- **Shot shaping (Normal/Pro)**: choose draw / straight / fade and high / normal / low trajectory.
- **Ball physics**: realistic flight with gravity, drag, spin (backspin checks on greens),
  wind, and elevation effect (ball flies further downhill — important for cliff tees).
  Bounce and roll vary by surface (fairway, rough, sand, green, snow, rock).
- **Lies**: rough reduces distance, bunker reduces distance a lot unless Sand Wedge, snow is brutal.
- **Hazards**: water and out-of-bounds (cliff drops) → +1 penalty stroke, drop at last safe point.
- **Putting**: separate putting mode with a camera behind the ball, slope visualized with an
  animated grid/arrows on the green, and a putt-strength meter.
- **Wind**: direction arrow + speed in the HUD, changes per hole; flags and particles show it.
- **Camera**: cinematic flyover of each hole before the first shot, follow-cam during ball flight,
  a slow-motion moment when the ball drops into the cup, free look to inspect the hole.
- **Scoring**: par, strokes, score names (Albatross, Eagle, Birdie, Par, Bogey…) with a satisfying
  pop-up animation and sound. Full scorecard between holes and at the end.

## 4. Settings & difficulty
Settings menu reachable from the start screen and pause menu:
- **Difficulty**:
  - *Easy*: full trajectory preview, slow swing meter, light wind, wide accuracy zone, mulligans.
  - *Normal*: short aim line, medium meter speed, normal wind.
  - *Pro*: no trajectory preview, fast meter, strong gusty wind, no green-reading grid.
- **Round length**: 3, 6 or 9 holes.
- **Units**: metres / yards. **Handedness**: right / left.
- **Graphics**: Low / Medium / High / Ultra (shadows, draw distance, instance counts, pixel ratio).
- **Audio**: master, effects, ambience sliders; mute.
- **Camera**: shake on/off, flyover on/off.
- Settings and personal best scores (per difficulty) are saved in localStorage
  (wrap in try/catch so the game still works if storage is blocked).

## 5. HUD & UI
- Clean, modern HUD: hole number + par, stroke count, distance to pin, selected club, wind,
  lie, power meter. Big readable numbers, nothing cluttered.
- Pause menu (Esc): resume, restart hole, settings, quit to menu.
- Smooth transitions between screens (fade/slide). Every button has hover and focus states.
- Keyboard + mouse on desktop, touch controls on mobile (drag to aim, hold button to swing).
- A small on-screen controls hint the first time each control is needed.

## 6. Audio (Web Audio, synthesized)
Club swing whoosh (varies by club), ball strike (crisp for irons, deep for driver), putt tick,
ball in cup rattle, splash, cowbells in the distance, wind ambience that follows wind speed,
crowd-free but a soft cheer chord for birdie or better.

## 7. Build order (do it in this order and keep the game playable after every step)
1. Project setup, renderer, one test hole with terrain, sky, ball, basic shot and camera.
2. Real ball physics, clubs, surfaces, wind, hazards, putting.
3. HUD, scorecard, menus, settings, difficulty.
4. All 9 holes with their signature set pieces.
5. Landing page with live 3D cover.
6. Audio, particles, ambient life, cinematic cameras.
7. Performance pass (quality presets, instancing) and mobile controls.
8. Polish pass (see checklist), then production build.

## 8. Polish checklist (must all pass before you say it's done)
- [ ] No console errors; runs at 60 fps on "Medium" on an ordinary laptop.
- [ ] Every hole is completable on every difficulty; the ball can never get stuck or fall through terrain.
- [ ] Shots feel satisfying: clear feedback on power, accuracy, contact and landing.
- [ ] Works in Chrome, Safari and Firefox, and on a phone in landscape.
- [ ] Text is readable at all screen sizes; nothing overlaps.
- [ ] Loading screen while assets/terrain generate.
- [ ] Play through the full 9-hole round yourself (or simulate it) and fix anything that feels off.

## 9. Deployment
When done, run `npm run build`, then help me deploy `dist/` to Vercel (or GitHub Pages) so I get
a public link I can send to my teacher. Walk me through any login step I have to do myself.
