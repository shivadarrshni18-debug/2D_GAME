# REVERSE LAP — Racing G0568

A fast-paced, hard-difficulty 2D top-down arcade circuit racer built with **HTML5**, **CSS3**, **Vanilla JavaScript**, and **HTML5 Canvas**.

## Core Mechanic: Reverse Lap (G0568)
Every circuit is a two-phase survival sprint:
1. **Lap 1 — Forward Attack**: Clear all directional checkpoints in order (`CP1 -> CP2 -> ... -> Finish Line`) while building nitro and drift multipliers.
2. **Lap 2 — Reverse Lap**: Crossing the Finish Line triggers **REVERSE LAP!** Whip a handbrake 180° turn (`Space`) and race the entire circuit **backwards** (`CPn -> ... -> CP1 -> Finish Line`).
   - **Oncoming Rival Pack**: AI racers continue charging forward on racing lines—turning blind corners into high-speed oncoming near-miss opportunities (`+250` x Multiplier + Nitro).
   - **Track Inversion**: Directional chevrons and curbs flip crimson, forward boost pads become **counter-flow slowdown traps**, Reverse-only boost strips ignite, and extra **G0568 chicane barriers** deploy!

## Circuits (3 Playable Hard-Difficulty Levels)
1. **G0568-A — Neon Switchback**: Technical midnight street circuit (`38s` base limit + CP bonuses, 5 rivals, 6 checkpoints).
2. **G0568-B — Redline Canyon**: Narrower high-speed canyon switchbacks with looser grip and oil hazards (`42s` base limit + CP bonuses, 6 rivals, 7 checkpoints).
3. **G0568-C — Apex Overdrive**: Rain-slicked midnight Grand Prix circuit with reduced wet traction, heavy Reverse-Lap chicanes, and 7 elite rivals (`47s` base limit + CP bonuses, 8 checkpoints).

## Controls
- `W / A / S / D` or `Arrow Keys`: Accelerate, Brake/Reverse, Steer
- `Space`: Handbrake / 180° Drift
- `Shift`: Nitro Boost
- `R`: Instant Restart Level
- `P` / `Esc`: Pause / Resume
- `M`: Toggle Procedural Web Audio

## Project Structure
```text
Racinggame/
├── index.html          # Main HTML5 Canvas stage, HUD & overlays
├── css/
│   └── style.css       # Motorsport telemetry UI styling
├── js/
│   ├── utils.js        # Math, Catmull-Rom spline, formatting & LocalStorage
│   ├── audio.js        # Web Audio API engine & race SFX synthesizer
│   ├── track.js        # Uniform-arc-length spline track, checkpoints & hazards
│   ├── levels.js       # 3 circuit definitions (G0568-A/B/C)
│   ├── particles.js    # Skid marks, exhaust, sparks & floating popups
│   ├── car.js          # Drift physics, wall/barrier collisions & AI racers
│   ├── renderer.js     # HTML5 Canvas renderer, dynamic lighting & minimap
│   └── game.js         # Game loop, Reverse Lap state machine & HUD sync
└── README.md
```

## How to Run
Open `index.html` directly in any modern browser, or use the **Live Server** extension in VS Code.
