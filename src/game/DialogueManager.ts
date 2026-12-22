import type { LevelDefinition, LevelMode, NumberblockState } from '../core/blockTypes';
import type {
  DialogueLine,
  DialogueScript,
  DialogueTriggerConfig,
  DialogueZone,
} from '../core/dialogueTypes';
import type { SimEvent } from './Simulation';

export interface ActiveBlockingDialogue {
  scriptId: string;
  line: DialogueLine;
  lineIndex: number;
  totalLines: number;
}

const BANNER_DURATION_SECONDS = 4.5;

/**
 * Pure TypeScript dialogue controller handling blocking story conversations,
 * non-blocking quick-tip banners, zone triggers, and SimEvent-reactive tips.
 */
export class DialogueManager {
  private readonly scripts = new Map<string, DialogueScript>();
  private readonly triggers: DialogueTriggerConfig[];
  private readonly firedTriggers = new Set<string>();

  private activeBlocking: {
    script: DialogueScript;
    lineIndex: number;
    onComplete?: () => void;
  } | null = null;

  private activeBanner: {
    line: DialogueLine;
    timeRemaining: number;
  } | null = null;

  private readonly onLineStarted?: (line: DialogueLine) => void;

  constructor(
    level: Pick<LevelDefinition, 'dialogues' | 'triggers'>,
    onLineStarted?: (line: DialogueLine) => void
  ) {
    this.onLineStarted = onLineStarted;
    for (const script of level.dialogues ?? []) {
      this.scripts.set(script.id, script);
    }
    this.triggers = level.triggers ?? [];
  }

  public reset(): void {
    this.firedTriggers.clear();
    this.activeBlocking = null;
    this.activeBanner = null;
  }

  public isBlockingActive(): boolean {
    return this.activeBlocking !== null;
  }

  public getBlockingView(): ActiveBlockingDialogue | null {
    if (!this.activeBlocking) return null;
    const { script, lineIndex } = this.activeBlocking;
    const line = script.lines[lineIndex];
    if (!line) return null;
    return {
      scriptId: script.id,
      line,
      lineIndex,
      totalLines: script.lines.length,
    };
  }

  public getBannerLine(): DialogueLine | null {
    return this.activeBanner ? this.activeBanner.line : null;
  }

  /**
   * Starts a dialogue script by ID.
   * - Blocking scripts (default) pause gameplay and run `onComplete` after the last line is dismissed.
   * - Non-blocking scripts (`blocking: false`) display a floating banner without pausing.
   */
  public startDialogue(dialogueId: string, onComplete?: () => void): boolean {
    const script = this.scripts.get(dialogueId);
    if (!script || script.lines.length === 0) {
      onComplete?.();
      return false;
    }

    if (script.blocking === false) {
      const line = script.lines[0];
      this.activeBanner = { line, timeRemaining: BANNER_DURATION_SECONDS };
      this.onLineStarted?.(line);
      onComplete?.();
      return true;
    }

    this.activeBanner = null;
    this.activeBlocking = { script, lineIndex: 0, onComplete };
    this.onLineStarted?.(script.lines[0]);
    return true;
  }

  /**
   * Advances the active blocking dialogue to the next line or finishes it.
   * Returns true if still in dialogue, false if finished (or none active).
   */
  public advance(): boolean {
    if (!this.activeBlocking) return false;
    const nextIndex = this.activeBlocking.lineIndex + 1;
    if (nextIndex < this.activeBlocking.script.lines.length) {
      this.activeBlocking.lineIndex = nextIndex;
      this.onLineStarted?.(this.activeBlocking.script.lines[nextIndex]);
      return true;
    }

    const doneCb = this.activeBlocking.onComplete;
    this.activeBlocking = null;
    doneCb?.();
    return false;
  }

  public updateBanner(dt: number): void {
    if (!this.activeBanner) return;
    this.activeBanner.timeRemaining -= dt;
    if (this.activeBanner.timeRemaining <= 0) {
      this.activeBanner = null;
    }
  }

  public triggerLevelStart(): void {
    for (const trig of this.triggers) {
      if (trig.type !== 'onLevelStart') continue;
      if (this.tryFireTrigger(trig)) break;
    }
  }

  public processSimEvents(events: SimEvent[]): void {
    if (this.activeBlocking) return;
    for (const ev of events) {
      for (const trig of this.triggers) {
        if (trig.type !== 'onSimEvent') continue;
        if (trig.eventType !== ev.type) continue;
        if (this.tryFireTrigger(trig)) {
          if (this.activeBlocking) return;
        }
      }
    }
  }

  public checkZoneTriggers(selected: NumberblockState, mode: LevelMode): void {
    if (this.activeBlocking) return;
    for (const trig of this.triggers) {
      if (trig.type !== 'onEnterZone' || !trig.zone) continue;
      if (this.blockOverlapsZone(selected, trig.zone, mode)) {
        if (this.tryFireTrigger(trig) && this.activeBlocking) {
          return;
        }
      }
    }
  }

  private tryFireTrigger(trig: DialogueTriggerConfig): boolean {
    const once = trig.once !== false;
    if (once && this.firedTriggers.has(trig.id)) return false;
    const started = this.startDialogue(trig.dialogueId);
    if (started && once) {
      this.firedTriggers.add(trig.id);
    }
    return started;
  }

  private blockOverlapsZone(
    block: NumberblockState,
    zone: DialogueZone,
    mode: LevelMode
  ): boolean {
    const zMin = zone.z ?? 0;
    const zMax = zMin + (zone.depth ?? 1);

    for (const c of block.occupiedCells) {
      const minX = block.position.x + c.x;
      const maxX = minX + 1;
      const minY = block.position.y + c.y;
      const maxY = minY + 1;

      if (
        !(
          minX < zone.x + zone.width &&
          maxX > zone.x &&
          minY < zone.y + zone.height &&
          maxY > zone.y
        )
      ) {
        continue;
      }

      if (mode === 'MODE_2D') return true;

      const minZ = block.position.z + c.z;
      const maxZ = minZ + 1;
      if (minZ < zMax && maxZ > zMin) {
        return true;
      }
    }
    return false;
  }
}
