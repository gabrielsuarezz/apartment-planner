import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sound, synth } from '../../src/engine/sound';
import type { SoundName } from '../../src/engine/sound';

const NAMES: SoundName[] = ['pick', 'drop', 'place', 'rotate', 'swap', 'remove', 'undo', 'door', 'snap', 'warn', 'click'];

describe('sound without Web Audio', () => {
  it('starts unmuted and plays every sound without throwing', () => {
    expect((globalThis as { AudioContext?: unknown }).AudioContext).toBeUndefined();
    expect(sound.isMuted()).toBe(false);
    for (const name of NAMES) {
      expect(() => sound.play(name)).not.toThrow();
      expect(() => sound.play(name)).not.toThrow(); // a quick repeat, too
    }
  });
  it('round-trips the mute setting', () => {
    sound.setMuted(true);
    expect(sound.isMuted()).toBe(true);
    for (const name of NAMES) expect(() => sound.play(name)).not.toThrow();
    sound.setMuted(false);
    expect(sound.isMuted()).toBe(false);
  });
});

// A stand-in for Web Audio that records what a sound schedules.
interface ParamEvent { kind: 'set' | 'linear' | 'exp'; value: number; time: number }

class FakeParam {
  events: ParamEvent[] = [];
  constructor(public value: number) {}
  setValueAtTime(value: number, time: number) {
    this.events.push({ kind: 'set', value, time });
    return this;
  }
  linearRampToValueAtTime(value: number, time: number) {
    this.events.push({ kind: 'linear', value, time });
    return this;
  }
  exponentialRampToValueAtTime(value: number, time: number) {
    if (!(value > 0)) throw new RangeError('an exponential ramp needs a positive target');
    this.events.push({ kind: 'exp', value, time });
    return this;
  }
}

class FakeNode {
  outputs = new Set<FakeNode>();
  disconnected = false;
  constructor(ctx: FakeContext) {
    ctx.nodes.push(this);
  }
  connect<T extends FakeNode>(dest: T): T {
    this.outputs.add(dest);
    return dest;
  }
  disconnect() {
    this.outputs.clear();
    this.disconnected = true;
  }
}

class FakeSource extends FakeNode {
  startedAt?: number;
  stoppedAt?: number;
  onended: (() => void) | null = null;
  start(when = 0) {
    if (this.startedAt !== undefined) throw new Error('started twice');
    this.startedAt = when;
  }
  stop(when = 0) {
    if (this.startedAt === undefined) throw new Error('stopped before it started');
    this.stoppedAt = when;
  }
}

class FakeOscillator extends FakeSource {
  type = 'sine';
  frequency = new FakeParam(440);
}

class FakeBuffer {
  private data: Float32Array;
  constructor(readonly numberOfChannels: number, readonly length: number, readonly sampleRate: number) {
    this.data = new Float32Array(length);
  }
  get duration() {
    return this.length / this.sampleRate;
  }
  getChannelData() {
    return this.data;
  }
}

class FakeBufferSource extends FakeSource {
  buffer: FakeBuffer | null = null;
  offset = 0;
  start(when = 0, offset = 0) {
    super.start(when);
    this.offset = offset;
  }
}

class FakeGain extends FakeNode {
  gain = new FakeParam(1);
}

class FakeFilter extends FakeNode {
  type = 'lowpass';
  frequency = new FakeParam(350);
  Q = new FakeParam(1);
}

class FakeContext {
  static made: FakeContext[] = [];
  nodes: FakeNode[] = [];
  sampleRate = 48000;
  currentTime = 0;
  state = 'running';
  resumes = 0;
  destination: FakeNode;
  constructor() {
    this.destination = new FakeNode(this);
    FakeContext.made.push(this);
  }
  createOscillator() {
    return new FakeOscillator(this);
  }
  createGain() {
    return new FakeGain(this);
  }
  createBiquadFilter() {
    return new FakeFilter(this);
  }
  createBufferSource() {
    return new FakeBufferSource(this);
  }
  createBuffer(channels: number, length: number, rate: number) {
    return new FakeBuffer(channels, length, rate);
  }
  resume() {
    this.resumes++;
    this.state = 'running';
    return Promise.resolve();
  }
}

const render = (ctx: FakeContext, name: SoundName, at: number) =>
  synth(ctx as unknown as BaseAudioContext, ctx.destination as unknown as AudioNode, name, at);

