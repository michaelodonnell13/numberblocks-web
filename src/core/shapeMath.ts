import type { BlockPalette, Facing, LevelMode, Vec3i } from './blockTypes';

/**
 * Normalizes local cube offsets so minimum x, y, z are all 0 and
 * cells are ordered deterministically.
 */
export function normalizeCells(cells: Vec3i[]): Vec3i[] {
  if (cells.length === 0) return [];
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  for (const c of cells) {
    if (c.x < minX) minX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.z < minZ) minZ = c.z;
  }
  return cells
    .map((c) => ({ x: c.x - minX, y: c.y - minY, z: c.z - minZ }))
    .sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
}

/**
 * Computes the axis-aligned integer bounding box (width, height, depth)
 * of a non-empty list of occupied unit cells.
 */
export function computeDimensions(cells: Vec3i[]): Vec3i {
  if (cells.length === 0) {
    return { x: 0, y: 0, z: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (const c of cells) {
    if (c.x < minX) minX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.z < minZ) minZ = c.z;
    if (c.x > maxX) maxX = c.x;
    if (c.y > maxY) maxY = c.y;
    if (c.z > maxZ) maxZ = c.z;
  }
  return {
    x: maxX - minX + 1,
    y: maxY - minY + 1,
    z: maxZ - minZ + 1,
  };
}

/**
 * Generates all local cell coordinates for a solid cuboid of (width, height, depth).
 */
export function buildCuboidCells(width: number, height: number, depth: number): Vec3i[] {
  const cells: Vec3i[] = [];
  for (let z = 0; z < depth; z++) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        cells.push({ x, y, z });
      }
    }
  }
  return cells;
}

/**
 * Rotates a shape's occupied cells by 90 degrees around the vertical Y axis.
 * - direction = 1 (Q / CCW): (+X -> -Z -> -X -> +Z)
 * - direction = -1 (E / CW): (+X -> +Z -> -X -> -Z)
 */
export function rotateCellsY(cells: Vec3i[], direction: 1 | -1): Vec3i[] {
  const rotated = cells.map((c) =>
    direction === 1
      ? { x: c.z, y: c.y, z: -c.x }
      : { x: -c.z, y: c.y, z: c.x }
  );
  return normalizeCells(rotated);
}

/**
 * Returns all valid rectangular/cuboid factor dimensions for a positive integer `value`.
 * - In MODE_2D: all (w, h, 1) with w * h === value, ordered from widest to tallest.
 * - In MODE_3D: all valid 3D cuboids (w, h, d) with w * h * d === value,
 *   2D flat slices first (d = 1), followed by true 3D cuboids (d >= 2).
 */
export function getRectangleDimensions(value: number, mode: LevelMode): Vec3i[] {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`Numberblock value must be a positive integer, got ${value}`);
  }

  const dims: Vec3i[] = [];

  if (mode === 'MODE_2D') {
    for (let h = 1; h <= value; h++) {
      if (value % h === 0) {
        const w = value / h;
        dims.push({ x: w, y: h, z: 1 });
      }
    }
    return dims;
  }

  // MODE_3D: all valid (w, h, d) where w * h * d === value
  for (let d = 1; d <= value; d++) {
    if (value % d !== 0) continue;
    const rem = value / d;
    for (let h = 1; h <= rem; h++) {
      if (rem % h !== 0) continue;
      const w = rem / h;
      dims.push({ x: w, y: h, z: d });
    }
  }
  return dims;
}

/**
 * Returns all rectangular occupied-cell arrangements for `value` in `mode`.
 */
export function getRectangleArrangements(value: number, mode: LevelMode): Vec3i[][] {
  return getRectangleDimensions(value, mode).map((d) => buildCuboidCells(d.x, d.y, d.z));
}

/**
 * Picks a friendly default rectangle arrangement index (most balanced / compact upright form).
 * Example: for 6 in 2D -> 2x3; for 4 -> 2x2; for 3 -> 1x3; for 8 -> 2x4.
 */
