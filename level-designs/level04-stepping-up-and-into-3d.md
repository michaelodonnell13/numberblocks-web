# Level 4: Stepping Up & Into 3D!

- **Act:** Act 1 — Waking Up the Blocks
- **Level ID:** `level04`
- **Perspective:** Two-Way `DimensionPortal` (`MODE_2D` ↔ `MODE_3D`)
- **Mechanics Unlocked:** Step Squads (`T`) + Dimension Portals (`MODE_3D`, `Q`/`E` Camera Orbit, 3D Cuboids)

---

## 1. Story & Cast

A **4-block-high cliff** blocks the road in Flatland—too tall for a fixed 2-block jump! Fortunately, **6** knows a Step Squad secret: turning into a `1-2-3` staircase so **1** can climb up! Beyond the cliff stands an impassable 2D wall beside a glowing **Dimension Portal**. Stepping inside swings the world into **3D**, revealing a hidden Z-axis path around the wall and a sunken **`2×2×2` cube switch** waiting for **8**!

### Playable Numberblocks
- **6** (`x: 3, y: 1, z: 0`, starts recruited & selected)
- **1** (`x: 6, y: 1, z: 0`, starts recruited)
- **2** (`x: 24, y: 5, z: 2`, `recruitable: true` — waiting in the 3D garden behind the wall to combine with `6` → `8`!)

### NPCs
- **Star Guide** (`star_guide`, standing near the 4-block cliff explaining Step Squad `T`)
- **Baron Mix-Up** (`antagonist`, standing smugly beside the impassable 2D wall at the top of the cliff!)

---

## 2. Engine Features Required

- **Existing:** Step Squad (`T`) + 1-unit auto-step-up, two-way `DimensionPortal`, `MODE_3D` camera orbit (`Q`/`E`), 3D cuboids (`8 → 2×2×2`), 2D Z-plane flattening.
- **New for Level 4:**
  - **3D Footprint / Shape Switch (`requiredDimensions: { x: 2, y: 2, z: 2 }`):** A glowing `2×2` sunken floor socket that triggers when a block with matching exact `(x, y, z)` dimensions (like `8` arranged as a **`2×2×2` cube**) slots into it!

---

## 3. Zone-by-Zone Layout & Puzzle Flow

```mermaid
flowchart LR
    Z1["Zone 1 (2D): 4-Block Cliff<br/>6 turns into 1-2-3 Step Squad (T)<br/>1 climbs stairs (y=1->4) & jumps onto y=5 ledge"]
    Z2["Zone 2 (2D): Impassable Wall + Portal<br/>1 (or 6) enters DimensionPortal -> MODE_3D!"]
    Z3["Zone 3 (3D): Orbit & Hidden Path<br/>Use Q/E to peek behind wall, walk around in Z,<br/>and recruit 2 (+ bring 6 up or combine 6+2=8)"]
    Z4["Zone 4 (3D): 2x2x2 Sunken Cube Switch<br/>Reshape 8 into 2x2x2 cube to slot into switch & open Goal!"]

    Z1 --> Z2 -->|"Portal -> 3D"| Z3 --> Z4
```

1. **Zone 1 (`MODE_2D`, `x = 1..13`, floor `y = 1` → cliff top `y = 5`):**
   - A 4-block-high cliff (`y = 1` to `y = 5`) cannot be cleared by a 2-block jump.
   - Move **6** flush against the cliff and press **`T`** to form a `[1, 2, 3]` Step Squad staircase (`top = y = 4`).
   - Switch (`Tab`) to **1**, walk smoothly up the `1-2-3` stairs, and do a 2-block jump (`y = 4 → 5`) onto the cliff!
   - *(Tip: Place a gentle 2-block bridge/switch up top that lowers a shortcut ramp OR let `1` activate the portal and combine with a `7` / let `6` climb a side step once `1` hits a small ramp switch, so `6` can join `2` in 3D to make `8`!)*
2. **Zone 2 (`MODE_2D`, `x = 13..20`, top `y = 5`):**
   - A tall stone wall blocks `z = 0` (`height = 7`), with **Baron Mix-Up** laughing beside a glowing blue **Dimension Portal**.
   - Stepping into the portal smoothly swings the camera into **`MODE_3D`**!
3. **Zone 3 (`MODE_3D`, `x = 16..30`, `z = -2..4`, top `y = 5`):**
   - Press **`Q` / `E`** to orbit the 3D diorama and spot the lush green path wrapping behind the wall along `+Z`!
   - Recruit **2** (and combine with `6` → `8`, or provide a recruitable `7` so `1 + 7 = 8` works cleanly even if `6` stayed below!).
   - *Design polish:* Having a **recruitable `7`** (or a `1` + `6` ramp unlock + `1`) ensures `1` can ALWAYS reach `8` on the upper 3D terrace with zero backtracking frustration! Even cleaner: **1** hits a small **Bridge Switch** up top that pops up a 2-step stair for **6**, AND **2** waits in the 3D garden so `6 + 2 = 8`!
4. **Zone 4 (`MODE_3D`, `x = 30..40`, `z = -2..4`):**
   - A glowing **`2×2` sunken cube switch** blocks the Goal Star gate.
   - Press **`R`** to transform **`8`** into a **`2×2×2` cube** and slot it snugly into the switch to unlock the Goal Star!

---

## 4. Audio-Ready Dialogue Script

| Trigger | Script ID | Blocking | Line ID | Speaker | Mood | Text |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| `onLevelStart` | `lvl04_intro` | Yes | `lvl04_intro_01` | Star Guide (`star_guide`) | `happy` | That cliff is 4 blocks tall—too high to jump! Move Six against the cliff and press T to turn into a Step Squad staircase! |
| `onSimEvent` (`dimensionShift`) | `lvl04_portal_3d` | Yes | `lvl04_portal_01` | Six (`block`, `6`) | `excited` | Whoa! Through the portal, the world has DEPTH—and we can rotate the view with Q and E! |
| `onInteract` (block `2`) | `lvl04_recruit_two` | Yes | `lvl04_recruit_01` | Two (`block`, `2`) | `happy` | You walked right around Baron Mix-Up's wall! Combine with me to make EIGHT, then press R to become a 2 × 2 × 2 cube! |
| `onSimEvent` (`switchMismatch`) | `lvl04_cube_hint` | No | `lvl04_cube_01` | Cube Switch (`environment`) | `curious` | Needs a 2 × 2 × 2 cube! Combine into Eight and press R until all sides are 2! |

---

## 5. Forgiveness & Verification Checklist

- **Zero Soft-Locks:** Portal is two-way (`MODE_2D ↔ MODE_3D`), and the Bridge Switch up top ensures `6` can always rejoin `1` in 3D.
- **Automated Test (`Simulation.test.ts`):**
  - Verify `1` cannot jump up the 4-block cliff alone.
  - Form `6`-Step Squad → `1` climbs onto `y = 5` → enters `DimensionPortal` → `activeMode === 'MODE_3D'`.
  - Combine into `8`, verify `4×2×1` does NOT trigger the `2×2×2` sunken switch, reshape to `2×2×2` → triggers switch → reaches Goal Star.
