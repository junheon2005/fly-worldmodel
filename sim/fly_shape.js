// 위에서 본 초파리 (게임 화면). 교수님 피드백(2026-12-08): 실제 모양은 징그러워서 귀여운 그림으로.
// 둥근 머리 + 반짝이는 큰 눈, 통통한 몸 (줄무늬 두 개), 둥근 날개 한 쌍, 짧고 뭉툭한 다리 여섯, 끝이 동그란 더듬이.
// 좌표: x = 앞, y = 옆 (좌우 대칭). 더듬이 끝 5.4 ~ 날개 끝 −5.8. 원점에서 앞뒤 한가운데가 FLY_MID만큼 뒤에 있다.
// arena_render.js가 이 한가운데를 초파리 위치(env.pos)에 놓고 FLY배로 그린다.
// 색 (palette.js, 한 색 = 한 뜻, 밝은 배경용): 실제 초파리 = 검정 계열, 눈 = 눈 신호의 빨강, 상상 속 초파리 = 전부 파랑, 먹이 = 초록
import { PAL, rgb } from "../palette.js";

const INK = [20, 22, 30];
const mix = (c, d, t) => c.map((v, i) => Math.round(v + (d[i] - v) * t));
const tones = (c, eye) => ({
  body: rgb(c), belly: rgb(mix(c, INK, 0.1)), stripe: rgb(mix(c, INK, 0.38)), edge: rgb(mix(c, INK, 0.55)),
  leg: rgb(mix(c, INK, 0.3)), wing: rgb(c, 0.5), wingEdge: rgb(c, 0.85), eye: rgb(eye), pupil: rgb(mix(eye, INK, 0.55)), shine: "#fff",
});
export const FLY_MID = -0.2;
// 실제 초파리: 회색 몸 + 밝은 날개 + 짙은 윤곽 · 다리 (흰 바닥 · 초록 냄새 · 노란 CO₂ 어디에서나 보이게)
const real = (t) => rgb(mix(PAL.real, [255, 255, 255], t));
export const REAL_FLY = { ...tones(PAL.real, PAL.pred), body: real(0.46), belly: real(0.4), stripe: real(0.18), edge: real(0.08), leg: real(0.08),
  wing: "rgba(236,240,247,.85)", wingEdge: real(0.32) };
export const DREAM_FLY = tones(PAL.dream, mix(PAL.dream, [30, 70, 150], 0.45));

// 다리 [몸에 붙는 곳, 발끝] (한쪽). 걸을 때 세 개씩 번갈아 움직인다 (왼앞 · 오른가운데 · 왼뒤 / 나머지)
const LEGS = [[[0.3, 1.9], [1.3, 3.3]], [[-1.6, 2.2], [-1.7, 3.7]], [[-3.2, 1.9], [-4.1, 3.2]]];

