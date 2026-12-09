// sound.js — a tiny WebAudio synthesiser for game feedback. No audio files:
// every sound is generated from oscillators + noise, so the game stays
// dependency-free. The AudioContext is created lazily on the first user gesture
// (browser autoplay policy) and can be muted (persisted to localStorage).

const MUTE_KEY = 'hexic.muted';

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.volume = 0.5;
    try { this.muted = localStorage.getItem(MUTE_KEY) === '1'; } catch { /* no storage */ }
  }

  // Create/resume the context. Call from a user-gesture handler.
  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AC = (typeof window !== 'undefined') &&
        (window.AudioContext || window.webkitAudioContext);
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(this.ctx.destination);
      } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* ignore */ }
    if (this.master) this.master.gain.value = m ? 0 : this.volume;
  }

  toggleMute() { this.setMuted(!this.muted); return this.muted; }

  get ready() { return !this.muted && this.ctx && this.master; }

  // ---- synth primitives ----

  // A single oscillator note with an attack/decay envelope and optional glide.
  tone({ freq = 440, dur = 0.2, type = 'sine', gain = 0.3, attack = 0.005,
         slideTo = null, delay = 0 } = {}) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  // A burst of filtered white noise.
  noise({ dur = 0.2, gain = 0.3, filterFreq = 1000, filterType = 'lowpass',
          q = 1, delay = 0 } = {}) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime + delay;
    const n = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter); filter.connect(g); g.connect(this.master);
    src.start(t0);
  }

  // Semitones above A4 (440 Hz) -> frequency.
  static f(semi) { return 440 * Math.pow(2, semi / 12); }

  // ---- game sounds ----

  // Cursor move tick (§3.2).
  tick() {
    this.tone({ freq: SoundEngine.f(19), dur: 0.045, type: 'sine', gain: 0.12 });
  }

  // Rotation whoosh (§3.3).
  rotate() {
    this.noise({ dur: 0.12, gain: 0.10, filterFreq: 900, filterType: 'bandpass', q: 0.8 });
    this.tone({ freq: SoundEngine.f(12), slideTo: SoundEngine.f(17), dur: 0.10,
                type: 'triangle', gain: 0.10 });
  }

  // Failed rotation: dull thud.
  fail() {
    this.tone({ freq: SoundEngine.f(-12), slideTo: SoundEngine.f(-19), dur: 0.18,
                type: 'sine', gain: 0.18 });
  }

  // Cluster clear. `size` (3..7) and `cascade` (0-based) raise the pitch.
  match(size = 3, cascade = 0) {
    const base = 12 + Math.min(6, size - 3) * 2 + cascade * 3; // rising with size+cascade
    const chord = [0, 4, 7]; // major triad
    chord.forEach((semi, i) => {
      this.tone({ freq: SoundEngine.f(base + semi), dur: 0.22, type: 'triangle',
                  gain: 0.16, delay: i * 0.012 });
    });
    this.noise({ dur: 0.10, gain: 0.06, filterFreq: 2400, filterType: 'highpass' });
  }

  // Bonus trio: bright major chord.
  trio() {
    [0, 4, 7, 12].forEach((semi, i) => {
      this.tone({ freq: SoundEngine.f(16 + semi), dur: 0.3, type: 'triangle',
                  gain: 0.15, delay: i * 0.03 });
    });
  }

  // Flower formation: rising sparkle arpeggio.
  flower() {
    [0, 4, 7, 12, 16, 19].forEach((semi, i) => {
      this.tone({ freq: SoundEngine.f(12 + semi), dur: 0.18, type: 'sine',
                  gain: 0.14, delay: i * 0.045 });
    });
    this.noise({ dur: 0.4, gain: 0.05, filterFreq: 5000, filterType: 'highpass', delay: 0.1 });
  }

  // Pearl formation: deep shimmering chord.
  pearl() {
    [0, 7, 12, 19].forEach((semi) => {
      this.tone({ freq: SoundEngine.f(semi), dur: 0.9, type: 'sine', gain: 0.12 });
      this.tone({ freq: SoundEngine.f(semi + 12), dur: 0.9, type: 'sine', gain: 0.05 });
    });
  }

  // Bomb countdown tick.
  bombTick() {
    this.tone({ freq: SoundEngine.f(-5), dur: 0.06, type: 'square', gain: 0.10 });
  }

  // Bomb explosion: noise blast + low boom.
  explode() {
    this.noise({ dur: 0.5, gain: 0.4, filterFreq: 400, filterType: 'lowpass' });
    this.tone({ freq: 120, slideTo: 30, dur: 0.5, type: 'sawtooth', gain: 0.3 });
    this.tone({ freq: 60, slideTo: 25, dur: 0.6, type: 'sine', gain: 0.3 });
  }

  // Level up: rising fanfare.
  levelUp() {
    [0, 4, 7, 12, 16, 19, 24].forEach((semi, i) => {
      this.tone({ freq: SoundEngine.f(semi), dur: 0.25, type: 'triangle',
                  gain: 0.16, delay: i * 0.07 });
    });
  }

  // Game over: descending minor.
  gameOver() {
    [0, -3, -7, -12].forEach((semi, i) => {
      this.tone({ freq: SoundEngine.f(semi), dur: 0.4, type: 'sine',
                  gain: 0.16, delay: i * 0.18 });
    });
  }

  // Victory fanfare.
  win() {
    [0, 4, 7, 12, 7, 12, 16, 19].forEach((semi, i) => {
      this.tone({ freq: SoundEngine.f(semi), dur: 0.3, type: 'triangle',
                  gain: 0.16, delay: i * 0.10 });
    });
    this.noise({ dur: 0.6, gain: 0.06, filterFreq: 4000, filterType: 'highpass', delay: 0.2 });
  }

  // Timed clock warning cue (§9.2).
  clockWarning() {
    this.tone({ freq: SoundEngine.f(12), dur: 0.09, type: 'square', gain: 0.12 });
    this.tone({ freq: SoundEngine.f(12), dur: 0.09, type: 'square', gain: 0.12, delay: 0.14 });
  }

  // Survival lock sweep: icy descending shimmer.
  lockSweep() {
    this.noise({ dur: 0.5, gain: 0.10, filterFreq: 3000, filterType: 'highpass' });
    this.tone({ freq: SoundEngine.f(19), slideTo: SoundEngine.f(0), dur: 0.5,
                type: 'sine', gain: 0.10 });
  }

  // Small pop (piece removal / victory collapse).
  pop(pitch = 0) {
    this.tone({ freq: SoundEngine.f(12 + pitch), slideTo: SoundEngine.f(19 + pitch),
                dur: 0.08, type: 'sine', gain: 0.10 });
  }
}

export const sound = new SoundEngine();
export default sound;