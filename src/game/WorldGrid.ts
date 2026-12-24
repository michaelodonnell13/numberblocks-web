import type {
  LevelBounds,
  LevelMode,
  NumberblockState,
  TileRect,
  Vec3f,
  Vec3i,
} from '../core/blockTypes';
import { computeDimensions } from '../core/shapeMath';

export const COLLISION_SKIN_X = 0.04;
export const COLLISION_SKIN_Z = 0.04;
export const COLLISION_SKIN_Y_VERT = 0.001;
export const COLLISION_SKIN_Y_HORIZ = 0.03;
export const COLLISION_SKIN = COLLISION_SKIN_X;

function tileKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

function tileKey2D(x: number, y: number): string {
  return `${x},${y}`;
}

export interface NormalizedBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

/**
 * 3D voxel spatial grid for solid level geometry and deterministic multi-cell AABB queries.
 * Backwards-compatible with 2D levels (z defaults to 0, depth defaults to 1).
 */
export class WorldGrid {
  private readonly solidTiles = new Set<string>();
  /** Orthographic 2D projection: (x, y) is solid if ANY z-slice has a solid tile at (x, y, z). */
  private readonly solidTiles2D = new Set<string>();
  /** Dynamic solid voxels from closed gates (recomputed only when a gate opens or closes). */
  private readonly dynamicSolids = new Set<string>();
  private readonly dynamicSolids2D = new Set<string>();
  public readonly bounds: NormalizedBounds;
  public readonly rects: TileRect[];

  constructor(solids: TileRect[], bounds: LevelBounds) {
    this.bounds = {
      minX: bounds.minX,
      maxX: bounds.maxX,
      minY: bounds.minY,
      maxY: bounds.maxY,
      minZ: bounds.minZ ?? 0,
      maxZ: bounds.maxZ ?? 1,
    };
    this.rects = solids;

    for (const rect of solids) {
      const baseZ = rect.z ?? 0;
      const depth = rect.depth ?? 1;
      for (let dz = 0; dz < depth; dz++) {
        for (let dy = 0; dy < rect.height; dy++) {
          for (let dx = 0; dx < rect.width; dx++) {
            const tx = rect.x + dx;
            const ty = rect.y + dy;
            const tz = baseZ + dz;
            this.solidTiles.add(tileKey(tx, ty, tz));
            this.solidTiles2D.add(tileKey2D(tx, ty));
          }
        }
      }
    }
  }

  public isStaticSolidTile(tx: number, ty: number, tz: number = 0): boolean {
    return this.solidTiles.has(tileKey(tx, ty, tz));
  }

  public isSolidTile(tx: number, ty: number, tz: number = 0): boolean {
    const k = tileKey(tx, ty, tz);
    return this.solidTiles.has(k) || this.dynamicSolids.has(k);
  }

  public isSolidTile2D(tx: number, ty: number): boolean {
    const k = tileKey2D(tx, ty);
    return this.solidTiles2D.has(k) || this.dynamicSolids2D.has(k);
  }

  /**
   * Replaces dynamic solid voxels (used for closed gates that slide open dynamically).
   */
  public setDynamicSolids(rects: TileRect[]): void {
    this.dynamicSolids.clear();
    this.dynamicSolids2D.clear();
    for (const rect of rects) {
      const baseZ = rect.z ?? 0;
      const depth = rect.depth ?? 1;
      for (let dz = 0; dz < depth; dz++) {
        for (let dy = 0; dy < rect.height; dy++) {
          for (let dx = 0; dx < rect.width; dx++) {
            const tx = rect.x + dx;
            const ty = rect.y + dy;
            const tz = baseZ + dz;
            this.dynamicSolids.add(tileKey(tx, ty, tz));
            this.dynamicSolids2D.add(tileKey2D(tx, ty));
          }
        }
      }
    }
  }

