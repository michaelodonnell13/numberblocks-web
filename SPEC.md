# Game Design Specification: BlockMaths (Working Title)

## 1. High-Level Concept
A grid-based puzzle-platformer inspired by *Numberblocks*. The player controls modular characters composed of unit cubes ("blocks"), switching between them, combining/splitting their integer values, and transforming their geometric arrangements to traverse obstacles and solve spatial-maths puzzles.

## 2. Core Technical Constraints & Perspective
- **Engine / Rendering:** Built in a unified 3D space (e.g., Godot 4 3D or Three.js) where every unit block is a `1 x 1 x 1` rounded cube.
- **Dual Camera / Dimension Modes (Per-Level):**
  - `MODE_2D` ("Flatland"): Orthographic camera looking straight down the Z-axis. Movement locked to X/Y, shapes constrained to 2D `(width, height, 1)` arrangements, and all blocks and geometry are projected onto the same Z-plane (so any obstacle along Z blocks passage in 2D, and 3D-only openings hidden behind solid geometry remain impassable until entering `MODE_3D`).
  - `MODE_3D` ("Isometric"): Elevated angled camera (*Bluey* / *Captain Toad* diorama style). Free X/Z floor movement + Y jumping. Shapes unlock 3D `(width, height, depth)` arrangements (e.g., `8` as a `2x2x2` cube).
- **Target Audience:** 5-year-old player. Zero reading required (use visual icons, highlights, and audio cues), no fail states/game-over screens, and forgiving grid alignment.

## 3. Core Entity: `Numberblock`
Each `Numberblock` is defined by:
- `value: int` — Positive integer (total count of unit cubes).
- `shape_mode: enum` — `RECTANGLE`, `IRREGULAR`, `STEP_SQUAD`.
- `occupied_cells: Array[Vector3i]` — Local grid offsets for every unit cube relative to the block's origin `(0, 0, 0)`. Length must always equal `value`.
- `dimensions: Vector3i` — Bounding box `(width, height, depth)` derived from `occupied_cells`.
- `has_ray_ability: bool` — Whether the block currently possesses the Ray power-up.
- `is_selected: bool` — Whether the player currently controls this block.

## 4. Core Player Mechanics

### 4.1 Control Switching
- Player can control **any** `Numberblock` currently in the level.
- **Cycle Action (`Tab` / Tap):** Switches `is_selected` to the next `Numberblock` (or selects the clicked block directly).
- **Visual Signifier:** Selected block displays a glowing floor ring / bounce idle animation; inactive blocks remain idle with full physics collision (can be stood on or used as platforms/weights).

### 4.2 Combine & Separate (Addition & Subtraction)
- **Combine (`C` / Context Prompt):** When adjacent to another `Numberblock`, triggers a merge.
  - New `value = blockA.value + blockB.value`.
  - Original blocks are removed; new block spawns with a default valid arrangement and a snap/chime animation.
- **Separate (`X` / Split Menu):** Splits the selected `Numberblock` (`value >= 2`) into two separate entities `A` and `B` such that `A.value + B.value == original.value`.
  - Player can choose the split pair (e.g., `6` → `3 + 3`, `4 + 2`, `5 + 1`). For accessibility, default to an even/nearest-half split or present big visual icon buttons showing the possible pairs.
  - Validates spawn clearance for the newly created block so it does not clip into walls.

### 4.3 Fixed-Height Jumping
- **Rule:** Maximum jump height is a static **2 grid units** for all `Numberblock`s, regardless of their current dimensions or shape arrangement.
  - *Design rationale:* Keeping jump height fixed prevents trivializing vertical obstacles or bypassing `NumberTrack` gaps by simply stacking into a tall tower. Reaching high ledges instead relies on spatial-maths mechanics like `Step Squad` staircases, block stacking, and `NumberTrack`s.
- Use deterministic jump impulse / tweened arc calculation calibrated to hit exactly `2` units vertically (plus a tiny forgiving ledge-margin).

### 4.4 Shape Transformation Modes
Every transformation checks world collision bounds *before* committing. If the new `occupied_cells` would overlap solid geometry, reject the change and play a short "bonk" wobble animation. Otherwise, tween each unit cube smoothly to its new local offset over ~0.15s.

