# Level 3: The Shape-Shifter's Gate

- **Act:** Act 1 — Waking Up the Blocks
- **Level ID:** `level03`
- **Perspective:** `MODE_2D` (Flatland)
- **Mechanics Unlocked:** Rectangle Rearrange (`R`)

---

## 1. Story & Cast

**Baron Mix-Up** blocks the path with a super-low tunnel followed by a narrow tall chimney leading to a `6`-switch! Playing as **6**, you can't just jump over the tall wall (since jump height is capped at 2!). Instead, you must reshape `6` through its factor rectangles: flatten into **`6×1`** or **`3×2`** to crawl under the low ceiling, then stand tall as **`2×3`** or **`1×6`** to squeeze up a narrow vertical chimney and weigh down the `6`-switch!

### Playable Numberblocks
- **6** (`x: 3, y: 1`, starts recruited & selected as `2×3`)

### NPCs
- **Baron Mix-Up** (`antagonist`, standing right in front of the low tunnel mocking your height!)
- **Chimney Signpost** (`signpost`, between the low tunnel and narrow chimney reminding players that `6` has four 2D rectangles: `6×1`, `3×2`, `2×3`, `1×6`)

---

## 2. Engine Features Required

- **Existing:** Rectangle Rearrange (`R`), bonk wobble on blocked reshape, fixed 2-block jump, Value-Threshold Switches & Gates (from Levels 1–2).
- **New for Level 3:** None! Pure showcase of `R` factorizations (`6 = 6×1 = 3×2 = 2×3 = 1×6`).

---

## 3. Zone-by-Zone Layout & Puzzle Flow

```mermaid
flowchart LR
    Z1["Zone 1: Baron's Taunt<br/>6 starts as 2x3 facing a 1-high / 2-high low tunnel"]
    Z2["Zone 2: Super-Low Tunnel<br/>Reshape (R) into 6x1 (or 3x2) to crawl underneath"]
    Z3["Zone 3: Narrow Vertical Chimney<br/>2-block stepping ledges inside a 1-wide (or 2-wide) shaft<br/>Reshape (R) into 1x6 (or 2x3) to hop up!"]
    Z4["Zone 4: 6-Switch & Exit<br/>Press the 6-plate to open the gate to the Goal Star"]

    Z1 --> Z2 --> Z3 --> Z4
```

1. **Zone 1 — Baron's Low Wall (`x = 1..11`):**
   - **6** starts as `2×3` facing a tall solid wall (`height = 7`, impossible to jump with fixed 2-block jump) with a **super-low 1-block-tall** tunnel opening at ground level (`y = 1..2`)!
   - Wait: making the first tunnel **1 block tall** (`y = 1..2`) guarantees **`6×1`** is required (flat pancake!), and making a second tunnel **2 blocks tall** with a 3-wide landing pad showcases **`3×2`**!
2. **Zone 2 — Flat Crawl (`x = 11..20`):**
   - Press **`R`** until `6` flattens into **`6×1`** and zips right under the 1-block-tall tunnel!
3. **Zone 3 — The Narrow Chimney (`x = 20..30`):**
   - A vertical shaft with alternating 2-block-high ledges (each jumpable with the fixed 2-block jump!) inside a **2-block-wide** (or **1-block-wide**!) chimney.
   - Flat `6×1` is way too wide to enter the chimney! Press **`R`** to stand tall as **`1×6`** (or `2×3`), hop up the 2-block steps cleanly, and land on the upper balcony!
4. **Zone 4 — The `6`-Switch & Goal (`x = 30..40`):**
   - Step on the `6`-plate (verifies you didn't just split into `1` to sneak through!) to unlock the exit gate and grab the Goal Star!

---

## 4. Audio-Ready Dialogue Script

| Trigger | Script ID | Blocking | Line ID | Speaker | Mood | Text |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| `onLevelStart` | `lvl03_intro` | Yes | `lvl03_intro_01` | Baron Mix-Up (`antagonist`) | `mischievous` | Hee-hee! You can't jump over this wall—better get flat! |
| `onLevelStart` | `lvl03_intro` | Yes | `lvl03_intro_02` | Six (`block`, `6`) | `excited` | No problem! Press R to rearrange me into a flat 6 × 1 rectangle and zoom right under! |
| `onInteract` (Baron) | `lvl03_baron_taunt` | Yes | `lvl03_baron_01` | Baron Mix-Up (`antagonist`) | `mischievous` | Wait—you know how to rearrange your blocks?! Well, my narrow chimney ahead will stop a flat pancake! |
| `onEnterZone` (Zone 3) | `lvl03_chimney_hint` | No | `lvl03_chimney_01` | Chimney Sign (`signpost`) | `curious` | Too wide to climb! Press R again to stand tall and skinny as 1 × 6! |

---

## 5. Forgiveness & Verification Checklist

- **Zero Soft-Locks:** Ample 7-block-wide open staging plazas before the tunnel and before the chimney so `6×1` and `1×6` always have room to reshape without bonking.
- **Automated Test (`Simulation.test.ts`):**
  - Verify `2×3` cannot pass under the 1-block tunnel.
  - Reshape to `6×1` → clears the tunnel.
  - Reshape to `1×6` → climbs the narrow 2-block chimney steps, triggers the `6`-switch, and reaches the Goal Star.