  /**
   * Returns true if placing `cells` at `(posX, posY, posZ)` overlaps any solid world tile.
   * - In MODE_2D: flattens all Z-planes together so any solid tile at (tx, ty, *) blocks movement.
   * - In MODE_3D: checks exact 3D (tx, ty, tz) voxels.
   */
  public overlapsSolids(
    posX: number,
    posY: number,
    cells: Vec3i[],
    skinX: number = COLLISION_SKIN_X,
    skinY: number = COLLISION_SKIN_Y_VERT,
    posZ: number = 0,
    skinZ: number = COLLISION_SKIN_Z,
    mode: LevelMode = 'MODE_3D'
  ): boolean {
    for (const c of cells) {
      const minX = posX + c.x + skinX;
      const maxX = posX + c.x + 1 - skinX;
      const minY = posY + c.y + skinY;
      const maxY = posY + c.y + 1 - skinY;

      const startTX = Math.floor(minX);
      const endTX = Math.floor(maxX);
      const startTY = Math.floor(minY);
      const endTY = Math.floor(maxY);

      if (mode === 'MODE_2D') {
        for (let ty = startTY; ty <= endTY; ty++) {
          for (let tx = startTX; tx <= endTX; tx++) {
            const k2 = tileKey2D(tx, ty);
            if (this.solidTiles2D.has(k2) || this.dynamicSolids2D.has(k2)) {
              return true;
            }
          }
        }
        continue;
      }

      const minZ = posZ + c.z + skinZ;
      const maxZ = posZ + c.z + 1 - skinZ;
      const startTZ = Math.floor(minZ);
      const endTZ = Math.floor(maxZ);

      for (let tz = startTZ; tz <= endTZ; tz++) {
        for (let ty = startTY; ty <= endTY; ty++) {
          for (let tx = startTX; tx <= endTX; tx++) {
            const k3 = tileKey(tx, ty, tz);
            if (this.solidTiles.has(k3) || this.dynamicSolids.has(k3)) {
              return true;
            }
          }
        }
      }
    }
    return false;
  }

  /**
   * Returns true if two multi-cell shapes overlap.
   * - In MODE_2D: projects both shapes onto the same Z-plane (ignores Z separation).
   * - In MODE_3D: checks full 3D (X, Y, Z) overlap.
   */
  public static cellsOverlap(
    posAX: number,
    posAY: number,
    cellsA: Vec3i[],
    posBX: number,
    posBY: number,
    cellsB: Vec3i[],
    skinX: number = COLLISION_SKIN_X,
    skinY: number = COLLISION_SKIN_Y_VERT,
    posAZ: number = 0,
    posBZ: number = 0,
    skinZ: number = COLLISION_SKIN_Z,
    mode: LevelMode = 'MODE_3D'
  ): boolean {
    for (const ca of cellsA) {
      const aMinX = posAX + ca.x + skinX;
      const aMaxX = posAX + ca.x + 1 - skinX;
      const aMinY = posAY + ca.y + skinY;
      const aMaxY = posAY + ca.y + 1 - skinY;
      const aMinZ = posAZ + ca.z + skinZ;
      const aMaxZ = posAZ + ca.z + 1 - skinZ;

      for (const cb of cellsB) {
        const bMinX = posBX + cb.x + skinX;
        const bMaxX = posBX + cb.x + 1 - skinX;
        const bMinY = posBY + cb.y + skinY;
        const bMaxY = posBY + cb.y + 1 - skinY;

        if (!(aMinX < bMaxX && aMaxX > bMinX && aMinY < bMaxY && aMaxY > bMinY)) {
          continue;
        }

        if (mode === 'MODE_2D') {
          return true;
        }

        const bMinZ = posBZ + cb.z + skinZ;
        const bMaxZ = posBZ + cb.z + 1 - skinZ;
        if (aMinZ < bMaxZ && aMaxZ > bMinZ) {
          return true;
        }
      }
    }
    return false;
  }

  /**
   * Checks whether `cells` placed at `(posX, posY, posZ)` collides with solid tiles,
   * level bounds, or any block in `otherBlocks`.
   */
  public hasCollision(
    posX: number,
    posY: number,
    cells: Vec3i[],
    otherBlocks: Pick<NumberblockState, 'position' | 'occupiedCells'>[],
    skinX: number = COLLISION_SKIN_X,
    skinY: number = COLLISION_SKIN_Y_VERT,
    posZ: number = 0,
    skinZ: number = COLLISION_SKIN_Z,
    mode: LevelMode = 'MODE_3D'
  ): boolean {
    const dims = computeDimensions(cells);
    if (posX < this.bounds.minX - 0.001 || posX + dims.x > this.bounds.maxX + 0.001) {
      return true;
    }
    if (
      mode === 'MODE_3D' &&
      (posZ < this.bounds.minZ - 0.001 || posZ + dims.z > this.bounds.maxZ + 0.001)
    ) {
      return true;
    }
    if (this.overlapsSolids(posX, posY, cells, skinX, skinY, posZ, skinZ, mode)) {
      return true;
    }
    for (const other of otherBlocks) {
      if (
        WorldGrid.cellsOverlap(
          posX,
          posY,
          cells,
          other.position.x,
          other.position.y,
          other.occupiedCells,
          skinX,
          skinY,
          posZ,
          other.position.z,
          skinZ,
          mode
        )
      ) {
        return true;
      }
    }
    return false;
  }

