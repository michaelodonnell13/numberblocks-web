# Level 1: Wake-Up Meadow

- **Act:** Act 1 — Waking Up the Blocks
- **Level ID:** `level01`
- **Perspective:** `MODE_2D` (Flatland)
- **Mechanics Unlocked:** Movement (`A`/`D` or `←`/`→`), Fixed 2-Block Jumping (`Space`), Switching (`Tab` / tap), Talking & Recruiting (`V` / `Enter` / tap)

---

## 1. Story & Cast

Number **1** and Number **3** wake up in sunny Wake-Up Meadow to discover the village gate is locked! **Baron Mix-Up** has sneaked through and hidden the Golden Blocks, locking the path out of the meadow. Together, `1` and `3` must hop up steps, recruit each other, and work as a team to open the village gate and reach the Goal Star.

### Playable Numberblocks
- **1** (`x: 3, y: 1`, starts recruited & selected)
- **3** (`x: 7, y: 1`, `recruitable: true`, `recruitDialogueId: "lvl01_recruit_three"`)

### NPCs
- **Baron Mix-Up** (`antagonist`, standing dramatically behind the locked village gate or on an unreachable decorative perch, laughing about locking the gate)
- **Meadow Signpost** (`signpost`, optional jump-height reminder before the first 2-block step)

---

## 2. Engine Features Required

- **Existing:** 2D physics, fixed 2-block jump, `Tab`/tap switching, dialogue & recruitment, Goal Star.
- **New for Level 1:**
  - **Floor Switch (`PressureSwitch`):** A pressure plate tile that activates while any Numberblock stands on it (optionally `stayPressed?: boolean` or `holdToOpen?: boolean`, and optional `requiredValue?: number` for later levels).
  - **Linked Gate (`Gate`):** A solid vertical barrier linked by `switchId` that slides open smoothly with a chime when its switch is pressed!

---

## 3. Zone-by-Zone Layout & Puzzle Flow

```mermaid
flowchart LR
    Z1["Zone 1: Meadow Wake-Up<br/>1 meets & recruits 3 (Talk V)"]
    Z2["Zone 2: Two-Block Step<br/>Both 1 and 3 hop up a 2-unit ledge"]
    Z3["Zone 3: Team Switch & Locked Gate<br/>3 stands on lower floor switch (or acts as bridge)<br/>so 1 crosses to the open Village Gate"]
    Z4["Zone 4: Goal Meadow<br/>Touch the Goal Star!"]

    Z1 --> Z2 --> Z3 --> Z4
```

1. **Zone 1 — Wake-Up Meadow (`x = 1..11`, floor `y = 1`):**
   - Player starts as **1**. Walking right leads directly to **3** (floating `💬` bubble).
   - Talking to **3** recruits **3** onto the team and introduces `Tab` / tap switching.
2. **Zone 2 — The 2-Block Hop (`x = 11..19`, ledge at `y = 3`):**
   - A clean **2-block-high grass ledge** (`height = 2`, top `y = 3`).
   - Proves right away that **both** `1` and `3` jump the exact same fixed height (`2` blocks) — neither is left behind!
3. **Zone 3 — Teamwork Gap & Village Gate (`x = 19..34`):**
   - A recessed lower alcove holds a bright **Floor Switch** linked to the **Village Gate** on the upper walkway ahead.
   - **Solution A (Switch Hold):** Move **3** onto the floor switch to hold the Village Gate open, press `Tab` to switch to **1**, and hop across to pass through the open gate!
   - **Solution B (Living Bridge):** Standing **3** in a shallow 2-block-wide dip lets **1** hop onto `3`'s head as a stepping-stone platform to reach the upper ledge and trigger the gate switch!
   - *(Keep the puzzle forgiving so either stepping on the switch with `3` OR using `3` as a stepping stone feels natural and rewarding!)*
4. **Zone 4 — Goal Clearing (`x = 34..40`):**
   - Beyond the open Village Gate waits the spinning **Goal Star**.

---

## 4. Audio-Ready Dialogue Script

| Trigger | Script ID | Blocking | Line ID | Speaker | Mood | Text |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| `onLevelStart` | `lvl01_intro` | Yes | `lvl01_intro_01` | Baron Mix-Up (`antagonist`) | `mischievous` | Mwahaha! I locked the Village Gate and hid the Golden Blocks! Good luck getting out! |
| `onLevelStart` | `lvl01_intro` | Yes | `lvl01_intro_02` | One (`block`, `1`) | `curious` | Oh no! Let's walk over and wake up Three—press Talk (V) when we're close! |
| `onInteract` (block `3`) | `lvl01_recruit_three` | Yes | `lvl01_recruit_01` | Three (`block`, `3`) | `happy` | We can both jump two blocks high—let's take turns! Press Tab or tap a block to switch between us! |
| `onEnterZone` (Zone 3) | `lvl01_switch_hint` | No | `lvl01_switch_01` | Three (`block`, `3`) | `curious` | Look! That button opens the Village Gate! One of us can stand on it while the other walks through! |

---

## 5. Forgiveness & Verification Checklist

- **Zero Soft-Locks:** Both `1` and `3` can jump out of the lower switch alcove (`depth <= 2` blocks) so nobody can get trapped down below.
- **Automated Test (`Simulation.test.ts`):**
  - Verify `3` cannot be selected before recruitment.
  - Recruit `3`, verify both `1` and `3` clear the 2-block step (`y = 3`).
  - Place `3` on the Floor Switch → verify linked Village Gate opens (`isOpen === true`).
  - Switch to `1`, walk through the open gate, and reach `goalReached === true`.
