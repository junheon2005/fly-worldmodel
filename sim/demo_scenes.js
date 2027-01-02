// 튜토리얼 게임 단계의 장면들. 사용자 2027-01-02 "튜토리얼에서 모든걸 다 애니메이션으로 보여줬으면 좋겠어 예를들면 forward느리게 가는 거라든가 predator에서 탈출했을떄 reward받는거라든가 전부":
//   풍선 글에 적힌 일은 모두 장면으로 보인다. 게임은 멈춰 있고 (상태를 바꾸지 않음) 장면만 되풀이됨. 그리기는 arena_render.js paint.
//   이동 거리 · 회전 · 점프 · 쉬는 스텝 · 보상 값은 진짜 규칙(arena.js)에서 가져온다.
//
// sceneAt(이름, env, q초) → { fly: { pos, heading, alpha, gait, wings }, dots · arc · line (지나온 길), cool (점프 뒤 쉬는 남은 몫 0~1),
//   pops: [{ at, text, c, age }], food, foodAlpha, spider: { p, walk, alpha }, face (거미가 보는 곳), ring: { at, r, alpha },
//   nose: [L, R] (더듬이의 냄새), clock (t = …), key: [행동 번호, 값] (게임 아래 입력 칸), cue (풍선의 표에서 지금인 줄) }
import { ARENA } from "./arena.js";
import { PAL } from "../palette.js";

// 보상 숫자: 그 일이 일어난 자리의 초파리 위에서 떠올라 사라짐. 값은 arena.js step의 보상, 색 = 그 보상을 준 것 (탈출은 점프의 색)
export const POPS = { food: ["+10", PAL.food], caught: ["−10", PAL.pred], escaped: ["+2", PAL.jump] };
// CO₂는 스텝마다 조금씩 깎이므로, 구름 안에 있는 동안 깎인 만큼을 모아 가끔 하나씩 띄움. in = 이 농도보다 진한 곳이 "구름 안", ms = 숫자 사이
export const GAS = { in: 0.3, ms: 600, c: PAL.co2.map((v) => Math.round(v * 0.6)) };   // 노란 구름 위에서도 읽히게 조금 어두운 노랑
export const gasAt = (p, src) => Math.exp(-((p[0] - src[0]) ** 2 + (p[1] - src[1]) ** 2) / (2 * ARENA.co2Spread ** 2));
export const minus = (v) => `−${v.toFixed(1)}`;
export const clamp = (v) => Math.max(0, Math.min(1, v)), ease = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const R = ARENA.radius, STEP = ARENA.walkSpeed * ARENA.dt, TURN = ARENA.turnSpeed * ARENA.dt, CATCH = ARENA.predatorRadius + 1.5;
const WALK = 20, JUMP_S = 0.28, FADE = 0.3, WAIT = 0.35;   // 장면의 걸음 mm/s (게임의 빠르기의 절반: 잘 보이게) · 점프 한 번에 걸리는 초 · 처음과 끝의 흐려짐 · 시작 전 쉼
const toward = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mix = (a, b, u) => [a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])], move = (p, a, d) => [p[0] + d * Math.cos(a), p[1] + d * Math.sin(a)];
// c에서 r만큼 떨어진 자리: 방향 a에서 가장 가까운, 경기장 안인 곳
const spot = (c, a, r, max = R - 8) => [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI].map((d) => move(c, a + d, r)).find((p) => Math.hypot(...p) <= max) ?? c;
const fades = (q, len) => (still() ? 1 : clamp(Math.min(q / FADE, (len - q) / FADE)));
const step2 = (q, hz = 9) => (still() ? 0 : Math.floor(q * hz) % 2 ? 1 : -1);   // 걸음

