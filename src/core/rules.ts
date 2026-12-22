import type { LevelMode, MagicMirrorState, NumberblockState, RayAxis, Vec3f } from './blockTypes';

export const FIXED_DT = 1 / 60;
export const GRAVITY = 32; // grid units / s^2
export const FIXED_JUMP_HEIGHT = 2; // static max jump height in grid units
export const JUMP_HEIGHT_MARGIN = 0.22; // forgiving ledge clearance in grid units
export const MOVE_SPEED = 6.2; // grid units / s
export const COYOTE_TIME = 0.12; // seconds
export const JUMP_BUFFER_TIME = 0.12; // seconds

/**
 * Deterministic vertical jump impulse calibrated to reach `heightUnits + margin`
 * (defaults to FIXED_JUMP_HEIGHT = 2 blocks).
 * Derived from v_y = sqrt(2 * g * (h + margin)).
 */
export function computeJumpVelocity(
  heightUnits: number = FIXED_JUMP_HEIGHT,
  gravity: number = GRAVITY,
  margin: number = JUMP_HEIGHT_MARGIN
): number {
  if (heightUnits <= 0) return 0;
  return Math.sqrt(2 * gravity * (heightUnits + margin));
}

/**
 * Returns all unique positive split pairs [a, b] where a >= b and a + b === value,
 * ordered from the most balanced (even / nearest-half) split to the most skewed.
 */
export function getSplitPairs(value: number): [number, number][] {
  if (!Number.isInteger(value) || value < 2) return [];
  const pairs: [number, number][] = [];
  const startA = Math.ceil(value / 2);
  for (let a = startA; a < value; a++) {
    const b = value - a;
    pairs.push([a, b]);
  }
  return pairs;
}

/**
 * A Numberblock's Ray ability is only active while it is in RECTANGLE form.
 */
export function isRayActive(
  block: Pick<NumberblockState, 'hasRayAbility' | 'shapeMode'>
): boolean {
  return block.hasRayAbility && block.shapeMode === 'RECTANGLE';
}

/**
 * A Ray-enabled rectangular Numberblock can ride a NumberTrack only when its dimension
 * along the track's ray orientation matches `trackFactor`:
 * - In MODE_2D: always vertical height (`dimensions.y === trackFactor`).
 * - In MODE_3D: matches the track's `rayAxis` (`'y'` height, or `'x'` / `'z'` horizontal width).
 */
export function canRideNumberTrack(
  block: Pick<NumberblockState, 'hasRayAbility' | 'shapeMode' | 'dimensions'>,
  trackFactor: number,
  mode: LevelMode = 'MODE_2D',
  rayAxis: RayAxis = 'y'
): boolean {
  if (!isRayActive(block)) return false;
  const effectiveAxis: RayAxis = mode === 'MODE_2D' ? 'y' : rayAxis;
  return block.dimensions[effectiveAxis] === trackFactor;
}

/**
 * Checks whether two Numberblocks are close enough to combine.
 * - In MODE_2D: projects both blocks onto the same Z-plane (ignores Z separation).
 * - In MODE_3D: checks face adjacency across all 3 axes (X, Y, Z).
 */
export function areBlocksAdjacent(
  a: Pick<NumberblockState, 'position' | 'occupiedCells'>,
  b: Pick<NumberblockState, 'position' | 'occupiedCells'>,
  maxGap: number = 0.55,
  mode: LevelMode = 'MODE_3D'
): boolean {
  for (const ca of a.occupiedCells) {
    const ax = a.position.x + ca.x;
    const ay = a.position.y + ca.y;
    const az = a.position.z + ca.z;
    for (const cb of b.occupiedCells) {
      const bx = b.position.x + cb.x;
      const by = b.position.y + cb.y;
      const bz = b.position.z + cb.z;
      const dx = Math.abs(ax - bx);
      const dy = Math.abs(ay - by);

      if (mode === 'MODE_2D') {
        const touchX = dx <= 1 + maxGap && dy <= 0.85;
        const touchY = dy <= 1 + maxGap && dx <= 0.85;
        if (touchX || touchY) return true;
        continue;
      }

      const dz = Math.abs(az - bz);
      const touchX = dx <= 1 + maxGap && dy <= 0.85 && dz <= 0.85;
      const touchY = dy <= 1 + maxGap && dx <= 0.85 && dz <= 0.85;
      const touchZ = dz <= 1 + maxGap && dx <= 0.85 && dy <= 0.85;
      if (touchX || touchY || touchZ) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Checks whether a MagicMirror still has available copies and is off cooldown.
 */
export function canActivateMirror(mirror: Pick<MagicMirrorState, 'usesRemaining' | 'cooldown'>): boolean {
  return mirror.usesRemaining > 0 && mirror.cooldown <= 0;
}

/**
 * Computes polyline length for a NumberTrack.
 */
export function computePolylineLength(waypoints: Vec3f[]): number {
  let total = 0;
  for (let i = 1; i < waypoints.length; i++) {
    const a = waypoints[i - 1];
    const b = waypoints[i];
    total += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }
  return total;
}

/**
 * Samples a world position along a polyline at distance `d` from the start.
 */
export function samplePolyline(waypoints: Vec3f[], distance: number): Vec3f {
  if (waypoints.length === 0) return { x: 0, y: 0, z: 0 };
  if (waypoints.length === 1 || distance <= 0) {
    return { ...waypoints[0] };
  }

  let remaining = distance;
  for (let i = 1; i < waypoints.length; i++) {
    const a = waypoints[i - 1];
    const b = waypoints[i];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (segLen <= 1e-6) continue;
    if (remaining <= segLen) {
      const t = remaining / segLen;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
      };
    }
    remaining -= segLen;
  }

  return { ...waypoints[waypoints.length - 1] };
}
