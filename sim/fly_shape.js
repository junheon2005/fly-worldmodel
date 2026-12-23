// 위에서 본 초파리 (게임 화면). 교수님 피드백(2026-12-08): 실제 모양은 징그러워서 귀여운 그림으로.
// 둥근 머리 + 반짝이는 큰 눈, 통통한 몸 (줄무늬 두 개), 둥근 날개 한 쌍, 짧고 뭉툭한 다리 여섯, 끝이 동그란 더듬이.
// 좌표: x = 앞, y = 옆 (좌우 대칭). 더듬이 끝 5.4 ~ 날개 끝 −5.8. 원점에서 앞뒤 한가운데가 FLY_MID만큼 뒤에 있다.
// arena_render.js가 이 한가운데를 초파리 위치(env.pos)에 놓고 FLY배로 그린다.
// 색 (palette.js, 한 색 = 한 뜻): 실제 초파리 = 흰색 계열, 눈 = 눈 신호의 빨강, 상상 속 초파리 = 전부 파랑
import { PAL_DARK, rgb } from "../palette.js";

const INK = [20, 22, 30];
const mix = (c, d, t) => c.map((v, i) => Math.round(v + (d[i] - v) * t));
const tones = (c, eye) => ({
  body: rgb(c), belly: rgb(mix(c, INK, 0.1)), stripe: rgb(mix(c, INK, 0.38)), edge: rgb(mix(c, INK, 0.55)),
  leg: rgb(mix(c, INK, 0.3)), wing: rgb(c, 0.5), wingEdge: rgb(c, 0.85), eye: rgb(eye), pupil: rgb(mix(eye, INK, 0.55)), shine: "#fff",
});
export const FLY_MID = -0.2;
export const REAL_FLY = tones(PAL_DARK.real, PAL_DARK.pred);
export const DREAM_FLY = tones(PAL_DARK.dream, mix(PAL_DARK.dream, [30, 70, 150], 0.45));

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
