# Level 10: Baron Mix-Up's Showdown

- **Act:** Act 2 — Grand Finale
- **Level ID:** `level10`
- **Perspective:** Two-Way `DimensionPortal` Finale (`MODE_3D` ↔ `MODE_2D`)
- **Mechanics Featured:** **Everything!** Magic Mirrors, No-Combine Bridge, `10`-Step Squad over Shape-Glue, Two-Way `3D → 2D` Portal, Combine into `12`, Ray Ability + Vertical `4`-Track (`3×4`), and Baron Mix-Up's Victory Control Button!

---

## 1. Story & Cast

The **Golden Shape** is trapped at the top of **Baron Mix-Up's Tower** behind every trick he has invented: a **No-Combine Bridge**, a **Shape-Glue** moat, a **Dimension Portal** back into Flatland, and a towering vertical **4-Ray Skyway** straight up to the Baron's master **Control Button**! Put all of your 2D and 3D maths powers together to outsmart Baron Mix-Up and trigger the grand victory celebration!

### Playable Numberblocks
- **10** (`x: 3, y: 1, z: 0`, starts recruited & selected in `MODE_3D`!)
- **2** (`x: 32, y: 7, z: 0`, `recruitable: true` — waiting past the Shape-Glue climb right next to the Dimension Portal so `10 + 2 = 12` in 2D!)

### NPCs
- **Baron Mix-Up** (`antagonist`, standing dramatically beside the Golden Shape & Master Control Button at the very top of the tower, `y = 16`!)
- **Star Guide** (`star_guide`, cheering you on at the tower entrance!)

---

## 2. Engine Features Required

- **Existing (by Level 10):** Everything from Levels 1–9! (`MODE_3D` start, `MagicMirror`, `'no_combine'` & `'shape_glue'` & `'split_storm'` hazard zones, `10`-Step Squad `[1, 2, 3, 4]`, two-way `DimensionPortal` `3D → 2D`, `RayPickup`, vertical `'y'` `4`-track, switches & gates, Goal confetti!)
- **New for Level 10:**
  - **Grand Finale Victory Trigger:** Stepping on the Baron's Master Control Button triggers Baron Mix-Up's comedic defeat dialogue (`lvl10_victory`), releases the Golden Shape / Goal Star, and launches an extra-big celebratory rainbow confetti shower!

---

## 3. Zone-by-Zone Layout & Puzzle Flow

```mermaid
flowchart LR
    Z1["Zone 1 (3D): Tower Base & Mirror<br/>Start as 10 in MODE_3D -> Clone 10 in MagicMirror<br/>before crossing the red No-Combine Bridge!"]
    Z2["Zone 2 (3D): Shape-Glue Cliff & 10-Step Squad<br/>6-block-high cliff behind a Shape-Glue strip!<br/>Form 10-Step Squad (1-2-3-4, height 4) BEFORE the glue,<br/>climb with second 10 (y=1->5) & jump 2 blocks onto y=7!"]
    Z3["Zone 3 (3D -> 2D): Tower Portal & Rescue 2<br/>Recruit 2 on y=7 terrace -> Step into DimensionPortal into MODE_2D!<br/>Combine 10 + 2 = 12 in Flatland!"]
    Z4["Zone 4 (2D): Ray Skyway to Baron's Tower Top<br/>Grab Ray Pickup -> Reshape 12 into 3x4 (height 4!)<br/>Ride the vertical 4-Ray Track straight up to y=16!"]
    Z5["Zone 5 (2D): Master Control Button & Victory!<br/>Press Baron Mix-Up's Control Button -> Defeat dialogue & Confetti!"]

    Z1 --> Z2 --> Z3 -->|"Portal -> 2D"| Z4 --> Z5
```