// ctx의 x축 = 머리 방향으로 맞춘 뒤 부른다.
// gait: −1 · 0 · 1 (걸음, 0 = 서 있음), fly: 날개를 펼침 (점프 직후)
export function drawFly(ctx, c, { gait = 0, fly = false } = {}) {
  const ell = (x, y, rx, ry, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, 2 * Math.PI); };
  ctx.lineCap = ctx.lineJoin = "round";

  // 다리: 짧고 뭉툭하게
  ctx.strokeStyle = c.leg; ctx.lineWidth = 0.75;
  for (const s of [1, -1]) LEGS.forEach(([a, f], i) => {
    const d = gait * 0.55 * (i % 2 ? -s : s);
    ctx.beginPath(); ctx.moveTo(a[0], s * a[1]); ctx.lineTo(f[0] + d, s * f[1]); ctx.stroke();
  });

  // 더듬이 (머리보다 먼저: 밑동이 머리에 가려짐), 끝은 동그란 방울
  ctx.lineWidth = 0.45; ctx.strokeStyle = c.leg;
  for (const s of [1, -1]) {
    ctx.beginPath(); ctx.moveTo(3.4, s * 0.5); ctx.quadraticCurveTo(4.7, s * 0.6, 5.0, s * 1.5); ctx.stroke();
    ell(5.0, s * 1.5, 0.42, 0.42); ctx.fillStyle = c.leg; ctx.fill();
  }

  // 몸: 통통한 달걀 모양 하나 + 부드러운 줄무늬 두 개
  ctx.save();
  ell(-1.9, 0, 3.3, 2.45); ctx.fillStyle = c.body; ctx.fill();
  ctx.lineWidth = 0.3; ctx.strokeStyle = c.edge; ctx.stroke();
  ell(-1.9, 0, 3.3, 2.45); ctx.clip();
  ctx.strokeStyle = c.stripe; ctx.lineWidth = 0.55;
  for (const x of [-3.0, -4.2]) { ctx.beginPath(); ctx.moveTo(x + 0.5, -2.6); ctx.quadraticCurveTo(x - 0.5, 0, x + 0.5, 2.6); ctx.stroke(); }
  ctx.restore();

  // 날개: 둥근 잎 모양, 쉴 때는 등 위에 살짝 벌려 접고, 점프 직후에는 옆으로 펼침
  for (const s of [1, -1]) {
    ctx.save();
    ctx.translate(-0.8, s * 0.9);
    ctx.scale(1, s);
    ctx.rotate(fly ? -1.15 : -0.42);
    ell(-2.5, 0, 2.7, 1.35);
    ctx.fillStyle = c.wing; ctx.fill();
    ctx.lineWidth = 0.28; ctx.strokeStyle = c.wingEdge; ctx.stroke();
    ctx.restore();
  }

  // 머리: 크고 둥글게
  ell(2.2, 0, 1.9, 2.05); ctx.fillStyle = c.body; ctx.fill();
  ctx.lineWidth = 0.3; ctx.strokeStyle = c.edge; ctx.stroke();

  // 큰 눈 (머리 앞쪽 양옆) + 눈동자 + 반짝임
  for (const s of [1, -1]) {
    ell(2.75, s * 1.35, 1.25, 1.15); ctx.fillStyle = c.eye; ctx.fill();
    ell(3.05, s * 1.45, 0.6, 0.6); ctx.fillStyle = c.pupil; ctx.fill();
    ell(3.3, s * 1.2, 0.3, 0.3); ctx.fillStyle = c.shine; ctx.fill();
  }
}

// 먹이: 초록 사과 (초파리는 과일에 모임. 먹이 = 초록 규칙 그대로. 사용자 2026-12-27: 다시 과일로). 화면에 똑바로 선 그림, (x, y) = 먹이 위치, 너비 2r
export function drawFood(ctx, x, y, r) {
  const g = PAL.food;
  ctx.save();
  ctx.translate(x, y + 0.05 * r);
  ctx.scale(r, r);
  ctx.beginPath();
  ctx.moveTo(0, -0.62);
  ctx.bezierCurveTo(0.35, -0.98, 1.02, -0.88, 1.0, -0.15);
  ctx.bezierCurveTo(0.98, 0.55, 0.55, 1.02, 0.25, 0.98);
  ctx.bezierCurveTo(0.12, 0.97, 0.06, 0.92, 0, 0.92);
  ctx.bezierCurveTo(-0.06, 0.92, -0.12, 0.97, -0.25, 0.98);
  ctx.bezierCurveTo(-0.55, 1.02, -0.98, 0.55, -1.0, -0.15);
  ctx.bezierCurveTo(-1.02, -0.88, -0.35, -0.98, 0, -0.62);
  ctx.closePath();
  const fill = ctx.createRadialGradient(-0.35, -0.3, 0.05, 0, 0, 1.1);
  fill.addColorStop(0, rgb(mix(g, [255, 255, 255], 0.45)));
  fill.addColorStop(0.55, rgb(g));
  fill.addColorStop(1, rgb(mix(g, INK, 0.35)));
  ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = 0.07; ctx.strokeStyle = rgb(mix(g, INK, 0.5)); ctx.stroke();
  // 꼭지 · 잎 · 반짝임
  ctx.lineCap = "round"; ctx.lineWidth = 0.13; ctx.strokeStyle = "rgb(70,62,52)";
  ctx.beginPath(); ctx.moveTo(0, -0.6); ctx.quadraticCurveTo(0.02, -0.92, 0.16, -1.1); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0.4, -0.95, 0.3, 0.13, -0.45, 0, 2 * Math.PI); ctx.fillStyle = rgb(mix(g, INK, 0.25)); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-0.48, -0.28, 0.13, 0.25, 0.45, 0, 2 * Math.PI); ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.fill();
  ctx.restore();
}

