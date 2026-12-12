// Synthesised sound effects — no audio files, everything is oscillators
// and filtered noise shaped on the fly, so the game stays fully offline.
// The context is created lazily on the first user gesture (browser policy)
// and every call is a safe no-op until then, which also keeps screenshot
// mode silent.

export class SoundBank {
  constructor() {
    this.context = null;
    this.muted = false;
  }

  unlock() {
    if (!this.context) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (AudioCtor) this.context = new AudioCtor();
    }
    if (this.context && this.context.state === 'suspended') this.context.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone({ freq, endFreq = null, type = 'sine', seconds = 0.15, volume = 0.16, delay = 0 }) {
    if (!this.context || this.muted) return;
    const ctx = this.context;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  noise({ seconds = 0.18, volume = 0.12, delay = 0, lowpass = 900 }) {
    if (!this.context || this.muted) return;
    const ctx = this.context;
    const start = ctx.currentTime + delay;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(start);
  }

  step() { this.noise({ seconds: 0.07, volume: 0.045, lowpass: 620 }); }
  bump() { this.tone({ freq: 92, endFreq: 58, type: 'triangle', seconds: 0.11, volume: 0.14 }); }
  dash() { this.noise({ seconds: 0.22, volume: 0.09, lowpass: 1800 }); }
  ember() {
    this.tone({ freq: 880, seconds: 0.12, volume: 0.1 });
    this.tone({ freq: 1318, seconds: 0.16, volume: 0.09, delay: 0.06 });
  }
  oil() { this.tone({ freq: 523, endFreq: 784, type: 'triangle', seconds: 0.22, volume: 0.12 }); }
  key() {
    [659, 880, 1174].forEach((freq, i) => this.tone({ freq, seconds: 0.2, volume: 0.12, delay: i * 0.09 }));
  }
  gateOpen() {
    [392, 523, 659, 784].forEach((freq, i) => this.tone({ freq, type: 'triangle', seconds: 0.42, volume: 0.13, delay: i * 0.11 }));
    this.noise({ seconds: 0.5, volume: 0.05, lowpass: 420 });
  }
  locked() { this.tone({ freq: 196, endFreq: 147, type: 'square', seconds: 0.16, volume: 0.06 }); }
  hurt() {
    this.tone({ freq: 330, endFreq: 110, type: 'sawtooth', seconds: 0.28, volume: 0.13 });
    this.noise({ seconds: 0.2, volume: 0.1, lowpass: 700 });
  }
  shadeNear() { this.tone({ freq: 1174, endFreq: 880, seconds: 0.3, volume: 0.035 }); }
  levelClear() {
    [523, 659, 784, 1046].forEach((freq, i) => this.tone({ freq, seconds: 0.34, volume: 0.12, delay: i * 0.12 }));
  }
  victory() {
    [523, 659, 784, 1046, 784, 1046, 1318].forEach((freq, i) =>
      this.tone({ freq, type: 'triangle', seconds: 0.44, volume: 0.13, delay: i * 0.16 }));
  }
  gameOver() {
    [392, 330, 262, 196].forEach((freq, i) =>
      this.tone({ freq, type: 'triangle', seconds: 0.5, volume: 0.12, delay: i * 0.22 }));
  }
}