describe('synth', () => {
  it.each(NAMES)('schedules %s briefly, silent at both ends, and lets go of its nodes after', (name) => {
    const ctx = new FakeContext();
    const at = 3;
    const len = render(ctx, name, at);
    expect(len).toBeGreaterThan(0.02);
    expect(len).toBeLessThan(0.35);

    const made = ctx.nodes.filter((n) => n !== ctx.destination);
    const sources = made.filter((n): n is FakeSource => n instanceof FakeSource);
    expect(sources.length).toBeGreaterThan(0);
    for (const s of sources) {
      expect(s.startedAt).toBeGreaterThanOrEqual(at);
      expect(s.stoppedAt).toBeLessThanOrEqual(at + len + 1e-9);
    }
    expect(Math.max(...sources.map((s) => s.stoppedAt ?? 0))).toBeCloseTo(at + len, 9);
    for (const g of made.filter((n): n is FakeGain => n instanceof FakeGain)) {
      const ev = g.gain.events;
      expect(ev[0]).toMatchObject({ kind: 'set', value: 0 });
      expect(ev[0].time).toBeGreaterThanOrEqual(at);
      expect(ev[ev.length - 1].value).toBe(0);
    }
    expect(made.some((n) => n.outputs.has(ctx.destination))).toBe(true);

    for (const s of sources) s.onended?.();
    expect(made.every((n) => n.disconnected)).toBe(true);
  });

  it('varies pitch and level by at most 5 percent', () => {
    const run = (r: number) => {
      const spy = vi.spyOn(Math, 'random').mockReturnValue(r);
      const ctx = new FakeContext();
      render(ctx, 'swap', 0);
      spy.mockRestore();
      const gains = ctx.nodes.filter((n): n is FakeGain => n instanceof FakeGain);
      const oscs = ctx.nodes.filter((n): n is FakeOscillator => n instanceof FakeOscillator);
      return {
        level: Math.max(...gains.flatMap((g) => g.gain.events.map((e) => e.value))),
        pitch: oscs[0].frequency.events[0].value
      };
    };
    const mid = run(0.5);
    const low = run(0), high = run(0.999999);
    for (const x of [low, high]) {
      expect(Math.abs(x.level / mid.level - 1)).toBeLessThanOrEqual(0.05 + 1e-9);
      expect(Math.abs(x.pitch / mid.pitch - 1)).toBeLessThanOrEqual(0.05 + 1e-9);
    }
    expect(high.level).toBeGreaterThan(low.level);
    expect(high.pitch).toBeGreaterThan(low.pitch);
  });
});

describe('sound.play with Web Audio', () => {
  let now = 1000;
  beforeEach(() => {
    vi.resetModules();
    FakeContext.made.length = 0;
    now = 1000;
    vi.stubGlobal('AudioContext', FakeContext);
    vi.spyOn(performance, 'now').mockImplementation(() => now);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  // a fresh copy of the module, with no context yet
  const fresh = async () => (await import('../../src/engine/sound')).sound;
  const nodeCount = () => FakeContext.made[0].nodes.length;

  it('opens one context on the first play and drops repeats of a sound within 35 ms', async () => {
    const s = await fresh();
    expect(FakeContext.made).toHaveLength(0);
    s.play('rotate');
    expect(FakeContext.made).toHaveLength(1);
    const first = nodeCount();
    s.play('rotate');
    expect(nodeCount()).toBe(first);
    s.play('snap'); // a different sound still plays
    const second = nodeCount();
    expect(second).toBeGreaterThan(first);
    now += 20;
    s.play('rotate');
    expect(nodeCount()).toBe(second);
    now += 20;
    s.play('rotate');
    expect(nodeCount()).toBeGreaterThan(second);
    expect(FakeContext.made).toHaveLength(1);
  });

  it('opens nothing and plays nothing while muted', async () => {
    const s = await fresh();
    s.setMuted(true);
    for (const name of NAMES) s.play(name);
    expect(FakeContext.made).toHaveLength(0);
    s.setMuted(false);
    s.play('click');
    expect(FakeContext.made).toHaveLength(1);
  });

  it('resumes a suspended context and lets only one sound wait for it', async () => {
    class Blocked extends FakeContext {
      state = 'suspended';
      resume() {
        this.resumes++;
        return new Promise<void>(() => {});
      }
    }
    vi.stubGlobal('AudioContext', Blocked);
    const s = await fresh();
    s.play('pick');
    const ctx = FakeContext.made[0];
    expect(ctx.resumes).toBe(1);
    const waiting = ctx.nodes.length;
    s.play('drop');
    s.play('swap');
    expect(ctx.resumes).toBe(3);
    expect(ctx.nodes.length).toBe(waiting); // no pile of sounds to burst out at once later
    ctx.state = 'running';
    s.play('drop');
    expect(ctx.nodes.length).toBeGreaterThan(waiting);
  });
});
