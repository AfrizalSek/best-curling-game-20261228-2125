# 🥌 AURORA ICE — Championship Curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/AfrizalSek/best-curling-game-20261228-2125/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/AfrizalSek/best-curling-game-20261228-2125/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A complete curling game under the northern lights — sweep the draw home: a
pseudo-3D sheet narrowing to a big red-and-blue house under a green aurora
curtain, granite stones with real curl, lunge-pose sweepers who change the
shot, a live 30-second shot clock, and a skip AI that plans takeouts, guards
and freezes by simulating the physics before it throws. Every shot opens on a
quantified decision moment — numbered banner (`SHOT 14/16 · DRAW TO BUTTON ·
0.4m TO PIN`), giant END/score chips, dominant power gauge and a 4-item shot
checklist (aim / power / curl / sweep). Built for the make.fun bounty
[best-curling-game-20261228-2125](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125).
Plays offline in a desktop browser from static files — no library, no network.

![Cover: End 7, hammer in hand, draw to the button](screenshots/1-cover.jpg)

## How to play

- **Aim** — move the mouse (or drag on touch, or ←/→) to place the broom target;
  the dotted line previews the stone's curling path and predicted resting spot.
- **Curl** — Q/E or the dial sets the handle, −2…+2. Curl bites late, as the
  stone slows, just like real granite.
- **Throw** — hold SPACE / mouse / the POWER button to charge, release to deliver.
  54% is draw weight to the button; 86% is a firm takeout. A 30-second shot
  clock runs on every call: let it expire and the currently called shot throws
  itself. The checklist ticks aim, power, curl and sweep readiness as you set
  them; while the CPU thinks, its called line is drawn on the ice.
- **Sweep** — tap SPACE, click, or hammer the SWEEP button while your stone
  slides: hard sweeping cuts friction up to 38% and straightens the line, so you
  can drag a dying draw into the house or hold it off a guard.
- **Score** — only the team with the closest stone scores, one point per stone
  nearer than the opponent's best. The hammer (last stone) changes hands after
  every scored end; a blank end keeps it. Tied after 10 ends? Extra end.

## What's in the game (quantified)

- **10 ends · 16 shots per end** (8 stones each), hammer, blank ends, extra end
- **8 rival rinks** on a tournament ladder, skill 30→95 — from the Puddle
  Penguins to the Button Barons; lose and the run ends
- **4 shot types** — Draw, Guard, Takeout, Freeze — each with its own weight,
  handle and tactical job, all fine-tunable before you throw
- **3 modes** — Quick Match, Tournament ladder, Practice ring targets
  (10 stones, 10/7/4/2 points by ring, 100 max)
- **Skip AI with a plan**: it reads the score, hammer and stones left, calls
  takeout/guard/freeze/draw, then searches ~175 aim×power×curl candidates
  through the real physics simulator and blurs the winner by its skill rating
- **Physics**: ice friction, late-biting curl, sweeping that trades distance
  against line, near-elastic stone collisions (takeouts roll out), hog-line rule
- **Presentation**: aurora curtain with light rays reflected in the ice, crowd
  stands, floodlights, ad boards, brush trails, stone shadows, counting-stone
  rings, shot-stone tag (`CPU SHOT · 0.4m`), eased phase transitions, and a
  quantified decision banner with shot clock on every shot
  (`SHOT 14/16 · DRAW TO BUTTON · 0.4m TO PIN · ⏱ 0:27`)
- **Sound**: WebAudio synth only — sliding granite, stone clack scaled by
  impact, broom swish, crowd cheer; M to mute
- **Portrait + landscape + touch** from the first version; responsive canvas

## Run it

```sh
python3 -m http.server -d game 8080   # then open http://localhost:8080
```

Screenshot scenes (frozen, deterministic): `?shot=start|play|house|tourney&seed=7`.

Hand-in program (copies `game/` + `screenshots/` out and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `main.ts` — entry point; `vendor/makefun-game.ts` — make.fun kit library, unchanged
- `game/index.html` + `game/src/` — `config` (sheet, rinks, presets), `physics`
  (friction/curl/sweep/collisions/scoring/simulator), `ai` (skip strategy +
  simulation search), `render` (pseudo-3D sheet, HUD, gauges), `input`
  (mouse/touch/keyboard), `audio` (synth), `main` (state machine, modes, scenes)
- `screenshots/` — cover, sweeping, house close-up, tournament ladder

MIT licensed. Original names, art and sounds; not affiliated with any curling body.
