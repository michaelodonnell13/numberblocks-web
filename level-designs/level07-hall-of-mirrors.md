# Level 7: Hall of Mirrors

- **Act:** Act 1 — Waking Up the Blocks
- **Level ID:** `level07`
- **Perspective:** `MODE_3D` (Isometric Diorama)
- **Mechanics Unlocked:** Magic Mirrors (`maxCopies: 1`) + Twin Weight Switches in 3D

---

## 1. Story & Cast

Inside the grand **Castle Entrance Courtyard**, twin heavy golden plates sit on opposite sides of the hall—each stamped **`5`**! Both plates must be weighed down at the same time to unlock the Inner Castle Gate, but there's only **one `5`** in the room! Thankfully, a shimmering **Magic Mirror** stands in the center of the hall—cloning a twin `5`! Plus, a balcony puzzle lets you also combine/clone a **`6`** to build a Step Squad staircase up to the final Goal Balcony!

### Playable Numberblocks
- **5** (`x: 4, y: 1, z: 1`, starts recruited & selected)
- **1** (`x: 18, y: 1, z: 1`, `recruitable: true` — unlocked behind the Twin-Five Courtyard Gate so `5 + 1 = 6` for the second mirror's Step Squad balcony climb!)

### NPCs
- **Mirror Guide** (`star_guide`, right beside the first Magic Mirror explaining `maxCopies: 1` golden orbs)
- **Baron Mix-Up** (`antagonist`, waving from the high Goal Balcony laughing that you only have one Five!)

---

## 2. Engine Features Required

- **Existing:** `MagicMirror` (with `maxCopies` golden orbs), Multi-Switch Gate (from Level 5), Value-Threshold Switches (`requiredValue: 5`, from Level 2), Step Squads (`T`), `Q`/`E` 3D camera orbit.
- **New for Level 7:** None! Combines every Act 1 mechanic in a spacious, rewarding 3D courtyard!

---

## 3. Zone-by-Zone Layout & Puzzle Flow

```mermaid
flowchart LR
    Z1["Zone 1 (3D): Courtyard Mirror<br/>Only one 5 -> Walk into MagicMirror (maxCopies: 1)<br/>Clones a second 5!"]
    Z2["Zone 2 (3D): Twin 5-Switches<br/>Place first 5 on left 5-plate (z=-2),<br/>Tab-switch & place second 5 on right 5-plate (z=+3)<br/>Inner Courtyard Gate opens!"]
    Z3["Zone 3 (3D): Balcony Mirror & Step Squad<br/>Recruit 1 -> Combine 5+1=6 -> Clone 6 in second MagicMirror<br/>Turn one 6 into 1-2-3 Step Squad against 5-high balcony -> Climb!"]
    Z4["Zone 4 (3D): Goal Balcony<br/>Reach the Goal Star!"]

    Z1 --> Z2 --> Z3 --> Z4
```

1. **Zone 1 — Hall of Mirrors Entrance (`x = 1..14`, `z = -3..4`):**
   - Only **5** starts in the hall. Walk into **`mirror-1`** (`maxCopies: 1`) to clone a second **`5`**!
2. **Zone 2 — Opposite Twin `5`-Switches (`x = 10..18`, `z = -3..4`):**
   - Plate A (`requiredValue: 5`) sits on the north side (`z = -2`); Plate B (`requiredValue: 5`) sits on the south side (`z = +3`).
   - Move `5A` onto Plate A, press **`Tab`** to switch to `5B`, and move `5B` onto Plate B → both plates glow green and permanently unlock the Inner Hall Gate!
3. **Zone 3 — High Balcony Mirror & Step Squad (`x = 18..32`, balcony at `y = 6`):**
   - Recruit **1** inside the inner hall, combine **`5 + 1 → 6`**, and step through **`mirror-2`** (`maxCopies: 1`) to get a twin `6` (or leave the second `5` as the climber!).
   - Turn one `6` into a **`6`-Step Squad** (`T`) flush against the 5-block-high balcony wall (`y = 6`), switch blocks (`Tab`), walk up the `1-2-3` stairs, and jump 2 blocks onto the Goal Balcony!
4. **Zone 4 — High Balcony Goal (`x = 32..38`, `y = 6`):**
   - Grab the **Goal Star** as Baron Mix-Up retreats into Act 2!

---

## 4. Audio-Ready Dialogue Script

| Trigger | Script ID | Blocking | Line ID | Speaker | Mood | Text |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| `onLevelStart` | `lvl07_intro` | Yes | `lvl07_intro_01` | Baron Mix-Up (`antagonist`) | `mischievous` | Two heavy FIVE switches, and only ONE of you! You'll never press them both at once! |
| `onLevelStart` | `lvl07_intro` | Yes | `lvl07_intro_02` | Five (`block`, `5`) | `curious` | Ooh, look at that shimmering Magic Mirror! Let's walk into it and see what happens! |
| `onSimEvent` (`mirrorClone`) | `lvl07_cloned` | Yes | `lvl07_cloned_01` | Five (`block`, `5`) | `excited` | Double the fives, double the fun! Now we can stand on BOTH 5-switches at the same time! |
| `onInteract` (block `1`) | `lvl07_recruit_one` | Yes | `lvl07_recruit_01` | One (`block`, `1`) | `happy` | Combine with me to make SIX, then clone a Step Squad staircase to reach Baron Mix-Up's balcony! |

---

## 5. Forgiveness & Verification Checklist

- **Zero Soft-Locks:** Inner Hall Gate stays open (`stayOpen: true`) once both `5`-switches are pressed simultaneously, so both `5`s can freely enter Zone 3.
- **Automated Test (`Simulation.test.ts`):**
  - Walk `5` into `mirror-1` → verify 2nd `5` spawns and `usesRemaining === 0`.
  - Position both `5`s on Twin `5`-Switches → Inner Gate opens.
  - Recruit `1`, combine `5 + 1 → 6`, build `6`-Step Squad, climb with other `5` onto `y = 6` balcony → `goalReached === true`.
