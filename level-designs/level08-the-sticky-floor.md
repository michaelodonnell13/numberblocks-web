# Level 8: The Sticky Floor

- **Act:** Act 2 — Baron Mix-Up's Tricks
- **Level ID:** `level08`
- **Perspective:** `MODE_2D` (Flatland)
- **New Debuff Introduced:** **Shape-Glue Zone** (disables `R`, `F`, and `T` while standing in the glue!)

---

## 1. Story & Cast

Welcome to Act 2! **Baron Mix-Up** sprays purple **Shape-Glue** across the castle hallway—locking any Numberblock standing in it into their current shape! Because you cannot rearrange (`R`), morph (`F`), or form Step Squads (`T`) inside the glue, you must think ahead: **reshape BEFORE stepping onto the glue**, **Separate (`X`)** inside the glue to shrink your height, or clone a pre-shaped block in a **Magic Mirror** outside the glue!

### Playable Numberblocks
- **6** (`x: 3, y: 1`, starts recruited & selected as `2×3`)

### NPCs
- **Baron Mix-Up** (`antagonist`, spraying glue and cackling behind the sticky floor!)
- **Glue Warning Signpost** (`signpost`, just before the first purple goo puddle explaining that `R`, `F`, `T` are locked inside glue—but `X` Split still works!)

---

## 2. Engine Features Required

- **New for Level 8:**
  - **Hazard Zone System (`HazardZoneConfig` in `blockTypes.ts`):**
    ```ts
    export type HazardKind = 'shape_glue' | 'split_storm' | 'no_combine';
    export interface HazardZoneConfig {
      id: string;
      kind: HazardKind;
      x: number; y: number; z?: number;
      width: number; height: number; depth?: number;
    }
    ```
  - **Shape-Glue Mechanics (`Simulation.ts`):**
    - While any cell of the selected block overlaps a `'shape_glue'` zone: `cycleRectangle()`, `cycleIrregular()`, and `toggleStepSquad()` are blocked and emit `{ type: 'bonk', reason: 'glue' }` (triggering a squishy bonk wobble + sticky sound!).
    - `splitSelected()` (`X`) and `combineWithNearest()` (`C`) STILL work!
  - **Visuals & HUD Feedback (`LevelRenderer.ts`, `HudOverlay.tsx`, `EditorOverlay.tsx`):**
    - Bubbly translucent neon-purple goo strip on the floor tiles of `'shape_glue'` zones!
    - In `HudOverlay.tsx`, when standing in Shape-Glue, the `R`, `F`, and `T` buttons display a clear purple sticky/locked state so a 5-year-old sees *instantly* why rearranging is locked!
    - Add `'place_hazard'` tool to the Level Designer!

---

## 3. Zone-by-Zone Layout & Puzzle Flow

```mermaid
flowchart LR
    Z1["Zone 1: Pre-Shape Glue Tunnel<br/>Shape-Glue covers floor right up to a 2-high tunnel<br/>Reshape 6 -> 3x2 BEFORE stepping onto the glue!"]
    Z2["Zone 2: Sticky Mid-Tunnel Split<br/>Inside a long Shape-Glue corridor, ceiling drops from 2 to 1!<br/>Can't press R in glue -> Press Split (X) to shrink (or combine outside)"]
    Z3["Zone 3: Magic Mirror Pre-Shape Cliff<br/>Clean floor before glue has a MagicMirror!<br/>Form 6-Step Squad OUTSIDE glue (or clone 6 before glue)<br/>to carry/position stairs & climb past the final sticky moat!"]
    Z4["Zone 4: Goal Chamber<br/>Touch the Goal Star!"]

    Z1 --> Z2 --> Z3 --> Z4
```

1. **Zone 1 — Look Before You Leap (`x = 1..16`):**
   - Clean stone floor at `x = 1..7`, then purple **Shape-Glue** from `x = 7..16` leading through a **2-high tunnel** (`x = 11..16`).
   - If `6` walks onto the glue as `2×3`, `R` is locked! Step back onto clean floor, press **`R`** to become **`3×2`**, then walk straight across the glue and under the tunnel!
2. **Zone 2 — Split Inside the Glue (`x = 16..28`):**
   - A clean safety island (`x = 16..18`) transitions into a second Shape-Glue stretch with a **2-high barrier** followed immediately by a **1-high crawl opening** (`y = 1..2`) AND a **`1`-block** / **`2`-block** gate!
   - Since `R` is disabled inside the glue, press **`X` (Split)** (`6 → 4 + 2` or `5 + 1`) so **`1`** (`1×1`) slips cleanly under the 1-high opening to press a **Stay-Open Gate Switch** (`stayOpen: true`) that lifts the low ceiling for the rest of the team!
3. **Zone 3 — Mirror & Step Squad Finale (`x = 28..44`):**
   - On clean floor (`x = 28..34`), re-combine into `6`, walk through a **Magic Mirror** (`maxCopies: 1`) to clone a second `6`, turn one `6` into a **`6`-Step Squad** (`T`) *before* stepping onto the final short sticky strip, walk it right up against the 5-high Goal Ledge (`x = 40`), switch to the other `6`, climb up, and grab the **Goal Star**!

---

## 4. Audio-Ready Dialogue Script

| Trigger | Script ID | Blocking | Line ID | Speaker | Mood | Text |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| `onLevelStart` | `lvl08_intro` | Yes | `lvl08_intro_01` | Baron Mix-Up (`antagonist`) | `mischievous` | No rearranging allowed! My purple Shape-Glue locks your shape tight—stay stuck! |
| `onLevelStart` | `lvl08_intro` | Yes | `lvl08_intro_02` | Six (`block`, `6`) | `thinking` | Good thing the floor RIGHT HERE isn't sticky! Let's press R into 3 × 2 BEFORE walking into the glue! |
| `onSimEvent` (`glueBonk`) | `lvl08_glue_hint` | No | `lvl08_glue_01` | Sticky Floor (`environment`) | `curious` | Stuck in Shape-Glue! Step off the purple goo to rearrange, or try Split (X)! |

---

## 5. Forgiveness & Verification Checklist

- **Zero Soft-Locks:** Every Shape-Glue stretch has a clean floor pad before it so the player can always step back and reshape freely.
- **Automated Test (`Simulation.test.ts`):**
  - Step `6` into a `'shape_glue'` zone → verify `cycleRectangle()`, `cycleIrregular()`, and `toggleStepSquad()` return `false` and emit `'bonk'`.
  - Step back onto clean floor → reshape `3×2` succeeds → pass Zone 1 tunnel.
  - Split inside glue (`X`) → verify `splitSelected()` still succeeds inside glue → unlock gate → complete Level 8!
