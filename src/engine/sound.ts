/* Soft interface sounds for decorating, made with Web Audio rather than audio files. Each sound
   is a few short parts (a sine, often gliding in pitch, or a puff of filtered pink noise), each
   with a quick rise and an exponential fall, so they read as small knocks, pops and plucks
   rather than beeps. Everything goes through one master gain and a gentle low-pass. `synth`
   schedules a sound on any context, live or offline, which is also how the sounds are measured. */

export type SoundName = 'pick' | 'drop' | 'place' | 'rotate' | 'swap' | 'remove' | 'undo' | 'door' | 'snap' | 'warn' | 'click';

/** Output level: the loudest sounds peak near -12 dBFS. */
const MASTER = 0.43;
/** Corner of the master low-pass, in Hz. */
const LOWPASS = 5000;
/** How far ahead of the clock a live sound starts, so its first milliseconds are never cut, in seconds. */
const LEAD = 0.02;
/** Plays of one sound closer together than this are dropped, in milliseconds. */
const REPEAT_MS = 35;
/** Random spread per play, as a fraction, so repeats do not sound mechanical. */
const PITCH_SPREAD = 0.04;
const LEVEL_SPREAD = 0.05;

/** Each sound's level at the synth output; the parts inside a sound are relative to it. Tuned by
    measurement so the sounds feel equally loud: low thuds peak higher than bright plucks, since
    ears (and small speakers) hear less of them. rotate sits a little under the rest because it
    repeats; snap and click are meant to be quiet. */
const LEVEL: Record<SoundName, number> = {
  pick: 0.41,
  drop: 0.475,
  place: 0.47,
  rotate: 0.4,
  swap: 0.43,
  remove: 0.355,
  undo: 0.57,
  door: 0.45,
  snap: 0.12,
  warn: 0.49,
  click: 0.11
};

/** One play of one sound: where it goes, its random variation, and what to clean up after it. */
interface Voice {
  ctx: BaseAudioContext;
  out: AudioNode;
  /** when the sound starts */
  t: number;
  pitch: number;
  level: number;
  nodes: AudioNode[];
  sources: number;
  /** when the last part falls silent */
  end: number;
}

interface Shape {
  /** delay after the sound starts, in seconds */
  at?: number;
  /** peak, relative to the sound's level */
  peak: number;
  /** rise time, and fall time down to -60 dB, in seconds */
  attack: number;
  decay: number;
}

interface TonePart extends Shape {
  /** pitch in Hz, gliding to `to` over `glide` seconds (by default the whole part) */
  f: number;
  to?: number;
  glide?: number;
}

interface NoisePart extends Shape {
  filter: BiquadFilterType;
  /** filter frequency in Hz, sweeping to `to` over the part */
  f: number;
  to?: number;
  /** a plain Q for band-pass; a resonance in dB for low-pass */
  q: number;
}

const vary = (spread: number) => 1 + (Math.random() * 2 - 1) * spread;

// Silent until `t`, up to `peak` over `attack`, down exponentially to -60 dB over `decay`, then
// closed to zero. Returns when it is silent.
function envelope(p: AudioParam, t: number, peak: number, attack: number, decay: number): number {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + attack);
  p.exponentialRampToValueAtTime(peak * 0.001, t + attack + decay);
  p.linearRampToValueAtTime(0, t + attack + decay + 0.005);
  return t + attack + decay + 0.005;
}

// Stops a started source once it is silent; when the voice's last source ends, every node made
// for the voice is disconnected so long sessions do not pile up nodes.
function finish(v: Voice, src: AudioScheduledSourceNode, end: number): void {
  v.nodes.push(src);
  v.sources++;
  src.onended = () => {
    src.onended = null;
    if (--v.sources === 0) for (const n of v.nodes.splice(0)) n.disconnect();
  };
  src.stop(end);
  v.end = Math.max(v.end, end);
}