1. **Zone 1 (`MODE_3D`, `x = 1..15`, `z = -2..3`, floor `y = 1`):**
   - Start as **10** in 3D! Walk through the **Magic Mirror** (`maxCopies: 1`) on safe ground to clone a second **10** before crossing a red **No-Combine Bridge** (if you split on the bridge, you can't re-combine until across—keeping two whole `10`s keeps both ready!).
2. **Zone 2 (`MODE_3D`, `x = 15..28`, cliff top `y = 7` — 6 blocks high!):**
   - A **6-block-high** cliff (`y = 1` to `y = 7`) stands behind a purple **Shape-Glue** floor strip!
   - Fixed 2-block jumps can't climb 6 blocks—and a `6`-Step Squad (`height 3 + jump 2 = 5`) isn't even tall enough! You genuinely need a **`10`-Step Squad (`[1, 2, 3, 4]`, height `4` + jump `2` = `6`!!)**!
   - Press **`T`** on safe ground *before* the Shape-Glue to form **`10`-Step Squad**, slide it against the cliff, switch (`Tab`) to the second **`10`**, walk up all 4 steps (`y = 1 → 2 → 3 → 4 → 5`), and leap 2 blocks (`y = 5 → 7`) right onto the upper tower terrace!
3. **Zone 3 (`MODE_3D → MODE_2D`, `x = 28..38`, `y = 7`):**
   - Recruit **2** on the terrace!
   - Step through the glowing **Dimension Portal** to swing smoothly from **`MODE_3D` → `MODE_2D` (Flatland)**!
   - Combine **`10 + 2 → 12`** (`C`) on the 2D terrace!
4. **Zone 4 (`MODE_2D`, Vertical `4`-Ray Skyway `x = 38..44`, `y = 7 → 16`):**
   - Collect the **Ray Pickup** at `x = 37, y = 7`.
   - Rearrange **`12`** (`R`) into **`3×4`** (`dimensions.y === 4`, matching the 4 vertical glowing rays!) and blast straight up the vertical `4`-track to the summit of Baron Mix-Up's tower (`y = 16`)!
5. **Zone 5 (`MODE_2D`, Tower Summit `x = 42..50`, `y = 16`):**
   - Step on Baron Mix-Up's **Master Control Button** right beside the **Golden Shape / Goal Star** → triggers Baron Mix-Up's hilarious defeat line and grand victory confetti!

---

## 4. Audio-Ready Dialogue Script

| Trigger | Script ID | Blocking | Line ID | Speaker | Mood | Text |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| `onLevelStart` | `lvl10_intro` | Yes | `lvl10_intro_01` | Baron Mix-Up (`antagonist`) | `mischievous` | Welcome to my tower! Shape-Glue, No-Combine bridges, and a 6-block cliff—you'll NEVER reach the Golden Shape! |
| `onLevelStart` | `lvl10_intro` | Yes | `lvl10_intro_02` | Ten (`block`, `10`) | `excited` | Ten is a big Step Squad—1, 2, 3, 4! Clone me in the Magic Mirror first, then let's climb that tower! |
| `onInteract` (block `2`) | `lvl10_recruit_two` | Yes | `lvl10_recruit_01` | Two (`block`, `2`) | `excited` | You made it up the 6-block cliff! Jump through the portal back into 2D and combine 10 + 2 into Twelve! |
| `onSimEvent` (`dimensionShift`) | `lvl10_back_2d` | Yes | `lvl10_back_2d_01` | Ten (`block`, `10`) | `happy` | Back in Flatland! Now combine into 12, grab the Ray, stand 4 blocks tall as 3 × 4, and fly up to Baron Mix-Up! |
| `onSimEvent` (`goalReached`) | `lvl10_victory` | Yes | `lvl10_victory_01` | Baron Mix-Up (`antagonist`) | `mischievous` | Oh crumbs! Out-smarted by flat AND 3D maths! Fine, fine—here are your Golden Blocks back! |

---

## 5. Forgiveness & Verification Checklist

- **Zero Soft-Locks:** Clean floor pads sit before every Shape-Glue and No-Combine zone; the Dimension Portal is two-way (`3D ↔ 2D`); pit falls bounce gently back to the last safe terrace.
- **Automated Test (`Simulation.test.ts`):**
  - Start in `MODE_3D` as `10`, clone `10` in Magic Mirror, cross No-Combine bridge.
  - Form `10`-Step Squad (`[1, 2, 3, 4]`, height `4`) outside Shape-Glue, climb with second `10` onto the 6-block-high terrace (`y = 7`).
  - Recruit `2`, enter DimensionPortal → `MODE_2D`, combine `10 + 2 → 12`.
  - Grab Ray Pickup, reshape `12` to `3×4` (`dimensions.y === 4`), ride vertical `4`-track to `y = 16`, press Control Button → `goalReached === true`!
