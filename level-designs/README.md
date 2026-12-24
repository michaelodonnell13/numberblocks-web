# BlockMaths Campaign Level Designs

This folder contains the detailed Level Design Document (LDD) for each level in the **BlockMaths** 10-level story campaign—featuring recurring antagonist **Baron Mix-Up** and a structured progression of spatial-maths mechanics across 2D Flatland and 3D Blockworld.

We implement one level at a time, adding any required engine mechanics cleanly as each level introduces them.

## Campaign Overview

| Level | File | Act | Perspective | Core Mechanics / Debuffs | New Engine Features Needed |
| :---: | :--- | :---: | :--- | :--- | :--- |
| **1** | [level01-wake-up-meadow.md](./level01-wake-up-meadow.md) | Act 1 | `MODE_2D` | Move, Fixed 2-Block Jump, Switch (`Tab`), Recruit | **Floor Switches (`Switch`) & Linked Gates (`Gate`)** |
| **2** | [level02-together-were-stronger.md](./level02-together-were-stronger.md) | Act 1 | `MODE_2D` | Combine (`C`), Separate (`X`) | **Weight/Value-Threshold Floor Switches** (`requiredValue: 5`) |
| **3** | [level03-shape-shifters-gate.md](./level03-shape-shifters-gate.md) | Act 1 | `MODE_2D` | Rectangle Rearrange (`R`) | *(Uses Switches & Gates from L1–L2)* |
| **4** | [level04-stepping-up-and-into-3d.md](./level04-stepping-up-and-into-3d.md) | Act 1 | `MODE_2D ↔ MODE_3D` | Step Squad (`T`), DimensionPortal, `Q`/`E` Camera Orbit, 3D Cuboids | **Shape/Footprint Switch** (`requiredDimensions: 2×2×2`) |
| **5** | [level05-odd-one-out.md](./level05-odd-one-out.md) | Act 1 | `MODE_3D` | Irregular Arrangements (`F`) | **Irregular (`F`) HUD Button**, **Multi-Switch Linked Gate** (simultaneous offset plates) |
| **6** | [level06-ray-way-skyway.md](./level06-ray-way-skyway.md) | Act 1 | `MODE_2D → MODE_3D` | Ray Pickup + Vertical (`y`) & Horizontal (`z`) `NumberTrack`s | *(Already implemented!)* |
| **7** | [level07-hall-of-mirrors.md](./level07-hall-of-mirrors.md) | Act 1 | `MODE_3D` | Magic Mirrors (`maxCopies: 1`), Twin Switches | *(Uses Multi-Switch Gate + Weight Switches from L2 & L5)* |
| **8** | [level08-the-sticky-floor.md](./level08-the-sticky-floor.md) | Act 2 | `MODE_2D` | **Debuff: Shape-Glue** (disables `R`, `F`, `T`) | **Hazard Zone: `shape_glue`** + visual sticky goo & disabled-button HUD feedback |
| **9** | [level09-the-split-storm.md](./level09-the-split-storm.md) | Act 2 | `MODE_3D` | **Debuff: Split-Storm** (auto-split) & **No-Combine Ring** (disables `C`) | **Hazard Zones: `split_storm` & `no_combine`** + visual storm/ring VFX |
| **10** | [level10-baron-mix-ups-showdown.md](./level10-baron-mix-ups-showdown.md) | Act 2 | `MODE_3D ↔ MODE_2D` | All Mechanics + All Debuffs + Two-Way 3D↔2D Finale | **Victory Control Button / Boss Sequence** (reuses Switch + Goal confetti) |

## Recurring Cast
- **Baron Mix-Up (`antagonist`):** Mischievous royal-purple spiky-crowned trickster who stole the Golden Blocks and invents silly math traps (giant flat walls, Shape-Glue, the Sneeze Machine).
- **Playable Numberblocks:** `1`, `2`, `3`, `4`, `5`, `6`, `8`, `10`, `12` (introduced gradually; many start as `recruitable: true` so the player meets and recruits them in-level).
- **Helpful Environment & Guides:** Signposts, Star Guides, glowing Switches/Gates, Magic Mirrors, Dimension Portals, and Ray Tracks.

## Implementation Workflow
1. Pick the next level design document (starting with Level 1).
2. Add any new engine feature listed under **New Engine Features Needed** (pure logic in `src/core/` & `src/game/` with Vitest tests, visuals in `src/engine/` & `src/ui/`, editor support in `src/editor/`).
3. Author `src/levels/levelXX.json` matching the LDD, add an automated end-to-end playthrough test in `src/game/Simulation.test.ts`, and verify live in the browser.
