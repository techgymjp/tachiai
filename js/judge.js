// 呼吸の時刻表と、立ち合いの判定。画面や音には触れない純粋な計算だけ。
const pick = ([a, b], rnd) => a + (b - a) * rnd();

// 相手の呼吸をまとめて決める。end が「吐ききった瞬間」。
export function makeBreaths(start, cfg, rnd = Math.random) {
  const n = Math.floor(pick([cfg.count[0], cfg.count[1] + 1 - 1e-9], rnd));
  const list = [];
  let t = start + cfg.settle;
  for (let i = 0; i < n; i++) {
    const inhale = pick(cfg.inhale, rnd), hold = pick(cfg.hold, rnd);
    const exhale = pick(cfg.exhale, rnd), rest = pick(cfg.rest, rnd);
    const b = { t0: t, top: t + inhale, out: t + inhale + hold, end: t + inhale + hold + exhale };
    list.push(b);
    t = b.end + rest;
  }
  return list;
}

// 時刻 t の息の量 v（0 = 吐ききった, 1 = 吸いきった）と、吸う・吐くの別
export function breathAt(list, t, cfg) {
  for (const b of list) {
    if (t < b.t0) return { v: 0, phase: 'rest' };
    if (t < b.top) {
      const u = (t - b.t0) / (b.top - b.t0);
      return { v: 0.5 - 0.5 * Math.cos(Math.PI * u), phase: 'in', u };
    }
    if (t < b.out) return { v: 1, phase: 'hold' };
    if (t < b.end) {
      const u = (t - b.out) / (b.end - b.out);
      return { v: 1 - u ** cfg.exhaleCurve, phase: 'out', u };
    }
  }
  return { v: 0, phase: 'rest' };
}

// 離した時刻 t の判定。err はずれ（マイナスが早い、プラスが遅い）
export function judge(t, list, cfg) {
  t -= cfg.offset;
  let prev = null, next = null;
  for (const b of list) {
    if (b.end <= t) prev = b.end;
    else { next = b.end; break; }
  }
  // 直前の息に遅れたのか、次の息に早すぎるのか
  const useNext = next !== null &&
    (prev === null || next - t <= cfg.goodEarly || t - prev > cfg.lateMax);
  const err = useNext ? t - next : t - prev;
  let kind;
  if (Math.abs(err) <= cfg.aun) kind = 'aun';
  else if (err < 0) kind = -err <= cfg.goodEarly ? 'good' : 'early';
  else kind = err <= cfg.goodLate ? 'good' : 'late';
  return { kind, err };
}
