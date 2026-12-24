import type {
  DimensionPortalState,
  Facing,
  GateState,
  LevelDefinition,
  LevelMode,
  MagicMirrorState,
  NumberTrackState,
  NumberblockState,
  RayPickupState,
  ShapeMode,
  SwitchState,
  UnlockableAction,
  Vec3f,
  Vec3i,
} from '../core/blockTypes';
import type { NpcState } from '../core/dialogueTypes';
import {
  COYOTE_TIME,
  FIXED_DT,
  FIXED_JUMP_HEIGHT,
  GRAVITY,
  JUMP_BUFFER_TIME,
  MOVE_SPEED,
  areBlocksAdjacent,
  canActivateMirror,
  canRideNumberTrack,
  computeJumpVelocity,
  computePolylineLength,
  samplePolyline,
} from '../core/rules';
import {
  computeDimensions,
  getDefaultRectangleIndex,
  getIrregularArrangements,
  getRectangleArrangements,
  getStepSquadCells,
  isTriangularNumber,
  rotateCellsY,
} from '../core/shapeMath';
import {
  COLLISION_SKIN_X,
  COLLISION_SKIN_Y_HORIZ,
  COLLISION_SKIN_Y_VERT,
  COLLISION_SKIN_Z,
  WorldGrid,
} from './WorldGrid';

export interface SimInput {
  moveX: -1 | 0 | 1;
  moveZ?: -1 | 0 | 1;
  jumpPressed: boolean;
  jumpHeld: boolean;
}

export type InteractTarget =
  | { kind: 'npc'; npc: NpcState }
  | { kind: 'recruitBlock'; block: NumberblockState };

export type SimEvent =
  | { type: 'select'; blockId: string }
  | { type: 'blockRecruited'; blockId: string; value: number }
  | { type: 'jump'; blockId: string; height: number }
  | { type: 'land'; blockId: string }
  | { type: 'reshape'; blockId: string; shapeMode: ShapeMode }
  | { type: 'rotate'; blockId: string; direction: 1 | -1 }
  | { type: 'bonk'; blockId: string; reason: 'reshape' | 'split' | 'mirror' | 'track' | 'portal' }
  | { type: 'combine'; newBlockId: string; value: number; position: Vec3f }
  | { type: 'split'; blockAId: string; blockBId: string; values: [number, number] }
  | { type: 'mirrorClone'; mirrorId: string; newBlockId: string; position: Vec3f }
  | { type: 'dimensionShift'; blockId: string; portalId: string; fromMode: LevelMode; toMode: LevelMode }
  | { type: 'rayPickup'; blockId: string; pickupId: string }
  | { type: 'trackStart'; blockId: string; trackId: string }
  | { type: 'trackEnd'; blockId: string; trackId: string }
  | { type: 'trackMismatch'; blockId: string; trackId: string; requiredFactor: number }
  | { type: 'switchPressed'; switchId: string }
  | { type: 'switchReleased'; switchId: string }
  | { type: 'switchMismatch'; blockId: string; switchId: string; requiredValue?: number }
  | { type: 'gateOpened'; gateId: string }
  | { type: 'gateClosed'; gateId: string }
  | { type: 'respawn'; blockId: string }
  | { type: 'goalReached'; blockId: string };

export class Simulation {
  public readonly level: LevelDefinition;
  public activeMode: LevelMode;
  public readonly world: WorldGrid;

  public blocks: NumberblockState[] = [];
  public npcs: NpcState[] = [];
  public mirrors: MagicMirrorState[] = [];
  public portals: DimensionPortalState[] = [];
  public switches: SwitchState[] = [];
  public gates: GateState[] = [];
  public rayPickups: RayPickupState[] = [];
  public numberTracks: NumberTrackState[] = [];
  public goalReached = false;

  private nextBlockCounter = 1;
  private trackMismatchCooldown = 0;
  private switchMismatchCooldown = 0;
  private transitionFreezeTimer = 0;
  private events: SimEvent[] = [];

  constructor(level: LevelDefinition) {
    this.level = level;
    this.activeMode = level.mode;
    this.world = new WorldGrid(level.solids, level.bounds);
    this.reset();
  }

  public get mode(): LevelMode {
    return this.activeMode;
  }

  public isActionAllowed(action: UnlockableAction): boolean {
    if (!this.level.allowedActions) return true;
    return this.level.allowedActions.includes(action);
  }

  public reset(): void {
    this.activeMode = this.level.mode;
    this.nextBlockCounter = 1;
    this.goalReached = false;
    this.trackMismatchCooldown = 0;
    this.switchMismatchCooldown = 0;
    this.transitionFreezeTimer = 0;
    this.events = [];

    let selectedAssigned = false;
    this.blocks = this.level.blocks.map((spawn) => {
      const isRecruited = !(spawn.recruitable ?? false);
      const shouldSelect = isRecruited && !selectedAssigned;
      if (shouldSelect) selectedAssigned = true;
      return this.createBlockState(
        spawn.value,
        { x: spawn.x, y: spawn.y, z: spawn.z ?? 0 },
        {
          shapeMode: spawn.shapeMode ?? 'RECTANGLE',
          arrangementIndex: spawn.arrangementIndex,
          facing: spawn.facing ?? 1,
          hasRayAbility: spawn.hasRayAbility ?? false,
          isSelected: shouldSelect,
          isRecruited,
          recruitDialogueId: spawn.recruitDialogueId ?? null,
        }
      );
    });

    this.npcs = (this.level.npcs ?? []).map((n) => ({
      id: n.id,
      visual: n.visual,
      name: n.name,
      value: n.value,
      position: { ...n.position },
      facing: n.facing ?? -1,
      solid: n.solid ?? false,
      dialogueId: n.dialogueId,
    }));

    this.mirrors = this.level.mirrors.map((m) => ({
      id: m.id,
      position: { ...m.position },
      exitOffset: { ...m.exitOffset },
      maxCopies: m.maxCopies ?? 1,
      usesRemaining: m.maxCopies ?? 1,
      cooldown: 0,
    }));

    this.portals = (this.level.portals ?? []).map((p) => ({
      id: p.id,
      position: { ...p.position },
      cooldownSeconds: p.cooldownSeconds ?? 0.9,
      cooldown: 0,
      awaitingExit: false,
    }));

    this.switches = (this.level.switches ?? []).map((s) => ({
      id: s.id,
      position: { ...s.position },
      requiredValue: s.requiredValue,
      requiredDimensions: s.requiredDimensions ? { ...s.requiredDimensions } : undefined,
      stayPressed: s.stayPressed ?? false,
      color: s.color ?? 0xf97316,
      isPressed: false,
      wasPressed: false,
    }));

    this.gates = (this.level.gates ?? []).map((g) => ({
      id: g.id,
      position: { ...g.position },
      width: g.width ?? 1,
      height: g.height,
      depth: g.depth ?? 1,
      requiredSwitchIds: [...g.requiredSwitchIds],
      stayOpen: g.stayOpen ?? false,
      color: g.color ?? 0xf59e0b,
      isOpen: false,
    }));
    this.syncGateSolids();

    this.rayPickups = this.level.rayPickups.map((p) => ({
      id: p.id,
      position: { ...p.position },
      collected: false,
    }));

    this.numberTracks = this.level.numberTracks.map((t) => ({
      id: t.id,
      trackFactor: t.trackFactor,
      rayAxis: t.rayAxis ?? 'y',
      waypoints: t.waypoints.map((w) => ({ ...w })),
      speed: t.speed ?? 6.5,
      totalLength: computePolylineLength(t.waypoints),
    }));
  }

