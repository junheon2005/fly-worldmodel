// 아레나를 캔버스에 그린다 (env/fly_arena.py의 render와 같은 배치. 초파리만 삼각형 대신 그림으로: fly_shape.js)
import { ARENA, N_EYE } from "./arena.js";
import { PAL, shade, rgb } from "../palette.js";   // 먹이 초록, 포식자 빨강, 상상 파랑, 실제 초파리 검정 계열 (밝은 배경용 색)
import { drawFly, drawFood, drawPredator, FLY_MID, REAL_FLY, DREAM_FLY } from "./fly_shape.js";

// 밝은 배경 (사용자 2026-12-27: "검은색 말고 먹이 냄새나 객체 잘 드러나는 색"). 냄새는 잉크처럼 곱해 겹쳐서, 초록 · 노랑이 겹친 곳도 둘 다 보인다.
// a = 가장 진한 곳(중심)의 진하기
const FLOOR = [252, 252, 249], OUTSIDE = [236, 238, 242];
const ODOR = { c: [100, 212, 118], a: 0.75 }, CO2 = { c: [255, 212, 45], a: 0.9 };

const FLY = 0.68;  // 초파리를 그리는 배율. 더듬이 끝 ~ 날개 끝이 약 7.6 mm = 예전 삼각형(길이 7, 폭 5)과 같은 크기 (사용자: 크게 그린 것은 너무 큼)
const RES = 2;   // 캔버스 픽셀을 이만큼 촘촘하게 (초파리의 다리 · 날개가 뭉개지지 않게). 그리는 좌표는 HTML에 적은 크기 그대로

// 그릴 것 (튜토리얼 tutorial.js가 하나씩 켬. 평소에는 모두 켜짐): 초파리 · 먹이 · 먹이 냄새 · CO₂ 구름 · 포식자 · 위아래 글자와 눈 막대(hud).
// mark: 지금 소개하는 것("fly" | "food" | "odor" | "co2" | "predator")만 또렷하고 나머지 게임 화면은 흐리게 + 그것에 동그라미
export const LAYERS = { fly: true, food: true, odor: true, co2: true, predator: true, hud: true, mark: null };
let current = null;   // 마지막으로 만든 렌더러 (층을 바꾸면 멈춘 화면도 바로 다시 그림)
export function setArenaLayers(o) {
  Object.assign(LAYERS, o);
  if (current) current.demo0 = performance.now();
  current?.redraw();
}
// 튜토리얼의 포식자 단계: 게임은 멈춰 있으므로, 예시 거미가 초파리에게 다가오는 모습을 되풀이해 그림 (게임 상태는 바꾸지 않음).
//   시작 자리: 초파리에서 45 mm, 경기장 가운데 쪽, 먹이와 겹치지 않게. 빠르기는 걸음이 잘 보이게 천천히
const DEMO = { from: 45, speed: 18, walk: 1.9, fade: 0.25, loop: 2.6 };   // mm, mm/s, 나머지 초
const PACE = 10.5;   // 거미가 한 걸음에 가는 거리 (mm). 발이 바닥에 꼭 붙는 걸음(5.3)의 두 배: 게임 빠르기(1초에 20스텝)에서도 다리가 떨리지 않고 걷는 것으로 보이게
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function examplePredator(env) {
  const [x, y] = env.pos, a = Math.atan2(-y, -x), at = (d) => [x + 45 * Math.cos(a + d), y + 45 * Math.sin(a + d)];
  return [0, 0.8, -0.8, 1.5, -1.5].map(at).find((p) => Math.hypot(p[0] - env.food[0], p[1] - env.food[1]) > 22 && Math.hypot(...p) < ARENA.radius - 14) ?? at(0);
}

export class ArenaRenderer {
  constructor(canvas) {
    current = this;
    this.canvas = canvas;
    this.size = canvas.width;
    canvas.width = canvas.height = this.size * RES;
    this.ctx = canvas.getContext("2d");
    this.bg = {};                                     // 냄새 배경 (자리마다 하나씩: 전체 · 튜토리얼에서 소개하는 구름만)
    this.sprite = document.createElement("canvas");   // 반투명 초파리(상상)를 한 장으로 그려 두는 곳
    this.last = null;                                 // 직전에 그린 스텝 (걸음 모양용)
    this.gait = 0;
    this.demo0 = 0;                                   // 튜토리얼 예시 거미가 걷기 시작한 때
    this.glide = null;                                // 포식자가 스텝 사이를 걸어가는 중 (track)
    this.raf = 0;
  }

