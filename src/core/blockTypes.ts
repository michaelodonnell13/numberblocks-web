import type { DialogueScript, DialogueTriggerConfig, NpcConfig } from './dialogueTypes';

export interface Vec3i {
  x: number;
  y: number;
  z: number;
}

export interface Vec3f {
  x: number;
  y: number;
  z: number;
}

export type ShapeMode = 'RECTANGLE' | 'IRREGULAR' | 'STEP_SQUAD';

export type LevelMode = 'MODE_2D' | 'MODE_3D';

export type Facing = 1 | -1;

export interface NumberblockState {
  id: string;
  value: number;
  shapeMode: ShapeMode;
  arrangementIndex: number;
  facing: Facing;
  occupiedCells: Vec3i[];
  dimensions: Vec3i;
  hasRayAbility: boolean;
  isSelected: boolean;
  /** False for unrecruited Numberblocks until the player speaks to and recruits them. */
  isRecruited: boolean;
  recruitDialogueId: string | null;
  position: Vec3f;
  velocity: Vec3f;
  isGrounded: boolean;
  lastSafePosition: Vec3f;
  coyoteTimer: number;
  jumpBufferTimer: number;
  ridingTrackId: string | null;
  trackDistance: number;
}

export interface MagicMirrorConfig {
  id: string;
  position: Vec3i;
  exitOffset: Vec3i;
  maxCopies?: number;
}

export interface MagicMirrorState {
  id: string;
  position: Vec3i;
  exitOffset: Vec3i;
  maxCopies: number;
  usesRemaining: number;
  cooldown: number;
}

export interface DimensionPortalConfig {
  id: string;
  position: Vec3i;
  /** Optional cooldown in seconds before the portal can trigger again (prevents ping-pong). */
  cooldownSeconds?: number;
}

export interface DimensionPortalState {
  id: string;
  position: Vec3i;
  cooldownSeconds: number;
  cooldown: number;
  /** Tracks whether the selected block must leave the portal cell before re-triggering. */
  awaitingExit: boolean;
}

export interface RayPickupConfig {
  id: string;
  position: Vec3i;
}

export interface RayPickupState {
  id: string;
  position: Vec3i;
  collected: boolean;
}

export type RayAxis = 'x' | 'y' | 'z';

export interface NumberTrackConfig {
  id: string;
  trackFactor: number;
  /** Orientation axis along which the parallel ray lines are laid out (default 'y' = vertical height). */
  rayAxis?: RayAxis;
  waypoints: Vec3f[];
  speed?: number;
}

export interface NumberTrackState {
  id: string;
  trackFactor: number;
  rayAxis: RayAxis;
  waypoints: Vec3f[];
  speed: number;
  totalLength: number;
}

export interface GoalConfig {
  position: Vec3i;
}

export type TileStyle = 'grass' | 'stone' | 'wood' | 'bridge';

export interface TileRect {
  x: number;
  y: number;
  z?: number;
  width: number;
  height: number;
  depth?: number;
  style?: TileStyle;
}

export interface LevelBlockSpawn {
  value: number;
  x: number;
  y: number;
  z?: number;
  shapeMode?: ShapeMode;
  arrangementIndex?: number;
  facing?: Facing;
  hasRayAbility?: boolean;
  /** When true, spawns inactive until the player talks to and recruits this block. */
  recruitable?: boolean;
  /** Dialogue script ID played when talking to recruit this block. */
  recruitDialogueId?: string;
}

export interface LevelBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ?: number;
  maxZ?: number;
}

export interface LevelDefinition {
  id: string;
  name: string;
  mode: LevelMode;
  bounds: LevelBounds;
  solids: TileRect[];
  blocks: LevelBlockSpawn[];
  mirrors: MagicMirrorConfig[];
  portals?: DimensionPortalConfig[];
  npcs?: NpcConfig[];
  dialogues?: DialogueScript[];
  triggers?: DialogueTriggerConfig[];
  rayPickups: RayPickupConfig[];
  numberTracks: NumberTrackConfig[];
  goal: GoalConfig;
}

export interface BlockPalette {
  main: number;
  trim?: number;
  cellColors?: number[];
}
