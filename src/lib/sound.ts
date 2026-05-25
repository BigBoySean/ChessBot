/**
 * Sound effects, synthesized with the Web Audio API so the app ships no audio
 * assets. The AudioContext is created lazily on the first cue (after a user
 * gesture) to satisfy browser autoplay policies.
 */

export type SoundCue = 'move' | 'capture' | 'check' | 'castle' | 'promote' | 'game-end' | 'start';

let ctx: AudioContext | null = null;
let muted = false;

export function setSoundMuted(value: boolean): void {
  muted = value;
}

function getCtx(): AudioContext | null {
  try {
    if (!ctx) {
      const Ctor =
        window.AudioContext ??
        // Safari historically exposed only the prefixed constructor.
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

interface Note {
  freq: number;
  /** Offset from now, seconds. */
  at: number;
  dur: number;
  type?: OscillatorType;
  peak?: number;
}

function play(ac: AudioContext, notes: Note[]): void {
  const now = ac.currentTime;
  for (const n of notes) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = n.type ?? 'sine';
    osc.frequency.value = n.freq;
    const t = now + n.at;
    const peak = n.peak ?? 0.16;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(t);
    osc.stop(t + n.dur + 0.03);
  }
}

const CUES: Record<SoundCue, Note[]> = {
  move: [{ freq: 220, at: 0, dur: 0.08, type: 'triangle', peak: 0.13 }],
  capture: [
    { freq: 180, at: 0, dur: 0.07, type: 'square', peak: 0.1 },
    { freq: 120, at: 0.035, dur: 0.1, type: 'triangle', peak: 0.14 },
  ],
  check: [
    { freq: 660, at: 0, dur: 0.09, type: 'sine', peak: 0.14 },
    { freq: 880, at: 0.07, dur: 0.12, type: 'sine', peak: 0.12 },
  ],
  castle: [
    { freq: 200, at: 0, dur: 0.08, type: 'triangle', peak: 0.13 },
    { freq: 260, at: 0.08, dur: 0.09, type: 'triangle', peak: 0.13 },
  ],
  promote: [
    { freq: 392, at: 0, dur: 0.09, type: 'sine', peak: 0.12 },
    { freq: 523, at: 0.08, dur: 0.09, type: 'sine', peak: 0.12 },
    { freq: 659, at: 0.16, dur: 0.14, type: 'sine', peak: 0.13 },
  ],
  'game-end': [
    { freq: 523, at: 0, dur: 0.16, type: 'sine', peak: 0.12 },
    { freq: 392, at: 0.12, dur: 0.18, type: 'sine', peak: 0.12 },
    { freq: 262, at: 0.26, dur: 0.3, type: 'sine', peak: 0.13 },
  ],
  start: [
    { freq: 330, at: 0, dur: 0.1, type: 'sine', peak: 0.12 },
    { freq: 494, at: 0.09, dur: 0.16, type: 'sine', peak: 0.12 },
  ],
};

export function playCue(cue: SoundCue): void {
  if (muted) return;
  const ac = getCtx();
  if (!ac) return;
  play(ac, CUES[cue]);
}
