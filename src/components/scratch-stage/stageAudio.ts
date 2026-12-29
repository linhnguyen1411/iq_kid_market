import { getAudioContext } from '../game-engines/soundUtils';

export const STAGE_SOUND_STORAGE_KEY = 'iqkids_sound_enabled';

export function isStageSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(STAGE_SOUND_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setStageSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STAGE_SOUND_STORAGE_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent('iqkids-sound-change', { detail: enabled }));
  } catch {
    // ignore storage errors
  }
}

export function onStageSoundChange(callback: (enabled: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (ev: Event) => {
    const detail = (ev as CustomEvent).detail;
    if (typeof detail === 'boolean') callback(detail);
    else callback(isStageSoundEnabled());
  };
  window.addEventListener('iqkids-sound-change', handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener('iqkids-sound-change', handler);
    window.removeEventListener('storage', handler);
  };
}

interface Voice {
  oscillators: OscillatorNode[];
  gain: GainNode;
}

function rampOsc(
  ctx: AudioContext,
  dest: AudioNode,
  type: OscillatorType,
  freqStart: number,
  freqEnd: number | null,
  startAt: number,
  duration: number,
  peak: number,
  filterFreq?: number
): OscillatorNode {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  if (filterFreq) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, startAt);
    osc.connect(filter);
    filter.connect(gain);
  } else {
    osc.connect(gain);
  }
  gain.connect(dest);
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freqStart), startAt);
  if (freqEnd !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startAt + duration);
  }
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.linearRampToValueAtTime(peak, startAt + Math.min(0.04, duration * 0.3));
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  osc.start(startAt);
  osc.stop(startAt + duration + 0.02);
  return osc;
}

/**
 * Self-contained WebAudio synth for stage lessons (no external sound files).
 * Tracks every voice so Stop can silence all playing sounds immediately.
 */
export class StageAudio {
  private voices = new Set<Voice>();
  private enabledOverride: boolean | null = null;

  setEnabledOverride(enabled: boolean | null): void {
    this.enabledOverride = enabled;
  }

  private isEnabled(): boolean {
    if (this.enabledOverride !== null) return this.enabledOverride;
    return isStageSoundEnabled();
  }

  play(sound: string): void {
    if (!this.isEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.85, now);
    master.connect(ctx.destination);
    const voice: Voice = { oscillators: [], gain: master };

    try {
      if (sound === 'meow') {
        voice.oscillators.push(rampOsc(ctx, master, 'triangle', 420, 840, now, 0.22, 0.26, 2200));
        voice.oscillators.push(rampOsc(ctx, master, 'triangle', 840, 520, now + 0.2, 0.35, 0.22, 2000));
      } else if (sound === 'chime') {
        [1046.5, 1318.51, 1567.98].forEach((f, i) => {
          voice.oscillators.push(rampOsc(ctx, master, 'sine', f, null, now + i * 0.1, 0.45, 0.18));
        });
      } else if (sound === 'pop') {
        voice.oscillators.push(rampOsc(ctx, master, 'sine', 880, 220, now, 0.12, 0.25));
      } else if (sound === 'drum') {
        voice.oscillators.push(rampOsc(ctx, master, 'triangle', 260, 35, now, 0.22, 0.42));
        voice.oscillators.push(rampOsc(ctx, master, 'sine', 450, 70, now, 0.07, 0.25));
      } else if (sound === 'fanfare') {
        const notes: [number, number, number][] = [
          [523.25, 0, 0.16],
          [659.25, 0.16, 0.16],
          [783.99, 0.32, 0.2],
          [1046.5, 0.52, 0.35],
          [1318.51, 0.75, 0.5],
        ];
        notes.forEach(([f, offset, duration]) => {
          voice.oscillators.push(rampOsc(ctx, master, 'triangle', f, null, now + offset, duration, 0.2));
        });
      } else {
        // fallback: soft chime
        voice.oscillators.push(rampOsc(ctx, master, 'sine', 660, null, now, 0.3, 0.18));
      }
    } catch {
      return;
    }

    this.voices.add(voice);
    const lastEnd = Math.max(...voice.oscillators.map((osc) => (osc as any)._endTime || 0), now + 1.4);
    window.setTimeout(() => {
      this.disposeVoice(voice);
    }, Math.max(1200, (lastEnd - now) * 1000 + 300));
  }

  stopAll(): void {
    for (const voice of Array.from(this.voices)) {
      for (const osc of voice.oscillators) {
        try {
          osc.stop();
        } catch {
          // already stopped
        }
        try {
          osc.disconnect();
        } catch {
          // ignore
        }
      }
      try {
        voice.gain.disconnect();
      } catch {
        // ignore
      }
    }
    this.voices.clear();
  }

  private disposeVoice(voice: Voice): void {
    if (!this.voices.has(voice)) return;
    this.voices.delete(voice);
    for (const osc of voice.oscillators) {
      try {
        osc.disconnect();
      } catch {
        // ignore
      }
    }
    try {
      voice.gain.disconnect();
    } catch {
      // ignore
    }
  }
}
