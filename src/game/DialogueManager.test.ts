import { describe, expect, it, vi } from 'vitest';
import { loadLevel } from '../engine/LevelLoader';
import { VoicePlayer } from '../engine/VoicePlayer';
import { DialogueManager } from './DialogueManager';

describe('DialogueManager', () => {
  it('fires onLevelStart dialogue, pauses gameplay while blocking, advances lines, and fires onComplete', () => {
    const level02 = loadLevel('level02');
    const spokenIds: string[] = [];
    const dm = new DialogueManager(level02, (line) => spokenIds.push(line.id));

    dm.triggerLevelStart();
    expect(dm.isBlockingActive()).toBe(true);
    const first = dm.getBlockingView()!;
    expect(first.line.speakerVisual).toBe('antagonist');
    expect(first.line.speakerName).toBe('Lord Flat');
    expect(first.totalLines).toBe(2);
    expect(VoicePlayer.resolveAudioUrl(first.line)).toBe('./audio/vo/lvl2_intro_01.mp3');

    // Advance to line 2
    expect(dm.advance()).toBe(true);
    expect(dm.getBlockingView()!.line.id).toBe('lvl2_intro_02');

    // Finish dialogue
    expect(dm.advance()).toBe(false);
    expect(dm.isBlockingActive()).toBe(false);
    expect(spokenIds).toEqual(['lvl2_intro_01', 'lvl2_intro_02']);

    // Once-trigger does not fire again
    dm.triggerLevelStart();
    expect(dm.isBlockingActive()).toBe(false);
  });

  it('runs onComplete callback (used for block recruitment) when a started script finishes', () => {
    const level01 = loadLevel('level01');
    const dm = new DialogueManager(level01);
    const onRecruit = vi.fn();

    expect(dm.startDialogue('lvl1_recruit_three', onRecruit)).toBe(true);
    expect(dm.isBlockingActive()).toBe(true);
    expect(onRecruit).not.toHaveBeenCalled();

    expect(dm.advance()).toBe(false);
    expect(onRecruit).toHaveBeenCalledTimes(1);
  });

  it('shows non-blocking banner on reactive trackMismatch event without pausing gameplay', () => {
    const level01 = loadLevel('level01');
    const dm = new DialogueManager(level01);

    dm.processSimEvents([
      { type: 'trackMismatch', blockId: 'nb-1', trackId: 'track-4', requiredFactor: 4 },
    ]);

    expect(dm.isBlockingActive()).toBe(false);
    expect(dm.getBannerLine()?.id).toBe('lvl1_track_hint_01');

    // Auto-dismisses after banner timer expires
    dm.updateBanner(5.0);
    expect(dm.getBannerLine()).toBeNull();
  });
});