  /**
   * Finds the highest solid surface Y directly underneath a block's footprint (for 3D drop shadows).
   */
  public findSurfaceBelow(
    block: Pick<NumberblockState, 'position' | 'occupiedCells'>,
    otherBlocks: Pick<NumberblockState, 'position' | 'occupiedCells'>[]
  ): number | null {
    const bottomCells = block.occupiedCells.filter((c) => c.y === 0);
    const maxStartY = Math.floor(block.position.y + 0.05);
    let bestY: number | null = null;

    // Check solid tiles directly beneath bottom cells
    for (const c of bottomCells) {
      const minX = block.position.x + c.x + 0.1;
      const maxX = block.position.x + c.x + 0.9;
      const minZ = block.position.z + c.z + 0.1;
      const maxZ = block.position.z + c.z + 0.9;

      for (let ty = maxStartY - 1; ty >= this.bounds.minY; ty--) {
        let hit = false;
        for (let tz = Math.floor(minZ); tz <= Math.floor(maxZ); tz++) {
          for (let tx = Math.floor(minX); tx <= Math.floor(maxX); tx++) {
            if (this.solidTiles.has(tileKey(tx, ty, tz))) {
              hit = true;
              break;
            }
          }
          if (hit) break;
        }
        if (hit) {
          const surfaceY = ty + 1;
          if (bestY === null || surfaceY > bestY) bestY = surfaceY;
          break;
        }
      }
    }

    // Check inactive blocks directly beneath
    for (const other of otherBlocks) {
      for (const cb of other.occupiedCells) {
        const topY = other.position.y + cb.y + 1;
        if (topY > block.position.y + 0.08) continue;
        const oxMin = other.position.x + cb.x;
        const oxMax = oxMin + 1;
        const ozMin = other.position.z + cb.z;
        const ozMax = ozMin + 1;
        for (const ca of bottomCells) {
          const axMin = block.position.x + ca.x + 0.1;
          const axMax = block.position.x + ca.x + 0.9;
          const azMin = block.position.z + ca.z + 0.1;
          const azMax = block.position.z + ca.z + 0.9;
          if (axMin < oxMax && axMax > oxMin && azMin < ozMax && azMax > ozMin) {
            if (bestY === null || topY > bestY) bestY = topY;
          }
        }
      }
    }

    return bestY;
  }

  /**
   * Attempts to find a valid world position for reshaping or rotating `block` into `newCells`.
   */
  public findReshapePosition(
    block: Pick<NumberblockState, 'position' | 'dimensions'>,
    newCells: Vec3i[],
    otherBlocks: Pick<NumberblockState, 'position' | 'occupiedCells'>[],
    mode: LevelMode = 'MODE_2D'
  ): Vec3f | null {
    const newDims = computeDimensions(newCells);
    const widthDelta = newDims.x - block.dimensions.x;
    const depthDelta = newDims.z - block.dimensions.z;

    const xOffsets: number[] = [0];
    if (widthDelta > 0) {
      for (let step = 0.25; step <= widthDelta + 0.25; step += 0.25) {
        xOffsets.push(-step);
        if (step <= 0.5) xOffsets.push(step);
      }
    } else if (widthDelta < 0) {
      const slack = -widthDelta;
      for (let step = 0.25; step <= slack; step += 0.25) {
        xOffsets.push(step);
      }
    }

    const zOffsets: number[] = [0];
    if (mode === 'MODE_3D') {
      if (depthDelta > 0) {
        for (let step = 0.25; step <= depthDelta + 0.25; step += 0.25) {
          zOffsets.push(-step, step);
        }
      } else if (depthDelta < 0) {
        const slack = -depthDelta;
        for (let step = 0.25; step <= slack; step += 0.25) {
          zOffsets.push(step);
        }
      } else {
        zOffsets.push(-0.25, 0.25, -0.5, 0.5);
      }
    }

    // Prefer minimal Manhattan shift
    const pairs: [number, number][] = [];
    for (const dx of xOffsets) {
      for (const dz of zOffsets) {
        pairs.push([dx, dz]);
      }
    }
    pairs.sort((a, b) => Math.abs(a[0]) + Math.abs(a[1]) - (Math.abs(b[0]) + Math.abs(b[1])));

    for (const [dx, dz] of pairs) {
      const cx = block.position.x + dx;
      const cy = block.position.y;
      const cz = block.position.z + dz;
      if (
        !this.hasCollision(
          cx,
          cy,
          newCells,
          otherBlocks,
          COLLISION_SKIN_X,
          COLLISION_SKIN_Y_HORIZ,
          cz,
          COLLISION_SKIN_Z,
          mode
        )
      ) {
        return { x: cx, y: cy, z: cz };
      }
    }
    return null;
  }