// 포식자: 빨간 거미 (사용자 2026-12-27 "predator도 먹이처럼 직관적으로". 초파리의 실제 천적, 포식자 = 빨강 규칙 그대로. 초파리처럼 귀엽게: 통통한 배, 큰 눈).
// 위에서 본 모양, ctx의 x축 = 초파리를 향한 방향으로 맞춘 뒤 부른다. 단위 1 = 포식자 반지름. 발끝 약 1.2 = 잡히는 거리 (arena.js predatorRadius + 1.5)
// walk: 지금까지 걸은 걸음 수 (1 = 모든 다리가 한 번씩 앞으로). 진짜 거미처럼 왼1 · 오2 · 왼3 · 오4와 나머지 넷이 번갈아 딛고 나감 (사용자 2026-12-27 "다리가 움직이면서 이동하는 느낌").
//   반 걸음 동안은 디딘 발이 뒤로 밀리고, 나머지 반 걸음에 들어서 앞으로 옮김. STEP = 발이 앞뒤로 움직이는 폭의 절반
const STEP = 0.22;   // 더 크면 옆 다리와 엇갈려 겹침
const SPIDER_LEGS = [[[0.34, 0.2], [0.74, 0.64], [1.08, 0.5]], [[0.16, 0.3], [0.3, 0.9], [0.52, 1.06]], [[-0.02, 0.3], [-0.26, 0.92], [-0.46, 1.08]], [[-0.18, 0.2], [-0.76, 0.72], [-1.04, 0.56]]];
export function drawPredator(ctx, walk = 0) {
  const c = PAL.pred, edge = rgb(mix(c, INK, 0.55));
  const ell = (x, y, rx, ry, fill) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI); ctx.fillStyle = fill; ctx.fill(); };
  const ball = (x, y, rx, ry) => {   // 먹이(사과)와 같은 명암
    const g = ctx.createRadialGradient(x - 0.1, y - 0.12, 0.03, x, y, 1.1 * rx);
    g.addColorStop(0, rgb(mix(c, [255, 255, 255], 0.4))); g.addColorStop(0.55, rgb(c)); g.addColorStop(1, rgb(mix(c, INK, 0.25)));
    ell(x, y, rx, ry, g);
    ctx.lineWidth = 0.07; ctx.strokeStyle = edge; ctx.stroke();
  };
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.rotate(0.05 * Math.sin(2 * Math.PI * walk));   // 걸음에 맞춰 몸이 살짝 좌우로
  ctx.lineWidth = 0.17; ctx.strokeStyle = rgb(mix(c, INK, 0.42));
  for (const s of [1, -1]) SPIDER_LEGS.forEach(([a, k, f], i) => {
    const u = (walk + (i + (s > 0 ? 0 : 1)) % 2 / 2) % 1, v = Math.max(0, 2 * u - 1);   // u < 0.5: 딛음, 그 뒤: 듦 (v = 0 → 1)
    const d = u < 0.5 ? STEP * (1 - 4 * u) : STEP * (2 * v * v * (3 - 2 * v) - 1), lift = Math.sin(Math.PI * v);
    ctx.beginPath(); ctx.moveTo(a[0], s * a[1]); ctx.lineTo(k[0] + d / 2, s * k[1] * (1 + 0.06 * lift)); ctx.lineTo(f[0] + d, s * f[1] * (1 - 0.18 * lift)); ctx.stroke();
  });
  ball(-0.42, 0, 0.56, 0.52);
  ball(0.3, 0, 0.42, 0.42);
  for (const s of [1, -1]) { ell(0.47, s * 0.2, 0.19, 0.19, "#fff"); ell(0.54, s * 0.18, 0.1, 0.1, rgb(INK)); }
}
