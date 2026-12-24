# Level 6: The Ray-way Skyway

- **Act:** Act 1 — Waking Up the Blocks
- **Level ID:** `level06`
- **Perspective:** `MODE_2D` → `DimensionPortal` → `MODE_3D`
- **Mechanics Unlocked:** Ray Ability (`RayPickup`) + Orientation-Matched `NumberTrack`s (`rayAxis: 'y'` vertical and `rayAxis: 'z'` horizontal)

---

## 1. Story & Cast

A towering cliff and a massive sky chasm separate the Numberblocks from **Baron Mix-Up's Castle**! Fixed 2-block jumps can't possibly clear the cliff or the chasm—**12** (Super-Rectangle!) must collect the golden **Ray Pickup**, match the **4 vertical glowing rays** (`3×4`, height `4`) in 2D to rocket straight up to the Skyway, then step through the **Dimension Portal** into 3D and match the **4 horizontal glowing lanes** (`rayAxis: 'z'`, e.g., `3×1×4` or `2×1×4`) to glide across the castle chasm!

### Playable Numberblocks
- **12** (`x: 3, y: 1, z: 0`, starts recruited & selected as `4×3` — deliberately NOT height `4` yet so the player learns to rearrange `4×3 → 3×4`!)

### NPCs
- **Star Guide** (`star_guide`, standing beside the Ray pickup explaining vertical 4-ray matching)
- **Skyway Signpost** (`signpost`, in 3D just past the portal pointing out the 4 side-by-side Z-lanes!)

---

## 2. Engine Features Required

- **Existing:** **100% already implemented!** (`RayPickup`, multi-rail orientation-matched `NumberTrack`s for `'y'` and `'z'`, `DimensionPortal`, `MODE_2D` ↔ `MODE_3D`, reactive `trackMismatch` banners!)
- **New for Level 6:** None—just tune vertical lift-track landing smoothly so a vertical `NumberTrack` (climbing straight up from `y = 2` to `y = 10`!) releases `12` safely onto the upper cliff!

---

## 3. Zone-by-Zone Layout & Puzzle Flow

```mermaid
flowchart LR
    Z1["Zone 1 (2D): Ray Pedestal<br/>12 starts as 4x3, grabs Ray Pickup"]
    Z2["Zone 2 (2D): Vertical 4-Ray Elevator (rayAxis: 'y')<br/>4x3 gets trackMismatch -> Press R to stand as 3x4 (height 4!)<br/>Fly straight UP to the Skyway balcony (y=10)"]
    Z3["Zone 3 (2D -> 3D): Skyway DimensionPortal<br/>Step into portal -> camera swings into 3D Skyway!"]
    Z4["Zone 4 (3D): Horizontal 4-Ray Chasm (rayAxis: 'z')<br/>Reshape 12 (or split 8) so Z-depth == 4 (e.g. 3x1x4 or 2x1x4)<br/>Glide across the 4 side-by-side lanes to Castle Entrance Goal!"]

    Z1 --> Z2 -->|"Portal -> 3D"| Z3 --> Z4
```

1. **Zone 1 (`MODE_2D`, `x = 1..12`, floor `y = 1`):**
   - **12** spawns as `4×3` (width 4, height 3) and walks right to collect the golden **Ray Pickup**.
2. **Zone 2 (`MODE_2D`, Vertical `4`-Track at `x = 11` → `y = 10`):**
   - A gleaming vertical `4`-track (`rayAxis: 'y'`) rises straight up a 9-block-tall cliff (`y = 1` to `y = 10`).
   - Walking into it as `4×3` triggers the gentle `trackMismatch` banner (*"Count the 4 rays going up—reshape to height 4!"*).
   - Pressing **`R`** rearranges `12` to **`3×4`** (`dimensions.y === 4`) → all 4 vertical rays turn bright emerald green → `12` zooms straight up onto the high Skyway!
3. **Zone 3 (`MODE_2D → MODE_3D`, `x = 13..22`, `y = 10`):**
   - Step through the glowing **Dimension Portal** at `x = 18, y = 10` to swing into **`MODE_3D`**!
4. **Zone 4 (`MODE_3D`, Horizontal `4`-Track across Castle Chasm `x = 22..36`):**
   - A sweeping 3D `4`-track (`rayAxis: 'z'`) spans a 12-unit canyon with 4 side-by-side glowing lanes.
   - `3×4×1` does NOT match Z-width `4`! Press **`R`** until `12` stretches 4 blocks deep in Z (e.g. **`3×1×4`** or **`1×3×4`**, or split to `8` as `2×1×4`) → all 4 horizontal lanes glow green → glide across the canyon to the **Goal Star** at the Castle Entrance!

---

## 4. Audio-Ready Dialogue Script

| Trigger | Script ID | Blocking | Line ID | Speaker | Mood | Text |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| `onLevelStart` | `lvl06_intro` | Yes | `lvl06_intro_01` | Twelve (`block`, `12`) | `excited` | Super-Rectangle mode! Grab that golden Ray star and match the four glowing lines to fly! |
| `onSimEvent` (`rayPickup`) | `lvl06_ray_got` | Yes | `lvl06_ray_01` | Star Guide (`star_guide`) | `happy` | Look at the 4 vertical rays going up! Right now you're 4 × 3—press R to become 3 × 4 so you're 4 blocks tall! |
| `onSimEvent` (`dimensionShift`) | `lvl06_skyway_3d` | Yes | `lvl06_skyway_01` | Twelve (`block`, `12`) | `excited` | Look at that 3D skyway track—4 glowing lanes side by side! Press R until we stretch 4 blocks wide across them! |
| `onSimEvent` (`trackMismatch`) | `lvl06_track_hint` | No | `lvl06_track_01` | 4-Ray Track (`environment`) | `curious` | Match the direction of the 4 glowing rays—press R to reshape! |

---

## 5. Forgiveness & Verification Checklist

- **Zero Soft-Locks:** `12` keeps `hasRayAbility = true` across the portal transition (and even if reshaped temporarily out of rectangle form, returning to rectangle re-enables Ray immediately!).
- **Automated Test (`Simulation.test.ts`):**
  - Collect Ray as `12` (`4×3`), verify vertical `'y'` `4`-track rejects `4×3` (`trackMismatch`).
  - Reshape to `3×4` → rides vertical `'y'` `4`-track up to `y = 10`.
  - Enter portal → `MODE_3D`, verify horizontal `'z'` `4`-track rejects `3×4×1`, reshape to `3×1×4` → glides across chasm → reaches Goal Star.
