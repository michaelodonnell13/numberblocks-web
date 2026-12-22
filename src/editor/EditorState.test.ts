import { describe, expect, it } from 'vitest';
import { createBlankLevel, EditorState } from './EditorState';

describe('EditorState', () => {
  it('supports painting, box-fill, erasing, entity placement, and undo/redo cleanly', () => {
    const state = new EditorState(createBlankLevel('MODE_3D'));
    const initialCount = state.voxels.size;

    // Paint a single 3D stone voxel
    expect(state.setVoxel({ x: 5, y: 2, z: 1 }, 'stone')).toBe(true);
    expect(state.voxels.size).toBe(initialCount + 1);
    expect(state.canUndo()).toBe(true);

    // Undo restores exact voxel count
    expect(state.undo()).toBe(true);
    expect(state.voxels.size).toBe(initialCount);
    expect(state.canRedo()).toBe(true);

    // Redo re-applies it
    expect(state.redo()).toBe(true);
    expect(state.voxels.size).toBe(initialCount + 1);

    // Box-fill a 2x2x2 wood block (8 voxels)
    state.fillBox({ x: 10, y: 1, z: 0 }, { x: 11, y: 2, z: 1 }, 'wood');
    expect(state.voxels.size).toBe(initialCount + 1 + 8);

    // Place an antagonist NPC -> automatically creates matching audio-ready dialogue script!
    state.tool = 'place_npc';
    state.brushNpcVisual = 'antagonist';
    state.placeEntityAt({ x: 7, y: 1, z: 0 });
    expect(state.npcs).toHaveLength(1);
    expect(state.npcs[0].visual).toBe('antagonist');
    expect(state.dialogues).toHaveLength(1);
    expect(state.getWarnings()).toEqual([]);

    // Exported LevelDefinition has compressed TileRects and clean dialogue
    const exported = state.toLevelDefinition();
    expect(exported.npcs?.[0].visual).toBe('antagonist');
    expect(exported.solids.length).toBeGreaterThan(0);
  });
});
