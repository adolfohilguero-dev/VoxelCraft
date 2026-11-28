// Todo se sintetiza con WebAudio: cero archivos de audio.
export class Sfx {
  constructor() { this.ctx = null; this.vol = .6; this.musicOn = true; }
  init() {
    if (this.ctx) return;
    const C = window.AudioContext || window.webkitAudioContext;
    this.ctx = new C();
    this.master = this.ctx.createGain(); this.master.gain.value = this.vol; this.master.connect(this.ctx.destination);
    this.mus = this.ctx.createGain(); this.mus.gain.value = this.musicOn ? 1 : 0; this.mus.connect(this.master);
    const n = this.ctx.sampleRate; this.buf = this.ctx.createBuffer(1, n, n);
    const d = this.buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.music();
  }
  setVol(v) { this.vol = v; if (this.ctx) this.master.gain.value = v; }
  setMusic(b) { this.musicOn = b; if (this.ctx) this.mus.gain.value = b ? 1 : 0; }
  noise(dur, [type, f], vol) {
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(); s.buffer = this.buf;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f * (.9 + Math.random() * .2); fl.Q.value = 1.2;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur);
  }
  tone(f, dur, type, vol, to) {
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur);
  }
  dig(s) { if (!this.ctx) return; this.noise(.22, s, .9); this.tone(90, .12, 'square', .12, 50); }
  place(s) { if (!this.ctx) return; this.noise(.1, s, .7); this.tone(140, .1, 'triangle', .3, 80); }
  step(s) { if (!this.ctx) return; this.noise(.06, s, .25); }
  jump() { if (!this.ctx) return; this.tone(220, .12, 'sine', .1, 330); }
  click() { if (!this.ctx) return; this.tone(500, .05, 'square', .06, 380); }
  music() {
    const scale = [0, 2, 4, 7, 9];
    const play = () => {
      if (this.musicOn && Math.random() < .7) {
        const f = 220 * Math.pow(2, scale[Math.floor(Math.random() * 5)] / 12) * (Math.random() < .3 ? 2 : 1);
        const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.07, t + 1.5); g.gain.linearRampToValueAtTime(0, t + 5);
        o.connect(g); g.connect(this.mus); o.start(t); o.stop(t + 5);
      }
      setTimeout(play, 2500 + Math.random() * 4000);
    };
    play();
  }
}
