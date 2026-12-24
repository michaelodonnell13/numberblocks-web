# Level 9: The Split-Storm

- **Act:** Act 2 — Baron Mix-Up's Tricks
- **Level ID:** `level09`
- **Perspective:** `MODE_3D` (Isometric Diorama)
- **New Debuffs Introduced:** **Split-Storm Tiles** (auto-splits any block with `value >= 2`!) & **No-Combine Rings** (disables `C` inside red hazard zones!)

---

## 1. Story & Cast

**Baron Mix-Up** fires up his giant **Sneeze Machine** in the 3D Storm Courtyard! Gusts of swirling wind (**Split-Storm tiles**) blow big Numberblocks apart into pieces the instant they step on them, while glowing red **No-Combine Rings** stop you from merging back together inside the storm! To beat it, you must plan ahead outside the storm: clone a **`6`** in a **Magic Mirror**, turn it into a `1-2-3` **Step Squad** to climb *over* the storm, and orbit the camera with **`Q`/`E`** to discover a hidden sheltered Z-axis detour!

### Playable Numberblocks
- **6** (`x: 3, y: 1, z: 0`, starts recruited & selected)

### NPCs
- **Baron Mix-Up** (`antagonist`, standing beside his whistling Sneeze Machine on the central cliff!)
- **Storm Signpost** (`signpost`, warning about the swirling blue Split-Storm gusts and red No-Combine rings)

---

## 2. Engine Features Required

- **New for Level 9:**
  - **Hazard Kind `'split_storm'` (`Simulation.ts`):**
    - When a block with `value >= 2` enters a `'split_storm'` zone (with a brief 0.8s per-block sneeze cooldown so it doesn't explode infinitely in 1 frame!), it automatically splits into its balanced pair (`getSplitPairs(value)[0]`, e.g., `6 → 3 + 3`, `4 → 2 + 2`) with a funny cartoon "Achoo!" sneeze sound and puff!
  - **Hazard Kind `'no_combine'` (`Simulation.ts`):**
    - While either the selected block or its combine partner overlaps a `'no_combine'` zone, `combineWithNearest()` (`C`) is disabled (and the Combine HUD button displays a red prohibition state + bonk wobble!).
  - **Visuals (`LevelRenderer.ts`, `SoundFX.ts`):**
    - `'split_storm'`: Swirling animated pale-cyan wind ribbons / gust rings hovering above the storm tiles!
    - `'no_combine'`: Glowing crimson ring border on the floor around the No-Combine zone!
    - `SoundFX.playSneeze()` for playful Split-Storm auto-splits!

---

## 3. Zone-by-Zone Layout & Puzzle Flow

```mermaid
flowchart LR
    Z1["Zone 1 (3D): Safe Mirror Plaza<br/>Outside the storm: Walk 6 into MagicMirror -> Twin 6s!"]
    Z2["Zone 2 (3D): Split-Storm Valley & Cliff<br/>Floor directly in front of 5-high cliff is a Split-Storm + No-Combine ring!<br/>Place one 6-Step Squad right at the safe edge (or climb a side ridge)<br/>to vault OVER the Split-Storm onto the 5-high cliff!"]
    Z3["Zone 3 (3D): Hidden Z-Axis Shelter (Q/E Orbit!)<br/>A massive No-Combine ring blocks the front bridge,<br/>but orbiting with Q/E reveals a narrow sheltered Z-path behind the wall<br/>where split pieces can safely regroup or a whole 6 walks past!"]
    Z4["Zone 4 (3D): Heavy 6-Switch & Goal<br/>Press the 6-plate (requires intact 6!) to unlock the Goal Star"]

    Z1 --> Z2 --> Z3 --> Z4
```

1. **Zone 1 — Safe Staging Courtyard (`x = 1..12`, `z = -2..3`):**
   - Clean, storm-free courtyard with a **Magic Mirror** (`maxCopies: 1`) so **6** creates a twin **6** before approaching the storm.
2. **Zone 2 — The Split-Storm & Cliff (`x = 12..24`, cliff top `y = 6`):**
   - A swirling **Split-Storm** strip lies across the center lane (`z = 0..1`) directly in front of the 5-high cliff—walking blindly into it blows `6` into `3 + 3` inside a red **No-Combine Ring**, making it too short to climb the 5-high cliff!
   - **Solution:** Keep both `6`s out of the storm! Position one `6` on the sheltered safe stone tile beside the storm, press **`T`** to form a `1-2-3` **Step Squad** staircase, switch (`Tab`) to the second `6`, and climb right **over** the storm onto the `y = 6` upper bridge!
3. **Zone 3 — Hidden Z-Axis Detour (`x = 24..36`, `y = 6`, `z = -4..3`):**
   - The main front walkway (`z = 0..2`) is blasted by a wide Split-Storm + No-Combine ring leading to a **`6`-Switch**!
   - Orbit the 3D camera with **`Q` / `E`** to spot a hidden sheltered **back-ledge detour along `z = -3`** completely protected behind a stone windbreak wall!
   - Walk your intact `6` safely along the hidden Z-detour (or if you got split earlier, carry both `3`s around the windbreak onto clean ground outside the red ring to re-combine `3 + 3 → 6`!).
4. **Zone 4 — The `6`-Switch & Goal (`x = 36..42`, `y = 6`):**
   - Step onto the `6`-plate to silence the Sneeze Machine and unlock the **Goal Star**!

---

## 4. Audio-Ready Dialogue Script

| Trigger | Script ID | Blocking | Line ID | Speaker | Mood | Text |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| `onLevelStart` | `lvl09_intro` | Yes | `lvl09_intro_01` | Baron Mix-Up (`antagonist`) | `mischievous` | Achoo! Meet my Sneeze Machine! Try climbing that cliff when you're blown into pieces! |
| `onLevelStart` | `lvl09_intro` | Yes | `lvl09_intro_02` | Six (`block`, `6`) | `thinking` | Watch out for those swirling Split-Storm tiles and red No-Combine rings! Let's clone in the Magic Mirror BEFORE going near them! |
| `onSimEvent` (`stormSplit`) | `lvl09_sneeze_tip` | No | `lvl09_sneeze_01` | Sneeze Machine (`environment`) | `mischievous` | ACHOO! Blown apart! Step outside the red ring to Combine (C) back together! |
| `onEnterZone` (Zone 3) | `lvl09_detour_hint` | No | `lvl09_detour_01` | Six (`block`, `6`) | `curious` | Spin the camera with Q and E—maybe there's a hidden path behind that windbreak wall! |

---

## 5. Forgiveness & Verification Checklist

- **Zero Soft-Locks:** Even if blown into `3 + 3` or `2 + 1 + 3`, every split piece can walk out of the red No-Combine ring onto safe ground and re-combine (`C`) back into `6`!
- **Automated Test (`Simulation.test.ts`):**
  - Walk `6` into `'split_storm'` → verify automatic split (`3 + 3`) and `'stormSplit'` event.
  - Inside `'no_combine'` → verify `combineWithNearest()` returns `null`.
  - Walk outside red ring → re-combine `3 + 3 → 6` succeeds.
  - Complete Level 9 via Magic Mirror + `6`-Step Squad + hidden Z-axis detour → `6`-switch → Goal Star!
