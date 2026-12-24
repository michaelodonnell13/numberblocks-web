import type {
  DimensionPortalConfig,
  GateConfig,
  LevelBlockSpawn,
  LevelBounds,
  LevelDefinition,
  LevelMode,
  MagicMirrorConfig,
  NumberTrackConfig,
  RayAxis,
  RayPickupConfig,
  SwitchConfig,
  TileStyle,
  UnlockableAction,
  Vec3i,
} from '../core/blockTypes';
import type {
  DialogueLine,
  DialogueScript,
  DialogueTriggerConfig,
  NpcConfig,
  NpcVisualKind,
} from '../core/dialogueTypes';
import {
  compressVoxelsToTileRects,
  expandTileRectsToVoxels,
  validateLevel,
  voxelKey,
  type VoxelMap,
} from '../core/voxelCompress';

export type EditorTool =
  | 'select'
  | 'paint_grass'
  | 'paint_wood'
  | 'paint_stone'
  | 'paint_bridge'
  | 'box_fill'
  | 'erase'
  | 'place_block'
  | 'place_npc'
  | 'place_mirror'
  | 'place_portal'
  | 'place_ray'
  | 'place_track'
  | 'place_goal'
  | 'place_trigger';

export type EditorViewMode = '2D' | '3D';
export type PlacementMode3D = 'slice' | 'voxel';

export type SelectedEntity =
  | { kind: 'block'; index: number }
  | { kind: 'npc'; index: number }
  | { kind: 'mirror'; index: number }
  | { kind: 'portal'; index: number }
  | { kind: 'ray'; index: number }
  | { kind: 'track'; index: number }
  | { kind: 'trigger'; index: number }
  | { kind: 'goal'; index: 0 };

const STORAGE_KEY = 'blockmaths_editor_draft_v1';
const MAX_HISTORY = 60;

export function createBlankLevel(mode: LevelMode): LevelDefinition {
  const is3D = mode === 'MODE_3D';
  return {
    id: is3D ? 'custom_3d' : 'custom_2d',
    name: is3D ? 'New 3D Level' : 'New 2D Level',
    mode,
    bounds: is3D
      ? { minX: 0, maxX: 30, minY: 0, maxY: 18, minZ: -5, maxZ: 6 }
      : { minX: 0, maxX: 32, minY: 0, maxY: 18 },
    solids: [
      is3D
        ? { x: 0, y: 0, z: -2, width: 16, height: 1, depth: 5, style: 'grass' }
        : { x: 0, y: 0, width: 18, height: 1, style: 'grass' },
    ],
    blocks: [{ value: 3, x: 3, y: 1, z: 0 }],
    npcs: [],
    dialogues: [],
    triggers: [],
    mirrors: [],
    portals: [],
    rayPickups: [],
    numberTracks: [],
    goal: { position: { x: 13, y: 1, z: 0 } },
  };
}

/**
 * Mutable editor document with voxel map, full entity CRUD, inline dialogue editing,
 * undo/redo snapshots, greedy TileRect compression, and localStorage draft persistence.
 */
export class EditorState {
  public id = 'custom_level';
  public name = 'Custom Level';
  public mode: LevelMode = 'MODE_2D';
  public bounds: LevelBounds = { minX: 0, maxX: 40, minY: 0, maxY: 20, minZ: -5, maxZ: 6 };

  public voxels: VoxelMap = new Map();
  public blocks: LevelBlockSpawn[] = [];
  public npcs: NpcConfig[] = [];
  public mirrors: MagicMirrorConfig[] = [];
  public portals: DimensionPortalConfig[] = [];
  public switches: SwitchConfig[] = [];
  public gates: GateConfig[] = [];
  public allowedActions?: UnlockableAction[];
  public rayPickups: RayPickupConfig[] = [];
  public numberTracks: NumberTrackConfig[] = [];
  public goal: { position: Vec3i } = { position: { x: 12, y: 1, z: 0 } };
  public dialogues: DialogueScript[] = [];
  public triggers: DialogueTriggerConfig[] = [];

  // Active editor tool & brush configuration
  public viewMode: EditorViewMode = '2D';
  public placementMode3D: PlacementMode3D = 'slice';
  public activeZ = 0;
  public activeY = 1;
  public tool: EditorTool = 'paint_grass';
  public boxStyle: TileStyle = 'grass';

  public brushBlockValue = 3;
  public brushBlockRecruitable = false;
  public brushNpcVisual: NpcVisualKind = 'numberblock_friend';
  public brushNpcValue = 5;
  public brushTrackFactor = 4;
  public brushTrackAxis: RayAxis = 'y';

