// 아레나를 캔버스에 그린다 (env/fly_arena.py의 render와 같은 배치. 초파리만 삼각형 대신 실제 모양으로: fly_shape.js)
import { ARENA, N_EYE } from "./arena.js";
import { PAL_DARK, rgb } from "../palette.js";   // 먹이 초록, 포식자 빨강, 상상 파랑, 실제 초파리 흰색
import { drawFly, FLY_MID, REAL_FLY, DREAM_FLY } from "./fly_shape.js";

const FLY = 0.5;   // 초파리를 그리는 배율. 더듬이 끝 ~ 날개 끝이 약 7.6 mm = 예전 삼각형(길이 7, 폭 5)과 같은 크기 (사용자: 크게 그린 것은 너무 큼)
const RES = 2;   // 캔버스 픽셀을 이만큼 촘촘하게 (초파리의 다리 · 날개가 뭉개지지 않게). 그리는 좌표는 HTML에 적은 크기 그대로

export class ArenaRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.size = canvas.width;
    canvas.width = canvas.height = this.size * RES;
    this.ctx = canvas.getContext("2d");
    this.bgKey = null;
    this.bg = document.createElement("canvas");
    this.sprite = document.createElement("canvas");   // 반투명 초파리(상상)를 한 장으로 그려 두는 곳
    this.last = null;                                 // 직전에 그린 스텝 (걸음 모양용)
    this.gait = 0;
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

  // 냄새 배경 (먹이 초록, CO2 노랑): 먹이·CO2 위치가 바뀔 때만 다시 계산
  background(env, size, scale) {
    const key = `${size}|${env.food}|${env.co2}`;
    if (key === this.bgKey) return;
    this.bgKey = key;
    const res = 160;                                   // 낮은 해상도로 계산 후 확대
    this.bg.width = this.bg.height = res;
    const g = this.bg.getContext("2d");
    const img = g.createImageData(res, res);
    const s = scale * (res / size);
    for (let y = 0; y < res; y++) {
      for (let x = 0; x < res; x++) {
        const wx = (x - res / 2) / s, wy = -(y - res / 2) / s;
        const k = 4 * (y * res + x);
        if (wx * wx + wy * wy > ARENA.radius ** 2) {
          img.data.set([12, 12, 12, 255], k);
          continue;
        }
        const food = Math.exp(-((wx - env.food[0]) ** 2 + (wy - env.food[1]) ** 2) / (2 * ARENA.foodSpread ** 2));
        const co2 = Math.exp(-((wx - env.co2[0]) ** 2 + (wy - env.co2[1]) ** 2) / (2 * ARENA.co2Spread ** 2));
        img.data.set([20 + 120 * co2, 20 + 70 * food + 110 * co2, 28 + 10 * food, 255], k);
      }
    }
    g.putImageData(img, 0, 0);
  }

  // ghostAge: 유령 경로(상상)가 몇 스텝 전 상태에서 시작했는지
  draw(env, { ghost = null, ghostAge = null } = {}) {
    const { ctx, size } = this;
    ctx.setTransform(RES, 0, 0, RES, 0, 0);
    const scale = size / (2 * ARENA.radius * 1.05);
    const px = (p) => [size / 2 + p[0] * scale, size / 2 - p[1] * scale];

    this.background(env, size, scale);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.bg, 0, 0, size, size);
    ctx.strokeStyle = "rgb(90,90,100)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(size / 2, size / 2, ARENA.radius * scale, 0, 2 * Math.PI); ctx.stroke();

    const circle = (p, r, color) => {
      const [x, y] = px(p);
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x, y, r * scale, 0, 2 * Math.PI); ctx.fill();
    };
    circle(env.food, ARENA.foodRadius, rgb(PAL_DARK.food));
    if (env.predator) circle(env.predator, ARENA.predatorRadius, rgb(PAL_DARK.pred));

    // 유령 초파리: 끝 위치의 반투명 초파리 + 상상 속 행동을 따라간 경로 (점선, 유령 위에)
    const here = px(env.pos);
    if (ghost && ghost.length > 1) {
      const end = px(ghost.at(-1));
      this.fly(end, ghost.at(-1)[2], scale, DREAM_FLY, {}, 0.6);
      ctx.strokeStyle = rgb(PAL_DARK.dream, 0.75);
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ghost.forEach((p, i) => { const [x, y] = px(p); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke();
      ctx.setLineDash([]);
      ghost.forEach((p, i) => {          // 스텝마다 작은 점
        const [x, y] = px(p);
        ctx.fillStyle = rgb(PAL_DARK.dream, 0.25 + 0.5 * (i / ghost.length));
        ctx.beginPath(); ctx.arc(x, y, 1.6, 0, 2 * Math.PI); ctx.fill();
      });
      // 상상이 시작된 위치 (빈 원) + 몇 스텝 전인지
      const [sx, sy] = px(ghost[0]);
      ctx.strokeStyle = rgb(PAL_DARK.dream, 0.9);
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(sx, sy, 4, 0, 2 * Math.PI); ctx.stroke();
      if (ghostAge != null) {
        ctx.fillStyle = rgb(PAL_DARK.dream, 0.95);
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
    this.fly(here, env.heading, scale, REAL_FLY, { gait: this.gait, fly: env.cooldown >= ARENA.jumpCooldown - 2 });

    // 상단: 좌/우 눈 접근신호
    const eyes = env.lastEyes || [];
    const w = Math.max(3, size / 80);
    eyes.forEach((v, i) => {
      const x = 10 + i * w + (i >= N_EYE ? 8 : 0);
      ctx.fillStyle = `rgb(${40 + 215 * v},40,40)`;
      ctx.fillRect(x, 10, w - 1, 12);
    });
    ctx.fillStyle = "rgb(230,230,230)";
    ctx.font = "13px Consolas, monospace";
    ctx.fillText(`score ${env.score}  step ${env.steps}${env.cooldown ? "  [jump cooldown]" : ""}`, 10, size - 10);
  }
}