1. **Rectangle Rearrange (`R`):**
   - Cycles through all valid factor decompositions of `value`.
   - In `MODE_2D`: 2D factor pairs `(w, h, 1)` where `w * h == value` (e.g., `12` → `1x12`, `2x6`, `3x4`, `4x3`, `6x2`, `12x1`).
   - In `MODE_3D`: Includes all valid 3D cuboid arrangements `(w, h, d)` where `w * h * d == value` (e.g., `8` → `2x2x2`, `12` → `2x2x3`, `3x2x2`).
   - Camera orbit in `MODE_3D`: `Q` / `E` smoothly rotate the 3D diorama camera 90° left/right around the active block (with camera-relative `WASD` / Arrow / D-pad movement).
2. **Irregular Arrangement (`F`):**
   - Cycles through valid connected polyomino/polycube presets (e.g., L-shapes, T-shapes, bridges/arches) for the current `value`, ensuring every cube remains face-adjacent to at least one other cube.
3. **Step Squad Form (`T`):**
   - Available **only** to Triangular Numbers ($T_n = \frac{n(n+1)}{2}$, i.e., `3, 6, 10, 15, 21, ...`).
   - Arranges `value` into strictly ascending columns of heights `1, 2, ..., n` (e.g., `3` → `[1, 2]`; `6` → `[1, 2, 3]`; `10` → `[1, 2, 3, 4]`).
   - Can be oriented facing left or right (so other blocks can walk up it like a staircase).

### 4.5 Ray Ability & Number Tracks
- **Acquisition:** A `Numberblock` in `RECTANGLE` form can collect a Ray pickup (or activate a Ray pad) to set `has_ray_ability = true`.
  - *Note:* Reconfiguring out of a rectangle form may temporarily disable the Ray until a rectangle form is resumed.
- **Interaction:** Levels contain `NumberTrack` paths tagged with a target integer `track_factor: int` (e.g., `4`) and a `ray_axis` (`'y'` vertical height by default; `'x'` or `'z'` horizontal width in `MODE_3D`), rendered visually as `track_factor` parallel glowing ray lines oriented along that axis.
- **Rule:** A Ray-enabled rectangular `Numberblock` can latch onto and fly/glide along a `NumberTrack` **only when its dimension along the track's orientation matches `track_factor`**:
  - In `MODE_2D`: Always vertical height (`dimensions.y == track_factor`). Example: On a `4`-track, `4` (`1x4`), `8` (`2x4`), and `12` (`3x4`) can ride; `4` (`4x1`) or `12` (`4x3`) cannot until stood up to height `4`.
  - In `MODE_3D`: Matches `dimensions[ray_axis] == track_factor` (e.g., vertical `'y'` tracks require height `4`, while horizontal `'z'` tracks require Z-width `4` such as `1x1x4` or `2x1x4`).

### 4.6 Magic Mirrors (Cloning)
- Interactive level object (`MagicMirror`).
- When a `Numberblock` moves into/activates the mirror, it spawns a duplicate `Numberblock` with the exact same `value` and `occupied_cells` on the mirror's exit side.
- Should support an optional per-mirror `max_copies: int` limit (default `1` per mirror) to prevent infinite entity flooding and preserve puzzle integrity.

### 4.7 Dimension Portals (Two-Way 2D ↔ 3D Travel)
- Interactive archway (`DimensionPortal`) allowing two-way transitions between `MODE_2D` and `MODE_3D` within a single level.
- Entering from `MODE_2D` smoothly swings the camera into the 3D diorama view and unlocks X/Z movement, 3D cuboids (`R`), 4-way Step Squads (`T`), and `Q`/`E` 90° 3D camera orbit.
- Stepping back through from `MODE_3D` snaps/flattens the active block cleanly onto `z = 0` and smoothly transitions back to `MODE_2D`.

## 5. Recommended First Milestone (Vertical Slice)
1. Implement the `Numberblock` class with `occupied_cells` rendering and smooth cube tweening.
2. Implement `MODE_2D` camera + X/Y movement + fixed 2-block jumping.
3. Implement `Rectangle Rearrange`, `Step Squad` (for 3, 6, 10), `Combine`, `Split`, and `Switch`.
4. Add one test level containing: a low tunnel (requiring `3x2`), a `MagicMirror`, a high ledge (requiring a `Step Squad` staircase to climb), and a `4`-track with a Ray pickup.