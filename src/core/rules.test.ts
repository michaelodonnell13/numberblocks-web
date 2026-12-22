import { describe, expect, it } from 'vitest';
import {
  FIXED_DT,
  FIXED_JUMP_HEIGHT,
  GRAVITY,
  JUMP_HEIGHT_MARGIN,
  areBlocksAdjacent,
  canActivateMirror,
  canRideNumberTrack,
  computeJumpVelocity,
  computePolylineLength,
  getSplitPairs,
  isRayActive,
  samplePolyline,
} from './rules';

describe('rules - Fixed 2-block jump height solver', () => {
  it('defaults to static 2-block jump height + margin under fixed-step kinematic integration', () => {
    expect(FIXED_JUMP_HEIGHT).toBe(2);

    let y = 0;
    let vy = computeJumpVelocity();
    let maxY = 0;

    for (let step = 0; step < 300; step++) {
      y += vy * FIXED_DT - 0.5 * GRAVITY * FIXED_DT * FIXED_DT;
      vy -= GRAVITY * FIXED_DT;
      if (y > maxY) maxY = y;
      if (vy < 0 && y <= 0) break;
    }

    // Clears 2 blocks comfortably, never reaches 3 blocks
    expect(maxY).toBeGreaterThan(2.15);
    expect(maxY).toBeLessThan(2.35);

    // Explicit parameter still solves accurately if needed
    expect(computeJumpVelocity(2, GRAVITY, JUMP_HEIGHT_MARGIN)).toBeCloseTo(vy === 0 ? 0 : computeJumpVelocity());
  });
});

describe('rules - Split pairs', () => {
  it('generates balanced-first unique pairs summing to value', () => {
    expect(getSplitPairs(1)).toEqual([]);
    expect(getSplitPairs(2)).toEqual([[1, 1]]);
    expect(getSplitPairs(5)).toEqual([
      [3, 2],
      [4, 1],
    ]);
    expect(getSplitPairs(6)).toEqual([
      [3, 3],
      [4, 2],
      [5, 1],
    ]);
  });
});

describe('rules - Ray & NumberTrack matching', () => {
  it('requires height (y) to match trackFactor in MODE_2D and matches rayAxis in MODE_3D', () => {
    // MODE_2D vertical 4-track: 1x4, 2x4, 3x4 qualify; 4x1 and 4x3 do NOT!
    expect(
      canRideNumberTrack(
        { hasRayAbility: true, shapeMode: 'RECTANGLE', dimensions: { x: 1, y: 4, z: 1 } },
        4,
        'MODE_2D',
        'y'
      )
    ).toBe(true);
    expect(
      canRideNumberTrack(
        { hasRayAbility: true, shapeMode: 'RECTANGLE', dimensions: { x: 2, y: 4, z: 1 } },
        4,
        'MODE_2D',
        'y'
      )
    ).toBe(true);
    expect(
      canRideNumberTrack(
        { hasRayAbility: true, shapeMode: 'RECTANGLE', dimensions: { x: 3, y: 4, z: 1 } },
        4,
        'MODE_2D',
        'y'
      )
    ).toBe(true);

    // 4x1 (width 4, height 1) and 4x3 (width 4, height 3) do NOT match vertical height 4!
    expect(
      canRideNumberTrack(
        { hasRayAbility: true, shapeMode: 'RECTANGLE', dimensions: { x: 4, y: 1, z: 1 } },
        4,
        'MODE_2D',
        'y'
      )
    ).toBe(false);
    expect(
      canRideNumberTrack(
        { hasRayAbility: true, shapeMode: 'RECTANGLE', dimensions: { x: 4, y: 3, z: 1 } },
        4,
        'MODE_2D',
        'y'
      )
    ).toBe(false);

    // Without Ray ability, cannot ride
    expect(
      canRideNumberTrack(
        { hasRayAbility: false, shapeMode: 'RECTANGLE', dimensions: { x: 1, y: 4, z: 1 } },
        4,
        'MODE_2D',
        'y'
      )
    ).toBe(false);

    // In MODE_3D on a horizontal 'z' 4-track: Z-width 4 qualifies, height 4 or X-width 4 does NOT
    expect(
      canRideNumberTrack(
        { hasRayAbility: true, shapeMode: 'RECTANGLE', dimensions: { x: 2, y: 1, z: 4 } },
        4,
        'MODE_3D',
        'z'
      )
    ).toBe(true);
    expect(
      canRideNumberTrack(
        { hasRayAbility: true, shapeMode: 'RECTANGLE', dimensions: { x: 1, y: 4, z: 1 } },
        4,
        'MODE_3D',
        'z'
      )
    ).toBe(false);
    expect(
      canRideNumberTrack(
        { hasRayAbility: true, shapeMode: 'RECTANGLE', dimensions: { x: 4, y: 1, z: 1 } },
        4,
        'MODE_3D',
        'z'
      )
    ).toBe(false);

    // Outside RECTANGLE mode, Ray is temporarily disabled
    expect(isRayActive({ hasRayAbility: true, shapeMode: 'STEP_SQUAD' })).toBe(false);
    expect(
      canRideNumberTrack(
        { hasRayAbility: true, shapeMode: 'STEP_SQUAD', dimensions: { x: 4, y: 4, z: 1 } },
        4,
        'MODE_2D',
        'y'
      )
    ).toBe(false);
  });
});

describe('rules - Adjacency, MagicMirror & Track polyline', () => {
  it('detects adjacent blocks for combining', () => {
    const a = { position: { x: 0, y: 0, z: 0 }, occupiedCells: [{ x: 0, y: 0, z: 0 }] };
    const bNear = { position: { x: 1.2, y: 0, z: 0 }, occupiedCells: [{ x: 0, y: 0, z: 0 }] };
    const bFar = { position: { x: 3.0, y: 0, z: 0 }, occupiedCells: [{ x: 0, y: 0, z: 0 }] };

    expect(areBlocksAdjacent(a, bNear)).toBe(true);
    expect(areBlocksAdjacent(a, bFar)).toBe(false);
  });

  it('respects MagicMirror remaining uses and cooldown', () => {
    expect(canActivateMirror({ usesRemaining: 1, cooldown: 0 })).toBe(true);
    expect(canActivateMirror({ usesRemaining: 0, cooldown: 0 })).toBe(false);
    expect(canActivateMirror({ usesRemaining: 1, cooldown: 0.5 })).toBe(false);
  });

  it('samples polyline waypoints accurately', () => {
    const pts = [
      { x: 0, y: 0, z: 0 },
      { x: 4, y: 0, z: 0 },
      { x: 4, y: 3, z: 0 },
    ];
    expect(computePolylineLength(pts)).toBeCloseTo(7);
    expect(samplePolyline(pts, 0)).toEqual({ x: 0, y: 0, z: 0 });
    expect(samplePolyline(pts, 2)).toEqual({ x: 2, y: 0, z: 0 });
    expect(samplePolyline(pts, 5.5)).toEqual({ x: 4, y: 1.5, z: 0 });
    expect(samplePolyline(pts, 10)).toEqual({ x: 4, y: 3, z: 0 });
  });
});
