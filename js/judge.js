// 呼吸の時刻表と、立ち合いの判定。画面や音には触れない純粋な計算だけ。
const pick = ([a, b], rnd) => a + (b - a) * rnd();

// 同じ種からは、いつも同じ乱数の列が出る（同じ一番をやり直すため）
export function seeded(a) {
  a >>>= 0;
  return () => { a = a + 0x6d2b79f5 >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2 ** 32; };
}

// 相手の呼吸をまとめて決める。end が「吐ききった瞬間」。
export function makeBreaths(start, cfg, rnd = Math.random) {
  const n = Math.floor(pick([cfg.count[0], cfg.count[1] + 1 - 1e-9], rnd));
  const list = [];
  let t = start + cfg.settle;
  for (let i = 0; i < n; i++) {
    const inhale = pick(cfg.inhale, rnd), hold = pick(rnd() < cfg.longHold ? cfg.longHoldTime : cfg.hold, rnd);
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

// ---- 読み合い ----
export const MOVES = ['atari', 'henka', 'uke'];                       // 当たる・変わる・受ける
export const BEATS = { atari: 'uke', uke: 'henka', henka: 'atari' };  // それぞれが勝つ相手
export const ANSWER = { uke: 'atari', henka: 'uke', atari: 'henka' }; // 相手の立ち方への正解

// 勝敗。同じ立ち方なら、呼吸のずれが小さいほうが勝つ
export function resolve(me, foe, err, foeErr) {
  if (BEATS[me] === foe) return true;
  if (BEATS[foe] === me) return false;
  return Math.abs(err) <= foeErr;
}

// 次の相手。streak は今の連勝数
export function makeFoe(streak, cfg, rnd = Math.random) {
  const move = MOVES[Math.floor(rnd() * 3)];
  let show = null;
  if (streak >= cfg.feintFrom && rnd() < cfg.feintRate) show = MOVES[(MOVES.indexOf(move) + 1 + Math.floor(rnd() * 2)) % 3];
  const err = Math.max(0.03, cfg.foeErr[0] + (cfg.foeErr[1] - cfg.foeErr[0]) * rnd() - streak * cfg.foeErrStep);
  return { move, feint: show, side: rnd() < 0.5 ? -1 : 1, tell: Math.max(cfg.tellMin, cfg.tell - streak * cfg.tellStep), err };
}
