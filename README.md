# EchoDungeon AI

> **Browser-Playable Tactical Roguelike with an Adaptive AI Dungeon Director & Dynamic Enemy Tactics**
> Built for **Starfield Labs: Ultimate AI Game Hackathon**

EchoDungeon AI is a crisp, retro-neon HTML5 Canvas tactical roguelike where the dungeon actively studies how you play and adapts in real time. Instead of static enemy waves, an **Adaptive AI Dungeon Director** tracks your live combat telemetry—aggression, kiting ratio, ability cadence, floor tension, and HP trajectory—to reconfigure enemy squad tactics, spawn composition, loot bias, and dynamic room narration.

## Key Features

- **Adaptive AI Dungeon Director (`src/ai-director.js`)**:
  - Real-time player profiling: classifies your playstyle (`RUSHER`, `KITER`, `SPELLCASTER`, `CAUTIOUS`, `BALANCED`).
  - Dynamic Counter-Tactic Directives (`Phalanx Counter-Rush`, `Pincer Pursuit`, `Aether Dampening`, `Shadow Encirclement`, `Tactical Respite`) that adjust enemy spawn weights, tactical utility modifiers, and loot drop biases.
  - **Live AI Director Telemetry Panel**: Transparently shows *why* the Director chose its current counter-tactic, complete with live meters and squad composition ratios.
- **Utility-Based Squad Tactical AI + A\* Pathfinding**:
  - **Neon Flanker**: Coordinates with allies to maneuver onto the opposite side of the hero for +40% flank damage.
  - **Aegis Shieldbearer**: Locks down corridors with high armor and phalanx fortification.
  - **Phase Stalker**: Punishes kiting with 2-tile Shadow Lunges along A\* paths.
  - **Chrono Weaver**: Maintains mid-range arcs, kites back when pressured, and fires snare bolts.
  - **Floor Boss (Echo Warden / Director Prime)**: Multi-turn telegraphed *Echo Nova* shockwaves, *Phase Lance* strikes, and playstyle-aware boss taunts.
- **Seeded Procedural Dungeons & Fog-of-War (`src/game-engine.js`)**:
  - Deterministic seeded generator producing rooms, loop corridors, Resonant Shrines, Laser/Chrono traps, loot relics, and sealed Boss Chambers.
  - Guaranteed start-to-stairs connectivity verified by BFS.
  - Line-of-sight Fog-of-War + real-time **Sector Radar Mini-Map**.
- **Snappy Tactical Combat & Abilities**:
  - `WASD` / `Arrow Keys` or **Click-to-Move / Attack**.
  - `[1]` **Arc Slash**: Cleave all adjacent foes for 1.5x ATK.
  - `[2]` **Phase Dash**: Blink up to 3 tiles through traps and enemies for phase damage (breaks snares).
  - `[3]` **Chrono Pulse**: Radius-3 shockwave that damages, pushes back, and stuns enemies for 2 turns.
  - `[Space]` Wait (+1 Energy) • `[E]` Descend unlocked stairs • `[R]` New Run.
- **100% Local-First + Optional Browser-Only BYOK AI Dungeon Master**:
  - Runs completely offline in the browser with a rich deterministic local AI narrator and Web Audio procedural synth SFX (muted by default).
  - Optionally plug in your own browser-only OpenAI (`gpt-4o-mini`) or Google Gemini (`gemini-2.0-flash`) API key in the **AI DM** modal for live LLM-enhanced room narration and boss taunts (kept strictly in browser memory, never stored on disk).

## Quick Start

```bash
npm install
npm run dev
```

Open the local Vite URL in your browser and start playing immediately.

### Build for Production (GitHub Pages Ready)

```bash
npm run build
```

Outputs a self-contained static bundle to `dist/` with `base: './'`.

### Run Automated Tests

```bash
npm test
```

Verifies:
- Procedural dungeon connectivity (start-to-stairs & shrine reachability via BFS across 25 seeds)
- Seeded generator determinism
- A\* pathfinding around obstacles and high-cost traps
- Combat resolution & all 3 hero abilities (`Arc Slash`, `Phase Dash`, `Chrono Pulse`)
- AI Director adaptation across Aggressive Rush, Kiting, Ability Spam, and Critical HP scenarios
- Boss-gated floor progression

## Project Structure

```text
starfield-ai-game/
├── index.html           # Retro-neon layout, HUD, AI Director Telemetry & BYOK modal
├── vite.config.js       # Static build config (base: './' -> dist/)
├── src/
│   ├── ai-director.js   # Adaptive AI Director, A* pathfinding, utility squad AI, local/BYOK narrator
│   ├── game-engine.js   # Seeded dungeon generator, BFS connectivity, fog-of-war, combat & relics
│   ├── renderer.js      # HTML5 2D Canvas renderer, particles, floating damage, mini-map
│   ├── audio.js         # Procedural Web Audio synth SFX (muted by default)
│   ├── main.js          # Game loop, keyboard/mouse controls, live telemetry HUD binding
│   └── styles.css       # Retro-neon tactical UI styling
└── tests/
    └── game.test.mjs    # Node built-in test runner suite
```

## License

MIT License — see [LICENSE](./LICENSE).