function tone(v: Voice, o: TonePart): void {
  const t = v.t + (o.at ?? 0);
  const osc = v.ctx.createOscillator(); // a sine
  osc.frequency.setValueAtTime(o.f * v.pitch, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to * v.pitch, t + (o.glide ?? o.attack + o.decay));
  const g = v.ctx.createGain();
  g.gain.value = 0;
  const end = envelope(g.gain, t, o.peak * v.level, o.attack, o.decay);
  osc.connect(g).connect(v.out);
  v.nodes.push(g);
  osc.start(t);
  finish(v, osc, end);
}

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

// Half a second of pink noise per context (softer and warmer than white), the same every time;
// each part starts at a random spot in it. Paul Kellet's economy filter over a small xorshift.
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let b = noiseBuffers.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.5), ctx.sampleRate);
    const d = b.getChannelData(0);
    let s = 0x2f6b5a1d, p0 = 0, p1 = 0, p2 = 0, max = 0;
    for (let i = -2048; i < d.length; i++) {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      const white = (s >>> 0) / 2147483648 - 1;
      p0 = 0.99765 * p0 + white * 0.099046;
      p1 = 0.963 * p1 + white * 0.2965164;
      p2 = 0.57 * p2 + white * 1.0526913;
      if (i < 0) continue; // let the filters settle first
      d[i] = p0 + p1 + p2 + white * 0.1848;
      max = Math.max(max, Math.abs(d[i]));
    }
    for (let i = 0; i < d.length; i++) d[i] /= max;
    noiseBuffers.set(ctx, b);
  }
  return b;
}

function noise(v: Voice, o: NoisePart): void {
  const t = v.t + (o.at ?? 0);
  const buffer = noiseBuffer(v.ctx);
  const src = v.ctx.createBufferSource();
  src.buffer = buffer;
  const bq = v.ctx.createBiquadFilter();
  bq.type = o.filter;
  bq.Q.value = o.q;
  bq.frequency.setValueAtTime(o.f * v.pitch, t);
  if (o.to) bq.frequency.exponentialRampToValueAtTime(o.to * v.pitch, t + o.attack + o.decay);
  const g = v.ctx.createGain();
  g.gain.value = 0;
  const end = envelope(g.gain, t, o.peak * v.level, o.attack, o.decay);
  src.connect(bq).connect(g).connect(v.out);
  v.nodes.push(bq, g);
  src.start(t, Math.random() * Math.max(0, buffer.duration - (end - t) - 0.01));
  finish(v, src, end);
}

// A soft pluck: a sine with quieter, quicker harmonics above it and a tiny noise strike.
function pluck(v: Voice, at: number, f: number, decay: number): void {
  tone(v, { at, f, peak: 0.75, attack: 0.003, decay });
  tone(v, { at, f: f * 2, peak: 0.2, attack: 0.002, decay: decay * 0.45 });
  tone(v, { at, f: f * 3, peak: 0.08, attack: 0.0015, decay: decay * 0.22 });
  noise(v, { at, filter: 'bandpass', f: f * 2.2, q: 1.4, peak: 0.3, attack: 0.0008, decay: 0.012 });
}

// A low knock on wood: a falling sine, an inharmonic partial for the wood, and a muffled tap.
function tap(v: Voice, at: number, f: number): void {
  tone(v, { at, f, to: f * 0.86, glide: 0.04, peak: 1, attack: 0.0025, decay: 0.09 });
  tone(v, { at, f: f * 2.76, peak: 0.45, attack: 0.0015, decay: 0.04 });
  noise(v, { at, filter: 'bandpass', f: 700, q: 1, peak: 0.8, attack: 0.0008, decay: 0.015 });
}

