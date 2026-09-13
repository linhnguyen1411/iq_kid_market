// Web Audio API Sound Synthesizer helpers, tách riêng để đảm bảo zero external file dependency
export type SoundType = 'correct' | 'incorrect' | 'click' | 'victory' | 'powerup' | 'meow' | 'drum' | 'celebrate';

let sharedAudioCtx: AudioContext | null = null;

export function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioContextClass) return null;

  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioContextClass();
    } catch (e) {
      return null;
    }
  }

  // Tự động khôi phục nếu đang bị suspended do chính sách Autoplay của trình duyệt
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }

  return sharedAudioCtx;
}

// Tự động mở khóa âm thanh ngay khi người dùng tương tác với trang web
if (typeof window !== 'undefined') {
  const unlockAudio = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  };
  window.addEventListener('click', unlockAudio, { passive: true });
  window.addEventListener('touchstart', unlockAudio, { passive: true });
  window.addEventListener('keydown', unlockAudio, { passive: true });
}

export function playSynthSound(type: SoundType) {
  try {
    // Kiểm tra cài đặt âm thanh toàn cục
    const soundEnabled = typeof window !== 'undefined' && localStorage.getItem('iqkids_sound_enabled') !== 'false';
    if (!soundEnabled) return;

    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;

    if (type === 'click') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(500, now);
      osc.frequency.exponentialRampToValueAtTime(1000, now + 0.08);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.linearRampToValueAtTime(0, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (type === 'correct') {
      const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6 arpeggio
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.2, now + idx * 0.08);
        gain.gain.linearRampToValueAtTime(0, now + idx * 0.08 + 0.25);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.25);
      });
    } else if (type === 'incorrect') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.linearRampToValueAtTime(130, now + 0.25);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.linearRampToValueAtTime(0, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (type === 'victory') {
      const freqs = [523.25, 659.25, 783.99, 1046.50, 783.99, 1046.50, 1318.51];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.1);
        gain.gain.setValueAtTime(0.22, now + idx * 0.1);
        gain.gain.linearRampToValueAtTime(0, now + idx * 0.1 + 0.35);
        osc.start(now + idx * 0.1);
        osc.stop(now + idx * 0.1 + 0.35);
      });
    } else if (type === 'powerup') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(350, now);
      osc.frequency.exponentialRampToValueAtTime(950, now + 0.22);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.linearRampToValueAtTime(0, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.22);
    } else if (type === 'meow') {
      // Âm thanh tiếng mèo kêu Meo Meo Scratch chuẩn
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, now);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.type = 'triangle';
      // Luyến âm từ thấp lên cao rồi lượn nhẹ xuống
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(840, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.42);

      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.28, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

      osc.start(now);
      osc.stop(now + 0.48);
    } else if (type === 'drum') {
      // Âm thanh tiếng trống nhịp điệu Scratch (Bass/Snare Punch)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(35, now + 0.14);

      gain.gain.setValueAtTime(0.45, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      osc.start(now);
      osc.stop(now + 0.18);

      // Thêm tiếng snap của dùi trống tạo âm sắc đanh, vui tai
      try {
        const snapOsc = ctx.createOscillator();
        const snapGain = ctx.createGain();
        snapOsc.connect(snapGain);
        snapGain.connect(ctx.destination);
        snapOsc.type = 'sine';
        snapOsc.frequency.setValueAtTime(450, now);
        snapOsc.frequency.exponentialRampToValueAtTime(70, now + 0.05);
        snapGain.gain.setValueAtTime(0.3, now);
        snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        snapOsc.start(now);
        snapOsc.stop(now + 0.05);
      } catch {}
    } else if (type === 'celebrate') {
      // Âm thanh chúc mừng ăn mừng (Fanfare & Arpeggio Chime) kéo dài ~2.4 giây
      // 1. Giai điệu kèn lệnh ăn mừng (Trumpet Fanfare)
      const fanfare = [
        { f: 523.25, t: 0.0, d: 0.16 }, // C5
        { f: 659.25, t: 0.16, d: 0.16 }, // E5
        { f: 783.99, t: 0.32, d: 0.22 }, // G5
        { f: 1046.50, t: 0.58, d: 0.32 }, // C6
        { f: 783.99, t: 0.92, d: 0.14 }, // G5
        { f: 1046.50, t: 1.08, d: 0.18 }, // C6
        { f: 1318.51, t: 1.28, d: 0.45 }, // E6
      ];

      fanfare.forEach(({ f, t, d }) => {
        try {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(f, now + t);
          gain.gain.setValueAtTime(0.22, now + t);
          gain.gain.linearRampToValueAtTime(0, now + t + d);
          osc.start(now + t);
          osc.stop(now + t + d);
        } catch {}
      });

      // 2. Hợp âm chúc mừng ngân vang ở cuối (Finale Chord: C5, G5, C6, E6)
      const chordNotes = [523.25, 783.99, 1046.50, 1318.51];
      const chordStart = 1.35;
      const chordDuration = 1.05; // Ngân tới ~2.4s

      chordNotes.forEach((f) => {
        try {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, now + chordStart);
          gain.gain.setValueAtTime(0.12, now + chordStart);
          gain.gain.exponentialRampToValueAtTime(0.001, now + chordStart + chordDuration);
          osc.start(now + chordStart);
          osc.stop(now + chordStart + chordDuration);
        } catch {}
      });
    }
  } catch (e) {
    // Fail silently if audio context cannot be initialised
  }
}

export function shuffleArray<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = result[i];
    result[i] = result[j];
    result[j] = temp;
  }
  return result;
}