export function getDefaultRectangleIndex(value: number, mode: LevelMode): number {
  const dims = getRectangleDimensions(value, mode);
  if (dims.length <= 1) return 0;

  let bestIndex = 0;
  let bestScore = Infinity;
  for (let i = 0; i < dims.length; i++) {
    const d = dims[i];
    // Prefer compact perimeter and slightly upright (h >= w)
    const aspectPenalty = Math.abs(d.y - d.x) + Math.abs(d.z - 1) * 2;
    const flatBonus = d.y >= d.x ? 0 : 0.25;
    const score = aspectPenalty + flatBonus;
    if (score < bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }
  return bestIndex;
}

/**
 * Returns n >= 2 if `value === n*(n+1)/2` (3, 6, 10, 15, 21, ...), otherwise null.
 */
export function getTriangularOrder(value: number): number | null {
  if (!Number.isInteger(value) || value < 3) return null;
  const disc = 1 + 8 * value;
  const root = Math.round(Math.sqrt(disc));
  if (root * root !== disc) return null;
  if ((root - 1) % 2 !== 0) return null;
  const n = (root - 1) / 2;
  return n >= 2 ? n : null;
}

/**
 * Returns true if `value` is a Step Squad triangular number (3, 6, 10, 15, 21, ...).
 */
export function isTriangularNumber(value: number): boolean {
  return getTriangularOrder(value) !== null;
}

/**
 * Builds the Step Squad staircase cells for a triangular number.
 * - facing = 1: columns ascend left-to-right [1, 2, ..., n]
 * - facing = -1: columns descend left-to-right [n, ..., 2, 1] (ascend right-to-left)
 */
export function getStepSquadCells(value: number, facing: Facing = 1): Vec3i[] | null {
  const n = getTriangularOrder(value);
  if (n === null) return null;

  const cells: Vec3i[] = [];
  for (let col = 0; col < n; col++) {
    const colHeight = facing === 1 ? col + 1 : n - col;
    for (let y = 0; y < colHeight; y++) {
      cells.push({ x: col, y, z: 0 });
    }
  }
  return normalizeCells(cells);
}

/**
 * Checks whether all cells are unique and form a single face-connected component.
 */
export function areCellsConnected(cells: Vec3i[]): boolean {
  if (cells.length === 0) return false;
  const keyOf = (c: Vec3i) => `${c.x},${c.y},${c.z}`;
  const set = new Set<string>();
  for (const c of cells) {
    const k = keyOf(c);
    if (set.has(k)) return false; // duplicate cube
    set.add(k);
  }

  const visited = new Set<string>();
  const queue: Vec3i[] = [cells[0]];
  visited.add(keyOf(cells[0]));

  const dirs: Vec3i[] = [
    { x: 1, y: 0, z: 0 },
    { x: -1, y: 0, z: 0 },
    { x: 0, y: 1, z: 0 },
    { x: 0, y: -1, z: 0 },
    { x: 0, y: 0, z: 1 },
    { x: 0, y: 0, z: -1 },
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const d of dirs) {
      const next = { x: cur.x + d.x, y: cur.y + d.y, z: cur.z + d.z };
      const k = keyOf(next);
      if (set.has(k) && !visited.has(k)) {
        visited.add(k);
        queue.push(next);
      }
    }
  }

  return visited.size === cells.length;
}

/**
 * Generates connected non-rectangular polyomino presets (L-shapes, T-shapes, bridges/arches)
 * for a given positive integer `value`. Returns an empty array for values < 3 (which only
 * have rectangular connected shapes in 2D).
 */
