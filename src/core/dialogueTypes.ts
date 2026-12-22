import type { Facing, Vec3i } from './blockTypes';

export type SpeakerKind = 'npc' | 'block' | 'environment' | 'narrator';

export type SpeakerMood = 'happy' | 'curious' | 'excited' | 'thinking' | 'mischievous';

export type NpcVisualKind = 'numberblock_friend' | 'antagonist' | 'signpost' | 'star_guide';

export interface DialogueLine {
  /** Stable unique identifier used to map future voiceover audio files (e.g. audio/vo/<id>.mp3). */
  id: string;
  speakerKind: SpeakerKind;
  speakerId?: string;
  speakerName: string;
  /** Optional Numberblock value for rendering a colored numeral portrait badge. */
  speakerValue?: number;
  /** Optional NPC visual kind for rendering a custom portrait icon (e.g. antagonist, signpost). */
  speakerVisual?: NpcVisualKind;
  mood?: SpeakerMood;
  text: string;
  /** Optional explicit audio file URL override for future voiceover support. */
  audioUrl?: string;
}

export interface DialogueScript {
  id: string;
  /** When true (default), gameplay pauses until the player advances through all lines. */
  blocking?: boolean;
  lines: DialogueLine[];
}

export interface DialogueZone {
  x: number;
  y: number;
  z?: number;
  width: number;
  height: number;
  depth?: number;
}

export interface DialogueTriggerConfig {
  id: string;
  dialogueId: string;
  once?: boolean;
  type: 'onLevelStart' | 'onEnterZone' | 'onSimEvent';
  zone?: DialogueZone;
  eventType?: string;
}

export interface NpcConfig {
  id: string;
  visual: NpcVisualKind;
  name: string;
  /** Used when visual === 'numberblock_friend' (or optional accent for other NPCs). */
  value?: number;
  position: Vec3i;
  facing?: Facing;
  /** Default false so NPCs never accidentally block narrow tunnels. */
  solid?: boolean;
  dialogueId: string;
}

export interface NpcState {
  id: string;
  visual: NpcVisualKind;
  name: string;
  value?: number;
  position: Vec3i;
  facing: Facing;
  solid: boolean;
  dialogueId: string;
}