  public selected: SelectedEntity | null = null;
  public version = 0;

  private undoStack: string[] = [];
  private redoStack: string[] = [];

  constructor(initialLevel: LevelDefinition) {
    this.loadLevel(initialLevel, false);
  }

  public loadLevel(level: LevelDefinition, pushUndo: boolean = true): void {
    if (pushUndo) this.pushHistory();

    this.id = level.id;
    this.name = level.name;
    this.mode = level.mode;
    this.bounds = {
      minX: level.bounds.minX,
      maxX: level.bounds.maxX,
      minY: level.bounds.minY,
      maxY: level.bounds.maxY,
      minZ: level.bounds.minZ ?? -5,
      maxZ: level.bounds.maxZ ?? 6,
    };

    this.voxels = expandTileRectsToVoxels(level.solids);
    this.blocks = structuredClone(level.blocks);
    this.npcs = structuredClone(level.npcs ?? []);
    this.mirrors = structuredClone(level.mirrors ?? []);
    this.portals = structuredClone(level.portals ?? []);
    this.switches = structuredClone(level.switches ?? []);
    this.gates = structuredClone(level.gates ?? []);
    this.allowedActions = level.allowedActions ? [...level.allowedActions] : undefined;
    this.rayPickups = structuredClone(level.rayPickups ?? []);
    this.numberTracks = structuredClone(level.numberTracks ?? []);
    this.goal = structuredClone(level.goal);
    this.dialogues = structuredClone(level.dialogues ?? []);
    this.triggers = structuredClone(level.triggers ?? []);
    this.selected = null;

    // Pick matching initial editor view (3D if level has multi-Z geometry or portals)
    const hasDepth =
      level.mode === 'MODE_3D' ||
      (level.portals?.length ?? 0) > 0 ||
      level.solids.some((s) => (s.depth ?? 1) > 1 || (s.z ?? 0) !== 0);
    this.viewMode = hasDepth ? '3D' : '2D';
    this.activeZ = 0;
    this.activeY = 1;

    if (!pushUndo) {
      this.undoStack = [];
      this.redoStack = [];
    }
    this.bump();
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public undo(): boolean {
    const snap = this.undoStack.pop();
    if (!snap) return false;
    this.redoStack.push(JSON.stringify(this.toLevelDefinition()));
    this.restoreSnapshot(snap);
    return true;
  }

  public redo(): boolean {
    const snap = this.redoStack.pop();
    if (!snap) return false;
    this.undoStack.push(JSON.stringify(this.toLevelDefinition()));
    this.restoreSnapshot(snap);
    return true;
  }

  public pushHistory(): void {
    this.undoStack.push(JSON.stringify(this.toLevelDefinition()));
    if (this.undoStack.length > MAX_HISTORY) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  public setVoxel(pos: Vec3i, style: TileStyle | null, recordHistory: boolean = true): boolean {
    const key = voxelKey(pos.x, pos.y, pos.z);
    const prev = this.voxels.get(key) ?? null;
    if (prev === style) return false;

    if (recordHistory) this.pushHistory();
    if (style === null) {
      this.voxels.delete(key);
    } else {
      this.voxels.set(key, style);
    }
    this.bump();
    return true;
  }

  public fillBox(a: Vec3i, b: Vec3i, style: TileStyle | null): void {
    const minX = Math.min(a.x, b.x);
    const maxX = Math.max(a.x, b.x);
    const minY = Math.min(a.y, b.y);
    const maxY = Math.max(a.y, b.y);
    const minZ = Math.min(a.z, b.z);
    const maxZ = Math.max(a.z, b.z);

    this.pushHistory();
    for (let z = minZ; z <= maxZ; z++) {
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const k = voxelKey(x, y, z);
          if (style === null) this.voxels.delete(k);
          else this.voxels.set(k, style);
        }
      }
    }
    this.bump();
  }