// ---------- 스텝으로 적은 장면 (에이전트) ----------
// segs: [스텝 수, 전진, 회전, 점프]. sps = 1초에 보이는 스텝. hold = 움직임 줄이기에서 멈춰 보일 때 (segs 번호: 그것이 끝난 순간)
const SCRIPT = {
  fly: { sps: 4.5, hold: 5, segs: [[2, 0], [6, 1], [1, 0], [4, 0, 1], [1, 0], [5, 1], [1, 0, 0, 1], [3, 0], [3, 0, -1], [1, 0], [5, 1], [3, 0]] },
};
const memo = {};
function script(name, env) {
  const key = `${env.pos}|${env.heading}`, m = memo[name];
  if (m?.key === key) return m;
  const { sps, segs } = SCRIPT[name], steps = [], ends = [];
  let p = [...env.pos], h = env.heading, t = 0, cool = 0;
  segs.forEach(([n, f, r = 0, j = -1], g) => {
    for (let k = 0; k < n; k++) {
      const jump = j > 0.5 && !cool, a = { p, h };
      h -= r * TURN;                                        // 회전 +1 = 오른쪽 (arena.js step과 같음)
      p = move(p, h, jump ? ARENA.jumpDist : f * STEP * (f < 0 ? 0.4 : 1));
      cool = jump ? ARENA.jumpCooldown - 1 : Math.max(0, cool - 1);
      const dur = jump ? JUMP_S : 1 / sps;
      steps.push({ t, dur, g, f, r, j, jump, cool, a, b: { p, h } });
      t += dur;
    }
    ends[g] = t;
  });
  // 벽에 닿으면 길 전체를 그만큼 안쪽으로 옮김
  for (let i = 0; i < 6; i++) {
    const far = steps.map((s) => s.b.p).reduce((m1, q) => (Math.hypot(...q) > Math.hypot(...m1) ? q : m1), steps[0].a.p), d = Math.hypot(...far);
    if (d <= R - 9) break;
    const k = (R - 9) / d - 1, by = (q) => [q[0] + k * far[0], q[1] + k * far[1]];
    for (const s of steps) { s.a = { ...s.a, p: by(s.a.p) }; s.b = { ...s.b, p: by(s.b.p) }; }
  }
  return (memo[name] = { key, steps, len: t, ends });
}
function scripted(name, env, q0) {
  const S = script(name, env), q = still() ? S.ends[SCRIPT[name].hold] - 0.01 : q0 % S.len;
  const k = Math.max(0, S.steps.findLastIndex((s) => s.t <= q)), s = S.steps[k], u = clamp((q - s.t) / s.dur), e = s.jump ? 1 - (1 - u) ** 2 : u;
  const pos = mix(s.a.p, s.b.p, e), heading = s.a.h + e * (s.b.h - s.a.h), alpha = fades(q, S.len);
  const walks = !s.jump && (s.f || s.r), lastJump = S.steps.findLastIndex((x, i) => i <= k && x.jump);
  const d = { fly: { pos, heading, alpha, gait: walks ? step2(q) : 0, wings: s.jump || (lastJump >= 0 && k - lastJump <= 1) }, pops: [] };
  d.clock = k;
  d.dots = { c: [139, 146, 160], at: S.steps.slice(0, k).filter((x) => x.f || x.jump).map((x) => x.b.p) };   // 스텝마다 점 하나
  return d;
}

