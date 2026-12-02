import type { MusicScale } from '../types';

/**
 * AETHERIA Adaptive Audio Engine
 * - Real-time Web Audio API procedural film score synthesizer (pads, sub-drone, evolving arpeggios)
 * - Crisp procedural game sound effects (plasma pulse, dash whoosh, stealth cloak, crystal pickup, hit, victory)
 * - Optional Web Speech API voice narration tuned per character pitch & cadence
 */

const SCALE_INTERVALS: Record<MusicScale, number[]> = {
  dorian: [0, 2, 3, 5, 7, 9, 10, 12],
  phrygian: [0, 1, 3, 5, 7, 8, 10, 12],
  lydian: [0, 2, 4, 6, 7, 9, 11, 12],
  aeolian: [0, 2, 3, 5, 7, 8, 10, 12],
  pentatonic: [0, 3, 5, 7, 10, 12, 15, 17],
};

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private loopTimer: number | null = null;
  private isPlayingScore = false;
  private currentScale: MusicScale = 'dorian';
  private currentBpm = 88;
  private currentTension = 50;
  private stepIndex = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.28;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public startAdaptiveScore(scale: MusicScale, bpm: number, tension = 50): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.currentScale = scale;
    this.currentBpm = Math.max(60, Math.min(144, bpm));
    this.currentTension = Math.max(0, Math.min(100, tension));

    if (this.isPlayingScore) {
      this.restartStepLoop();
      return;
    }

    this.isPlayingScore = true;

    // Warm sub-bass atmospheric drone
    const droneOsc = ctx.createOscillator();
    const droneFilter = ctx.createBiquadFilter();
    const droneGain = ctx.createGain();

    droneOsc.type = 'sawtooth';
    droneOsc.frequency.value = midiToFreq(38); // Deep D2
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 180 + this.currentTension * 2.2;
    droneGain.gain.setValueAtTime(0.001, ctx.currentTime);
    droneGain.gain.linearRampToValueAtTime(0.14, ctx.currentTime + 1.4);

    droneOsc.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(this.masterGain);
    droneOsc.start();

    this.droneOsc = droneOsc;
    this.droneGain = droneGain;

    this.restartStepLoop();
  }

  public updateScoreParameters(scale: MusicScale, bpm: number, tension: number): void {
    this.currentScale = scale;
    this.currentBpm = Math.max(60, Math.min(144, bpm));
    this.currentTension = Math.max(0, Math.min(100, tension));
    if (this.isPlayingScore) {
      this.restartStepLoop();
    }
  }

  private restartStepLoop(): void {
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    const stepMs = Math.round((60 / this.currentBpm) * 500); // 8th note pulse
    this.loopTimer = window.setInterval(() => this.triggerScoreStep(), stepMs);
  }

  private triggerScoreStep(): void {
    if (!this.ctx || !this.masterGain || !this.isPlayingScore) return;
    const now = this.ctx.currentTime;
    const intervals = SCALE_INTERVALS[this.currentScale] || SCALE_INTERVALS.dorian;
    const rootMidi = this.currentScale === 'phrygian' ? 50 : this.currentScale === 'lydian' ? 53 : 50;

    // Lush atmospheric pad chord every 8 steps
    if (this.stepIndex % 8 === 0) {
      const chordOffsets = [intervals[0], intervals[2], intervals[4]];
      chordOffsets.forEach((semi) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = midiToFreq(rootMidi + semi);
        filter.type = 'lowpass';
        filter.frequency.value = 650 + this.currentTension * 8;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.075, now + 0.55);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 2.6);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 2.7);
      });
    }

    // Evolving crystalline arpeggio melody
    const pattern = [0, 2, 4, 5, 4, 2, 6, 3];
    const shouldPlayArp = this.stepIndex % 2 === 0 || this.currentTension > 60;
    if (shouldPlayArp) {
      const idx = pattern[this.stepIndex % pattern.length];
      const octaveBoost = this.stepIndex % 16 >= 8 ? 12 : 0;
      const noteMidi = rootMidi + 12 + intervals[idx % intervals.length] + octaveBoost;

      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = this.currentTension > 68 ? 'sawtooth' : 'sine';
      osc.frequency.value = midiToFreq(noteMidi);
      filter.type = 'lowpass';
      filter.frequency.value = 900 + this.currentTension * 16;

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.065, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.5);
    }

    // Subtle heartbeat sub-pulse when tension is elevated
    if (this.currentTension > 55 && this.stepIndex % 4 === 0) {
      const kick = this.ctx.createOscillator();
      const kGain = this.ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(110, now);
      kick.frequency.exponentialRampToValueAtTime(38, now + 0.14);
      kGain.gain.setValueAtTime(0.14, now);
      kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      kick.connect(kGain);
      kGain.connect(this.masterGain);
      kick.start(now);
      kick.stop(now + 0.2);
    }

    this.stepIndex = (this.stepIndex + 1) % 64;
  }

  public stopAdaptiveScore(): void {
    this.isPlayingScore = false;
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    if (this.droneGain && this.ctx) {
      try {
        this.droneGain.gain.linearRampToValueAtTime(0.0001, this.ctx.currentTime + 0.3);
      } catch {
        // ignore
      }
    }
    if (this.droneOsc) {
      const osc = this.droneOsc;
      this.droneOsc = null;
      setTimeout(() => {
        try {
          osc.stop();
        } catch {
          // ignore
        }
      }, 320);
    }
  }

  public getIsPlayingScore(): boolean {
    return this.isPlayingScore;
  }

  public playSfx(type: 'shoot' | 'dash' | 'hit' | 'pickup' | 'nova' | 'choice' | 'victory' | 'alert'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(this.masterGain);

    switch (type) {
      case 'shoot':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(720, now);
        osc.frequency.exponentialRampToValueAtTime(210, now + 0.08);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.1);
        break;
      case 'dash':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(860, now + 0.14);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.17);
        break;
      case 'hit':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(48, now + 0.16);
        gain.gain.setValueAtTime(0.24, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.start(now);
        osc.stop(now + 0.2);
        break;
      case 'pickup':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523, now);
        osc.frequency.setValueAtTime(659, now + 0.06);
        osc.frequency.setValueAtTime(784, now + 0.12);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.start(now);
        osc.stop(now + 0.3);
        break;
      case 'nova':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(340, now);
        osc.frequency.exponentialRampToValueAtTime(64, now + 0.45);
        gain.gain.setValueAtTime(0.28, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
        osc.start(now);
        osc.stop(now + 0.5);
        break;
      case 'alert':
        osc.type = 'square';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.setValueAtTime(330, now + 0.1);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.24);
        break;
      case 'victory':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.setValueAtTime(554, now + 0.1);
        osc.frequency.setValueAtTime(659, now + 0.2);
        osc.frequency.setValueAtTime(880, now + 0.32);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
        osc.start(now);
        osc.stop(now + 0.75);
        break;
      case 'choice':
      default:
        osc.type = 'sine';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(680, now + 0.14);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.start(now);
        osc.stop(now + 0.2);
        break;
    }
  }

  public speakLine(text: string, pitch = 1.0, rate = 0.98): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const cleaned = text.replace(/^["']|["']$/g, '');
      const utter = new SpeechSynthesisUtterance(cleaned);
      utter.pitch = Math.max(0.6, Math.min(1.5, pitch));
      utter.rate = Math.max(0.8, Math.min(1.25, rate));
      utter.volume = 0.88;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore if speech synthesis is unavailable
    }
  }

  public stopSpeech(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }
}

export const soundEngine = new SoundEngine();