const RECIPES: Record<SoundName, (v: Voice) => void> = {
  // A small soft pop that rises: a sine chirping upward, a little of its octave, a felt tick.
  pick(v) {
    tone(v, { f: 300, to: 560, glide: 0.06, peak: 1, attack: 0.004, decay: 0.11 });
    tone(v, { f: 600, to: 1120, glide: 0.06, peak: 0.15, attack: 0.003, decay: 0.05 });
    noise(v, { filter: 'bandpass', f: 1200, q: 0.9, peak: 0.6, attack: 0.001, decay: 0.02 });
  },
  // Furniture set down on carpet: a falling sine body, a short knock above it that small
  // speakers can carry, and a muffled puff.
  drop(v) {
    tone(v, { f: 190, to: 88, glide: 0.09, peak: 0.75, attack: 0.003, decay: 0.17 });
    tone(v, { f: 380, to: 250, glide: 0.04, peak: 0.75, attack: 0.002, decay: 0.08 });
    noise(v, { filter: 'bandpass', f: 500, q: 0.8, peak: 0.6, attack: 0.0015, decay: 0.06 });
  },
  // The drop, then a faint rising sparkle of three soft notes.
  place(v) {
    RECIPES.drop(v);
    [783.99, 1046.5, 1318.51].forEach((f, i) => tone(v, { at: 0.05 + i * 0.035, f, peak: 0.09, attack: 0.004, decay: 0.15 }));
  },
  // A tiny wooden tick: a short sine with a wood-like partial above it and a click of noise.
  rotate(v) {
    tone(v, { f: 960, to: 820, glide: 0.012, peak: 1, attack: 0.0012, decay: 0.04 });
    tone(v, { f: 2650, to: 2260, glide: 0.012, peak: 0.22, attack: 0.0008, decay: 0.015 });
    noise(v, { filter: 'bandpass', f: 1800, q: 1.2, peak: 0.8, attack: 0.0005, decay: 0.01 });
  },
  // Two soft plucks, rising a fifth.
  swap(v) {
    pluck(v, 0, 523.25, 0.1);
    pluck(v, 0.08, 783.99, 0.13);
  },
  // A soft pop that falls, with a little air sweeping down behind it.
  remove(v) {
    tone(v, { f: 560, to: 230, glide: 0.1, peak: 1, attack: 0.003, decay: 0.12 });
    tone(v, { f: 1120, to: 460, glide: 0.1, peak: 0.14, attack: 0.002, decay: 0.045 });
    noise(v, { filter: 'bandpass', f: 2400, to: 900, q: 0.8, peak: 0.45, attack: 0.006, decay: 0.14 });
  },
  // A short soft whoosh that darkens as it goes and lands on a gentle tock.
  undo(v) {
    noise(v, { filter: 'bandpass', f: 1100, to: 600, q: 1, peak: 2, attack: 0.04, decay: 0.12 });
    tone(v, { at: 0.075, f: 392, to: 350, glide: 0.03, peak: 0.7, attack: 0.002, decay: 0.07 });
  },
  // A soft low whump: a slow-starting sine sinking in pitch, a partial above it, and a push of air.
  door(v) {
    tone(v, { f: 135, to: 68, glide: 0.14, peak: 0.8, attack: 0.012, decay: 0.24 });
    tone(v, { f: 270, to: 175, glide: 0.08, peak: 0.7, attack: 0.008, decay: 0.12 });
    noise(v, { filter: 'bandpass', f: 420, to: 200, q: 0.7, peak: 0.9, attack: 0.02, decay: 0.18 });
  },
  // A very quiet, very short high click.
  snap(v) {
    tone(v, { f: 2100, to: 1850, glide: 0.008, peak: 1, attack: 0.0006, decay: 0.02 });
    noise(v, { filter: 'bandpass', f: 3200, q: 1.6, peak: 1, attack: 0.0003, decay: 0.005 });
  },
  // Two soft low knocks, the second a step lower: a nudge, not an alarm.
  warn(v) {
    tap(v, 0, 220);
    tap(v, 0.12, 196);
  },
  // Barely there: a soft, short tup.
  click(v) {
    tone(v, { f: 880, to: 740, glide: 0.01, peak: 1, attack: 0.001, decay: 0.025 });
    noise(v, { filter: 'bandpass', f: 1800, q: 0.7, peak: 0.5, attack: 0.0004, decay: 0.004 });
  }
};

