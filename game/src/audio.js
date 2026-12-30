// WebAudio synth sound — no audio files. Sliding granite (filtered noise whose gain
// follows stone speed), stone clack, broom swish, crowd cheer, UI click. Muted until
// the first user gesture creates the context (browser autoplay rules).

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.slideGain = null;
  }

  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    // Looping noise buffer shared by slide / sweep / cheer.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buf;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    this.slideGain = ctx.createGain();
    this.slideGain.gain.value = 0;
    src.connect(filter).connect(this.slideGain).connect(ctx.destination);
    src.start();
  }

  setSlide(speed) {
    if (!this.ctx || !this.slideGain) return;
    const target = this.muted ? 0 : Math.min(0.16, speed * 0.016);
    this.slideGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }

  burst(freq, gain, dur, type = 'bandpass') {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type; filter.frequency.value = freq; filter.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    src.connect(filter).connect(g).connect(ctx.destination);
    src.start(); src.stop(ctx.currentTime + dur + 0.05);
  }

  clack(impact) { // granite on granite: short bright crack, louder with impact
    this.burst(2400, Math.min(0.5, 0.12 + impact * 0.09), 0.14, 'highpass');
    this.burst(900, Math.min(0.3, impact * 0.05), 0.2);
  }

  swish() { this.burst(1500, 0.10, 0.22); } // broom on ice
  click() { this.burst(1800, 0.06, 0.06, 'highpass'); }

  cheer(big = false) { // crowd swell after a score
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 800; filter.Q.value = 0.4;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(big ? 0.28 : 0.15, t + 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, t + (big ? 2.4 : 1.4));
    src.connect(filter).connect(g).connect(ctx.destination);
    src.start(); src.stop(t + 2.6);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.setSlide(0);
    return this.muted;
  }
}