// ---------- 값이 이어서 변하는 장면 (forward · turn · jump) ----------
// 사용자 2027-01-02 "action에서 특정 값만 보여주면 결과값이 이산적이라고 오해할수 있을거같아 연속적인 느낌으로": 값이 −1과 +1 사이를 끊김 없이 오가고 움직임도 그만큼 달라진다
// keys: [초, 값], 그 사이는 부드럽게. sps = 1초에 보이는 스텝 (값 v로 한 스텝에 가는 거리 · 도는 각도는 arena.js와 같음). hold = 움직임 줄이기에서 멈춰 보일 때 (초)
const SWEEP = {
  forward: { sps: 10, hold: 4, keys: [[0, 0], [0.5, 0], [3.7, 1], [4.3, 1], [5.9, 0], [6.1, 0], [7.9, -1], [8.9, -1], [9.9, 0], [10.3, 0]] },
  turn: { sps: 5, hold: 1.9, keys: [[0, 0], [1, -1], [2, 0], [3, 1], [4, 0], [5, 1], [6, 0], [7, -1], [8, 0]] },
  jump: { sps: 6.5, hold: 2.3, keys: [[0, -1], [0.5, -1], [2.1, 1], [2.4, 1], [3.3, -1], [3.6, -1], [5.2, 1], [5.5, 1], [6.4, -1], [7.2, -1]] },
};
const FPS = 60, DOT = 12;   // 길을 미리 계산하는 간격 · 점은 0.2초마다 (빠를수록 벌어짐)
function valueAt(keys, t) {
  const i = Math.max(1, keys.findIndex((k) => k[0] >= t)), [t0, v0] = keys[i - 1], [t1, v1] = keys[i];
  return v0 + (v1 - v0) * ease((t - t0) / (t1 - t0));
}
function track(name, env) {
  const key = `${env.pos}|${env.heading}`, m = memo[name];
  if (m?.key === key) return m;
  const { sps, keys } = SWEEP[name], len = keys[keys.length - 1][0], per = sps / FPS, at = [], zeros = keys.filter((k) => k[1] === 0).map((k) => k[0]);
  let p = [...env.pos], h = env.heading, walk = 0, jump = null, from = h, seg = 0;
  for (let n = 0; n <= len * FPS; n++) {
    const t = n / FPS, v = valueAt(keys, t), g = zeros.findLastIndex((z) => z <= t + 1e-6);
    if (g !== seg) { seg = g; from = h; }   // 회전 하나가 시작된 방향 (값이 0을 지난 때)
    if (name === "jump" && v > 0.5 && (!jump || t >= jump.t + JUMP_S + (ARENA.jumpCooldown - 1) / sps)) jump = { t, p, h };
    at.push({ v, p, h, walk, jump, from });
    if (name === "forward") p = move(p, h, v * STEP * per * (v < 0 ? 0.4 : 1));
    if (name === "turn") h -= v * TURN * per;   // 회전 +1 = 오른쪽 (arena.js step과 같음)
    if (jump) p = move(jump.p, h, ARENA.jumpDist * (1 - (1 - clamp((t + 1 / FPS - jump.t) / JUMP_S)) ** 2));
    walk += Math.abs(v) * (v < 0 && name === "forward" ? 0.55 : 1) * 9 / FPS;   // 걸음도 빠르기를 따라감
  }
  // 벽에 닿으면 길 전체를 그만큼 안쪽으로 옮김
  const off = [0, 0];
  for (let i = 0; i < 6; i++) {
    const far = at.map(({ p: [x, y] }) => [x + off[0], y + off[1]]).reduce((a, b) => (Math.hypot(...b) > Math.hypot(...a) ? b : a)), d = Math.hypot(...far);
    if (d <= R - 9) break;
    for (const j of [0, 1]) off[j] += ((R - 9) / d - 1) * far[j];
  }
  return (memo[name] = { key, at, len, off });
}
function swept(name, env, q0) {
  const S = track(name, env), q = still() ? SWEEP[name].hold : q0 % S.len, k = Math.min(S.at.length - 1, Math.floor(q * FPS)), s = S.at[k], put = ([x, y]) => [x + S.off[0], y + S.off[1]];
  const pos = put(s.p), since = s.jump ? q - s.jump.t : Infinity, moves = name !== "jump" && Math.abs(s.v) > 0.03;
  const d = { fly: { pos, heading: s.h, alpha: name === "turn" ? 1 : fades(q, S.len), gait: moves && !still() ? (Math.floor(s.walk) % 2 ? 1 : -1) : 0, wings: since < JUMP_S + 0.2 }, pops: [],
    key: [["forward", "turn", "jump"].indexOf(name), Math.round(s.v * 100) / 100] };
  if (name === "forward") {   // 뒤로 갈 때는 그 길만 다시
    const way = Math.sign(S.at.slice(0, k + 1).findLast((x) => x.v)?.v ?? 0);
    d.dots = { c: PAL.action, at: S.at.slice(0, k).filter((x, i) => i % DOT === 0 && Math.sign(x.v) === way).map((x) => put(x.p)) };
  }
  if (name === "turn") d.arc = { from: s.from, to: s.h };
  if (s.jump) {
    d.line = [put(s.jump.p), pos];
    d.cool = 1 - clamp((since - JUMP_S) / ((ARENA.jumpCooldown - 1) / SWEEP.jump.sps));
    if (d.cool > 0 && since > JUMP_S) d.cue = "rest";
  }
  return d;
}

// ---------- 걸어 다니는 장면 (먹이 · 냄새 · CO₂ · 포식자 · 난이도) ----------
// 점들을 차례로: 그쪽으로 돌고 걸어감. at(t초) = 그때의 자리 · 머리 방향, hit[i] = i + 1번째 점에 닿는 때
function route(pts, h0, { speed = WALK, spin = 5 } = {}) {
  const legs = [], hit = [];
  let t = 0, h = h0;
  for (let i = 1; i < pts.length; i++) {
    const turn = wrap(toward(pts[i - 1], pts[i]) - h), ts = Math.abs(turn) / spin, tw = dist(pts[i - 1], pts[i]) / speed;
    legs.push({ t, ts, tw, h, turn, a: pts[i - 1], b: pts[i] });
    t += ts + tw; h += turn;
    hit.push(t);
  }
  return { len: t, hit, at(q, alpha = 1) {
    const g = legs.findLast((l) => l.t <= q) ?? legs[0], s = q - g.t, spun = g.ts ? clamp(s / g.ts) : 1, k = clamp((s - g.ts) / g.tw);
    return { pos: mix(g.a, g.b, k), heading: g.h + g.turn * (g.turn ? ease(spun) : 1), alpha, gait: q > 0 && q < t ? step2(q) : 0 };
  } };
}
const before = (p, to, d = 4) => move(to, toward(to, p), d);   // p에서 to로 갈 때 d만큼 앞
// 한 바퀴의 시간: q = WAIT 뒤부터 재는 초 (still: 움직임 줄이기에서 보일 때), n = 몇 바퀴째
function loop(q0, act, rest, stillAt) {
  const len = WAIT + act + rest, q = still() ? WAIT + stillAt : q0 % len;
  return { q: q - WAIT, n: still() ? 0 : Math.floor(q0 / len), alpha: fades(q, len) };
}
// 거미가 나타날 자리: 초파리에서 45 mm, 경기장 가운데 쪽, 먹이와 겹치지 않게
function lair(env, r = 45) {
  const a = toward(env.pos, [0, 0]), at = [0, 0.8, -0.8, 1.5, -1.5].map((d) => move(env.pos, a + d, r));
  return at.find((p) => dist(p, env.food) > 22 && Math.hypot(...p) < R - 14) ?? at[0];
}
const pop = (kind, at, age) => ({ at, text: POPS[kind][0], c: POPS[kind][1], age: age * 1000 });

