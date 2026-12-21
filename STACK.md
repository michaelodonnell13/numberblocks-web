# Tech Stack Guidance: TypeScript + Three.js (Web / PWA)

## 1. Overview & Why This Stack
A TypeScript + Three.js web stack offers zero-install playability on any tablet, laptop, or desktop browser—ideal for a 5-year-old tapping big icons on a screen. Combined with clean state management and decoupled math modules, it is also very friendly for rapid agentic iteration.

## 2. Recommended Packages & Tooling
- **Build Tool:** Vite + TypeScript (strict mode enabled)
- **3D Rendering:** `three` (with `@types/three`) — or `React Three Fiber` (`@react-three/fiber`, `@react-three/drei`) if you prefer declarative React UI overlays (touch buttons, split selector, reset button) layered directly over the canvas.
- **Physics / Collisions:** Either:
  - **Custom Deterministic Grid/AABB Physics** (recommended for Milestone 1—zero physics jitter, exact `dimensions.y` jumps, trivial overlap checks for reshaping), *or*
  - **`@dimforge/rapier3d-compat`** if you later add heavy seesaws, rolling objects, or tipping bridges.
- **Animation:** Lightweight tweening (e.g., `gsap`, `popmotion`, or simple frame-based spring/lerp helpers).
- **Audio:** Web Audio API (synthesized chimes/pops with zero external asset loading) or `howler`.
- **Testing:** `vitest` for unit-testing pure math/shape logic.

## 3. Project Architecture & Folder Structure
```text
src/
├── core/                         # Pure TypeScript (zero Three.js / DOM imports)
│   ├── shapeMath.ts              # 2D & 3D factor decompositions, triangular Step Squads, polyomino presets
│   ├── blockTypes.ts             # NumberblockState, ShapeMode, LevelMode ('2D' | '3D')
│   ├── rules.ts                  # Ray track matching, combine/split validators, jump height solver
│   └── shapeMath.test.ts         # Vitest suite verifying all math invariants
├── engine/
│   ├── SceneManager.ts           # Three.js Renderer, lighting, camera transitions (Ortho <-> Perspective)
│   ├── NumberblockMesh.ts        # Instanced/grouped RoundedBoxGeometry cubes + eyes + active ring
│   ├── InputController.ts        # Keyboard (WASD/Arrows, R, F, T, S, E, Tab) + Touch button events
│   └── LevelLoader.ts            # Builds grid geometry, MagicMirrors, NumberTracks from JSON
├── levels/
│   └── level01.json              # Declarative level data (grid tiles, starting blocks, mirrors, tracks)
├── ui/                           # Simple icon-only HUD (big touch buttons for tablet play)
│   └── HudOverlay.tsx            # Cycle, Reshape, Split picker, Reset (zero reading required)
└── main.ts                       # Fixed-timestep game loop tying core state to rendering
```

## 4. Key Implementation Patterns
- **Toy-Box Aesthetic Without Assets:** Use `RoundedBoxGeometry` (from `three/examples/jsm/geometries/RoundedBoxGeometry.js`) with `MeshStandardMaterial` (`roughness: 0.35`, `metalness: 0.05`) and soft directional shadows (`PCFSoftShadowMap`).
- **Dual Camera Support:**
  - `MODE_2D` ("Flatland"): `THREE.OrthographicCamera` positioned along `+Z` looking at `z = 0`. Z-movement locked.
  - `MODE_3D` ("Isometric"): `THREE.PerspectiveCamera` (narrow FOV ~30–35° for a *Bluey* / diorama look) angled from `(x + d, y + d, z + d)` with a subtle dark disc drop-shadow projected directly beneath the active block.
- **Deterministic Jumping & Collision:**
  - Maintain integer/grid-aligned collision boxes derived from each block's `occupiedCells` + world position.
  - Use a fixed timestep (`dt = 1 / 60`) and compute exact jump velocity from height `h = dimensions.y`:
    $$v_y = \sqrt{2 \cdot g \cdot (h + \text{margin})}$$
- **Smooth Cube Reshaping:** When `occupiedCells` changes, keep the Three.js cube meshes alive and lerp/tween each cube from its old local `(x, y, z)` to its new local `(x, y, z)` over ~150ms.

## 5. Agentic Workflow Guidelines (for Antigravity)
- Start by generating `src/core/` and running `vitest` to prove factor pairs, Step Squad numbers (`3, 6, 10, 15`), and Ray eligibility work cleanly before writing rendering code.
- Keep all levels defined as simple JSON objects so new puzzles can be generated and tweaked without touching engine code.
- Design the HUD with large, high-contrast icon buttons from day one so the game works seamlessly on both keyboard and tablet touchscreens.