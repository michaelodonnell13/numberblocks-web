import type { LevelDefinition } from '../core/blockTypes';
import level01Json from '../levels/level01.json';
import level02Json from '../levels/level02.json';

export const LEVEL_IDS = ['level01', 'level02'] as const;
export type LevelId = (typeof LEVEL_IDS)[number];

const LEVELS: Record<string, LevelDefinition> = {
  level01: level01Json as LevelDefinition,
  level02: level02Json as LevelDefinition,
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
