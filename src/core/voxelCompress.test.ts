import { describe, expect, it } from 'vitest';
import { loadLevel } from '../engine/LevelLoader';
import {
  compressVoxelsToTileRects,
  expandTileRectsToVoxels,
  validateLevel,
  voxelKey,
} from './voxelCompress';

describe('voxelCompress', () => {
  it('round-trips 2D and 3D level solids without losing or adding a single voxel', () => {
    for (const id of ['level01', 'level02', 'demo01', 'demo02']) {
      const level = loadLevel(id);
      const originalVoxels = expandTileRectsToVoxels(level.solids);
      const compressed = compressVoxelsToTileRects(originalVoxels);
      const reExpanded = expandTileRectsToVoxels(compressed);

      expect(reExpanded.size).toBe(originalVoxels.size);
      for (const [k, style] of originalVoxels.entries()) {
        expect(reExpanded.get(k)).toBe(style);
      }
    }
  });

  it('merges contiguous 3D slabs of identical style into a single TileRect', () => {
    const voxels = new Map<string, 'grass' | 'wood'>();
    for (let z = 1; z <= 2; z++) {
      for (let y = 0; y <= 1; y++) {
        for (let x = 3; x <= 5; x++) {
          voxels.set(voxelKey(x, y, z), 'grass');
        }
      }
    }
    const rects = compressVoxelsToTileRects(voxels);
    expect(rects).toEqual([{ x: 3, y: 0, z: 1, width: 3, height: 2, depth: 2, style: 'grass' }]);
  });

  it('validates built-in levels cleanly and flags missing scripts or duplicate line IDs', () => {
    expect(validateLevel(loadLevel('level01'))).toEqual([]);
    expect(validateLevel(loadLevel('level02'))).toEqual([]);
    expect(validateLevel(loadLevel('demo01'))).toEqual([]);
    expect(validateLevel(loadLevel('demo02'))).toEqual([]);

    const broken = loadLevel('level01');
    broken.blocks = [{ value: 3, x: 2, y: 1, recruitable: true }];
    broken.npcs = [
      {
        id: 'bad-npc',
        visual: 'signpost',
        name: 'Broken Sign',
        position: { x: 4, y: 1, z: 0 },
        dialogueId: 'does_not_exist',
      },
    ];
    const warnings = validateLevel(broken);
    expect(warnings.some((w) => w.includes('start recruited'))).toBe(true);
    expect(warnings.some((w) => w.includes('does_not_exist'))).toBe(true);
  });
});