/** Schedules one sound on any audio context (live or offline) into `out`, starting at time `at`. Returns its length in seconds. */
export function synth(ctx: BaseAudioContext, out: AudioNode, name: SoundName, at: number): number {
  const v: Voice = { ctx, out, t: at, pitch: vary(PITCH_SPREAD), level: LEVEL[name] * vary(LEVEL_SPREAD), nodes: [], sources: 0, end: at };
  RECIPES[name](v);
  return v.end - at;
}

/** Builds the shared output on a context, the master gain into a gentle low-pass into `dest`, and
    returns the node sounds go into. `sound.play` makes one for its own context; offline renders
    can use it to hear exactly what plays. */
export function createMaster(ctx: BaseAudioContext, dest: AudioNode = ctx.destination): AudioNode {
  const gain = ctx.createGain();
  gain.gain.value = MASTER;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = LOWPASS;
  lp.Q.value = -3; // in dB for this filter type: a Butterworth slope with no bump at the corner
  gain.connect(lp).connect(dest);
  return gain;
}

type Live = { ctx: AudioContext; input: AudioNode };

let muted = false;
let live: Live | null = null;
let broken = false;
// One sound may wait for a context that is starting; more would all burst out at once when it does.
let waiting = false;
const lastPlayed = new Map<SoundName, number>();

// The live context, made on the first unmuted play (inside a pointer or key event, so browsers
// let it start). Null where there is no Web Audio.
function open(): Live | null {
  if (live && live.ctx.state !== 'closed') return live;
  if (broken) return null;
  const g = globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext };
  const AC = g.AudioContext ?? g.webkitAudioContext;
  if (!AC) return null;
  try {
    // Safari 17+: mix with whatever else is playing instead of pausing it, like other interface sounds.
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'ambient';
  } catch {
    // not supported; the default is fine
  }
  try {
    const ctx = new AC({ latencyHint: 'interactive' });
    live = { ctx, input: createMaster(ctx) };
    waiting = false;
  } catch {
    broken = true;
    return null;
  }
  return live;
}

export const sound = {
  /** Plays now. Silently does nothing when muted, when Web Audio is unavailable (Node, old browsers), or when the same sound played under 35 ms ago. */
  play(name: SoundName): void {
    if (muted) return;
    try {
      const now = performance.now();
      const prev = lastPlayed.get(name);
      if (prev !== undefined && now - prev < REPEAT_MS) return;
      const a = open();
      if (!a) return;
      const { ctx } = a;
      if (ctx.state === 'running') waiting = false;
      else {
        ctx.resume().catch(() => {});
        if (waiting) return;
        waiting = true;
      }
      lastPlayed.set(name, now);
      synth(ctx, a.input, name, ctx.currentTime + LEAD);
    } catch {
      // A sound is never worth breaking the interaction that asked for it.
    }
  },
  /**
   * Opens the audio device ahead of time, while nothing else is happening, and starts it on the
   * first click or key. Opening it takes Windows about a fifth of a second, which would otherwise
   * stall the first click on the floor.
   */
  warm(): void {
    if (typeof window === 'undefined') return;
    try {
      const a = open();
      if (!a || a.ctx.state === 'running') return;
      const start = () => { a.ctx.resume().catch(() => {}); };
      window.addEventListener('pointerdown', start, { capture: true, once: true });
      window.addEventListener('keydown', start, { capture: true, once: true });
    } catch {
      // Sound simply opens on first use instead.
    }
  },
  setMuted(m: boolean): void {
    muted = m;
  },
  isMuted(): boolean {
    return muted;
  }
};
