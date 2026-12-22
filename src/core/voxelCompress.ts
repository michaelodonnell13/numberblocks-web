import type { LevelDefinition, TileRect, TileStyle } from './blockTypes';

export type VoxelMap = Map<string, TileStyle>;

export function voxelKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

export function parseVoxelKey(key: string): { x: number; y: number; z: number } {
  const [xs, ys, zs] = key.split(',');
  return { x: Number(xs), y: Number(ys), z: Number(zs) };
}

/**
 * Expands declarative `TileRect[]` boxes into a per-voxel Map for O(1) editor painting/erasing.
 */
export function expandTileRectsToVoxels(solids: TileRect[]): VoxelMap {
  const voxels: VoxelMap = new Map();
  for (const rect of solids) {
    const style: TileStyle = rect.style ?? 'stone';
    const z0 = rect.z ?? 0;
    const depth = rect.depth ?? 1;
    for (let dz = 0; dz < depth; dz++) {
      for (let dy = 0; dy < rect.height; dy++) {
        for (let dx = 0; dx < rect.width; dx++) {
          voxels.set(voxelKey(rect.x + dx, rect.y + dy, z0 + dz), style);
        }
      }
    }
  }
  return voxels;
}

/**
 * Greedily merges adjacent identical-style voxels into compact 3D `TileRect[]` boxes.
 * Omits `z` and `depth` when `z === 0 && depth === 1` so 2D JSON stays clean and readable.
 */
export function compressVoxelsToTileRects(voxels: VoxelMap): TileRect[] {
  if (voxels.size === 0) return [];

  const coords = Array.from(voxels.keys())
    .map(parseVoxelKey)
    .sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);

  const visited = new Set<string>();
  const result: TileRect[] = [];

  for (const start of coords) {
    const startKey = voxelKey(start.x, start.y, start.z);
    if (visited.has(startKey)) continue;
    const style = voxels.get(startKey)!;

    // 1. Expand width along +X
    let width = 1;
    while (
      !visited.has(voxelKey(start.x + width, start.y, start.z)) &&
      voxels.get(voxelKey(start.x + width, start.y, start.z)) === style
    ) {
      width++;
    }

    // 2. Expand height along +Y while entire X-row matches
    let height = 1;
    while (true) {
      let rowMatches = true;
      for (let dx = 0; dx < width; dx++) {
        const k = voxelKey(start.x + dx, start.y + height, start.z);
        if (visited.has(k) || voxels.get(k) !== style) {
          rowMatches = false;
          break;
        }
      }
      if (!rowMatches) break;
      height++;
    }

    // 3. Expand depth along +Z while entire (X x Y) slab matches
    let depth = 1;
    while (true) {
      let slabMatches = true;
      for (let dy = 0; dy < height && slabMatches; dy++) {
        for (let dx = 0; dx < width; dx++) {
          const k = voxelKey(start.x + dx, start.y + dy, start.z + depth);
          if (visited.has(k) || voxels.get(k) !== style) {
            slabMatches = false;
            break;
          }
        }
      }
      if (!slabMatches) break;
      depth++;
    }

    // Mark merged volume visited
    for (let dz = 0; dz < depth; dz++) {
      for (let dy = 0; dy < height; dy++) {
        for (let dx = 0; dx < width; dx++) {
          visited.add(voxelKey(start.x + dx, start.y + dy, start.z + dz));
        }
      }
    }

    const rect: TileRect =
      start.z === 0 && depth === 1
        ? { x: start.x, y: start.y, width, height, style }
        : { x: start.x, y: start.y, z: start.z, width, height, depth, style };
    result.push(rect);
  }

  return result;
}

/**
 * Validates a LevelDefinition and returns human-readable warnings for the editor.
 */
export function validateLevel(level: LevelDefinition): string[] {
  const warnings: string[] = [];

  if (level.blocks.length === 0) {
    warnings.push('Place at least one starting Numberblock.');
  } else if (!level.blocks.some((b) => !b.recruitable)) {
    warnings.push('At least one Numberblock must start recruited (playable).');
  }

  const scriptIds = new Set((level.dialogues ?? []).map((d) => d.id));
  const seenLineIds = new Set<string>();
  for (const script of level.dialogues ?? []) {
    if (script.lines.length === 0) {
      warnings.push(`Dialogue script "${script.id}" has no lines.`);
    }
    for (const line of script.lines) {
      if (!line.id.trim()) {
        warnings.push(`A line in "${script.id}" is missing a stable audio ID.`);
      } else if (seenLineIds.has(line.id)) {
        warnings.push(`Duplicate dialogue line ID "${line.id}" (breaks audio file mapping).`);
      } else {
        seenLineIds.add(line.id);
      }
    }
  }

  for (const npc of level.npcs ?? []) {
    if (!scriptIds.has(npc.dialogueId)) {
      warnings.push(`NPC "${npc.name}" references missing dialogue "${npc.dialogueId}".`);
    }
  }

  for (const block of level.blocks) {
    if (block.recruitDialogueId && !scriptIds.has(block.recruitDialogueId)) {
      warnings.push(
        `Recruitable block ${block.value} references missing dialogue "${block.recruitDialogueId}".`
      );
    }
  }

  for (const trig of level.triggers ?? []) {
    if (!scriptIds.has(trig.dialogueId)) {
      warnings.push(`Trigger "${trig.id}" references missing dialogue "${trig.dialogueId}".`);
    }
  }

  for (const track of level.numberTracks) {
    if (track.waypoints.length < 2) {
      warnings.push(`NumberTrack "${track.id}" needs at least 2 waypoints.`);
    }
    if (track.trackFactor < 1) {
      warnings.push(`NumberTrack "${track.id}" must have trackFactor >= 1.`);
    }
  }

  return warnings;
}