  // 초파리 한 마리. alpha < 1이면 따로 그린 뒤 한 장으로 겹친다 (부분끼리 겹친 곳이 진해지지 않게)
  fly([x, y], heading, scale, tone, opt = {}, alpha = 1) {
    const put = (ctx, cx, cy) => {
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(-heading); ctx.scale(scale * FLY, scale * FLY);   // 화면은 y가 아래로
      ctx.translate(FLY_MID, 0);
      drawFly(ctx, tone, opt);
      ctx.restore();
    };
    if (alpha >= 1) return put(this.ctx, x, y);
    const w = Math.ceil(26 * scale * FLY), g = this.sprite.getContext("2d");
    this.sprite.width = this.sprite.height = w * RES;   // 크기를 다시 주면 지워짐
    g.scale(RES, RES);
    put(g, w / 2, w / 2);
    this.ctx.globalAlpha = alpha;
    this.ctx.drawImage(this.sprite, x - w / 2, y - w / 2, w, w);
    this.ctx.globalAlpha = 1;
  }

  // 걸음: 새 스텝에서 움직였으면(걷기 · 돌기) 다리를 번갈아, 안 움직였으면 선 자세. 같은 스텝을 다시 그리면 그대로
  updateGait(env) {
    const p = this.last;
    if (p && p.steps === env.steps) return;
    const moved = p && env.steps > p.steps && (Math.hypot(env.pos[0] - p.x, env.pos[1] - p.y) > 0.1 || Math.abs(Math.sin(env.heading - p.h)) > 0.02);
    this.gait = moved ? (this.gait > 0 ? -1 : 1) : 0;
    this.last = { steps: env.steps, x: env.pos[0], y: env.pos[1], h: env.heading };
  }

