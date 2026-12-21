import { describe, expect, it } from 'vitest';
import {
  areCellsConnected,
  buildCuboidCells,
  computeDimensions,
  getDefaultRectangleIndex,
  getIrregularArrangements,
  getRectangleArrangements,
  getRectangleDimensions,
  getStepSquadCells,
  getTriangularOrder,
  isTriangularNumber,
  rotateCellsY,
} from './shapeMath';

describe('shapeMath - Rectangle arrangements', () => {
  it('generates all 2D factor pairs for composite numbers like 6 and 12', () => {
    const dims6 = getRectangleDimensions(6, 'MODE_2D');
    expect(dims6).toEqual([
      { x: 6, y: 1, z: 1 },
      { x: 3, y: 2, z: 1 },
      { x: 2, y: 3, z: 1 },
      { x: 1, y: 6, z: 1 },
    ]);

    const dims12 = getRectangleDimensions(12, 'MODE_2D');
    expect(dims12).toEqual([
      { x: 12, y: 1, z: 1 },
      { x: 6, y: 2, z: 1 },
      { x: 4, y: 3, z: 1 },
      { x: 3, y: 4, z: 1 },
      { x: 2, y: 6, z: 1 },
      { x: 1, y: 12, z: 1 },
    ]);
  });

  it('generates valid 2D factor pairs for primes and 1', () => {
    expect(getRectangleDimensions(1, 'MODE_2D')).toEqual([{ x: 1, y: 1, z: 1 }]);
    expect(getRectangleDimensions(5, 'MODE_2D')).toEqual([
      { x: 5, y: 1, z: 1 },
      { x: 1, y: 5, z: 1 },
    ]);
  });

  it('generates all valid 3D cuboids in MODE_3D (including 2x2x2 for 8 and 2x2x3/3x2x2 for 12)', () => {
    const dims8 = getRectangleDimensions(8, 'MODE_3D');
    expect(dims8).toContainEqual({ x: 2, y: 2, z: 2 });

    const dims12 = getRectangleDimensions(12, 'MODE_3D');
    expect(dims12).toContainEqual({ x: 3, y: 2, z: 2 });
    expect(dims12).toContainEqual({ x: 2, y: 3, z: 2 });
    expect(dims12).toContainEqual({ x: 2, y: 2, z: 3 });

    // Rotating 3x2x2 by 90 degrees around Y yields 2x2x3
    const cuboid322 = buildCuboidCells(3, 2, 2);
    const rotCCW = rotateCellsY(cuboid322, 1);
    expect(computeDimensions(rotCCW)).toEqual({ x: 2, y: 2, z: 3 });
    expect(rotCCW).toHaveLength(12);
    expect(areCellsConnected(rotCCW)).toBe(true);

    // Rotating back CW restores original cells
    const rotBack = rotateCellsY(rotCCW, -1);
    expect(rotBack).toEqual(cuboid322);

    // Rotating a 6-Step Squad 4 times returns to exact start
    const stairs = getStepSquadCells(6, 1)!;
    let cur = stairs;
    for (let i = 0; i < 4; i++) {
      cur = rotateCellsY(cur, 1);
    }
    expect(cur).toEqual(stairs);
  });

  it('preserves cell count, connectivity, and bounding box for every arrangement', () => {
    for (const val of [1, 2, 3, 4, 6, 8, 10, 12]) {
      const arrangements = getRectangleArrangements(val, 'MODE_2D');
      expect(arrangements.length).toBeGreaterThan(0);
      for (const cells of arrangements) {
        expect(cells).toHaveLength(val);
        expect(areCellsConnected(cells)).toBe(true);
        const dim = computeDimensions(cells);
        expect(dim.x * dim.y * dim.z).toBe(val);
      }
      const defIdx = getDefaultRectangleIndex(val, 'MODE_2D');
      expect(defIdx).toBeGreaterThanOrEqual(0);
      expect(defIdx).toBeLessThan(arrangements.length);
    }
  });
});

describe('shapeMath - Step Squad (Triangular numbers)', () => {
  it('identifies triangular numbers >= 3 correctly', () => {
    expect(isTriangularNumber(3)).toBe(true);
    expect(isTriangularNumber(6)).toBe(true);
    expect(isTriangularNumber(10)).toBe(true);
    expect(isTriangularNumber(15)).toBe(true);
    expect(isTriangularNumber(21)).toBe(true);

    expect(isTriangularNumber(1)).toBe(false);
    expect(isTriangularNumber(2)).toBe(false);
    expect(isTriangularNumber(4)).toBe(false);
    expect(isTriangularNumber(5)).toBe(false);
    expect(isTriangularNumber(7)).toBe(false);
    expect(isTriangularNumber(8)).toBe(false);
    expect(isTriangularNumber(9)).toBe(false);
    expect(isTriangularNumber(12)).toBe(false);
  });

  it('returns ascending column heights 1..n for Step Squads in both facings', () => {
    for (const val of [3, 6, 10, 15]) {
      const n = getTriangularOrder(val)!;
      const rightCells = getStepSquadCells(val, 1)!;
      expect(rightCells).toHaveLength(val);
      expect(areCellsConnected(rightCells)).toBe(true);
      expect(computeDimensions(rightCells)).toEqual({ x: n, y: n, z: 1 });

      for (let col = 0; col < n; col++) {
        const colCount = rightCells.filter((c) => c.x === col).length;
        expect(colCount).toBe(col + 1);
      }

      const leftCells = getStepSquadCells(val, -1)!;
      expect(leftCells).toHaveLength(val);
      expect(areCellsConnected(leftCells)).toBe(true);
      for (let col = 0; col < n; col++) {
        const colCount = leftCells.filter((c) => c.x === col).length;
        expect(colCount).toBe(n - col);
      }
    }
    expect(getStepSquadCells(4, 1)).toBeNull();
  });
});

describe('shapeMath - Irregular arrangements', () => {
  it('produces connected shapes with exact cell counts for values >= 3', () => {
    expect(getIrregularArrangements(1, 'MODE_2D')).toEqual([]);
    expect(getIrregularArrangements(2, 'MODE_2D')).toEqual([]);

    for (const val of [3, 4, 5, 6, 8]) {
      const shapes = getIrregularArrangements(val, 'MODE_2D');
      expect(shapes.length).toBeGreaterThan(0);
      for (const cells of shapes) {
        expect(cells).toHaveLength(val);
        expect(areCellsConnected(cells)).toBe(true);
      }
    }
  });
});
