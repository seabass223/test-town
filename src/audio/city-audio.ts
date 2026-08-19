export type CityCue = 'build' | 'zone' | 'success' | 'error' | 'upgrade' | 'month';

export interface CueProfile {
  frequencies: readonly number[];
  duration: number;
  wave: OscillatorType;
  gain: number;
}

const PROFILES: Record<CityCue, CueProfile> = {
  build: { frequencies: [148, 196, 247], duration: .24, wave: 'square', gain: .045 },
  zone: { frequencies: [220, 277], duration: .2, wave: 'triangle', gain: .04 },
  success: { frequencies: [262, 330, 392, 523], duration: .55, wave: 'triangle', gain: .052 },
  error: { frequencies: [130, 98, 73], duration: .42, wave: 'sawtooth', gain: .038 },
  upgrade: { frequencies: [196, 247, 330, 494], duration: .68, wave: 'triangle', gain: .055 },
  month: { frequencies: [165, 220, 294], duration: .34, wave: 'sine', gain: .025 },
};

export const cueProfile = (cue: CityCue): CueProfile => PROFILES[cue];

const hash = (value: number) => {
  let result = value | 0;
  result = Math.imul(result ^ (result >>> 16), 0x7feb352d);
  result = Math.imul(result ^ (result >>> 15), 0x846ca68b);
  return (result ^ (result >>> 16)) >>> 0;
};

/** Original restrained pentatonic motif used as a low-volume municipal ambience bed. */
export const ambienceNotes = (seed: number, count: number): number[] => {
  const scale = [110, 131, 147, 165, 196, 220, 262];
  return Array.from({ length: Math.max(0, Math.floor(count)) }, (_, index) => scale[hash(seed + Math.imul(index + 1, 7919)) % scale.length]);
};

export class CityAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = false;

  constructor(private readonly seed: number) {}

  async unlock() {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = this.muted ? 0 : .72;
      this.master.connect(this.context.destination);
    }
    if (this.context.state === 'suspended') await this.context.resume();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.context && this.master) this.master.gain.setTargetAtTime(muted ? 0 : .72, this.context.currentTime, .025);
  }

  isMuted() { return this.muted; }

  play(cue: CityCue) {
    if (!this.context || !this.master || this.muted) return;
    const profile = cueProfile(cue);
    const start = this.context.currentTime;
    const step = profile.duration / profile.frequencies.length;
    profile.frequencies.forEach((frequency, index) => {
      const oscillator = this.context!.createOscillator();
      const envelope = this.context!.createGain();
      const time = start + index * step;
      oscillator.type = profile.wave;
      oscillator.frequency.setValueAtTime(frequency, time);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(55, frequency * .97), time + step * .82);
      envelope.gain.setValueAtTime(.0001, time);
      envelope.gain.exponentialRampToValueAtTime(profile.gain, time + .012);
      envelope.gain.exponentialRampToValueAtTime(.0001, time + step * .88);
      oscillator.connect(envelope); envelope.connect(this.master!);
      oscillator.start(time); oscillator.stop(time + step);
    });
  }

  playAmbiencePulse(month: number) {
    if (!this.context || !this.master || this.muted) return;
    const notes = ambienceNotes(this.seed + month, 3);
    const start = this.context.currentTime;
    notes.forEach((frequency, index) => {
      const oscillator = this.context!.createOscillator();
      const envelope = this.context!.createGain();
      const time = start + index * .62;
      oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(frequency, time);
      envelope.gain.setValueAtTime(.0001, time); envelope.gain.exponentialRampToValueAtTime(.012, time + .12); envelope.gain.exponentialRampToValueAtTime(.0001, time + .58);
      oscillator.connect(envelope); envelope.connect(this.master!); oscillator.start(time); oscillator.stop(time + .62);
    });
  }
}
