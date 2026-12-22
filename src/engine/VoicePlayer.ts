import type { DialogueLine } from '../core/dialogueTypes';
import type { SoundFX } from './SoundFX';

/**
 * Audio-ready dialogue playback abstraction.
 * Currently text-only (plays a soft character voice-blip chime via SoundFX).
 * When recorded voiceover files are added later under `public/audio/vo/<line.id>.mp3`
 * (or via `line.audioUrl`), enable audio playback here without changing any level JSON or dialogue code.
 */
export class VoicePlayer {
  private readonly sfx: SoundFX;
  private activeAudio: HTMLAudioElement | null = null;
  private muted = false;

  constructor(sfx: SoundFX) {
    this.sfx = sfx;
  }

  /**
   * Resolves the canonical audio file path for any dialogue line.
   */
  public static resolveAudioUrl(line: DialogueLine): string {
    return line.audioUrl ?? `./audio/vo/${line.id}.mp3`;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stop();
    }
  }

  public playLine(line: DialogueLine): void {
    this.stop();
    if (this.muted) return;

    // Play an explicit recorded audio file if attached; otherwise play a subtle character voice blip
    if (line.audioUrl && typeof Audio !== 'undefined') {
      try {
        const audio = new Audio(line.audioUrl);
        this.activeAudio = audio;
        void audio.play().catch(() => {
          // Graceful fallback if audio asset is unavailable
        });
        return;
      } catch {
        // Fallback to voice blip below
      }
    }

    const isMischievous =
      line.mood === 'mischievous' || line.speakerVisual === 'antagonist';
    this.sfx.playVoiceBlip(isMischievous);
  }

  public stop(): void {
    if (this.activeAudio) {
      this.activeAudio.pause();
      this.activeAudio.currentTime = 0;
      this.activeAudio = null;
    }
  }
}
