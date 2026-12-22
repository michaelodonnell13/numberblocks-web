import { describe, expect, it } from 'vitest';
import type { LevelDefinition } from '../core/blockTypes';
import { FIXED_DT } from '../core/rules';
import { loadLevel } from '../engine/LevelLoader';
import { Simulation } from './Simulation';

function makeTestLevel(overrides: Partial<LevelDefinition> = {}): LevelDefinition {
  return {
    id: 'test-level',
    name: 'Test Level',
    mode: 'MODE_2D',
    bounds: { minX: 0, maxX: 40, minY: 0, maxY: 20 },
    solids: [{ x: 0, y: 0, width: 40, height: 1 }],
    blocks: [{ value: 6, x: 2, y: 1 }],
    mirrors: [],
    rayPickups: [],
    numberTracks: [],
    goal: { position: { x: 38, y: 1, z: 0 } },
    ...overrides,
  };
}

function stepFrames(
  sim: Simulation,
  frames: number,
  moveX: -1 | 0 | 1 = 0,
  jumpOnFrame = -1,
  moveZ: -1 | 0 | 1 = 0
): void {
  for (let i = 0; i < frames; i++) {
    sim.step({ moveX, moveZ, jumpPressed: i === jumpOnFrame, jumpHeld: i === jumpOnFrame }, FIXED_DT);
  }
}

describe('Simulation - Fixed 2-block jumping', () => {
  it('jumps a static 2 blocks regardless of arrangement (both 3x2 and 1x6 reach ~2.22)', () => {
    const sim = new Simulation(
      makeTestLevel({
        // 6 arranged as 3x2 (index 1: [6x1, 3x2, 2x3, 1x6])
        blocks: [{ value: 6, x: 2, y: 1, arrangementIndex: 1 }],
      })
    );

    const block = sim.getSelectedBlock()!;
    expect(block.dimensions).toEqual({ x: 3, y: 2, z: 1 });

    // Settle on floor
    stepFrames(sim, 10);
    expect(block.isGrounded).toBe(true);

    // Jump as 3x2 -> max gain ~2.22
    let maxY3x2 = block.position.y;
    for (let i = 0; i < 60; i++) {
      sim.step({ moveX: 0, jumpPressed: i === 0, jumpHeld: false }, FIXED_DT);
      if (block.position.y > maxY3x2) maxY3x2 = block.position.y;
    }
    expect(maxY3x2 - 1).toBeGreaterThan(2.05);
    expect(maxY3x2 - 1).toBeLessThan(2.5);

    // Cycle rectangle twice: 3x2 -> 2x3 -> 1x6
    sim.cycleRectangle();
    sim.cycleRectangle();
    expect(block.dimensions).toEqual({ x: 1, y: 6, z: 1 });

    // Jump as 1x6 -> STILL static 2-block jump (~2.22), cannot cheese a 5- or 6-block ledge!
    let maxY1x6 = block.position.y;
    for (let i = 0; i < 60; i++) {
      sim.step({ moveX: 0, jumpPressed: i === 0, jumpHeld: false }, FIXED_DT);
      if (block.position.y > maxY1x6) maxY1x6 = block.position.y;
    }
    expect(maxY1x6 - 1).toBeGreaterThan(2.05);
    expect(maxY1x6 - 1).toBeLessThan(2.5);
  });
});

