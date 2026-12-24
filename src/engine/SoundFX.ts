/**
 * Zero-asset Web Audio API synthesizer for cheerful, toy-box sound effects.
 */
export class SoundFX {
  private ctx: AudioContext | null = null;
  public muted = false;

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak: number = 0.16,
    delay: number = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playSelect(): void {
    this.tone(520, 660, 0.09, 'triangle', 0.12);
  }

  public playJump(height: number): void {
    const base = Math.max(220, 440 - height * 24);
    const peak = base * (1.6 + Math.min(height, 6) * 0.12);
    this.tone(base, peak, 0.18 + Math.min(height, 6) * 0.015, 'sine', 0.16);
  }

  public playLand(): void {
    this.tone(170, 95, 0.08, 'triangle', 0.1);
  }

  public playReshape(): void {
    this.tone(440, 587, 0.09, 'triangle', 0.14, 0);
    this.tone(587, 784, 0.11, 'sine', 0.12, 0.045);
  }

  public playRotate(direction: 1 | -1): void {
    const start = direction === 1 ? 460 : 580;
    const end = direction === 1 ? 600 : 440;
    this.tone(start, end, 0.09, 'triangle', 0.13);
  }

  public playDimensionShift(to3D: boolean): void {
    const notes = to3D
      ? [392, 523.25, 659.25, 783.99, 1046.5, 1318.5]
      : [1046.5, 783.99, 659.25, 523.25, 392];
    notes.forEach((n, i) => this.tone(n, n * 1.02, 0.24, 'sine', 0.14, i * 0.06));
  }

  public playBonk(): void {
    this.tone(210, 145, 0.09, 'triangle', 0.15, 0);
    this.tone(165, 120, 0.1, 'triangle', 0.12, 0.075);
  }

  public playCombine(value: number): void {
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    const root = scale[value % scale.length];
    this.tone(root * 0.75, root, 0.14, 'triangle', 0.16, 0);
    this.tone(root, root * 1.25, 0.18, 'sine', 0.16, 0.08);
    this.tone(root * 1.25, root * 1.5, 0.24, 'sine', 0.14, 0.16);
  }

  public playSplit(): void {
    this.tone(740, 587, 0.1, 'triangle', 0.14, 0);
    this.tone(587, 440, 0.13, 'sine', 0.14, 0.07);
  }

  public playMirror(): void {
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((n, i) => this.tone(n, n * 1.03, 0.2, 'sine', 0.12, i * 0.055));
  }

  public playRayPickup(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => this.tone(n, n, 0.2, 'triangle', 0.13, i * 0.05));
  }

  public playTrackStart(): void {
    this.tone(392, 784, 0.28, 'sine', 0.14, 0);
    this.tone(523.25, 1046.5, 0.28, 'triangle', 0.1, 0.05);
  }

  public playTrackEnd(): void {
    this.tone(784, 1046.5, 0.18, 'sine', 0.13);
  }

  public playRespawn(): void {
    this.tone(330, 523.25, 0.22, 'sine', 0.13);
  }

  public playGoal(): void {
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const delays = [0, 0.1, 0.2, 0.32, 0.5, 0.62];
    fanfare.forEach((n, i) =>
      this.tone(n, n, i === fanfare.length - 1 ? 0.55 : 0.18, 'triangle', 0.16, delays[i])
    );
  }

  public playRecruit(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.tone(n, n * 1.02, 0.16, 'triangle', 0.14, i * 0.065));
  }

  public playVoiceBlip(mischievous: boolean = false): void {
    if (mischievous) {
      this.tone(240, 195, 0.09, 'sawtooth', 0.06, 0);
      this.tone(285, 220, 0.09, 'triangle', 0.08, 0.07);
    } else {
      this.tone(540, 640, 0.07, 'sine', 0.09, 0);
      this.tone(660, 740, 0.07, 'triangle', 0.07, 0.055);
    }
  }

  public playSwitchPress(): void {
    this.tone(520, 780, 0.11, 'triangle', 0.14);
  }

  public playGateOpen(): void {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, i) => this.tone(n, n, 0.16, 'triangle', 0.14, i * 0.055));
  }

  public playGateClose(): void {
    this.tone(420, 260, 0.14, 'triangle', 0.1);
  }
}