  /**
   * Finds valid non-overlapping spawn positions for two blocks resulting from a split.
   */
  public findSplitPositions(
    parent: Pick<NumberblockState, 'position'>,
    cellsA: Vec3i[],
    cellsB: Vec3i[],
    otherBlocks: Pick<NumberblockState, 'position' | 'occupiedCells'>[],
    mode: LevelMode = 'MODE_2D'
  ): { posA: Vec3f; posB: Vec3f } | null {
    const dimsA = computeDimensions(cellsA);
    const dimsB = computeDimensions(cellsB);

    const baseShifts = [0, -0.5, -1, 0.5, 1, -dimsB.x];
    for (const shiftA of baseShifts) {
      const posA: Vec3f = {
        x: parent.position.x + shiftA,
        y: parent.position.y,
        z: parent.position.z,
      };
      if (
        this.hasCollision(
          posA.x,
          posA.y,
          cellsA,
          otherBlocks,
          COLLISION_SKIN_X,
          COLLISION_SKIN_Y_HORIZ,
          posA.z,
          COLLISION_SKIN_Z,
          mode
        )
      ) {
        continue;
      }

      const bCandidates: Vec3f[] = [
        { x: posA.x + dimsA.x + 0.12, y: posA.y, z: posA.z },
        { x: posA.x + dimsA.x + 0.05, y: posA.y, z: posA.z },
        { x: posA.x - dimsB.x - 0.12, y: posA.y, z: posA.z },
        { x: posA.x - dimsB.x - 0.05, y: posA.y, z: posA.z },
      ];

      if (mode === 'MODE_3D') {
        bCandidates.push(
          { x: posA.x, y: posA.y, z: posA.z + dimsA.z + 0.12 },
          { x: posA.x, y: posA.y, z: posA.z - dimsB.z - 0.12 }
        );
      }

      bCandidates.push({ x: posA.x, y: posA.y + dimsA.y + 0.05, z: posA.z });

      for (const posB of bCandidates) {
        if (
          this.hasCollision(
            posB.x,
            posB.y,
            cellsB,
            otherBlocks,
            COLLISION_SKIN_X,
            COLLISION_SKIN_Y_HORIZ,
            posB.z,
            COLLISION_SKIN_Z,
            mode
          )
        ) {
          continue;
        }
        if (
          WorldGrid.cellsOverlap(
            posA.x,
            posA.y,
            cellsA,
            posB.x,
            posB.y,
            cellsB,
            COLLISION_SKIN_X,
            COLLISION_SKIN_Y_HORIZ,
            posA.z,
            posB.z,
            COLLISION_SKIN_Z,
            mode
          )
        ) {
          continue;
        }
        return { posA, posB };
      }
    }

    return null;
  }

  /**
   * Finds a clear spawn position near a MagicMirror's exit offset or track exit.
   */
  public findMirrorExitPosition(
    targetPos: Vec3f,
    cells: Vec3i[],
    otherBlocks: Pick<NumberblockState, 'position' | 'occupiedCells'>[],
    mode: LevelMode = 'MODE_3D'
  ): Vec3f | null {
    const offsets: [number, number, number][] = [
      [0, 0, 0],
      [0.5, 0, 0],
      [1, 0, 0],
      [-0.5, 0, 0],
      [0, 0, 1],
      [0, 0, -1],
      [0, 1, 0],
      [1.5, 0, 0],
      [-1, 0, 0],
    ];
    for (const [dx, dy, dz] of offsets) {
      const cx = targetPos.x + dx;
      const cy = targetPos.y + dy;
      const cz = targetPos.z + dz;
      if (
        !this.hasCollision(
          cx,
          cy,
          cells,
          otherBlocks,
          COLLISION_SKIN_X,
          COLLISION_SKIN_Y_VERT,
          cz,
          COLLISION_SKIN_Z,
          mode
        )
      ) {
        return { x: cx, y: cy, z: cz };
      }
    }
    return null;
  }
}
