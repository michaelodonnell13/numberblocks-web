# Level 2: Together We're Stronger

- **Act:** Act 1 — Waking Up the Blocks
- **Level ID:** `level02`
- **Perspective:** `MODE_2D` (Flatland)
- **Mechanics Unlocked:** Combine (`C`) and Separate / Split (`X`)

---

## 1. Story & Cast

Just outside Wake-Up Meadow stands the **Heavy Number Gate**—a big floor plate stamped with a bold **`5`**! Neither **2** nor **3** is heavy enough on their own, so they must combine into **5** to lift the gate. Right beyond the gate waits a tiny 2-block-tall crawl tunnel where `5` is too big and must split back apart so a smaller block can slip through to the exit!

### Playable Numberblocks
- **2** (`x: 3, y: 1`, starts recruited & selected)
- **3** (`x: 7, y: 1`, `recruitable: true`, `recruitDialogueId: "lvl02_recruit_three"`)

### NPCs
- **Gate Signpost** (`signpost`, right before the `5`-plate explaining heavy switches)
- **Star Guide** (`star_guide`, right after the gate before the tiny 2-high tunnel hinting Split `X`)

---

## 2. Engine Features Required

- **Existing:** Combine (`C`), visual Split picker (`X`), 2D physics, Dialogue & Recruitment.
- **New for Level 2:**
  - **Value-Threshold Floor Switch (`requiredValue: 5`):** Displays a crisp numeral badge (`5`) on the pressure plate; activates only when the block standing on it has `value >= 5` (or `value === 5` for exact-match switches—using `requiredValue: 5` + `stayOpen: true` on the heavy gate lets `5` open the gate permanently so `5` can then walk through and split!).
  - **Gentle Switch Mismatch Cue:** Stepping on a `5`-plate as `2` or `3` makes the plate wiggle slightly with a soft bonk and triggers a non-blocking tip!

---

## 3. Zone-by-Zone Layout & Puzzle Flow

```mermaid
flowchart LR
    Z1["Zone 1: Courtyard<br/>2 recruits 3 -> Combine (C) into 5"]
    Z2["Zone 2: Heavy 5-Gate<br/>5 presses the 5-plate (stays open!)"]
    Z3["Zone 3: Tiny 2-High Tunnel<br/>5 is too tall -> Split (X) into 2 + 3 (or 1 + 4)"]
    Z4["Zone 4: Goal Clearing<br/>2 crawls through the low opening to the Goal Star"]

    Z1 --> Z2 --> Z3 --> Z4
```

1. **Zone 1 — Courtyard (`x = 1..12`, floor `y = 1`):**
   - **2** walks over, talks to **3** to recruit them, then presses **`C`** (Combine) to merge **`2 + 3 → 5`**!
2. **Zone 2 — The Heavy `5`-Plate & Gate (`x = 12..21`):**
   - A large pressure plate marked **`5`** sits before a locked stone gate (`stayOpen: true` once pressed!).
   - If the player tries stepping on it with `2` or `3` alone, it gently bonks and hints combining into `5`.
   - When **`5`** steps on the plate, the gate chimes and slides permanently open!
3. **Zone 3 — The Tiny Tunnel (`x = 21..32`):**
   - Ceiling sits at `y = 3` (leaving `2` blocks of clearance `y = 1..3`, or `1` block if teaching `1 + 4` — wait: **`2` blocks tall** lets `2` (`1×2`) crawl right through while `5` (default `1×5` since `R` isn't unlocked yet!) is 5 blocks tall and cannot fit!).
   - *Design note:* Because `R` (Rectangle Rearrange) isn't unlocked until Level 3, keeping `5` as `1×5` (or making the tunnel **2 blocks tall** and **1–2 blocks wide**, or having a 1-block-tall mousehole for `1` after splitting `5 → 1 + 4`!) ensures **Split (`X`)** is the star solution—even if a player already knows `R`, a **2-wide × 2-high** crawlspace with a small step or a **2-high** tunnel where `5` (`1×5`) splits into `2 + 3` (`2` is `1×2`, fits cleanly!) feels super intuitive!
   - Wait: if a player *did* press `R` on `5` to make `5×1`, they could crawl under a 2-high tunnel unless there's also a tiny `2`-wide pocket or a 2-block-high shaft after it—even better: place a **2-block-wide alcove with a 2-high ceiling AND a 2-block step inside** (`width = 2`, height = 2), where a `5×1` cannot fit horizontally while `2` (`1×2`) or `1` (`1×1`) hops straight through!
4. **Zone 4 — Goal Star (`x = 32..38`):**
   - The smaller block exits the tunnel and grabs the Goal Star!

---

## 4. Audio-Ready Dialogue Script

| Trigger | Script ID | Blocking | Line ID | Speaker | Mood | Text |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| `onLevelStart` | `lvl02_intro` | Yes | `lvl02_intro_01` | Two (`block`, `2`) | `curious` | That heavy gate has a big FIVE on the switch! Let's talk to Three and see if we can team up! |
| `onInteract` (block `3`) | `lvl02_recruit_three` | Yes | `lvl02_recruit_01` | Three (`block`, `3`) | `excited` | Stand next to me and press Combine (C)—two plus three makes FIVE! |
| `onSimEvent` (`combine`) | `lvl02_combined` | Yes | `lvl02_combined_01` | Five (`block`, `5`) | `excited` | Together we're FIVE! Now step on that heavy 5-switch to open the gate! |
| `onEnterZone` (Zone 3) | `lvl02_split_hint` | Yes | `lvl02_split_01` | Five (`block`, `5`) | `curious` | Uh-oh, I'm too big for that tiny opening! Press Split (X) so we can split up and squeeze through! |
| `onSimEvent` (`switchMismatch`) | `lvl02_heavy_hint` | No | `lvl02_heavy_01` | Gate Switch (`environment`) | `thinking` | Too light! Combine 2 + 3 (C) into FIVE to press this switch! |

---

## 5. Forgiveness & Verification Checklist

- **Zero Soft-Locks:** Gate stays open once `5` presses it; player can re-combine and re-split freely in Zone 3.
- **Automated Test (`Simulation.test.ts`):**
  - Verify `2` alone does NOT open the `requiredValue: 5` switch.
  - Recruit `3`, combine `2 + 3 → 5`, press the `5`-switch → gate opens.
  - Split `5 → 3 + 2` (or `4 + 1`), walk `2` through the low opening, and reach the Goal Star.