const SCENES = {
  // 시간: 스텝마다 t가 하나씩
  time: (env, q) => ({ clock: still() ? 0 : Math.floor(q * 2.2) }),
  fly: (env, q) => scripted("fly", env, q),
  forward: (env, q) => swept("forward", env, q),
  turn: (env, q) => swept("turn", env, q),
  jump: (env, q) => swept("jump", env, q),

  // 먹이: 사과 두 개를 차례로 먹음. 먹을 때마다 숫자가 뜨고 사과는 다른 곳에 새로 생김
  food(env, q0) {
    const f = env.food, from = spot(f, toward(f, env.pos), Math.min(34, Math.max(24, dist(env.pos, f)))), p1 = before(from, f);
    const f2 = spot(f, toward(from, f) + 2.1, 34, R * 0.8), p2 = before(p1, f2), f3 = spot(f2, toward(f2, f) + 2.4, 40, R * 0.8);
    const r = route([from, p1, p2], toward(from, f)), { q, alpha } = loop(q0, r.len, 1.7, r.hit[0] + 0.5), n = q >= r.hit[1] ? 2 : q >= r.hit[0] ? 1 : 0;
    const food = [f, f2, f3][n], shown = n ? (still() ? 1 : Math.min(alpha, ease((q - r.hit[n - 1] - 0.25) / 0.4))) : alpha;
    return { fly: r.at(q, alpha), food, foodAlpha: shown, ring: { at: food, r: 11, alpha: shown }, pops: [pop("food", p1, q - r.hit[0]), pop("food", p2, q - r.hit[1])] };
  },

  // 냄새: 먹이 반대쪽을 보다가, 더 진한 더듬이 쪽으로 돌고, 걸어가며 진해짐. 바퀴마다 왼쪽 · 오른쪽을 번갈아
  odor(env, q0) {
    const f = env.food, from = spot(f, toward(f, env.pos), 50), a = toward(from, f), to = before(from, f, 8), make = (side) => route([from, to], a + side * 1.9, { spin: 1.5 });
    const len = make(1).len, { q, n, alpha } = loop(q0, 1 + len, 1.4, 0.5), fly = make(n % 2 ? -1 : 1).at(q - 1, alpha);   // 1초 동안은 가만히: 두 값을 읽을 수 있게
    const c = Math.cos(fly.heading), s = Math.sin(fly.heading), [x, y] = [fly.pos[0] + ARENA.antennaFwd * c, fly.pos[1] + ARENA.antennaFwd * s];
    const smell = (k) => Math.exp(-((x - k * ARENA.antennaSide * s - f[0]) ** 2 + (y + k * ARENA.antennaSide * c - f[1]) ** 2) / (2 * ARENA.foodSpread ** 2));
    return { fly, food: f, ring: { at: f, r: 42, alpha: 1 }, nose: [smell(1), smell(-1)], pops: [] };
  },

  // CO₂: 구름을 가로질러 감. 들어가면 깎이기 시작하고, 가운데에서 가장 많이, 나오면 그침. 한 스텝 = 2 mm, 일곱 스텝마다 숫자 하나
  co2(env, q0) {
    const c = env.co2, want = toward(c, env.pos), half = 40, inside = (a) => [1, -1].every((k) => Math.hypot(...move(c, a, k * half)) <= R - 6);
    const a = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.57].map((d) => want + d).find(inside) ?? toward([0, 0], c) + Math.PI / 2;
    const from = move(c, a, half), to = move(c, a, -half), r = route([from, to], toward(from, to)), { q, alpha } = loop(q0, r.len, 0.7, 2.4), b = toward(from, to), pops = [];
    for (let s = STEP, n = 0, sum = 0; s <= 2 * half + 0.01; s += STEP) {
      const at = move(from, b, s), g = gasAt(at, c);
      if (g <= GAS.in) continue;
      sum += ARENA.co2Penalty * g;
      if (++n % 7 === 0) { pops.push({ at, text: minus(sum), c: GAS.c, age: (q - s / WALK) * 1000 }); sum = 0; }
    }
    return { fly: r.at(q, alpha), ring: { at: c, r: 37, alpha: 1 }, pops };
  },

  // 포식자: 한 번은 잡히고 (보상이 깎이고 판이 끝나 사라짐), 한 번은 가까이 왔을 때 점프해 달아남 (보상을 받고 거미가 사라짐)
  predator(env, q0) {
    const from = lair(env), D = dist(from, env.pos), v = 18, near = 25, hit = (D - CATCH) / v, leap = (D - near) / v, rest = 1.7;
    const one = WAIT + hit + rest, two = WAIT + leap + JUMP_S + rest, t = still() ? WAIT + hit + 0.5 : q0 % (one + two), flee = t >= one, len = flee ? two : one, q = (flee ? t - one : t) - WAIT;
    const away = toward(from, env.pos), alpha = fades(q + WAIT, len), walk = Math.max(0, Math.min(q * v, D - (flee ? near : CATCH)));
    const jump = flee ? clamp((q - leap) / JUMP_S) : 0, pos = move(env.pos, away, ARENA.jumpDist * (1 - (1 - jump) ** 2)), gone = flee ? 1 - ease((q - leap - 0.1) / 0.35) : 1;
    const p = move(from, away, walk);
    return { fly: { pos, heading: away, alpha: flee ? alpha : Math.min(alpha, 1 - 0.75 * ease((q - hit - 0.5) / 0.6)), gait: 0, wings: jump > 0 && q - leap < 0.5 }, face: env.pos,
      line: jump > 0 ? [env.pos, pos] : null, spider: { p, walk, alpha: alpha * gone }, ring: { at: p, r: 14, alpha: alpha * gone * (flee ? 1 : 1 - ease((q - hit) / 0.25)) },
      pops: [flee ? pop("escaped", pos, q - leap - JUMP_S) : pop("caught", env.pos, q - hit)] };
  },

  // 난이도: 없음 → 느림 (걸어서 벌어짐) → 빠름 (따라잡혀 점프해야 함). 빠르기의 비율은 진짜 규칙 (초파리 20, 거미 15 · 35 mm/s). 풍선이 위를 가리므로 경기장 아래쪽에서
  level(env, q0, first = 0) {
    const y = -34, x0 = -26, dur = [2.4, 3.4, 3.2], all = dur.reduce((s, d) => s + d + WAIT, 0);
    let t = still() ? 1.5 : q0 % all, lv = still() ? 1 : first;
    while (!still() && t >= dur[lv] + WAIT) { t -= dur[lv] + WAIT; lv = (lv + 1) % 3; }
    const q = Math.max(0, t - WAIT), alpha = fades(t, dur[lv] + WAIT), v = [0, 15, 35][lv], gap = [0, 24, 46][lv], near = 25;
    const leap = lv === 2 ? (gap - near) / (v - WALK) : Infinity, jump = clamp((q - leap) / JUMP_S), e = 1 - (1 - jump) ** 2;
    const walked = WALK * Math.max(0, Math.min(q, leap) + Math.max(0, q - leap - JUMP_S)), pos = [x0 + walked + ARENA.jumpDist * e, y];
    const along = v * Math.min(q, leap), gone = jump > 0 ? 1 - ease((q - leap - 0.1) / 0.35) : 1, p = [x0 - gap + along, y];
    return { fly: { pos, heading: 0, alpha, gait: t > WAIT && !(jump > 0 && jump < 1) ? step2(q) : 0, wings: jump > 0 && q - leap < 0.5 }, face: pos,
      line: jump > 0 ? [[x0 + WALK * leap, y], [x0 + WALK * leap + ARENA.jumpDist * e, y]] : null,
      spider: lv ? { p, walk: along, alpha: alpha * gone } : null, cue: `lv${lv}`, pops: lv === 2 ? [pop("escaped", pos, q - leap - JUMP_S)] : [] };
  },
};
export const sceneAt = (name, env, q, first) => SCENES[name](env, Math.max(0, q), first);
