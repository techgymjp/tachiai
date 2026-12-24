// 音はすべてその場で合成する。静けさと衝撃の差が主役。
export class Sound {
  constructor(cfg) { this.cfg = cfg; this.ctx = null; this.on = true; }

  // 読み込み画面のあいだに、全部の音の材料を作っておく。progress は 0〜1
  async prepare(progress) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return progress(1);
    const x = this.ctx = new AC({ latencyHint: 'interactive' }), c = this.cfg;
    this.noise = this.buf(3); { const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    this.murmur = await this.voices(6, 150, 90, 320, 0.12, 0.34, 0, (u) => progress(u * 0.3));
    this.cheerBuf = await this.voices(4.2, 260, 190, 620, 0.35, 1.0, 800, (u) => progress(0.3 + u * 0.7));

    this.out = x.createGain(); this.out.gain.value = this.on ? c.master : 0;
    const comp = x.createDynamicsCompressor(); comp.threshold.value = -9; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.2;
    this.out.connect(comp).connect(x.destination);
    this.crowdG = x.createGain(); this.crowdG.gain.value = 0;
    this.play(this.murmur, this.crowdG, true); this.crowdG.connect(this.out);
    // 相手の息
    this.brF = x.createBiquadFilter(); this.brF.type = 'bandpass'; this.brF.Q.value = 0.9;
    this.brG = x.createGain(); this.brG.gain.value = 0;
    this.play(this.noise, this.brF, true); this.brF.connect(this.brG).connect(this.out);
    progress(1);
  }
  // 音を出し始める。必ずタップの中で呼ぶ（スマホの決まり）
  unlock() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); }
  pause() { if (this.ctx?.state === 'running') this.ctx.suspend().catch(() => {}); }

  buf(sec) { return this.ctx.createBuffer(1, sec * 22050 | 0, 22050); } // 軽さのため半分の細かさ
  async voices(sec, count, lo, hi, dMin, dMax, claps, step) { // 人の声の粒を重ねた、ざわめきや歓声
    const b = this.buf(sec), d = b.getChannelData(0), sr = 22050, n = d.length;
    let mark = performance.now();
    for (let v = 0; v < count; v++) {
      const f = lo + Math.random() ** 1.6 * (hi - lo), len = (dMin + Math.random() * (dMax - dMin)) * sr | 0;
      const s = Math.random() * n | 0, amp = 0.3 + Math.random() * 0.7, form = 2 + Math.random() * 4 | 0, bend = (Math.random() - 0.4) * 0.25;
      let ph = Math.random() * 6;
      for (let i = 0; i < len; i++) {
        const u = i / len, e = u * (1 - u) * 4; ph += 6.283 * f * (1 + bend * u) / sr;
        d[(s + i) % n] += amp * e * (Math.sin(ph) + 0.5 * Math.sin(ph * 2) + 0.35 * Math.sin(ph * form));
      }
      if (performance.now() - mark > 12) { step(v / count); await new Promise(r => setTimeout(r)); mark = performance.now(); }
    }
    for (let k = 0; k < claps; k++) {
      const s = Math.random() * n | 0, len = sr * 0.012 | 0, a = 1 + Math.random() * 3;
      for (let i = 0; i < len; i++) d[(s + i) % n] += a * (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    }
    let sum = 0; for (let i = 0; i < n; i++) sum += d[i] * d[i];
    const m = Math.sqrt(sum / n) * 3.6;
    for (let i = 0; i < n; i++) d[i] = Math.max(-1, Math.min(1, d[i] / m));
    return b;
  }
  play(b, to, loop, at = 0, dur) {
    const s = this.ctx.createBufferSource(); s.buffer = b; s.loop = !!loop; s.connect(to);
    s.start(at, loop ? Math.random() * b.duration : 0); if (dur) s.stop(at + dur); return s;
  }
  mute(off) { this.on = !off; if (this.out) this.out.gain.setTargetAtTime(off ? 0 : this.cfg.master, this.ctx.currentTime, 0.02); }

  // ざわめきの大きさ（1 = ふだん, 0 = 無音）
  crowd(level, time) {
    if (!this.out) return;
    const g = this.crowdG.gain, t = this.ctx.currentTime, v = level * this.cfg.crowd;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v, t + time);
  }
  // 毎コマ呼ぶ。吐ききった瞬間に息の音も止まる
  breath(b) {
    if (!this.out) return;
    const t = this.ctx.currentTime; let g = 0, f = 700;
    if (b?.phase === 'in') { g = 0.42 * Math.sin(Math.PI * Math.min(1, b.u * 1.05)); f = 900 + 900 * b.u; }
    if (b?.phase === 'out') { g = 0.95 * Math.min(1, b.u * 7) * (1 - 0.55 * b.u); f = 950 - 480 * b.u; }
    this.brG.gain.setTargetAtTime(Math.max(0, g) * this.cfg.breath, t, 0.014);
    this.brF.frequency.setTargetAtTime(f, t, 0.03);
  }
  tone(f0, f1, dur, gain, at = 0, type = 'sine') {
    const x = this.ctx, t = x.currentTime + at, o = x.createOscillator(), g = x.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.7);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur);
  }
  hiss(type, freq, dur, gain, at = 0) {
    const x = this.ctx, t = x.currentTime + at, f = x.createBiquadFilter(), g = x.createGain();
    f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    f.connect(g).connect(this.out); this.play(this.noise, f, false, t, dur);
  }
  place() { if (this.out) { this.tone(120, 60, 0.12, 0.25); this.hiss('lowpass', 500, 0.09, 0.16); } } // 拳をつく
  kick() { if (this.out) { this.hiss('bandpass', 420, 0.16, 0.4); this.tone(90, 50, 0.12, 0.3); } }      // 土を蹴る
  impact(power) {
    if (!this.out) return; const p = power * this.cfg.impact;
    this.tone(150, 32, 0.9, 1.1 * p); this.tone(70, 26, 1.7 * power, 0.8 * p);
    this.hiss('lowpass', 2600, 0.13, 1.1 * p); this.hiss('bandpass', 1500, 0.05, 1.2 * p); this.hiss('lowpass', 260, 1.3 * power, 0.7 * p);
  }
  thud() { if (this.out) { this.tone(95, 34, 0.35, 0.8); this.hiss('lowpass', 420, 0.25, 0.5); } }
  cheer(level, dur = 4) {
    if (!this.out) return;
    const x = this.ctx, t = x.currentTime, g = x.createGain(), f = x.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 220;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level * this.cfg.cheer, t + 0.16);
    g.gain.setValueAtTime(level * this.cfg.cheer, t + dur * 0.4); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    this.cheerG = g; f.connect(g).connect(this.out); this.play(this.cheerBuf, f, true, t, dur);
  }
  hushCheer() { if (this.cheerG) { const g = this.cheerG.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(0, t, 0.18); } }
}