  // 냄새 배경 (먹이 초록, CO2 노랑): 먹이·CO2 위치가 바뀔 때만 다시 계산. slot = 그림을 간직할 자리, odor · co2 = 그릴 구름
  background(slot, env, size, scale, odor, co2On) {
    const key = `${size}|${env.food}|${env.co2}|${odor}|${co2On}`, b = this.bg[slot] ??= { cv: document.createElement("canvas") };
    if (key === b.key) return b.cv;
    b.key = key;
    const res = 160;                                   // 낮은 해상도로 계산 후 확대
    b.cv.width = b.cv.height = res;
    const g = b.cv.getContext("2d");
    const img = g.createImageData(res, res);
    const s = scale * (res / size);
    for (let y = 0; y < res; y++) {
      for (let x = 0; x < res; x++) {
        const wx = (x - res / 2) / s, wy = -(y - res / 2) / s;
        const k = 4 * (y * res + x);
        const food = odor ? Math.exp(-((wx - env.food[0]) ** 2 + (wy - env.food[1]) ** 2) / (2 * ARENA.foodSpread ** 2)) : 0;
        const co2 = co2On ? Math.exp(-((wx - env.co2[0]) ** 2 + (wy - env.co2[1]) ** 2) / (2 * ARENA.co2Spread ** 2)) : 0;
        for (let i = 0; i < 3; i++) img.data[k + i] = FLOOR[i] * (1 - ODOR.a * food * (1 - ODOR.c[i] / 255)) * (1 - CO2.a * co2 * (1 - CO2.c[i] / 255));
        img.data[k + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return b.cv;
  }

  // 마지막 장면을 지금 층(LAYERS)으로 다시 그림 (멈춘 동안 튜토리얼이 층을 바꿀 때)
  redraw() {
    if (this.lastDraw) this.paint();
    this.animate();
  }

  // 게임은 1초에 20스텝이라, 포식자는 스텝 사이를 부드럽게 걸어가게 이어 그림 (직전에 보이던 자리 → 이번 스텝의 자리, 한 스텝 시간 동안).
  //   멈추면 그 스텝의 정확한 자리에서 섬. walk = 지금까지 걸은 거리 (mm, 다리 움직임)
  track(env) {
    const g = this.glide, now = performance.now(), to = env.predator;
    if (!to) { this.glide = null; return; }
    if (g && g.steps === env.steps) return;
    const next = g && env.steps === g.steps + 1, from = next ? this.predatorAt(now) : { p: to, walk: 0 };
    const ms = g ? now - g.t0 : 0;   // 한 스텝에 걸린 시간 (멈췄다 다시 갈 때는 보통 빠르기로)
    this.glide = { steps: env.steps, from: from.p, to, walk: from.walk, t0: now, ms: !next ? 0 : ms > 250 ? 50 : Math.max(12, ms) };
  }
  predatorAt(now) {
    const g = this.glide, k = g.ms ? Math.min(1, (now - g.t0) / g.ms) : 1, d = [g.to[0] - g.from[0], g.to[1] - g.from[1]];
    return { p: [g.from[0] + k * d[0], g.from[1] + k * d[1]], walk: g.walk + k * Math.hypot(...d), moving: k < 1 };
  }
  // 튜토리얼 예시 거미: 다가오다 흐려지고, 처음 자리에서 다시
  demoAt(env, now) {
    const p = examplePredator(env), t = still() ? 0.5 : ((now - this.demo0) / 1000) % DEMO.loop, far = Math.min(t, DEMO.walk) * DEMO.speed, k = far / DEMO.from;
    return { p: [p[0] + k * (env.pos[0] - p[0]), p[1] + k * (env.pos[1] - p[1])], walk: far, moving: !still(),
      alpha: still() ? 1 : Math.max(0, Math.min(1, t / DEMO.fade, (DEMO.walk + DEMO.fade - t) / DEMO.fade)) };
  }
  animate() {
    if (this.raf || !this.moving) return;
    this.raf = requestAnimationFrame(() => { this.raf = 0; this.paint(); this.animate(); });
  }

  // 새 스텝: 먼저 그 스텝의 정확한 자리로 그리고 (DreamerV3 그림이 이 화면을 읽어 감), 화면에 나갈 때부터 걸어가는 모습으로
  // ghostAge: 유령 경로(상상)가 몇 스텝 전 상태에서 시작했는지
  draw(env, o = {}) {
    this.lastDraw = [env, o];
    this.track(env);
    this.paint(true);
    this.animate();
  }

  paint(exact = false) {
    const [env, { ghost = null, ghostAge = null }] = this.lastDraw, now = performance.now();
    const { ctx, size } = this;
    ctx.setTransform(RES, 0, 0, RES, 0, 0);
    const scale = size / (2 * ARENA.radius * 1.05);
    const px = (p) => [size / 2 + p[0] * scale, size / 2 - p[1] * scale];

    const m = LAYERS.mark, bg = this.background("all", env, size, scale, LAYERS.odor && m !== "odor", LAYERS.co2 && m !== "co2");
    const floor = (img) => { ctx.save(); ctx.beginPath(); ctx.arc(size / 2, size / 2, ARENA.radius * scale, 0, 2 * Math.PI); ctx.clip(); ctx.drawImage(img, 0, 0, size, size); ctx.restore(); };   // 냄새는 경기장 안에만
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = rgb(OUTSIDE); ctx.fillRect(0, 0, size, size);
    floor(bg);
    ctx.beginPath(); ctx.arc(size / 2, size / 2, ARENA.radius * scale, 0, 2 * Math.PI);
    ctx.strokeStyle = "rgb(150,156,168)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // 포식자: 초파리를 향해 걷는 거미
    const spider = ({ p, walk, alpha = 1 }) => {
      const r = ARENA.predatorRadius * scale;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(...px(p)); ctx.rotate(-Math.atan2(env.pos[1] - p[1], env.pos[0] - p[0])); ctx.scale(r, r);   // 화면은 y가 아래로
      drawPredator(ctx, walk / PACE);
      ctx.restore();
    };
    if (LAYERS.food) drawFood(ctx, ...px(env.food), ARENA.foodRadius * scale);   // 너비 = 먹는 거리 (반지름 foodRadius)
    const pred = m === "predator" ? this.demoAt(env, now) : !LAYERS.predator || !env.predator ? null : exact ? { p: env.predator, walk: this.glide.walk } : this.predatorAt(now);
    this.moving = !!pred && (m === "predator" ? pred.moving : this.predatorAt(now).moving);
    if (pred && m !== "predator") spider(pred);

    // 유령 초파리: 끝 위치의 반투명 초파리 + 상상 속 행동을 따라간 경로 (점선, 유령 위에)
    const here = px(env.pos);
    if (ghost && ghost.length > 1 && LAYERS.fly) {
      const end = px(ghost.at(-1));
      this.fly(end, ghost.at(-1)[2], scale, DREAM_FLY, {}, 0.6);
      ctx.strokeStyle = rgb(PAL.dream, 0.75);
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ghost.forEach((p, i) => { const [x, y] = px(p); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke();
      ctx.setLineDash([]);
      ghost.forEach((p, i) => {          // 스텝마다 작은 점
        const [x, y] = px(p);
        ctx.fillStyle = rgb(PAL.dream, 0.25 + 0.5 * (i / ghost.length));
        ctx.beginPath(); ctx.arc(x, y, 1.6, 0, 2 * Math.PI); ctx.fill();
      });
      // 상상이 시작된 위치 (빈 원) + 몇 스텝 전인지
      const [sx, sy] = px(ghost[0]);
      ctx.strokeStyle = rgb(PAL.dream, 0.9);
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(sx, sy, 4, 0, 2 * Math.PI); ctx.stroke();
      if (ghostAge != null) {
        ctx.fillStyle = rgb(PAL.dream, 0.95);
        ctx.font = "11px Consolas, monospace";
        const label = ghostAge === 0 ? "imagined from now" : `imagined from ${ghostAge} steps ago`;
        const tw = ctx.measureText(label).width;
        // 시작 위치의 위 · 아래로 가까운 자리부터 보며, 두 초파리와 겹치지 않고 화면 안인 첫 자리에 씀
        const lx = Math.min(size - 4 - tw, Math.max(4, sx - tw / 2)), u = FLY * scale, far = 8 * u;
        const clear = (y) => y > 36 && y < size - 28 && [here, end].every(([fx, fy]) =>
          Math.hypot(fx - Math.min(lx + tw, Math.max(lx, fx)), fy - Math.min(y + 3, Math.max(y - 9, fy))) > far);
        const dy = [-9, 18, -24, 33, -40, 49, -56, 65, -72, 81].find((d) => clear(sy + d)) ?? (sy > size / 2 ? -40 : 49);
        ctx.fillText(label, lx, sy + dy);
      }
    }

    // 초파리 (점프한 직후 두 스텝은 날개를 펼침)
    this.updateGait(env);
    if (LAYERS.fly) this.fly(here, env.heading, scale, REAL_FLY, { gait: this.gait, fly: env.cooldown >= ARENA.jumpCooldown - 2 });

    // 튜토리얼: 게임 화면을 옅게 덮어 흐리게 하고, 지금 소개하는 것만 그 위에 다시 그린 뒤 동그라미 (사용자 2026-12-27 "게임관련 튜토리얼에서는 해당되는거에 동그라미 쳐도 될거같아")
    if (m) {
      ctx.fillStyle = "rgba(255,255,255,.75)";
      ctx.fillRect(0, 0, size, size);
      if (m === "odor" || m === "co2") {   // 구름은 잉크처럼 곱해 겹침 (밑의 흐린 그림이 비치게)
        ctx.globalCompositeOperation = "multiply";
        floor(this.background("mark", env, size, scale, m === "odor", m === "co2"));
        ctx.globalCompositeOperation = "source-over";
      }
      if (m === "fly") this.fly(here, env.heading, scale, REAL_FLY, { gait: this.gait });
      if (m === "food" || m === "odor") drawFood(ctx, ...px(env.food), ARENA.foodRadius * scale);
      if (m === "predator") spider(pred);
      const [at, r] = { fly: [env.pos, 11], food: [env.food, 11], odor: [env.food, 42], co2: [env.co2, 37], predator: [pred?.p, 14] }[m];   // 반지름: 아레나 단위 (mm)
      if (at) {
        ctx.globalAlpha = pred?.alpha ?? 1;
        ctx.strokeStyle = "rgb(27,30,38)";
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(...px(at), r * scale, 0, 2 * Math.PI); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    if (!LAYERS.hud) return;
    // 상단: 좌/우 눈 접근신호
    const eyes = env.lastEyes || [];
    const w = Math.max(3, size / 80);
    eyes.forEach((v, i) => {
      const x = 10 + i * w + (i >= N_EYE ? 8 : 0);
      ctx.fillStyle = shade(PAL.pred, v, [212, 215, 222]);
      ctx.fillRect(x, 10, w - 1, 12);
    });
    ctx.fillStyle = "rgb(70,76,88)";
    ctx.font = "13px Consolas, monospace";
    ctx.fillText(`score ${env.score}  step ${env.steps}${env.cooldown ? "  [jump cooldown]" : ""}`, 10, size - 10);
  }
}
