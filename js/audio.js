// 音。録音（CC0）を重ねて作った sounds/ の音を、始まる前に全部読み込む。
const FILES = ['crowd', 'breath_in', 'breath_out', 'fist_l', 'fist_r', 'both', 'kick', 'impact', 'impact_big', 'thud', 'burst', 'cheer', 'gasp', 'ki'];

export class Sound {
  constructor(cfg) { this.cfg = cfg; this.ctx = null; this.on = true; this.b = {}; this.tails = []; }

  // 読み込み画面のあいだに全部そろえる。progress は 0〜1
  async prepare(ver, progress) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return progress(1);
    const x = this.ctx = new AC({ latencyHint: 'interactive' }), c = this.cfg; let n = 0;
    await Promise.all(FILES.map(async (f) => {
      try {
        const data = await (await fetch(ver(`sounds/${f}.mp3`))).arrayBuffer();
        // 返事が来ない端末でも待ち続けない（遅れて届いた音は、そのあとから鳴る）
        await Promise.race([new Promise((ok, ng) => x.decodeAudioData(data, b => { this.b[f] = b; ok(); }, ng)), new Promise(ok => setTimeout(ok, 5000))]);
      } catch (e) { console.warn('音を読み込めませんでした', f, e); }
      progress(++n / FILES.length);
    }));
    this.out = x.createGain(); this.out.gain.value = this.on ? c.master : 0;
    const comp = x.createDynamicsCompressor(); comp.threshold.value = -8; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.22;
    this.out.connect(comp).connect(x.destination);
    this.crowdG = this.loop('crowd'); this.inG = this.loop('breath_in'); this.outG = this.loop('breath_out');
  }
  // 音を出し始める。必ずタップの中で呼ぶ（スマホの決まり）
  unlock() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); }
  pause() { if (this.ctx?.state === 'running') this.ctx.suspend().catch(() => {}); }
  mute(off) { this.on = !off; if (this.out) this.out.gain.setTargetAtTime(off ? 0 : this.cfg.master, this.ctx.currentTime, 0.02); }

  loop(name) {
    const g = this.ctx.createGain(); g.gain.value = 0; g.connect(this.out);
    if (this.b[name]) { const s = this.ctx.createBufferSource(); s.buffer = this.b[name]; s.loop = true; s.loopStart = 0.06; s.loopEnd = s.buffer.duration - 0.06; s.connect(g); s.start(); }
    return g;
  }
  play(name, gain = 1, { at = 0, rate = 1, pan = 0 } = {}) {
    if (!this.out || !this.b[name]) return null;
    const x = this.ctx, s = x.createBufferSource(), g = x.createGain();
    s.buffer = this.b[name]; s.playbackRate.value = rate; g.gain.value = gain; s.connect(g);
    if (pan && x.createStereoPanner) { const p = x.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(this.out); } else g.connect(this.out);
    s.start(x.currentTime + at); return g;
  }

  // ざわめきの大きさ（1 = ふだん, 0 = 無音）
  crowd(level, time) {
    if (!this.out) return;
    const g = this.crowdG.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(level * this.cfg.crowd, t + time);
  }
  // 毎コマ呼ぶ。吐ききった瞬間に息の音も止まる
  breath(b) {
    if (!this.out) return;
    const t = this.ctx.currentTime, v = this.cfg.breath; let i = 0, o = 0;
    if (b?.phase === 'in') i = 0.55 * Math.sin(Math.PI * Math.min(1, b.u * 1.05));
    if (b?.phase === 'out') o = Math.min(1, b.u * 6) * (1 - 0.6 * b.u);
    this.inG.gain.setTargetAtTime(Math.max(0, i) * v, t, 0.018); this.outG.gain.setTargetAtTime(o * v, t, 0.014);
  }
  place(side, both) { // 拳をつく。左右で位置と高さが違い、そろうと重くなる
    const l = side === 'left'; this.play(l ? 'fist_l' : 'fist_r', this.cfg.press, { pan: l ? -0.6 : 0.6 });
    if (both) this.play('both', this.cfg.press);
  }
  lift(side) { this.play('kick', 0.25 * this.cfg.press, { pan: side === 'left' ? -0.6 : 0.6, rate: 1.4 }); }
  kick() { this.play('kick', 0.8); }
  impact(big) { this.play(big ? 'impact_big' : 'impact', this.cfg.impact); }
  thud() { this.play('thud', 0.8); }
  // 客席の声。あとで静められるように覚えておく
  voice(name, level, opt) { const g = this.play(name, level * this.cfg.cheer, opt); if (g) this.tails = [...this.tails.slice(-4), g]; }
  hushVoices() { if (this.ctx) for (const g of this.tails) g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.16); this.tails = []; }
  ki(level, at = 0) { this.play('ki', level * this.cfg.ki, { at }); } // 拍子木
}