export function getIrregularArrangements(value: number, _mode: LevelMode): Vec3i[][] {
  if (!Number.isInteger(value) || value < 3) return [];

  const candidates: Vec3i[][] = [];

  // 1. L-shape facing right: vertical stem on x=0 + horizontal foot on y=0
  {
    const footWidth = Math.max(2, Math.ceil(value / 2));
    const stemExtra = value - footWidth;
    if (stemExtra >= 1) {
      const cells: Vec3i[] = [];
      for (let x = 0; x < footWidth; x++) cells.push({ x, y: 0, z: 0 });
      for (let y = 1; y <= stemExtra; y++) cells.push({ x: 0, y, z: 0 });
      candidates.push(normalizeCells(cells));
    }
  }

  // 2. L-shape facing left: vertical stem on right edge + horizontal foot
  {
    const footWidth = Math.max(2, Math.ceil(value / 2));
    const stemExtra = value - footWidth;
    if (stemExtra >= 1) {
      const cells: Vec3i[] = [];
      for (let x = 0; x < footWidth; x++) cells.push({ x, y: 0, z: 0 });
      for (let y = 1; y <= stemExtra; y++) cells.push({ x: footWidth - 1, y, z: 0 });
      candidates.push(normalizeCells(cells));
    }
  }

  // 3. T-shape / podium (value >= 4)
  if (value >= 4) {
    const baseWidth = Math.min(value - 1, Math.max(3, Math.ceil(value * 0.6)));
    const stemHeight = value - baseWidth;
    const midX = Math.floor(baseWidth / 2);
    const cells: Vec3i[] = [];
    for (let x = 0; x < baseWidth; x++) cells.push({ x, y: 0, z: 0 });
    for (let y = 1; y <= stemHeight; y++) cells.push({ x: midX, y, z: 0 });
    candidates.push(normalizeCells(cells));
  }

  // 4. Bridge / arch (value >= 5): two pillars + top span
  if (value >= 5) {
    const topSpan = Math.max(3, value - 2);
    const remaining = value - topSpan;
    const leftLeg = Math.ceil(remaining / 2);
    const rightLeg = remaining - leftLeg;
    const topY = Math.max(leftLeg, rightLeg);
    const cells: Vec3i[] = [];
    for (let y = 0; y < leftLeg; y++) cells.push({ x: 0, y: topY - 1 - y, z: 0 });
    for (let y = 0; y < rightLeg; y++) cells.push({ x: topSpan - 1, y: topY - 1 - y, z: 0 });
    for (let x = 0; x < topSpan; x++) cells.push({ x, y: topY, z: 0 });
    candidates.push(normalizeCells(cells));
  }

  // Deduplicate and verify connectivity & length
  const seen = new Set<string>();
  const valid: Vec3i[][] = [];
  for (const shape of candidates) {
    if (shape.length !== value) continue;
    if (!areCellsConnected(shape)) continue;
    const sig = shape.map((c) => `${c.x},${c.y},${c.z}`).join(';');
    if (!seen.has(sig)) {
      seen.add(sig);
      valid.push(shape);
    }
  }
  return valid;
}

const CLASSIC_PALETTE: Record<number, BlockPalette> = {
  1: { main: 0xef4444 }, // Red
  2: { main: 0xfb923c }, // Orange
  3: { main: 0xfacc15 }, // Yellow
  4: { main: 0x4ade80 }, // Green
  5: { main: 0x38bdf8 }, // Sky Blue
  6: { main: 0x818cf8 }, // Indigo/Purple
  7: {
    main: 0xa855f7,
    cellColors: [
      0xef4444, // Red
      0xfb923c, // Orange
      0xfacc15, // Yellow
      0x4ade80, // Green
      0x38bdf8, // Blue
      0x818cf8, // Indigo
      0xc084fc, // Violet
    ],
  },
  8: { main: 0xec4899 }, // Magenta
  9: {
    main: 0x94a3b8,
    cellColors: [
      0x64748b, 0x94a3b8, 0xcbd5e1,
      0x94a3b8, 0xcbd5e1, 0x64748b,
      0xcbd5e1, 0x64748b, 0x94a3b8,
    ],
  },
  10: { main: 0xf8fafc, trim: 0xef4444 }, // White with red trim
  12: { main: 0xf9a8d4, trim: 0xec4899 }, // Soft pink with magenta trim
};

/**
 * Returns a vibrant, child-friendly color palette for any Numberblock integer value.
 */
export function getBlockPalette(value: number): BlockPalette {
  if (CLASSIC_PALETTE[value]) {
    return CLASSIC_PALETTE[value];
  }
  // Cheerful deterministic fallback palette for larger values
  const fallbacks = [0xf43f5e, 0xf97316, 0xeab308, 0x22c55e, 0x06b6d4, 0x6366f1, 0xd946ef];
  return { main: fallbacks[(value - 1) % fallbacks.length] };
}