  public placeEntityAt(pos: Vec3i): void {
    switch (this.tool) {
      case 'place_block': {
        this.pushHistory();
        const block: LevelBlockSpawn = {
          value: this.brushBlockValue,
          x: pos.x,
          y: pos.y,
          z: pos.z,
          ...(this.brushBlockRecruitable ? { recruitable: true } : {}),
        };
        this.blocks.push(block);
        this.selected = { kind: 'block', index: this.blocks.length - 1 };
        this.bump();
        break;
      }
      case 'place_npc': {
        this.pushHistory();
        const num = this.npcs.length + 1;
        const scriptId = `${this.id}_npc_${num}`;
        const defaultName =
          this.brushNpcVisual === 'antagonist'
            ? 'Trickster'
            : this.brushNpcVisual === 'signpost'
              ? 'Signpost'
              : this.brushNpcVisual === 'star_guide'
                ? 'Star Guide'
                : `Friend ${this.brushNpcValue}`;
        if (!this.dialogues.some((d) => d.id === scriptId)) {
          this.dialogues.push({
            id: scriptId,
            blocking: true,
            lines: [
              {
                id: `${scriptId}_01`,
                speakerKind: 'npc',
                speakerVisual: this.brushNpcVisual,
                speakerName: defaultName,
                ...(this.brushNpcVisual === 'numberblock_friend'
                  ? { speakerValue: this.brushNpcValue }
                  : {}),
                mood: this.brushNpcVisual === 'antagonist' ? 'mischievous' : 'happy',
                text:
                  this.brushNpcVisual === 'antagonist'
                    ? 'Hehe! Bet you cannot solve my puzzle!'
                    : 'Hi there! Can you help us reach the Goal Star?',
              },
            ],
          });
        }
        this.npcs.push({
          id: `npc-${num}`,
          visual: this.brushNpcVisual,
          name: defaultName,
          ...(this.brushNpcVisual === 'numberblock_friend' ? { value: this.brushNpcValue } : {}),
          position: { ...pos },
          dialogueId: scriptId,
        });
        this.selected = { kind: 'npc', index: this.npcs.length - 1 };
        this.bump();
        break;
      }
      case 'place_mirror': {
        this.pushHistory();
        this.mirrors.push({
          id: `mirror-${this.mirrors.length + 1}`,
          position: { ...pos },
          exitOffset: { x: 2, y: 0, z: 0 },
          maxCopies: 1,
        });
        this.selected = { kind: 'mirror', index: this.mirrors.length - 1 };
        this.bump();
        break;
      }
      case 'place_portal': {
        this.pushHistory();
        this.portals.push({
          id: `portal-${this.portals.length + 1}`,
          position: { ...pos },
          cooldownSeconds: 0.9,
        });
        this.selected = { kind: 'portal', index: this.portals.length - 1 };
        this.bump();
        break;
      }
      case 'place_ray': {
        this.pushHistory();
        this.rayPickups.push({
          id: `ray-${this.rayPickups.length + 1}`,
          position: { ...pos },
        });
        this.selected = { kind: 'ray', index: this.rayPickups.length - 1 };
        this.bump();
        break;
      }
      case 'place_track': {
        this.pushHistory();
        const wp = { x: pos.x + 0.5, y: pos.y + 1.0, z: pos.z };
        if (this.selected?.kind === 'track' && this.numberTracks[this.selected.index]) {
          this.numberTracks[this.selected.index].waypoints.push(wp);
        } else {
          this.numberTracks.push({
            id: `track-${this.numberTracks.length + 1}`,
            trackFactor: this.brushTrackFactor,
            rayAxis: this.brushTrackAxis,
            speed: 7.5,
            waypoints: [wp, { x: wp.x + 6, y: wp.y + 1, z: wp.z }],
          });
          this.selected = { kind: 'track', index: this.numberTracks.length - 1 };
        }
        this.bump();
        break;
      }
      case 'place_goal': {
        this.pushHistory();
        this.goal = { position: { ...pos } };
        this.selected = { kind: 'goal', index: 0 };
        this.bump();
        break;
      }
      case 'place_trigger': {
        this.pushHistory();
        const num = this.triggers.length + 1;
        const scriptId = this.dialogues[0]?.id ?? `${this.id}_zone_${num}`;
        if (!this.dialogues.some((d) => d.id === scriptId)) {
          this.dialogues.push({
            id: scriptId,
            blocking: true,
            lines: [
              {
                id: `${scriptId}_01`,
                speakerKind: 'environment',
                speakerName: 'Story Zone',
                mood: 'curious',
                text: 'Look closely at the puzzle ahead!',
              },
            ],
          });
        }
        this.triggers.push({
          id: `trig-${num}`,
          type: 'onEnterZone',
          dialogueId: scriptId,
          once: true,
          zone: { x: pos.x, y: pos.y, z: pos.z, width: 2, height: 3, depth: 2 },
        });
        this.selected = { kind: 'trigger', index: this.triggers.length - 1 };
        this.bump();
        break;
      }
    }
  }