describe('Simulation - Low tunnel & blocked reshape', () => {
  it('blocks 2x3 at a 2-unit tunnel, allows 3x2 through, and bonks when reshaping tall inside tunnel', () => {
    const sim = new Simulation(
      makeTestLevel({
        solids: [
          { x: 0, y: 0, width: 20, height: 1 },
          // Tunnel ceiling at y=3..5 from x=6..12 (leaving y=1,2 open -> height 2)
          { x: 6, y: 3, width: 6, height: 3 },
        ],
        // Start as 2x3 (index 2)
        blocks: [{ value: 6, x: 2, y: 1, arrangementIndex: 2 }],
      })
    );

    const block = sim.getSelectedBlock()!;
    expect(block.dimensions).toEqual({ x: 2, y: 3, z: 1 });

    // Try walking right as 2x3 -> stopped before x=6
    stepFrames(sim, 60, 1);
    expect(block.position.x + block.dimensions.x).toBeLessThanOrEqual(6.05);

    // Cycle to 1x6 (index 3) -> 6x1 (index 0) -> 3x2 (index 1)
    sim.cycleRectangle(); // 1x6
    sim.cycleRectangle(); // 6x1
    sim.cycleRectangle(); // 3x2
    expect(block.dimensions).toEqual({ x: 3, y: 2, z: 1 });

    // Walk right into the tunnel -> passes comfortably under y=3!
    stepFrames(sim, 60, 1);
    expect(block.position.x).toBeGreaterThan(6.5);

    // Try reshaping to 2x3 inside the tunnel -> blocked & bonks!
    sim.consumeEvents();
    const reshaped = sim.cycleRectangle();
    expect(reshaped).toBe(false);
    expect(block.dimensions).toEqual({ x: 3, y: 2, z: 1 });
    expect(sim.consumeEvents().some((e) => e.type === 'bonk')).toBe(true);
  });
});

describe('Simulation - Switch, Combine, Split & Step Squad', () => {
  it('switches, combines 3 + 3 into 6, toggles Step Squad, and splits 6 into 4 + 2', () => {
    const sim = new Simulation(
      makeTestLevel({
        blocks: [
          { value: 3, x: 2, y: 1 },
          { value: 3, x: 3.2, y: 1 },
        ],
      })
    );

    expect(sim.blocks).toHaveLength(2);
    const firstId = sim.getSelectedBlock()!.id;
    sim.cycleSelection();
    expect(sim.getSelectedBlock()!.id).not.toBe(firstId);

    // Adjacent -> combine into 6
    const merged = sim.combineWithNearest();
    expect(merged).not.toBeNull();
    expect(merged!.value).toBe(6);
    expect(sim.blocks).toHaveLength(1);

    // Toggle Step Squad on 6
    expect(sim.toggleStepSquad()).toBe(true);
    expect(merged!.shapeMode).toBe('STEP_SQUAD');
    expect(merged!.dimensions).toEqual({ x: 3, y: 3, z: 1 });

    // Split 6 -> 4 + 2
    const splitRes = sim.splitSelected(4, 2);
    expect(splitRes).not.toBeNull();
    expect(sim.blocks).toHaveLength(2);
    expect(sim.blocks.map((b) => b.value).sort((a, b) => a - b)).toEqual([2, 4]);
  });
});

