// 위에서 본 초파리 모양 (게임 화면). 머리 + 큰 겹눈, 더듬이, 가슴, 줄무늬 배, 날개 한 쌍, 다리 여섯.
// 좌표: x = 앞, y = 옆 (좌우 대칭), 원점 = 목 근처. 더듬이 끝 4.7 ~ 날개 끝 −10.5.
// 화면에서 길이가 16px쯤으로 작아서, 잔무늬(날개맥 · 가슴 줄)는 빼고 선을 굵게 그린다.
// arena_render.js가 이 모양의 앞뒤 한가운데(FLY_MID만큼 앞으로 민 곳)를 초파리 위치(env.pos)에 놓고 FLY배로 그린다.
// 색 (palette.js, 한 색 = 한 뜻): 실제 초파리 = 흰색 계열, 겹눈 = 눈 신호의 빨강, 상상 속 초파리 = 전부 파랑
import { PAL_DARK, rgb } from "../palette.js";

const mix = (c, d, t) => c.map((v, i) => Math.round(v + (d[i] - v) * t));
const tones = (c, eye) => ({
  body: rgb(c), shadow: rgb(mix(c, [20, 22, 30], 0.28)), stripe: rgb(mix(c, [20, 22, 30], 0.72)),
  leg: rgb(mix(c, [20, 22, 30], 0.12)), wing: rgb(c, 0.34), vein: rgb(c, 0.7), eye: rgb(eye),
});
export const FLY_MID = 2.9;
export const REAL_FLY = tones(PAL_DARK.real, PAL_DARK.pred);
export const DREAM_FLY = tones(PAL_DARK.dream, mix(PAL_DARK.dream, [20, 40, 90], 0.5));

// 다리 [몸에 붙는 곳, 무릎, 발끝] (한쪽). 걸을 때 세 개씩 번갈아 움직인다 (왼앞 · 오른가운데 · 왼뒤 / 나머지)
const LEGS = [
  [[0.3, 1.4], [2.0, 3.5], [3.9, 4.3]],
  [[-1.2, 1.7], [-1.0, 4.2], [-1.9, 6.0]],
  [[-2.5, 1.5], [-4.3, 4.0], [-7.0, 5.2]],
];

// ctx의 x축 = 머리 방향으로 맞춘 뒤 부른다.
// gait: −1 · 0 · 1 (걸음, 0 = 서 있음), fly: 날개를 펼침 (점프 직후)
export function drawFly(ctx, c, { gait = 0, fly = false } = {}) {
  const ell = (x, y, rx, ry, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, 2 * Math.PI); };
  ctx.lineCap = ctx.lineJoin = "round";

  // 다리 (몸 아래)
  ctx.strokeStyle = c.leg;
  for (const s of [1, -1]) LEGS.forEach(([a, k, f], i) => {
    const d = gait * 0.9 * (i % 2 ? -s : s);
    ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(a[0], s * a[1]); ctx.lineTo(k[0] + d * 0.5, s * k[1]); ctx.lineTo(f[0] + d, s * f[1]); ctx.stroke();
  });

  // 배: 뒤로 갈수록 뾰족, 어두운 가로 줄무늬
  const abdomen = () => {
    ctx.beginPath();
    ctx.moveTo(-2.5, 0);
    ctx.bezierCurveTo(-2.5, 2.9, -6.6, 3.2, -8.1, 0);
    ctx.bezierCurveTo(-6.6, -3.2, -2.5, -2.9, -2.5, 0);
    ctx.closePath();
  };
  ctx.save();
  abdomen(); ctx.fillStyle = c.body; ctx.fill(); ctx.clip();
  ctx.strokeStyle = c.stripe; ctx.lineWidth = 0.6;
  for (const x of [-4.1, -5.6]) { ctx.beginPath(); ctx.moveTo(x + 0.6, -2.6); ctx.quadraticCurveTo(x - 0.6, 0, x + 0.6, 2.6); ctx.stroke(); }
  ctx.fillStyle = c.stripe; ctx.beginPath(); ctx.moveTo(-6.4, -2.6); ctx.quadraticCurveTo(-7.7, 0, -6.4, 2.6); ctx.lineTo(-9, 2.6); ctx.lineTo(-9, -2.6); ctx.fill();
  ctx.restore();

  // 가슴 + 작은방패판
  ell(-2.9, 0, 0.9, 1.15); ctx.fillStyle = c.shadow; ctx.fill();
  ell(-1.0, 0, 2.35, 1.95); ctx.fillStyle = c.body; ctx.fill();

  // 날개: 쉴 때는 등 뒤로 접혀 배보다 길게, 점프 직후에는 옆으로 펼침
  for (const s of [1, -1]) {
    ctx.save();
    ctx.translate(-0.9, s * 1.15);
    ctx.scale(1, s);
    ctx.rotate(fly ? -1.05 : -0.25);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-2.5, 1.7, -7.6, 2.3, -9.6, 0.5);
    ctx.bezierCurveTo(-10.1, -0.9, -5.2, -1.9, 0, 0);
    ctx.closePath();
    ctx.fillStyle = c.wing; ctx.fill();
    ctx.strokeStyle = c.vein; ctx.lineWidth = 0.3; ctx.stroke();
    ctx.restore();
  }

  // 머리 · 더듬이 · 겹눈
  ctx.strokeStyle = c.leg; ctx.lineWidth = 0.45;
  for (const s of [1, -1]) { ctx.beginPath(); ctx.moveTo(3.0, s * 0.4); ctx.lineTo(3.9, s * 0.6); ctx.lineTo(4.7, s * 1.35); ctx.stroke(); }
  ell(2.1, 0, 1.25, 1.75); ctx.fillStyle = c.body; ctx.fill();
  ctx.fillStyle = c.eye;
  for (const s of [1, -1]) { ell(2.2, s * 1.6, 1.4, 1.1, s * -0.25); ctx.fill(); }
}