  public consumeEvents(): SimEvent[] {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  public getSelectedBlock(): NumberblockState | null {
    return (
      this.blocks.find((b) => b.isSelected && b.isRecruited) ??
      this.blocks.find((b) => b.isRecruited) ??
      null
    );
  }

  public getRecruitedCount(): number {
    return this.blocks.filter((b) => b.isRecruited).length;
  }

  public getCombinePartner(): NumberblockState | null {
    const selected = this.getSelectedBlock();
    if (!selected || selected.ridingTrackId !== null) return null;

    let closest: NumberblockState | null = null;
    let bestDist = Infinity;
    for (const other of this.blocks) {
      if (other.id === selected.id || !other.isRecruited || other.ridingTrackId !== null) continue;
      if (areBlocksAdjacent(selected, other, 0.55, this.activeMode)) {
        const d = Math.hypot(
          other.position.x - selected.position.x,
          other.position.y - selected.position.y,
          this.activeMode === 'MODE_3D' ? other.position.z - selected.position.z : 0
        );
        if (d < bestDist) {
          bestDist = d;
          closest = other;
        }
      }
    }
    return closest;
  }

  public selectBlock(blockId: string): boolean {
    const target = this.blocks.find((b) => b.id === blockId);
    if (!target || !target.isRecruited) return false;
    for (const b of this.blocks) {
      b.isSelected = b.id === blockId;
    }
    this.events.push({ type: 'select', blockId });
    return true;
  }

  public cycleSelection(): NumberblockState | null {
    const recruited = this.blocks.filter((b) => b.isRecruited);
    if (recruited.length <= 1) return this.getSelectedBlock();
    const idx = recruited.findIndex((b) => b.isSelected);
    const nextIdx = (idx + 1) % recruited.length;
    const next = recruited[nextIdx];
    this.selectBlock(next.id);
    return next;
  }

  /**
   * Recruits an inactive Numberblock so the player can switch to, control, and combine with it.
   */
  public recruitBlock(blockId: string): boolean {
    const target = this.blocks.find((b) => b.id === blockId);
    if (!target || target.isRecruited) return false;
    target.isRecruited = true;
    this.events.push({ type: 'blockRecruited', blockId: target.id, value: target.value });
    return true;
  }

  /**
   * Finds the closest nearby NPC or unrecruited Numberblock within talking range.
   */
  public getNearbyInteractable(maxDist: number = 2.45): InteractTarget | null {
    const selected = this.getSelectedBlock();
    if (!selected || selected.ridingTrackId !== null) return null;

    const sx = selected.position.x + selected.dimensions.x * 0.5;
    const sy = selected.position.y + selected.dimensions.y * 0.5;
    const sz = selected.position.z + selected.dimensions.z * 0.5;

    let best: InteractTarget | null = null;
    let bestDist = maxDist;

    for (const npc of this.npcs) {
      const nx = npc.position.x + 0.5;
      const ny = npc.position.y + 1.0;
      const nz = npc.position.z + 0.5;
      const dist =
        this.activeMode === 'MODE_2D'
          ? Math.hypot(nx - sx, ny - sy)
          : Math.hypot(nx - sx, ny - sy, nz - sz);
      if (dist <= bestDist) {
        bestDist = dist;
        best = { kind: 'npc', npc };
      }
    }

    for (const block of this.blocks) {
      if (block.isRecruited || block.id === selected.id) continue;
      const bx = block.position.x + block.dimensions.x * 0.5;
      const by = block.position.y + block.dimensions.y * 0.5;
      const bz = block.position.z + block.dimensions.z * 0.5;
      const dist =
        this.activeMode === 'MODE_2D'
          ? Math.hypot(bx - sx, by - sy)
          : Math.hypot(bx - sx, by - sy, bz - sz);
      if (dist <= bestDist) {
        bestDist = dist;
        best = { kind: 'recruitBlock', block };
      }
    }

    return best;
  }

  /**
   * Cycles the selected block through all valid rectangular/cuboid factor arrangements (`R`).
   */
  public cycleRectangle(): boolean {
    if (!this.isActionAllowed('rearrange')) return false;
    const block = this.getSelectedBlock();
    if (!block || block.ridingTrackId !== null) return false;

    const arrangements = getRectangleArrangements(block.value, this.activeMode);
    if (arrangements.length === 0) return false;

    const startIndex =
      block.shapeMode === 'RECTANGLE'
        ? (block.arrangementIndex + 1) % arrangements.length
        : getDefaultRectangleIndex(block.value, this.activeMode);

    if (block.shapeMode === 'RECTANGLE' && arrangements.length === 1) {
      return false;
    }

    const others = this.otherBlocks(block.id);
    const candidateCells = arrangements[startIndex];
    const validPos = this.world.findReshapePosition(block, candidateCells, others, this.activeMode);
    if (!validPos) {
      this.events.push({ type: 'bonk', blockId: block.id, reason: 'reshape' });
      return false;
    }

    block.shapeMode = 'RECTANGLE';
    block.arrangementIndex = startIndex;
    block.occupiedCells = candidateCells;
    block.dimensions = computeDimensions(candidateCells);
    block.position = validPos;
    this.events.push({ type: 'reshape', blockId: block.id, shapeMode: 'RECTANGLE' });
    return true;
  }

  /**
   * Rotates the selected block 90 degrees around the vertical Y axis (`Q` = 1 CCW, `E` = -1 CW).
   * Only available in MODE_3D.
   */
  public rotateSelected(direction: 1 | -1): boolean {
    const block = this.getSelectedBlock();
    if (!block || block.ridingTrackId !== null) return false;
    if (this.activeMode !== 'MODE_3D') return false;

    const rotatedCells = rotateCellsY(block.occupiedCells, direction);
    const prevKey = block.occupiedCells.map((c) => `${c.x},${c.y},${c.z}`).join('|');
    const nextKey = rotatedCells.map((c) => `${c.x},${c.y},${c.z}`).join('|');
    if (prevKey === nextKey) {
      // Symmetric shape (e.g. 2x2x2 cube) — no change needed
      return false;
    }

    const others = this.otherBlocks(block.id);
    const validPos = this.world.findReshapePosition(block, rotatedCells, others, 'MODE_3D');
    if (!validPos) {
      this.events.push({ type: 'bonk', blockId: block.id, reason: 'reshape' });
      return false;
    }

    block.occupiedCells = rotatedCells;
    block.dimensions = computeDimensions(rotatedCells);
    block.position = validPos;
    this.events.push({ type: 'rotate', blockId: block.id, direction });
    return true;
  }

  /**
   * Toggles Step Squad staircase form (`T`) for triangular numbers (3, 6, 10, 15, ...).
   * - In MODE_2D: flips between +X and -X ascending staircases.
   * - In MODE_3D: cycles through all 4 compass staircase directions (+X, +Z, -X, -Z).
   */
  public toggleStepSquad(): boolean {
    if (!this.isActionAllowed('stepSquad')) return false;
    const block = this.getSelectedBlock();
    if (!block || block.ridingTrackId !== null) return false;
    if (!isTriangularNumber(block.value)) {
      this.events.push({ type: 'bonk', blockId: block.id, reason: 'reshape' });
      return false;
    }

    const baseRight = getStepSquadCells(block.value, 1);
    if (!baseRight) return false;

    const orientations: Vec3i[][] =
      this.activeMode === 'MODE_3D'
        ? [
            baseRight, // +X
            rotateCellsY(baseRight, -1), // +Z
            getStepSquadCells(block.value, -1)!, // -X
            rotateCellsY(baseRight, 1), // -Z
          ]
        : [baseRight, getStepSquadCells(block.value, -1)!];

    const nextIdx =
      block.shapeMode === 'STEP_SQUAD'
        ? (block.arrangementIndex + 1) % orientations.length
        : block.facing === 1
          ? 0
          : this.activeMode === 'MODE_3D'
            ? 2
            : 1;

    const candidateCells = orientations[nextIdx];
    const others = this.otherBlocks(block.id);
    const validPos = this.world.findReshapePosition(block, candidateCells, others, this.activeMode);
    if (!validPos) {
      this.events.push({ type: 'bonk', blockId: block.id, reason: 'reshape' });
      return false;
    }

    block.shapeMode = 'STEP_SQUAD';
    block.arrangementIndex = nextIdx;
    block.facing = nextIdx === 0 ? 1 : nextIdx === (this.activeMode === 'MODE_3D' ? 2 : 1) ? -1 : block.facing;
    block.occupiedCells = candidateCells;
    block.dimensions = computeDimensions(candidateCells);
    block.position = validPos;
    this.events.push({ type: 'reshape', blockId: block.id, shapeMode: 'STEP_SQUAD' });
    return true;
  }

  /**
   * Cycles through valid connected irregular polyomino presets (`F`).
   */
  public cycleIrregular(): boolean {
    if (!this.isActionAllowed('irregular')) return false;
    const block = this.getSelectedBlock();
    if (!block || block.ridingTrackId !== null) return false;

    const arrangements = getIrregularArrangements(block.value, this.activeMode);
    if (arrangements.length === 0) {
      this.events.push({ type: 'bonk', blockId: block.id, reason: 'reshape' });
      return false;
    }

    const nextIdx =
      block.shapeMode === 'IRREGULAR'
        ? (block.arrangementIndex + 1) % arrangements.length
        : 0;

    const candidateCells = arrangements[nextIdx];
    const others = this.otherBlocks(block.id);
    const validPos = this.world.findReshapePosition(block, candidateCells, others, this.activeMode);
    if (!validPos) {
      this.events.push({ type: 'bonk', blockId: block.id, reason: 'reshape' });
      return false;
    }

    block.shapeMode = 'IRREGULAR';
    block.arrangementIndex = nextIdx;
    block.occupiedCells = candidateCells;
    block.dimensions = computeDimensions(candidateCells);
    block.position = validPos;
    this.events.push({ type: 'reshape', blockId: block.id, shapeMode: 'IRREGULAR' });
    return true;
  }

  /**
   * Combines the selected Numberblock with the nearest adjacent Numberblock (`C`).
   */
  public combineWithNearest(): NumberblockState | null {
    if (!this.isActionAllowed('combine')) return null;
    const selected = this.getSelectedBlock();
    const partner = this.getCombinePartner();
    if (!selected || !partner) return null;

    const combinedValue = selected.value + partner.value;
    const arrangements = getRectangleArrangements(combinedValue, this.activeMode);
    const defIdx = getDefaultRectangleIndex(combinedValue, this.activeMode);
    const remaining = this.blocks.filter((b) => b.id !== selected.id && b.id !== partner.id);

    const anchorPos: Vec3f = {
      x: Math.min(selected.position.x, partner.position.x),
      y: Math.min(selected.position.y, partner.position.y),
      z: this.activeMode === 'MODE_3D' ? Math.min(selected.position.z, partner.position.z) : 0,
    };

    let chosenIdx = defIdx;
    let validPos: Vec3f | null = null;
    const order = [defIdx, ...arrangements.map((_, i) => i).filter((i) => i !== defIdx)];
    for (const idx of order) {
      const cells = arrangements[idx];
      const pos = this.world.findReshapePosition(
        { position: anchorPos, dimensions: selected.dimensions },
        cells,
        remaining,
        this.activeMode
      );
      if (pos) {
        chosenIdx = idx;
        validPos = pos;
        break;
      }
    }

    if (!validPos) {
      this.events.push({ type: 'bonk', blockId: selected.id, reason: 'reshape' });
      return null;
    }

    const merged = this.createBlockState(combinedValue, validPos, {
      shapeMode: 'RECTANGLE',
      arrangementIndex: chosenIdx,
      facing: selected.facing,
      hasRayAbility: selected.hasRayAbility || partner.hasRayAbility,
      isSelected: true,
    });

    this.blocks = [...remaining, merged];
    this.events.push({
      type: 'combine',
      newBlockId: merged.id,
      value: merged.value,
      position: { ...merged.position },
    });
    return merged;
  }

  /**
   * Splits the selected Numberblock (`value >= 2`) into two separate blocks `leftValue + rightValue` (`X`).
   */
  public splitSelected(
    leftValue: number,
    rightValue: number
  ): [NumberblockState, NumberblockState] | null {
    if (!this.isActionAllowed('split')) return null;
    const selected = this.getSelectedBlock();
    if (!selected || selected.ridingTrackId !== null) return null;
    if (leftValue < 1 || rightValue < 1 || leftValue + rightValue !== selected.value) {
      return null;
    }

    const arrA = getRectangleArrangements(leftValue, this.activeMode);
    const idxA = getDefaultRectangleIndex(leftValue, this.activeMode);
    const arrB = getRectangleArrangements(rightValue, this.activeMode);
    const idxB = getDefaultRectangleIndex(rightValue, this.activeMode);

    const others = this.otherBlocks(selected.id);
    const placement = this.world.findSplitPositions(
      selected,
      arrA[idxA],
      arrB[idxB],
      others,
      this.activeMode
    );

    if (!placement) {
      this.events.push({ type: 'bonk', blockId: selected.id, reason: 'split' });
      return null;
    }

    const blockA = this.createBlockState(leftValue, placement.posA, {
      shapeMode: 'RECTANGLE',
      arrangementIndex: idxA,
      facing: selected.facing,
      hasRayAbility: selected.hasRayAbility,
      isSelected: true,
    });

    const blockB = this.createBlockState(rightValue, placement.posB, {
      shapeMode: 'RECTANGLE',
      arrangementIndex: idxB,
      facing: selected.facing,
      hasRayAbility: false,
      isSelected: false,
    });

    this.blocks = [...others, blockA, blockB];
    this.events.push({
      type: 'split',
      blockAId: blockA.id,
      blockBId: blockB.id,
      values: [leftValue, rightValue],
    });
    return [blockA, blockB];
  }

  /**
   * Advances physics, jumping, portals, mirrors, Ray pickups, NumberTracks, and Goal by one fixed step.
   */
  public step(input: SimInput, dt: number = FIXED_DT): void {
    for (const m of this.mirrors) {
      if (m.cooldown > 0) m.cooldown = Math.max(0, m.cooldown - dt);
    }
    for (const p of this.portals) {
      if (p.cooldown > 0) p.cooldown = Math.max(0, p.cooldown - dt);
    }
    if (this.trackMismatchCooldown > 0) {
      this.trackMismatchCooldown = Math.max(0, this.trackMismatchCooldown - dt);
    }
    if (this.switchMismatchCooldown > 0) {
      this.switchMismatchCooldown = Math.max(0, this.switchMismatchCooldown - dt);
    }
    if (this.transitionFreezeTimer > 0) {
      this.transitionFreezeTimer = Math.max(0, this.transitionFreezeTimer - dt);
    }

    const selected = this.getSelectedBlock();
    const effectiveInput: SimInput =
      this.transitionFreezeTimer > 0
        ? { moveX: 0, moveZ: 0, jumpPressed: false, jumpHeld: false }
        : input;

    for (const block of this.blocks) {
      const isActive = selected !== null && block.id === selected.id;
      if (block.ridingTrackId !== null) {
        this.stepTrackRide(block, dt);
        continue;
      }

      this.stepBlockPhysics(
        block,
        isActive ? effectiveInput : { moveX: 0, moveZ: 0, jumpPressed: false, jumpHeld: false },
        dt
      );
    }

    if (selected && selected.ridingTrackId === null) {
      this.checkDimensionPortals(selected);
      this.checkRayPickups(selected);
      this.checkMagicMirrors(selected);
      this.checkNumberTracks(selected, effectiveInput.moveX, effectiveInput.moveZ ?? 0);
    }

    this.updateSwitchesAndGates();
    this.checkGoal();
  }

  private stepBlockPhysics(block: NumberblockState, input: SimInput, dt: number): void {
    const others = this.otherBlocks(block.id);

    // Coyote time & jump buffer
    if (block.isGrounded) {
      block.coyoteTimer = COYOTE_TIME;
    } else {
      block.coyoteTimer = Math.max(0, block.coyoteTimer - dt);
    }

    if (input.jumpPressed) {
      block.jumpBufferTimer = JUMP_BUFFER_TIME;
    } else {
      block.jumpBufferTimer = Math.max(0, block.jumpBufferTimer - dt);
    }

    // Trigger fixed-height jump (static 2 blocks)
    if (block.jumpBufferTimer > 0 && block.coyoteTimer > 0) {
      block.velocity.y = computeJumpVelocity(FIXED_JUMP_HEIGHT);
      block.isGrounded = false;
      block.coyoteTimer = 0;
      block.jumpBufferTimer = 0;
      this.events.push({ type: 'jump', blockId: block.id, height: FIXED_JUMP_HEIGHT });
    }

    // Horizontal movement (X in 2D; normalized X/Z in 3D)
    const rawX = input.moveX;
    const rawZ = this.activeMode === 'MODE_3D' ? (input.moveZ ?? 0) : 0;
    const mag = Math.hypot(rawX, rawZ);
    const dirX = mag > 0 ? rawX / mag : 0;
    const dirZ = mag > 0 ? rawZ / mag : 0;

    block.velocity.x = dirX * MOVE_SPEED;
    block.velocity.z = dirZ * MOVE_SPEED;
    if (rawX !== 0) {
      block.facing = rawX;
    }

    // Resolve X axis
    if (block.velocity.x !== 0) {
      const targetX = Math.max(
        this.world.bounds.minX,
        Math.min(
          this.world.bounds.maxX - block.dimensions.x,
          block.position.x + block.velocity.x * dt
        )
      );

      if (
        !this.world.hasCollision(
          targetX,
          block.position.y,
          block.occupiedCells,
          others,
          COLLISION_SKIN_X,
          COLLISION_SKIN_Y_HORIZ,
          block.position.z,
          COLLISION_SKIN_Z,
          this.activeMode
        )
      ) {
        block.position.x = targetX;
      } else if (
        block.isGrounded &&
        this.tryStepUpOntoStepSquad(block, targetX, block.position.z, others)
      ) {
        // Forgiving auto-step-up onto Step Squad stairs succeeded along X!
      } else {
        let lo = block.position.x;
        let hi = targetX;
        for (let i = 0; i < 6; i++) {
          const mid = (lo + hi) * 0.5;
          if (
            !this.world.hasCollision(
              mid,
              block.position.y,
              block.occupiedCells,
              others,
              COLLISION_SKIN_X,
              COLLISION_SKIN_Y_HORIZ,
              block.position.z,
              COLLISION_SKIN_Z,
              this.activeMode
            )
          ) {
            lo = mid;
          } else {
            hi = mid;
          }
        }
        block.position.x = lo;

        // Gentle 3D doorway corner-slide along Z so tight 3D tunnels (e.g. 2x2x2) never snag
        if (this.activeMode === 'MODE_3D' && rawZ === 0) {
          this.tryCornerSlideZ(block, targetX, others, dt);
        }
      }
    }

    // Resolve Z axis (MODE_3D only)
    if (block.velocity.z !== 0) {
      const targetZ = Math.max(
        this.world.bounds.minZ,
        Math.min(
          this.world.bounds.maxZ - block.dimensions.z,
          block.position.z + block.velocity.z * dt
        )
      );

      if (
        !this.world.hasCollision(
          block.position.x,
          block.position.y,
          block.occupiedCells,
          others,
          COLLISION_SKIN_X,
          COLLISION_SKIN_Y_HORIZ,
          targetZ,
          COLLISION_SKIN_Z
        )
      ) {
        block.position.z = targetZ;
      } else if (
        block.isGrounded &&
        this.tryStepUpOntoStepSquad(block, block.position.x, targetZ, others)
      ) {
        // Forgiving auto-step-up onto Step Squad stairs succeeded along Z!
      } else {
        let lo = block.position.z;
        let hi = targetZ;
        for (let i = 0; i < 6; i++) {
          const mid = (lo + hi) * 0.5;
          if (
            !this.world.hasCollision(
              block.position.x,
              block.position.y,
              block.occupiedCells,
              others,
              COLLISION_SKIN_X,
              COLLISION_SKIN_Y_HORIZ,
              mid,
              COLLISION_SKIN_Z
            )
          ) {
            lo = mid;
          } else {
            hi = mid;
          }
        }
        block.position.z = lo;

        // Gentle 3D doorway corner-slide along X
        if (rawX === 0) {
          this.tryCornerSlideX(block, targetZ, others, dt);
        }
      }
    }

    // Vertical movement (exact kinematic integration)
    const wasGrounded = block.isGrounded;
    const prevVy = block.velocity.y;
    const dy = block.velocity.y * dt - 0.5 * GRAVITY * dt * dt;
    const nextVy = block.velocity.y - GRAVITY * dt;
    const targetY = block.position.y + dy;

    if (
      !this.world.hasCollision(
        block.position.x,
        targetY,
        block.occupiedCells,
        others,
        COLLISION_SKIN_X,
        COLLISION_SKIN_Y_VERT,
        block.position.z,
        COLLISION_SKIN_Z,
        this.activeMode
      )
    ) {
      block.position.y = targetY;
      block.velocity.y = nextVy;
      block.isGrounded = false;
    } else {
      let lo = block.position.y;
      let hi = targetY;
      for (let i = 0; i < 8; i++) {
        const mid = (lo + hi) * 0.5;
        if (
          !this.world.hasCollision(
            block.position.x,
            mid,
            block.occupiedCells,
            others,
            COLLISION_SKIN_X,
            COLLISION_SKIN_Y_VERT,
            block.position.z,
            COLLISION_SKIN_Z,
            this.activeMode
          )
        ) {
          lo = mid;
        } else {
          hi = mid;
        }
      }
      block.position.y = lo;

      if (dy <= 0) {
        const roundedY = Math.round(block.position.y);
        if (
          Math.abs(block.position.y - roundedY) < 0.05 &&
          !this.world.hasCollision(
            block.position.x,
            roundedY,
            block.occupiedCells,
            others,
            COLLISION_SKIN_X,
            COLLISION_SKIN_Y_VERT,
            block.position.z,
            COLLISION_SKIN_Z,
            this.activeMode
          )
        ) {
          block.position.y = roundedY;
        }

        if (!wasGrounded && prevVy < -4) {
          this.events.push({ type: 'land', blockId: block.id });
        }
        block.isGrounded = true;
        block.velocity.y = 0;

        // Record safe respawn spot only when all bottom cells rest on solid ground
        const bottomCells = block.occupiedCells.filter((c) => c.y === 0);
        const allSupported =
          bottomCells.length > 0 &&
          bottomCells.every((c) =>
            this.world.overlapsSolids(
              block.position.x,
              block.position.y - 0.1,
              [c],
              COLLISION_SKIN_X,
              COLLISION_SKIN_Y_VERT,
              block.position.z,
              COLLISION_SKIN_Z,
              this.activeMode
            )
          );
        if (allSupported) {
          block.lastSafePosition = { ...block.position };
        }
      } else {
        block.velocity.y = 0;
      }
    }

    // Safe pit recovery (zero fail states)
    if (block.position.y < this.world.bounds.minY - 3) {
      block.position = { ...block.lastSafePosition };
      block.velocity = { x: 0, y: 0, z: 0 };
      block.isGrounded = false;
      this.events.push({ type: 'respawn', blockId: block.id });
    }
  }

  /**
   * Gently nudges a block in Z when walking along X against the edge of a 3D doorway/tunnel.
   */
  private tryCornerSlideZ(
    block: NumberblockState,
    targetX: number,
    others: NumberblockState[],
    dt: number
  ): void {
    const probes = [0.06, 0.14, 0.25, 0.4];
    for (const d of probes) {
      const minusClear = !this.world.hasCollision(
        targetX,
        block.position.y,
        block.occupiedCells,
        others,
        COLLISION_SKIN_X,
        COLLISION_SKIN_Y_HORIZ,
        block.position.z - d,
        COLLISION_SKIN_Z
      );
      const plusClear = !this.world.hasCollision(
        targetX,
        block.position.y,
        block.occupiedCells,
        others,
        COLLISION_SKIN_X,
        COLLISION_SKIN_Y_HORIZ,
        block.position.z + d,
        COLLISION_SKIN_Z
      );
      if (minusClear !== plusClear) {
        const step = Math.min(d, MOVE_SPEED * 0.75 * dt);
        const nextZ = block.position.z + (plusClear ? step : -step);
        if (
          !this.world.hasCollision(
            block.position.x,
            block.position.y,
            block.occupiedCells,
            others,
            COLLISION_SKIN_X,
            COLLISION_SKIN_Y_HORIZ,
            nextZ,
            COLLISION_SKIN_Z
          )
        ) {
          block.position.z = nextZ;
        }
        return;
      }
    }
  }

  /**
   * Gently nudges a block in X when walking along Z against the edge of a 3D doorway/tunnel.
   */
  private tryCornerSlideX(
    block: NumberblockState,
    targetZ: number,
    others: NumberblockState[],
    dt: number
  ): void {
    const probes = [0.06, 0.14, 0.25, 0.4];
    for (const d of probes) {
      const minusClear = !this.world.hasCollision(
        block.position.x - d,
        block.position.y,
        block.occupiedCells,
        others,
        COLLISION_SKIN_X,
        COLLISION_SKIN_Y_HORIZ,
        targetZ,
        COLLISION_SKIN_Z
      );
      const plusClear = !this.world.hasCollision(
        block.position.x + d,
        block.position.y,
        block.occupiedCells,
        others,
        COLLISION_SKIN_X,
        COLLISION_SKIN_Y_HORIZ,
        targetZ,
        COLLISION_SKIN_Z
      );
      if (minusClear !== plusClear) {
        const step = Math.min(d, MOVE_SPEED * 0.75 * dt);
        const nextX = block.position.x + (plusClear ? step : -step);
        if (
          !this.world.hasCollision(
            nextX,
            block.position.y,
            block.occupiedCells,
            others,
            COLLISION_SKIN_X,
            COLLISION_SKIN_Y_HORIZ,
            block.position.z,
            COLLISION_SKIN_Z
          )
        ) {
          block.position.x = nextX;
        }
        return;
      }
    }
  }

  /**
   * Allows a walking block to smoothly auto-step up 1 unit when walking into a Step Squad staircase
   * along either the X or Z axis.
   */
  private tryStepUpOntoStepSquad(
    block: NumberblockState,
    targetX: number,
    targetZ: number,
    others: NumberblockState[]
  ): boolean {
    if (
      this.world.overlapsSolids(
        targetX,
        block.position.y,
        block.occupiedCells,
        COLLISION_SKIN_X,
        COLLISION_SKIN_Y_HORIZ,
        targetZ,
        COLLISION_SKIN_Z,
        this.activeMode
      )
    ) {
      return false;
    }
    const hitStepSquad = others.some(
      (o) =>
        o.shapeMode === 'STEP_SQUAD' &&
        WorldGrid.cellsOverlap(
          targetX,
          block.position.y,
          block.occupiedCells,
          o.position.x,
          o.position.y,
          o.occupiedCells,
          COLLISION_SKIN_X,
          COLLISION_SKIN_Y_HORIZ,
          targetZ,
          o.position.z,
          COLLISION_SKIN_Z,
          this.activeMode
        )
    );
    if (!hitStepSquad) return false;

    const steppedY = Math.round(block.position.y) + 1;
    if (
      !this.world.hasCollision(
        targetX,
        steppedY,
        block.occupiedCells,
        others,
        COLLISION_SKIN_X,
        COLLISION_SKIN_Y_HORIZ,
        targetZ,
        COLLISION_SKIN_Z,
        this.activeMode
      )
    ) {
      block.position.x = targetX;
      block.position.z = targetZ;
      block.position.y = steppedY;
      return true;
    }
    return false;
  }

  private stepTrackRide(block: NumberblockState, dt: number): void {
    const track = this.numberTracks.find((t) => t.id === block.ridingTrackId);
    if (!track) {
      block.ridingTrackId = null;
      return;
    }

    block.trackDistance += track.speed * dt;
    const clampedDist = Math.min(block.trackDistance, track.totalLength);
    const point = samplePolyline(track.waypoints, clampedDist);

    block.position.x = point.x - block.dimensions.x * 0.5;
    block.position.y = point.y - block.dimensions.y * 0.5;
    block.position.z =
      this.activeMode === 'MODE_3D' ? point.z - block.dimensions.z * 0.5 : 0;
    block.velocity = { x: 0, y: 0, z: 0 };
    block.isGrounded = false;

    if (block.trackDistance >= track.totalLength) {
      block.ridingTrackId = null;
      block.trackDistance = 0;

      const endPt = track.waypoints[track.waypoints.length - 1];
      const others = this.otherBlocks(block.id);
      const desiredPos: Vec3f = {
        x: endPt.x - block.dimensions.x * 0.5,
        y: Math.max(Math.floor(endPt.y), endPt.y - block.dimensions.y * 0.5),
        z: this.activeMode === 'MODE_3D' ? endPt.z - block.dimensions.z * 0.5 : 0,
      };
      const safeExit = this.world.findMirrorExitPosition(
        desiredPos,
        block.occupiedCells,
        others,
        this.activeMode
      );
      if (safeExit) {
        block.position = safeExit;
      }
      block.lastSafePosition = { ...block.position };
      this.events.push({ type: 'trackEnd', blockId: block.id, trackId: track.id });
    }
  }

  private checkDimensionPortals(block: NumberblockState): void {
    for (const portal of this.portals) {
      const overlapping = this.blockOverlapsCell(block, portal.position, 0.2);

      if (!overlapping) {
        portal.awaitingExit = false;
        continue;
      }

      if (portal.awaitingExit || portal.cooldown > 0) continue;

      const fromMode = this.activeMode;
      const toMode: LevelMode = fromMode === 'MODE_2D' ? 'MODE_3D' : 'MODE_2D';

      if (toMode === 'MODE_2D') {
        // Returning 3D -> 2D: ensure block aligns cleanly on z = 0 with 2D depth (z = 1)
        const others = this.otherBlocks(block.id);
        let nextCells = block.occupiedCells;
        let nextShapeMode = block.shapeMode;
        let nextArrIdx = block.arrangementIndex;

        if (block.dimensions.z > 1) {
          // Flatten 3D shape into a valid 2D arrangement
          if (block.shapeMode === 'STEP_SQUAD' && isTriangularNumber(block.value)) {
            nextCells = getStepSquadCells(block.value, block.facing)!;
          } else {
            const rect2d = getRectangleArrangements(block.value, 'MODE_2D');
            nextArrIdx = getDefaultRectangleIndex(block.value, 'MODE_2D');
            nextCells = rect2d[nextArrIdx];
            nextShapeMode = 'RECTANGLE';
          }
        }

        const anchor2d = {
          position: { x: block.position.x, y: block.position.y, z: 0 },
          dimensions: block.dimensions,
        };
        const valid2dPos = this.world.findReshapePosition(anchor2d, nextCells, others, 'MODE_2D');
        if (!valid2dPos) {
          portal.cooldown = 0.6;
          this.events.push({ type: 'bonk', blockId: block.id, reason: 'portal' });
          continue;
        }

        block.shapeMode = nextShapeMode;
        block.arrangementIndex = nextArrIdx;
        block.occupiedCells = nextCells;
        block.dimensions = computeDimensions(nextCells);
        block.position = { ...valid2dPos, z: 0 };
      }

      this.activeMode = toMode;
      portal.awaitingExit = true;
      portal.cooldown = portal.cooldownSeconds;
      this.transitionFreezeTimer = 0.35;
      block.velocity = { x: 0, y: 0, z: 0 };
      this.events.push({
        type: 'dimensionShift',
        blockId: block.id,
        portalId: portal.id,
        fromMode,
        toMode,
      });
      return;
    }
  }

  private checkRayPickups(block: NumberblockState): void {
    if (block.shapeMode !== 'RECTANGLE') return;

    for (const pickup of this.rayPickups) {
      if (pickup.collected) continue;
      if (this.blockOverlapsCell(block, pickup.position, 0.35)) {
        pickup.collected = true;
        block.hasRayAbility = true;
        this.events.push({ type: 'rayPickup', blockId: block.id, pickupId: pickup.id });
      }
    }
  }

  private checkMagicMirrors(block: NumberblockState): void {
    for (const mirror of this.mirrors) {
      if (!canActivateMirror(mirror)) continue;
      if (!this.blockOverlapsCell(block, mirror.position, 0.25)) continue;

      const targetPos: Vec3f = {
        x: mirror.position.x + mirror.exitOffset.x,
        y: mirror.position.y + mirror.exitOffset.y,
        z: mirror.position.z + mirror.exitOffset.z,
      };
      const spawnPos = this.world.findMirrorExitPosition(
        targetPos,
        block.occupiedCells,
        this.blocks,
        this.activeMode
      );

      if (!spawnPos) {
        mirror.cooldown = 0.6;
        this.events.push({ type: 'bonk', blockId: block.id, reason: 'mirror' });
        continue;
      }

      const clone = this.createBlockState(block.value, spawnPos, {
        shapeMode: block.shapeMode,
        arrangementIndex: block.arrangementIndex,
        facing: block.facing,
        hasRayAbility: block.hasRayAbility,
        isSelected: false,
        customCells: block.occupiedCells.map((c) => ({ ...c })),
      });

      this.blocks.push(clone);
      mirror.usesRemaining -= 1;
      mirror.cooldown = 0.9;
      this.events.push({
        type: 'mirrorClone',
        mirrorId: mirror.id,
        newBlockId: clone.id,
        position: { ...clone.position },
      });
    }
  }

  private checkNumberTracks(
    block: NumberblockState,
    moveX: -1 | 0 | 1,
    moveZ: -1 | 0 | 1
  ): void {
    for (const track of this.numberTracks) {
      if (track.waypoints.length < 2) continue;
      const entry = track.waypoints[0];

      const blockCenterX = block.position.x + block.dimensions.x * 0.5;
      const blockCenterY = block.position.y + block.dimensions.y * 0.5;
      const blockCenterZ = block.position.z + block.dimensions.z * 0.5;

      const nearX =
        entry.x >= block.position.x - 1.0 &&
        entry.x <= block.position.x + block.dimensions.x + 1.0;
      const nearY =
        entry.y >= block.position.y - 0.8 &&
        entry.y <= block.position.y + block.dimensions.y + 0.8;
      const nearZ =
        this.activeMode === 'MODE_2D' ||
        (entry.z >= block.position.z - 1.0 &&
          entry.z <= block.position.z + block.dimensions.z + 1.0);

      if (!nearX || !nearY || !nearZ) continue;

      if (canRideNumberTrack(block, track.trackFactor, this.activeMode, track.rayAxis)) {
        block.ridingTrackId = track.id;
        block.trackDistance = 0;
        block.velocity = { x: 0, y: 0, z: 0 };
        block.isGrounded = false;
        this.events.push({ type: 'trackStart', blockId: block.id, trackId: track.id });
        return;
      }

      const dist = Math.hypot(
        blockCenterX - entry.x,
        blockCenterY - entry.y,
        blockCenterZ - entry.z
      );
      if ((moveX !== 0 || moveZ !== 0) && dist < 2.5 && this.trackMismatchCooldown <= 0) {
        this.trackMismatchCooldown = 1.2;
        this.events.push({
          type: 'trackMismatch',
          blockId: block.id,
          trackId: track.id,
          requiredFactor: track.trackFactor,
        });
      }
    }
  }

  private updateSwitchesAndGates(): void {
    if (this.switches.length === 0 && this.gates.length === 0) return;

    for (const sw of this.switches) {
      let pressedNow = false;
      for (const block of this.blocks) {
        if (block.ridingTrackId !== null) continue;
        // Must have feet close to the switch's floor level and overlap horizontally
        if (Math.abs(block.position.y - sw.position.y) > 0.35) continue;
        if (!this.blockOverlapsCell(block, sw.position, 0.12)) continue;

        const valueOk = sw.requiredValue === undefined || block.value >= sw.requiredValue;
        const dimsOk =
          sw.requiredDimensions === undefined ||
          (block.dimensions.x === sw.requiredDimensions.x &&
            block.dimensions.y === sw.requiredDimensions.y &&
            block.dimensions.z === sw.requiredDimensions.z);

        if (valueOk && dimsOk) {
          pressedNow = true;
          break;
        } else if (block.isSelected && this.switchMismatchCooldown <= 0) {
          this.switchMismatchCooldown = 1.4;
          this.events.push({
            type: 'switchMismatch',
            blockId: block.id,
            switchId: sw.id,
            requiredValue: sw.requiredValue,
          });
        }
      }

      sw.isPressed = sw.stayPressed ? sw.isPressed || pressedNow : pressedNow;
      if (sw.isPressed && !sw.wasPressed) {
        this.events.push({ type: 'switchPressed', switchId: sw.id });
      } else if (!sw.isPressed && sw.wasPressed) {
        this.events.push({ type: 'switchReleased', switchId: sw.id });
      }
      sw.wasPressed = sw.isPressed;
    }

    let gatesChanged = false;
    for (const gate of this.gates) {
      const allPressed =
        gate.requiredSwitchIds.length > 0 &&
        gate.requiredSwitchIds.every(
          (swId) => this.switches.find((s) => s.id === swId)?.isPressed === true
        );
      const nextOpen = gate.stayOpen ? gate.isOpen || allPressed : allPressed;
      if (nextOpen !== gate.isOpen) {
        gate.isOpen = nextOpen;
        gatesChanged = true;
        this.events.push({ type: gate.isOpen ? 'gateOpened' : 'gateClosed', gateId: gate.id });
      }
    }

    if (gatesChanged) {
      this.syncGateSolids();
    }
  }

  private syncGateSolids(): void {
    const closedRects = this.gates
      .filter((g) => !g.isOpen)
      .map((g) => ({
        x: g.position.x,
        y: g.position.y,
        z: g.position.z,
        width: g.width,
        height: g.height,
        depth: g.depth,
      }));
    this.world.setDynamicSolids(closedRects);
  }

  private checkGoal(): void {
    if (this.goalReached) return;
    for (const block of this.blocks) {
      if (this.blockOverlapsCell(block, this.level.goal.position, 0.35)) {
        this.goalReached = true;
        this.events.push({ type: 'goalReached', blockId: block.id });
        return;
      }
    }
  }

  private blockOverlapsCell(block: NumberblockState, cell: Vec3i, pad: number): boolean {
    for (const c of block.occupiedCells) {
      const minX = block.position.x + c.x;
      const maxX = minX + 1;
      const minY = block.position.y + c.y;
      const maxY = minY + 1;

      if (!(minX < cell.x + 1 + pad && maxX > cell.x - pad && minY < cell.y + 1 + pad && maxY > cell.y - pad)) {
        continue;
      }

      if (this.activeMode === 'MODE_2D') {
        return true;
      }

      const minZ = block.position.z + c.z;
      const maxZ = minZ + 1;
      if (minZ < cell.z + 1 + pad && maxZ > cell.z - pad) {
        return true;
      }
    }
    return false;
  }

  private otherBlocks(excludeId: string): NumberblockState[] {
    return this.blocks.filter((b) => b.id !== excludeId && b.ridingTrackId === null);
  }

  private createBlockState(
    value: number,
    position: Vec3f,
    options: {
      shapeMode: ShapeMode;
      arrangementIndex?: number;
      facing: Facing;
      hasRayAbility: boolean;
      isSelected: boolean;
      isRecruited?: boolean;
      recruitDialogueId?: string | null;
      customCells?: Vec3i[];
    }
  ): NumberblockState {
    let cells: Vec3i[];
    let shapeMode = options.shapeMode;
    let arrangementIndex = options.arrangementIndex ?? 0;

    if (options.customCells) {
      cells = options.customCells;
    } else if (shapeMode === 'STEP_SQUAD' && isTriangularNumber(value)) {
      cells = getStepSquadCells(value, options.facing)!;
      arrangementIndex = options.facing === 1 ? 0 : 1;
    } else if (shapeMode === 'IRREGULAR') {
      const irr = getIrregularArrangements(value, this.activeMode);
      if (irr.length > 0) {
        arrangementIndex = arrangementIndex % irr.length;
        cells = irr[arrangementIndex];
      } else {
        shapeMode = 'RECTANGLE';
        const rect = getRectangleArrangements(value, this.activeMode);
        arrangementIndex = getDefaultRectangleIndex(value, this.activeMode);
        cells = rect[arrangementIndex];
      }
    } else {
      shapeMode = 'RECTANGLE';
      const rect = getRectangleArrangements(value, this.activeMode);
      arrangementIndex =
        options.arrangementIndex !== undefined
          ? options.arrangementIndex % rect.length
          : getDefaultRectangleIndex(value, this.activeMode);
      cells = rect[arrangementIndex];
    }

    const dims = computeDimensions(cells);
    const id = `nb-${this.nextBlockCounter++}`;

    return {
      id,
      value,
      shapeMode,
      arrangementIndex,
      facing: options.facing,
      occupiedCells: cells,
      dimensions: dims,
      hasRayAbility: options.hasRayAbility,
      isSelected: options.isSelected,
      isRecruited: options.isRecruited ?? true,
      recruitDialogueId: options.recruitDialogueId ?? null,
      position: { ...position },
      velocity: { x: 0, y: 0, z: 0 },
      isGrounded: this.world.overlapsSolids(
        position.x,
        position.y - 0.05,
        cells,
        COLLISION_SKIN_X,
        COLLISION_SKIN_Y_VERT,
        position.z,
        COLLISION_SKIN_Z,
        this.activeMode
      ),
      lastSafePosition: { ...position },
      coyoteTimer: COYOTE_TIME,
      jumpBufferTimer: 0,
      ridingTrackId: null,
      trackDistance: 0,
    };
  }
}