  public selectEntityAt(pos: Vec3i): SelectedEntity | null {
    const matchPos = (p: Vec3i) =>
      p.x === pos.x && p.y === pos.y && (this.viewMode === '2D' || p.z === pos.z);

    for (let i = 0; i < this.blocks.length; i++) {
      const b = this.blocks[i];
      if (matchPos({ x: Math.round(b.x), y: Math.round(b.y), z: Math.round(b.z ?? 0) })) {
        this.selected = { kind: 'block', index: i };
        this.bump();
        return this.selected;
      }
    }
    for (let i = 0; i < this.npcs.length; i++) {
      if (matchPos(this.npcs[i].position)) {
        this.selected = { kind: 'npc', index: i };
        this.bump();
        return this.selected;
      }
    }
    for (let i = 0; i < this.mirrors.length; i++) {
      if (matchPos(this.mirrors[i].position)) {
        this.selected = { kind: 'mirror', index: i };
        this.bump();
        return this.selected;
      }
    }
    for (let i = 0; i < this.portals.length; i++) {
      if (matchPos(this.portals[i].position)) {
        this.selected = { kind: 'portal', index: i };
        this.bump();
        return this.selected;
      }
    }
    for (let i = 0; i < this.rayPickups.length; i++) {
      if (matchPos(this.rayPickups[i].position)) {
        this.selected = { kind: 'ray', index: i };
        this.bump();
        return this.selected;
      }
    }
    for (let i = 0; i < this.numberTracks.length; i++) {
      const wp0 = this.numberTracks[i].waypoints[0];
      if (
        wp0 &&
        Math.abs(wp0.x - (pos.x + 0.5)) <= 1.2 &&
        Math.abs(wp0.y - (pos.y + 0.5)) <= 1.5 &&
        (this.viewMode === '2D' || Math.abs(wp0.z - pos.z) <= 1.2)
      ) {
        this.selected = { kind: 'track', index: i };
        this.bump();
        return this.selected;
      }
    }
    for (let i = 0; i < this.triggers.length; i++) {
      const z = this.triggers[i].zone;
      if (
        z &&
        pos.x >= z.x &&
        pos.x < z.x + z.width &&
        pos.y >= z.y &&
        pos.y < z.y + z.height &&
        (this.viewMode === '2D' || (pos.z >= (z.z ?? 0) && pos.z < (z.z ?? 0) + (z.depth ?? 1)))
      ) {
        this.selected = { kind: 'trigger', index: i };
        this.bump();
        return this.selected;
      }
    }
    if (matchPos(this.goal.position)) {
      this.selected = { kind: 'goal', index: 0 };
      this.bump();
      return this.selected;
    }

    this.selected = null;
    this.bump();
    return null;
  }

  public deleteSelected(): boolean {
    if (!this.selected || this.selected.kind === 'goal') return false;
    this.pushHistory();
    const { kind, index } = this.selected;
    switch (kind) {
      case 'block':
        this.blocks.splice(index, 1);
        break;
      case 'npc':
        this.npcs.splice(index, 1);
        break;
      case 'mirror':
        this.mirrors.splice(index, 1);
        break;
      case 'portal':
        this.portals.splice(index, 1);
        break;
      case 'ray':
        this.rayPickups.splice(index, 1);
        break;
      case 'track':
        this.numberTracks.splice(index, 1);
        break;
      case 'trigger':
        this.triggers.splice(index, 1);
        break;
    }
    this.selected = null;
    this.bump();
    return true;
  }

  public addDialogueScript(): DialogueScript {
    this.pushHistory();
    const num = this.dialogues.length + 1;
    const id = `${this.id}_script_${num}`;
    const script: DialogueScript = {
      id,
      blocking: true,
      lines: [
        {
          id: `${id}_01`,
          speakerKind: 'block',
          speakerName: 'Three',
          speakerValue: 3,
          mood: 'happy',
          text: 'Write your story line here!',
        },
      ],
    };
    this.dialogues.push(script);
    this.bump();
    return script;
  }

  public addDialogueLine(scriptIndex: number): DialogueLine | null {
    const script = this.dialogues[scriptIndex];
    if (!script) return null;
    this.pushHistory();
    const n = String(script.lines.length + 1).padStart(2, '0');
    const last = script.lines[script.lines.length - 1];
    const line: DialogueLine = {
      id: `${script.id}_${n}`,
      speakerKind: last?.speakerKind ?? 'block',
      speakerName: last?.speakerName ?? 'Three',
      speakerValue: last?.speakerValue,
      speakerVisual: last?.speakerVisual,
      mood: last?.mood ?? 'happy',
      text: 'Next line...',
    };
    script.lines.push(line);
    this.bump();
    return line;
  }

