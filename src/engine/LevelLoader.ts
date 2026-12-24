import type { LevelDefinition } from '../core/blockTypes';
import demo01Json from '../levels/demo01.json';
import demo02Json from '../levels/demo02.json';
import level01Json from '../levels/level01.json';
import level02Json from '../levels/level02.json';

export const LEVEL_ENTRIES = [
  { id: 'level01', label: '1', ariaLabel: 'Level 1: Wake-Up Meadow' },
  { id: 'level02', label: '2', ariaLabel: "Level 2: Together We're Stronger" },
  { id: 'demo01', label: 'D1', ariaLabel: 'Demo 1: 2D Playground' },
  { id: 'demo02', label: 'D2', ariaLabel: 'Demo 2: 3D Blockworld' },
] as const;

export const LEVEL_IDS = ['level01', 'level02', 'demo01', 'demo02'] as const;
export type LevelId = (typeof LEVEL_IDS)[number];

const LEVELS: Record<string, LevelDefinition> = {
  level01: level01Json as LevelDefinition,
  level02: level02Json as LevelDefinition,
  demo01: demo01Json as LevelDefinition,
  demo02: demo02Json as LevelDefinition,
};

export function loadLevel(levelId: string = 'level01'): LevelDefinition {
  const level = LEVELS[levelId];
  if (!level) {
    throw new Error(`Unknown level id: ${levelId}`);
  }
  return structuredClone(level);
}

export function getNextLevelId(currentId: string): LevelId | null {
  const idx = LEVEL_IDS.indexOf(currentId as LevelId);
  if (idx === -1 || idx + 1 >= LEVEL_IDS.length) return null;
  return LEVEL_IDS[idx + 1];
}