describe('Simulation - MagicMirror, Ray pickup & NumberTrack', () => {
  it('clones block up to maxCopies in MagicMirror', () => {
    const sim = new Simulation(
      makeTestLevel({
        blocks: [{ value: 2, x: 2, y: 1, arrangementIndex: 0 }],
        mirrors: [
          {
            id: 'm1',
            position: { x: 5, y: 1, z: 0 },
            exitOffset: { x: 3, y: 0, z: 0 },
            maxCopies: 1,
          },
        ],
      })
    );

    // Walk into the mirror at x=5
    stepFrames(sim, 60, 1);
    expect(sim.blocks).toHaveLength(2);
    expect(sim.blocks[1].value).toBe(2);
    expect(sim.blocks[1].occupiedCells).toEqual(sim.blocks[0].occupiedCells);
    expect(sim.mirrors[0].usesRemaining).toBe(0);

    // Further passes do not exceed maxCopies
    stepFrames(sim, 40, -1);
    stepFrames(sim, 60, 1);
    expect(sim.blocks).toHaveLength(2);
  });

  it('collects Ray pickup and rides a 4-track only when height matches 4 in MODE_2D', () => {
    const sim = new Simulation(
      makeTestLevel({
        solids: [
          { x: 0, y: 0, width: 10, height: 1 },
          { x: 18, y: 0, width: 10, height: 1 },
        ],
        // 4 arranged as 1x4 (index 2: [4x1, 2x2, 1x4]) so height === 4
        blocks: [{ value: 4, x: 1, y: 1, arrangementIndex: 2 }],
        rayPickups: [{ id: 'ray1', position: { x: 5, y: 1, z: 0 } }],
        numberTracks: [
          {
            id: 'track4',
            trackFactor: 4,
            waypoints: [
              { x: 9, y: 2, z: 0 },
              { x: 19, y: 2, z: 0 },
            ],
            speed: 10,
          },
        ],
      })
    );

    const block = sim.getSelectedBlock()!;
    // Walk right: collect Ray at x=5, enter 4-track at x=9, glide to x=19
    stepFrames(sim, 160, 1);

    expect(block.hasRayAbility).toBe(true);
    expect(sim.rayPickups[0].collected).toBe(true);
    expect(block.position.x).toBeGreaterThan(15);
    expect(block.ridingTrackId).toBeNull();
  });
});

describe('Simulation - Level 1 end-to-end playthrough', () => {
  it('completes level01: combine 3+3->6, 3x2 tunnel, mirror clone, 6-Step Squad climb onto high ledge, split->4, Ray + 4-track to Goal', () => {
    const level01 = loadLevel('level01');
    const sim = new Simulation(level01);

    const reshapeTo = (w: number, h: number) => {
      for (let guard = 0; guard < 12; guard++) {
        const cur = sim.getSelectedBlock()!;
        if (cur.dimensions.x === w && cur.dimensions.y === h) return;
        sim.cycleRectangle();
      }
      throw new Error(`Could not reshape to ${w}x${h}`);
    };

    // 1. Verify second 3-block is initially unrecruited (cannot switch or combine until recruited!)
    expect(sim.getRecruitedCount()).toBe(1);
    const secondThree = sim.blocks[1];
    expect(secondThree.isRecruited).toBe(false);
    expect(sim.selectBlock(secondThree.id)).toBe(false);

    // Walk first 3 right to meet second 3, detect recruit interactable, recruit it, then combine into 6
    stepFrames(sim, 30, 1);
    const nearby = sim.getNearbyInteractable();
    expect(nearby?.kind).toBe('recruitBlock');
    expect(sim.combineWithNearest()).toBeNull(); // still unrecruited!
    expect(sim.recruitBlock(secondThree.id)).toBe(true);
    expect(sim.getRecruitedCount()).toBe(2);

    const sixA = sim.combineWithNearest();
    expect(sixA).not.toBeNull();
    expect(sixA!.value).toBe(6);

    // 2. Reshape 6 into 3x2 to pass under the low tunnel (y=3 ceiling) and trigger MagicMirror (x=21)
    reshapeTo(3, 2);
    stepFrames(sim, 165, 1);
    expect(sim.mirrors[0].usesRemaining).toBe(0);
    expect(sim.blocks).toHaveLength(2); // original 6 + cloned 6

    // 3. Switch to cloned 6, move it flush against the 5-block-high ledge (x=29), and form a 6-Step Squad!
    sim.cycleSelection();
    const sixStairs = sim.getSelectedBlock()!;
    expect(sixStairs.id).not.toBe(sixA!.id);
    stepFrames(sim, 60, 1); // walk flush against cliff x=29
    expect(sim.toggleStepSquad()).toBe(true);
    expect(sixStairs.shapeMode).toBe('STEP_SQUAD');
    expect(sixStairs.dimensions).toEqual({ x: 3, y: 3, z: 1 });

    // 4. Switch back to original 6, walk up the 6-Step Squad (y=1->2->3->4), and jump 2 blocks onto the high ledge (y=6)!
    sim.selectBlock(sixA!.id);
    stepFrames(sim, 110, 1); // walk up all 3 steps to y=4 against cliff x=29
    expect(sixA!.position.y).toBeGreaterThanOrEqual(3.95);

    // Static 2-block jump from top of Step Squad (y=4) clears y=6 high ledge!
    for (let i = 0; i < 65; i++) {
      sim.step({ moveX: 1, jumpPressed: i === 0, jumpHeld: false }, FIXED_DT);
    }
    expect(sixA!.position.y).toBeGreaterThanOrEqual(5.95);
    expect(sixA!.position.x).toBeGreaterThanOrEqual(29);

    // 5. Split 6 -> 4 + 2 on the high ledge
    const split = sim.splitSelected(4, 2);
    expect(split).not.toBeNull();
    const four = sim.getSelectedBlock()!;
    expect(four.value).toBe(4);

    // 6. Jump 4 past 2 to collect Ray pickup (x=35), reshape to 1x4 (height === 4), and ride the vertical 4-track
    for (let i = 0; i < 90; i++) {
      sim.step({ moveX: 1, jumpPressed: i === 2, jumpHeld: false }, FIXED_DT);
      if (four.hasRayAbility) break;
    }
    expect(four.hasRayAbility).toBe(true);

    reshapeTo(1, 4);
    stepFrames(sim, 220, 1);

    // 7. Reached Goal Island & Goal Star!
    expect(four.position.x).toBeGreaterThanOrEqual(51);
    expect(sim.goalReached).toBe(true);
  });
});