  public mutate(fn: () => void, recordHistory: boolean = true): void {
    if (recordHistory) this.pushHistory();
    fn();
    this.bump();
  }

  public toLevelDefinition(): LevelDefinition {
    const solids = compressVoxelsToTileRects(this.voxels);

    // Ensure bounds comfortably cover all placed solids & entities
    let minX = this.bounds.minX;
    let maxX = this.bounds.maxX;
    let minY = this.bounds.minY;
    let maxY = this.bounds.maxY;
    let minZ = this.bounds.minZ ?? 0;
    let maxZ = this.bounds.maxZ ?? 1;

    for (const r of solids) {
      minX = Math.min(minX, r.x);
      maxX = Math.max(maxX, r.x + r.width);
      minY = Math.min(minY, r.y);
      maxY = Math.max(maxY, r.y + r.height + 8);
      const rz = r.z ?? 0;
      const rd = r.depth ?? 1;
      minZ = Math.min(minZ, rz);
      maxZ = Math.max(maxZ, rz + rd);
    }

    const hasDepth =
      this.mode === 'MODE_3D' ||
      this.portals.length > 0 ||
      solids.some((s) => (s.z ?? 0) !== 0 || (s.depth ?? 1) > 1);

    return {
      id: this.id,
      name: this.name,
      mode: this.mode,
      ...(this.allowedActions !== undefined ? { allowedActions: [...this.allowedActions] } : {}),
      bounds: hasDepth
        ? { minX, maxX, minY, maxY, minZ, maxZ }
        : { minX, maxX, minY, maxY },
      solids,
      blocks: structuredClone(this.blocks),
      ...(this.npcs.length > 0 ? { npcs: structuredClone(this.npcs) } : {}),
      ...(this.dialogues.length > 0 ? { dialogues: structuredClone(this.dialogues) } : {}),
      ...(this.triggers.length > 0 ? { triggers: structuredClone(this.triggers) } : {}),
      ...(this.portals.length > 0 ? { portals: structuredClone(this.portals) } : {}),
      ...(this.switches.length > 0 ? { switches: structuredClone(this.switches) } : {}),
      ...(this.gates.length > 0 ? { gates: structuredClone(this.gates) } : {}),
      mirrors: structuredClone(this.mirrors),
      rayPickups: structuredClone(this.rayPickups),
      numberTracks: structuredClone(this.numberTracks),
      goal: structuredClone(this.goal),
    };
  }

  public getWarnings(): string[] {
    return validateLevel(this.toLevelDefinition());
  }

  public saveDraftToStorage(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.toLevelDefinition()));
      }
    } catch {
      // Ignore storage quota / private-mode errors
    }
  }

  public static loadDraftFromStorage(): LevelDefinition | null {
    try {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as LevelDefinition;
      if (parsed && parsed.id && Array.isArray(parsed.solids) && Array.isArray(parsed.blocks)) {
        return parsed;
      }
    } catch {
      // Ignore corrupted draft
    }
    return null;
  }

  private restoreSnapshot(json: string): void {
    const parsed = JSON.parse(json) as LevelDefinition;
    this.id = parsed.id;
    this.name = parsed.name;
    this.mode = parsed.mode;
    this.bounds = {
      minX: parsed.bounds.minX,
      maxX: parsed.bounds.maxX,
      minY: parsed.bounds.minY,
      maxY: parsed.bounds.maxY,
      minZ: parsed.bounds.minZ ?? -5,
      maxZ: parsed.bounds.maxZ ?? 6,
    };
    this.voxels = expandTileRectsToVoxels(parsed.solids);
    this.blocks = parsed.blocks;
    this.npcs = parsed.npcs ?? [];
    this.mirrors = parsed.mirrors ?? [];
    this.portals = parsed.portals ?? [];
    this.switches = parsed.switches ?? [];
    this.gates = parsed.gates ?? [];
    this.allowedActions = parsed.allowedActions ? [...parsed.allowedActions] : undefined;
    this.rayPickups = parsed.rayPickups ?? [];
    this.numberTracks = parsed.numberTracks ?? [];
    this.goal = parsed.goal;
    this.dialogues = parsed.dialogues ?? [];
    this.triggers = parsed.triggers ?? [];
    this.selected = null;
    this.bump();
  }

  private bump(): void {
    this.version += 1;
    this.saveDraftToStorage();
  }
}
