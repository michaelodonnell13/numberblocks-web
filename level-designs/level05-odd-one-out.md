# Level 5: Odd One Out

- **Act:** Act 1 — Waking Up the Blocks
- **Level ID:** `level05`
- **Perspective:** `MODE_3D` (Isometric Diorama)
- **Mechanics Unlocked:** Irregular Arrangements (`F`)

---

## 1. Story & Cast

The bridge to the **Sky Station** has been scrambled by Baron Mix-Up—leaving awkward, zigzag pressure plates and offset pillars that ordinary rectangles can't reach! **4** and **5** discover they don't have to stay boring rectangles: pressing **`F`** lets them morph into **L-shapes, T-shapes, and arches/bridges** to press offset plates simultaneously and hook around obstacles!

### Playable Numberblocks
- **5** (`x: 3, y: 1, z: 0`, starts recruited & selected)
- **4** (`x: 6, y: 1, z: 2`, `recruitable: true`, `recruitDialogueId: "lvl05_recruit_four"`)

### NPCs
- **Sky Station Signpost** (`signpost`, near the zigzag plates showing an L-shape icon hint)
- **Baron Mix-Up** (`antagonist`, perched on the Sky Station balcony boasting that no rectangle can press both offset buttons!)

---

## 2. Engine Features Required

- **Existing:** `getIrregularArrangements(value, mode)` & `cycleIrregular()` (`F` key) already exist in `src/core/shapeMath.ts` & `src/game/Simulation.ts`!
- **New for Level 5:**
  - **Irregular (`F`) Touch HUD Button:** Add a playful wiggly L-shape icon button (`F`) to `HudOverlay.tsx` so tablet players can cycle irregular shapes effortlessly!
  - **Multi-Switch Linked Gate (`requiredSwitchIds: string[]`):** A gate that opens only when **all** linked offset pressure plates are pressed at the same time!
  - **3D Irregular Presets (`shapeMath.ts`):** Ensure `4` and `5` include crisp horizontal flat L-shapes & arches in `MODE_3D` (e.g., an L-shape lying flat on `y = 0` covering `(0,0,0), (1,0,0), (2,0,0), (0,0,1)` so a single block can press two offset floor switches separated by a solid pillar in X and Z!).

---

## 3. Zone-by-Zone Layout & Puzzle Flow

```mermaid
flowchart LR
    Z1["Zone 1: Sky Approach<br/>5 starts in 3D, recruits 4"]
    Z2["Zone 2: Offset Pillar & Twin Plates<br/>A central stone pillar sits between two diagonal floor plates<br/>Morph 4 or 5 (F) into a flat L-shape to wrap around the pillar & press BOTH!"]
    Z3["Zone 3: Arch Bridge Notch<br/>5 morphs into an Arch/Bridge (F) over a small barrier<br/>so 4 can walk over it to reach the Sky Station Gate"]
    Z4["Zone 4: Sky Station Goal<br/>Touch the Goal Star!"]

    Z1 --> Z2 --> Z3 --> Z4
```

1. **Zone 1 — Sky Approach (`x = 1..10`, `z = -2..3`):**
   - **5** greets the player and recruits **4** nearby.
2. **Zone 2 — The L-Shape Pillar Puzzle (`x = 10..20`):**
   - Two floor switches sit at `(14, 1, 0)` and `(16, 1, 1)` with a solid stone post blocking `(15, 1, 1)` (so no rectangular `3×1×2` slab can cover both without clipping the post!).
   - Press **`F`** to morph **4** (or **5**) into a flat **L-shape** that hooks cleanly around the stone post and presses **both** offset switches simultaneously, unlocking the bridge gate!
3. **Zone 3 — Arch / T-Shape Hook (`x = 20..30`):**
   - A raised narrow ledge sits behind a 1-block-high barrier wall. Morphing **5** into an **Arch / T-shape** (`F`) lets it straddle the barrier or form a T-step so **4** crosses effortlessly to the Sky Station!
4. **Zone 4 — Sky Station Platform (`x = 30..36`):**
   - Spin around with `Q`/`E` to admire the floating Sky Station and collect the Goal Star!

---

## 4. Audio-Ready Dialogue Script

| Trigger | Script ID | Blocking | Line ID | Speaker | Mood | Text |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| `onLevelStart` | `lvl05_intro` | Yes | `lvl05_intro_01` | Five (`block`, `5`) | `excited` | Who says we have to be rectangles? Press F to get wiggly and try L-shapes, T-shapes, and arches! |
| `onInteract` (block `4`) | `lvl05_recruit_four` | Yes | `lvl05_recruit_01` | Four (`block`, `4`) | `happy` | Count me in! Let's wrap around that stone post to press both glowing switches at the same time! |
| `onEnterZone` (Zone 2) | `lvl05_baron_taunt` | Yes | `lvl05_baron_01` | Baron Mix-Up (`antagonist`) | `mischievous` | Ha! No boring rectangle can wrap around my pillar to press BOTH switches! |

---

## 5. Forgiveness & Verification Checklist

- **Zero Soft-Locks:** Both `4` and `5` can also team up if a child prefers putting `4` on one plate and `5` on the other for Zone 2 (or using a single L-shape on one block while the other crosses the gate!). Making the gate `holdToOpen: false` (`stayOpen: true`) ensures a single L-shaped block pressing both plates permanently opens the bridge!
- **Automated Test (`Simulation.test.ts`):**
  - Verify a rectangular `4` (`2×1×2`) cannot overlap both offset plates due to the pillar.
  - Press `cycleIrregular()` (`F`) into the flat L-shape → presses both plates simultaneously → opens the Multi-Switch Gate → reaches Goal Star.