describe('Simulation - 2D Z-plane projection (Flatland collision rule)', () => {
  it('blocks a block on z=2 from bypassing a stone wall on z=0 or entering a 3D-only 2x2 wooden hole while in MODE_2D', () => {
    const level02 = loadLevel('level02');
    // Make block 2 recruited in this physics test fixture so we can directly test 2D collision on z=2
    const twoSpawn = level02.blocks.find((b) => b.value === 2)!;
    twoSpawn.recruitable = false;
    const sim = new Simulation(level02);
    expect(sim.activeMode).toBe('MODE_2D');

    // Select the orange 2-block (located at x=13, y=1, z=2 in 3D)
    const two = sim.blocks.find((b) => b.value === 2)!;
    expect(two).toBeDefined();
    expect(two.position.z).toBe(2);
    sim.selectBlock(two.id);

    // Walking LEFT in 2D must be blocked by the stone wall at x=10 (even though wall is at z=0 and block is at z=2!)
    stepFrames(sim, 60, -1);
    expect(two.position.x).toBeGreaterThanOrEqual(10.95);

    // Walking RIGHT in 2D must be blocked by the wooden wall at x=18 (cannot pass through the 3D-only 2x2 hole!)
    stepFrames(sim, 120, 1);
    expect(two.position.x + two.dimensions.x).toBeLessThanOrEqual(18.05);
  });
});

