# REVERSE LAP — Racing G0568

A futuristic, hard-difficulty 2D top-down arcade circuit racer built with **HTML5**, **CSS3**, **Vanilla JavaScript**, and **HTML5 Canvas**.

## Visual Identity
Crafted with a strict 5-color motorsport telemetry palette:
- Pure Black (`#000000`)
- Dark Navy Blue (`#071426`)
- Deep Blue (`#0A1F3D`)
- Electric Blue (`#1677FF`)
- White (`#FFFFFF`)

## Levels & Progression (Expandable Registry)
1. **LEVEL 01: SPEED CONTROL** (`Medium`)
   - **Mechanic**: Normal forward driving across 2 laps.
   - **Challenge**: Static chicane obstacles, oil slicks, and rival traffic.
   - **Availability**: Unlocked initially.
2. **LEVEL 02: REVERSE LAP** (`Hard`)
   - **Mechanic**: Reverse driving (`G0568`) — blitz Lap 1 forward, whip a 180° handbrake turn, and complete Lap 2 backwards.
   - **Challenge**: Dual simultaneous targets (Checkpoint Gate + Sync Target Beacon), sweeping dynamic patrol hazards, and oncoming rivals.
   - **Availability**: Unlocks automatically after completing **LEVEL 01: SPEED CONTROL**.
3. **LEVEL 03: APEX OVERDRIVE** (`Extreme`)
   - **Mechanic**: Wet-grip Reverse driving (`G0568`) in midnight rain.
   - **Challenge**: Dual simultaneous targets, moving patrol drones, Reverse-Lap chicanes, and 7 elite rivals.
   - **Availability**: Unlocks automatically after completing **LEVEL 02: REVERSE LAP**.

## Controls
- `W` / `Arrow Up`: Accelerate
- `S` / `Arrow Down`: Brake / Reverse Gear
- `A` / `Arrow Left`: Steer Left
- `D` / `Arrow Right`: Steer Right
- `Space`: Handbrake / 180° Drift Turn
- `Shift`: Nitro Boost
- `R`: Instant Restart Level
- `P` / `Esc`: Pause / Resume
- `M`: Toggle Sound ON / OFF

## Project Structure
```text
Racinggame/
├── index.html          # Hero Main Menu, Level Select, How To Play, Settings, HUD & Modals
├── css/
│   └── style.css       # Motorsport UI, 3D keycap illustrations, level cards & glow transitions
├── js/
│   ├── utils.js        # Math, Catmull-Rom spline, formatting, records & level unlock storage
│   ├── audio.js        # Procedural Web Audio API engine & race SFX synthesizer
│   ├── track.js        # Uniform-arc-length spline track, checkpoints, dual targets & dynamic hazards
│   ├── levels.js       # Expandable level registry (LEVEL 01, 02, 03)
│   ├── particles.js    # Skid marks, nitro exhaust, collision sparks & floating popups
│   ├── car.js          # Drift physics, wall/obstacle collisions & AI racers
│   ├── renderer.js     # HTML5 Canvas renderer, hero backdrop, track previews & minimap
│   └── game.js         # State machine, Forward/Reverse Lap progression & HUD sync
└── README.md
```

## How to Run
Open `index.html` directly in any modern browser, or launch with **Live Server** in VS Code.