describe('Simulation - Two-way DimensionPortal & 3D R/T cycling', () => {
  it('toggles 2D -> 3D -> 2D through the portal and cycles full 3D formations with R and 4-way Step Squads with T', () => {
    const level02 = loadLevel('level02');
    const sim = new Simulation(level02);
    expect(sim.activeMode).toBe('MODE_2D');

    // Select the second 3-block (at x=5, z=0) and walk into the portal at (8, 1, 0)
    sim.cycleSelection();
    stepFrames(sim, 45, 1);
    expect(sim.activeMode).toBe('MODE_3D');

    // Wait out brief transition freeze, step forward into +Z (clear of portal)
    stepFrames(sim, 35, 0, -1, 0);
    stepFrames(sim, 40, 0, -1, 1); // move +Z onto 3D courtyard
    const block = sim.getSelectedBlock()!;
    expect(block.position.z).toBeGreaterThan(1.0);

    // Cycle R through 3D formations including Z-depth (1x1x3)!
    for (let i = 0; i < 10; i++) {
      if (block.dimensions.z === 3) break;
      sim.cycleRectangle();
    }
    expect(block.dimensions).toEqual({ x: 1, y: 1, z: 3 });

    // Cycle T through 4-way Step Squad orientations in 3D (+X -> +Z -> -X -> -Z)
    expect(sim.toggleStepSquad()).toBe(true);
    expect(block.dimensions).toEqual({ x: 2, y: 2, z: 1 }); // +X
    expect(sim.toggleStepSquad()).toBe(true);
    expect(block.dimensions).toEqual({ x: 1, y: 2, z: 2 }); // +Z

    // Walk back (-Z) into the portal at (8, 1, 0) -> flattens 3D shape to 2D and returns to MODE_2D!
    stepFrames(sim, 60, 0, -1, -1);
    expect(sim.activeMode).toBe('MODE_2D');
    expect(block.dimensions.z).toBe(1);
    expect(block.position.z).toBe(0);
  });
});

describe('Simulation - Level 2 end-to-end 2D-to-3D playthrough', () => {
  it('completes level02: 2D start -> portal to 3D -> walk around wall -> 8 as 2x2x2 through square tunnel -> mirror + Step Squad climb -> 3D 4-track to Goal', () => {
    const level02 = loadLevel('level02');
    const sim = new Simulation(level02);

    const reshapeTo = (w: number, h: number, d: number) => {
      for (let guard = 0; guard < 20; guard++) {
        const cur = sim.getSelectedBlock()!;
        if (cur.dimensions.x === w && cur.dimensions.y === h && cur.dimensions.z === d) return;
        sim.cycleRectangle();
      }
      throw new Error(`Could not reshape to ${w}x${h}x${d}`);
    };

    // 1. Combine 3 + 3 -> 6 in 2D Flatland
    stepFrames(sim, 25, 1);
    const six = sim.combineWithNearest();
    expect(six).not.toBeNull();
    expect(six!.value).toBe(6);

    // 2. Walk 6 into DimensionPortal at (8, 1, 0) -> enters MODE_3D!
    stepFrames(sim, 55, 1);
    expect(sim.activeMode).toBe('MODE_3D');

    // Wait out 0.35s camera-swing freeze, walk +Z around the impassable wall (x=10, z=0) to rescue & recruit 2 at (13, 1, 2)
    stepFrames(sim, 30, 0);
    stepFrames(sim, 20, 0, -1, 1); // move to z ~ 2
    stepFrames(sim, 65, 1, -1, 0); // walk right around wall to meet unrecruited 2-block
    const twoBlock = sim.blocks.find((b) => b.value === 2)!;
    expect(twoBlock.isRecruited).toBe(false);
    expect(sim.getNearbyInteractable()?.kind).toBe('recruitBlock');
    expect(sim.recruitBlock(twoBlock.id)).toBe(true);

    const eight = sim.combineWithNearest();
    expect(eight).not.toBeNull();
    expect(eight!.value).toBe(8);

    // 3. Reshape 8 into a 2x2x2 3D cube and glide straight through the 2x2 square tunnel (x=18..22, y=1..3, z=1..3)!
    reshapeTo(2, 2, 2);
    expect(eight!.dimensions).toEqual({ x: 2, y: 2, z: 2 });
    // Align z cleanly into [1..3] (position.z = 1) and walk right through x=18..22
    while (eight!.position.z > 1.08) {
      sim.step({ moveX: 0, moveZ: -1, jumpPressed: false, jumpHeld: false }, FIXED_DT);
    }
    while (eight!.position.z < 0.98) {
      sim.step({ moveX: 0, moveZ: 1, jumpPressed: false, jumpHeld: false }, FIXED_DT);
    }
    for (let i = 0; i < 120; i++) {
      sim.step({ moveX: 1, moveZ: 0, jumpPressed: false, jumpHeld: false }, FIXED_DT);
      if (eight!.position.x >= 22.1) break;
    }
    expect(eight!.position.x).toBeGreaterThanOrEqual(22);

    // 4. Split 8 -> 6 + 2 after the tunnel, walk 6 into 3D MagicMirror at (25, 1, 1) to clone a second 6
    const split8 = sim.splitSelected(6, 2);
    expect(split8).not.toBeNull();
    const sixMain = sim.getSelectedBlock()!;
    expect(sixMain.value).toBe(6);

    // Walk 6 over the 2-block and through MagicMirror at (25, 1, 1)
    for (let i = 0; i < 90; i++) {
      sim.step({ moveX: 1, moveZ: 0, jumpPressed: i === 0, jumpHeld: false }, FIXED_DT);
      if (sim.mirrors[0].usesRemaining === 0) break;
    }
    expect(sim.mirrors[0].usesRemaining).toBe(0);

    // Select the cloned 6 (last block in list), walk it flush against the 5-high 3D cliff (x=32), form 6-Step Squad!
    const clonedSix = sim.blocks[sim.blocks.length - 1];
    expect(clonedSix.value).toBe(6);
    sim.selectBlock(clonedSix.id);
    stepFrames(sim, 60, 1, -1, 0);
    expect(sim.toggleStepSquad()).toBe(true);
    expect(clonedSix.shapeMode).toBe('STEP_SQUAD');

    // 5. Switch back to sixMain, align Z with clonedSix, walk up the 6-Step Squad (y=1->4), jump 2 blocks onto y=6!
    sim.selectBlock(sixMain.id);
    while (Math.abs(sixMain.position.z - clonedSix.position.z) > 0.12) {
      const dz = clonedSix.position.z > sixMain.position.z ? 1 : -1;
      sim.step({ moveX: 0, moveZ: dz, jumpPressed: false, jumpHeld: false }, FIXED_DT);
    }
    stepFrames(sim, 110, 1, -1, 0);
    expect(sixMain.position.y).toBeGreaterThanOrEqual(3.95);

    for (let i = 0; i < 65; i++) {
      sim.step({ moveX: 1, moveZ: 0, jumpPressed: i === 0, jumpHeld: false }, FIXED_DT);
    }
    expect(sixMain.position.y).toBeGreaterThanOrEqual(5.95);
    expect(sixMain.position.x).toBeGreaterThanOrEqual(32);

    // 6. On the upper 3D terrace (y=6), split 6 -> 4 + 2, collect Ray at (37, 6, 0), reshape to 4x1x1 + rotate Q to 1x1x4!
    const split6 = sim.splitSelected(4, 2);
    expect(split6).not.toBeNull();
    const four = sim.getSelectedBlock()!;
    expect(four.value).toBe(4);

    // Align Z toward 0 and jump past 2 to grab Ray at (37, 6, 0)
    for (let i = 0; i < 95; i++) {
      const dz: -1 | 0 | 1 = four.position.z > 0.15 ? -1 : four.position.z < -0.15 ? 1 : 0;
      sim.step({ moveX: 1, moveZ: dz, jumpPressed: i === 2, jumpHeld: false }, FIXED_DT);
      if (four.hasRayAbility) break;
    }
    expect(four.hasRayAbility).toBe(true);

    // Reshape 4 with R directly to 1x1x4 (proves R cycles full 3D formations and Z-axis matches the 4-track!)
    reshapeTo(1, 1, 4);
    expect(four.dimensions).toEqual({ x: 1, y: 1, z: 4 });

    // Hop past the 2-block into the sweeping 3D 4-track at (42, 7, 0.5) and glide to the Goal Island!
    stepFrames(sim, 240, 1, 0, 0);
    expect(four.position.x).toBeGreaterThanOrEqual(49);
    expect(four.position.z).toBeLessThanOrEqual(0);
    expect(sim.goalReached).toBe(true);
  });
});

