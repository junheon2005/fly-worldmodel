// 아레나를 캔버스에 그린다 (env/fly_arena.py의 render와 같은 배치. 초파리만 삼각형 대신 그림으로: fly_shape.js)
import { ARENA, N_EYE } from "./arena.js";
import { PAL, shade, rgb } from "../palette.js";   // 먹이 초록, 포식자 빨강, 상상 파랑, 실제 초파리 검정 계열 (밝은 배경용 색)
import { drawFly, drawFood, drawPredator, FLY_MID, REAL_FLY, DREAM_FLY } from "./fly_shape.js";
import { sceneAt, POPS, GAS, gasAt, minus, clamp, ease, wrap, still } from "./demo_scenes.js";

// 밝은 배경 (사용자 2026-12-27: "검은색 말고 먹이 냄새나 객체 잘 드러나는 색"). 냄새는 잉크처럼 곱해 겹쳐서, 초록 · 노랑이 겹친 곳도 둘 다 보인다.
// a = 가장 진한 곳(중심)의 진하기
const FLOOR = [252, 252, 249], OUTSIDE = [236, 238, 242];
const ODOR = { c: [100, 212, 118], a: 0.75 }, CO2 = { c: [255, 212, 45], a: 0.9 };

const FLY = 0.68;  // 초파리를 그리는 배율. 더듬이 끝 ~ 날개 끝이 약 7.6 mm = 예전 삼각형(길이 7, 폭 5)과 같은 크기 (사용자: 크게 그린 것은 너무 큼)
const RES = 2;   // 캔버스 픽셀을 이만큼 촘촘하게 (초파리의 다리 · 날개가 뭉개지지 않게). 그리는 좌표는 HTML에 적은 크기 그대로

// 그릴 것 (튜토리얼 tutorial.js가 하나씩 켬. 평소에는 모두 켜짐): 초파리 · 먹이 · 먹이 냄새 · CO₂ 구름 · 포식자 · 위아래 글자와 눈 막대(hud).
// scene: 튜토리얼 게임 단계의 장면 이름 (demo_scenes.js SCENES). 게임은 멈춰 있고, 흐려진 게임 화면 위에 그 장면만 또렷하게 되풀이해 그림. first = level 장면을 어느 난이도부터
// onCue({ key: [행동, 값], cue } | null): 장면의 값이 바뀔 때 (게임 아래 입력 칸이 눌림 · 풍선의 표에서 지금인 줄)
export const LAYERS = { fly: true, food: true, odor: true, co2: true, predator: true, hud: true, scene: null, first: 0, onCue: null };
let current = null;   // 마지막으로 만든 렌더러 (층을 바꾸면 멈춘 화면도 바로 다시 그림)
export function setArenaLayers(o) {
  Object.assign(LAYERS, o);
  if (current) { current.demo0 = performance.now(); current.cueShown = null; }
  if (!LAYERS.scene) LAYERS.onCue?.(null);
  current?.redraw();
}
// 튜토리얼 모델 단계의 예시 게임 (tutorial.js, 값은 local_session.js demoClip): 진짜 게임의 마지막 장면을 간직해 두고 그 위에 예시를 그리다가, 끝나면 되돌림
export const arenaClip = {
  // 한 스텝: 먼저 그 스텝의 정확한 장면 (DreamerV3 그림이 읽음). next = 다음 스텝의 모습 (그 사이를 이어 그림)
  step(view, events, next) {
    if (!current?.lastDraw) return;
    current.real ??= current.lastDraw;
    current.next = null;
    current.draw(view, { events }, true);
    current.next = next;
  },
  // 다음 스텝까지 u(0~1)만큼 간 모습. veil = 되풀이의 처음과 끝에 서서히 나타나고 사라짐 (1 = 다 가림)
  tween(u, veil = 0) { if (current?.real) { current.u = u; current.veil = veil; current.paint(); } },
  stop() { current?.endClip(); },
};
const PACE = 10.5;   // 거미가 한 걸음에 가는 거리 (mm). 발이 바닥에 꼭 붙는 걸음(5.3)의 두 배: 게임 빠르기(1초에 20스텝)에서도 다리가 떨리지 않고 걷는 것으로 보이게
// 떠오르는 보상 숫자 (사용자 2027-01-01 "음식을 먹거나 잡혔을시 리워드를 다른 게임처럼 파리 위에 살짝씩 뜨는 걸로 … 값까지 넣어서", 2027-01-02 "predator에서 탈출했을떄 reward받는거"): 값 · 색은 demo_scenes.js POPS
//   작고 옅게, 서서히 나타나 천천히 떠오르며 사라짐 (사용자 2027-01-01 "너무 강조돼서 떠 강조 정도 낮추고 자연스럽게")
const POP = { ms: 1250, up: 6.5, rise: 7, size: 12.5, a: 0.85 };   // 보이는 시간, 초파리에서 처음 높이 (mm), 떠오르는 높이 (mm), 글자 (px), 가장 진할 때
const SOFT = "rgba(255,255,255,.75)";   // 장면 밑의 게임 화면을 덮는 옅은 흰색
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
    this.demo0 = 0;                                   // 튜토리얼 장면이 시작된 때
    this.cueShown = null;                             // 그 장면에서 마지막으로 알린 값 (onCue)
    this.real = null;                                 // 예시 게임을 그리는 동안 간직해 둔 진짜 게임의 마지막 장면 (arenaClip)
    this.next = null; this.u = 0; this.veil = 0;
    this.gone = null;                                 // 달아나서 사라지는 중인 거미
    this.glide = null;                                // 포식자가 스텝 사이를 걸어가는 중 (track)
    this.pops = [];                                   // 떠오르는 보상 숫자 { at, text, c, t0 }
    this.gas = { steps: -1, sum: 0, t0: 0 };          // CO₂ 안에서 깎여 아직 띄우지 않은 보상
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
  // 예시 게임을 끝내고 진짜 게임의 마지막 장면으로
  endClip() {
    if (!this.real) return;
    this.lastDraw = this.real;
    this.real = this.next = this.glide = this.gone = this.last = null;
    this.veil = 0; this.pops = []; this.gas.steps = -1;
    this.track(this.lastDraw[0]);
    this.redraw();
  }
  // 예시 게임의 스텝 사이: 초파리와 거미가 다음 자리로 가는 중 (새 판 · 마지막 스텝이면 그대로)
  between(a) {
    const b = this.next, u = this.u, mix = (p, q) => [p[0] + u * (q[0] - p[0]), p[1] + u * (q[1] - p[1])];
    if (!b || b.steps !== a.steps + 1) return a;
    return { ...a, pos: mix(a.pos, b.pos), heading: a.heading + u * wrap(b.heading - a.heading), predator: a.predator && b.predator ? mix(a.predator, b.predator) : a.predator };
  }
  animate() {
    if (this.raf || !this.moving || this.real) return;   // 예시 게임은 tutorial.js가 프레임마다 그림
    this.raf = requestAnimationFrame(() => { this.raf = 0; this.paint(); this.animate(); });
  }

  // 장면에서 지나온 길: 점 (스텝마다 하나) · 점선 (점프) · 화살표 (돈 만큼). 색 = 그 행동의 색 (게임 아래 입력 칸과 같음)
  trail({ fly, dots, line, arc }, px, scale) {
    const { ctx } = this, c = line ? PAL.jump : PAL.action, [x, y] = px(fly.pos);
    ctx.save();
    ctx.globalAlpha = fly.alpha;
    ctx.strokeStyle = ctx.fillStyle = rgb(c);
    ctx.lineWidth = 2; ctx.lineCap = "round";
    if (dots) {
      ctx.fillStyle = rgb(dots.c);
      for (const p of dots.at) { ctx.beginPath(); ctx.arc(...px(p), 1.35, 0, 2 * Math.PI); ctx.fill(); }
    }
    if (line) {
      ctx.setLineDash([1, 5]);
      ctx.beginPath(); ctx.moveTo(...px(line[0])); ctx.lineTo(...px(line[1])); ctx.stroke();
    }
    if (arc && Math.abs(arc.to - arc.from) > 0.06) {
      const turned = arc.to - arc.from, r = 9.5 * scale, tip = Math.sign(turned) * Math.min(Math.abs(turned), 0.24), q = -(arc.to - tip);   // 화살촉 길이만큼 앞에서 선을 끝냄. 화면은 y가 아래로라 각도 부호가 반대
      ctx.beginPath(); ctx.arc(x, y, r, -arc.from, q, turned > 0); ctx.stroke();
      const at = (ang, rr) => [x + rr * Math.cos(ang), y + rr * Math.sin(ang)];
      ctx.beginPath(); ctx.moveTo(...at(-arc.to, r)); ctx.lineTo(...at(q, r + 4.5)); ctx.lineTo(...at(q, r - 4.5)); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // 점프 뒤 쉬는 동안: 초파리 둘레의 고리가 줄어들고, 다 없어지면 다시 뛸 수 있음
  cooldownRing({ fly, cool }, px, scale) {
    if (!(cool > 0)) return;
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = 0.85 * fly.alpha;
    ctx.strokeStyle = rgb(PAL.jump);
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(...px(fly.pos), 9.5 * scale, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * cool); ctx.stroke();
    ctx.restore();
  }
  // 두 더듬이의 냄새 값을 머리 양옆에. 더 진한 쪽은 굵은 초록, 다른 쪽은 회색
  noses({ fly, nose: [l, r] }, px) {
    const { ctx } = this, h = fly.heading, side = (k) => px([fly.pos[0] - k * 15 * Math.sin(h), fly.pos[1] + k * 15 * Math.cos(h)]), even = Math.abs(l - r) < 0.008;
    ctx.save();
    ctx.globalAlpha = fly.alpha;
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    for (const [k, name, v, more] of [[1, "L", l, l > r], [-1, "R", r, r > l]]) {
      const [x, y] = side(k), t = `${name} ${v.toFixed(2)}`, on = more && !even;
      ctx.font = `${on ? 700 : 500} 12px "Segoe UI", system-ui, sans-serif`;
      ctx.lineWidth = 4; ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.strokeText(t, x, y);
      ctx.fillStyle = on || even ? rgb(PAL.food.map((c) => Math.round(c * 0.72))) : "rgb(120,127,140)";
      ctx.fillText(t, x, y);
    }
    ctx.restore();
  }
  // 시간 t = 0, 1, 2 …: 경기장 아래쪽 안
  clock(t) {
    const { ctx, size } = this, y = size * 0.87;
    ctx.save();
    ctx.fillStyle = "rgb(70,76,88)";
    ctx.textAlign = "right"; ctx.font = `italic 600 16px "Segoe UI", system-ui, sans-serif`; ctx.fillText("t", size / 2 - 8, y);
    ctx.textAlign = "left"; ctx.font = `600 16px "Segoe UI", system-ui, sans-serif`; ctx.fillText(`= ${t}`, size / 2 - 3, y);
    ctx.restore();
  }

  // 새 스텝: 먼저 그 스텝의 정확한 자리로 그리고 (DreamerV3 그림이 이 화면을 읽어 감), 화면에 나갈 때부터 걸어가는 모습으로
  // ghostAge: 유령 경로(상상)가 몇 스텝 전 상태에서 시작했는지
  //   clip = 튜토리얼의 예시 게임. 그동안 온 진짜 장면 (난이도를 바꿔 새 판이 된 때)은 간직만 해 둠
  draw(env, o = {}, clip = false) {
    if (this.real && !clip) { this.real = [env, o]; return; }
    const before = this.lastDraw?.[0];
    this.lastDraw = [env, o];
    if (o.events?.includes("escaped") && before?.predator) this.gone = { ...this.predatorAt(performance.now()), t0: performance.now() };
    this.track(env);
    for (const ev of o.events ?? []) if (POPS[ev] && !LAYERS.scene) this.pops.push({ at: [...env.pos], text: POPS[ev][0], c: POPS[ev][1], t0: performance.now() });
    this.inhale(env);
    this.paint(true);
    this.animate();
  }
  // CO₂ 안에서 깎인 보상을 모아, 들어간 뒤 GAS.ms마다 · 나올 때 하나씩 띄움
  inhale(env) {
    const a = this.gas, now = performance.now(), next = env.steps === a.steps + 1;
    if (env.steps === a.steps) return;
    a.steps = env.steps;
    if (!next) { a.sum = 0; return; }   // 새 판
    const g = gasAt(env.pos, env.co2), inside = g > GAS.in;
    if (inside) { if (!a.sum) a.t0 = now; a.sum += ARENA.co2Penalty * g; }
    if (a.sum >= 0.1 && (!inside || now - a.t0 >= GAS.ms) && !LAYERS.scene) { this.pops.push({ at: [...env.pos], text: minus(a.sum), c: GAS.c, t0: now }); a.sum = 0; }
    if (!inside) a.sum = 0;
  }

  // 떠오르는 숫자 하나. age = 뜬 지 몇 ms
  number(p, age, px) {
    const u = age / POP.ms;
    if (u < 0 || u >= 1) return;
    const { ctx, size } = this, rise = still() ? 0.5 : 1 - (1 - u) ** 2, [x, y] = px([p.at[0], p.at[1] + POP.up + POP.rise * rise]);
    ctx.save();
    ctx.globalAlpha = POP.a * ease(u / 0.2) * (1 - ease((u - 0.45) / 0.55));
    ctx.font = `600 ${POP.size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = "center"; ctx.lineJoin = "round";
    const tx = Math.min(size - 16, Math.max(16, x)), ty = Math.max(36, y);
    ctx.lineWidth = 2.5; ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.strokeText(p.text, tx, ty);
    ctx.fillStyle = rgb(p.c); ctx.fillText(p.text, tx, ty);
    ctx.restore();
  }

  paint(exact = false) {
    const [view, { ghost = null, ghostAge = null }] = this.lastDraw, now = performance.now(), env = this.real && !exact ? this.between(view) : view;
    const { ctx, size } = this;
    ctx.setTransform(RES, 0, 0, RES, 0, 0);
    const scale = size / (2 * ARENA.radius * 1.05);
    const px = (p) => [size / 2 + p[0] * scale, size / 2 - p[1] * scale];

    const m = LAYERS.scene, sc = m ? sceneAt(m, env, (now - this.demo0) / 1000, LAYERS.first) : null;   // 튜토리얼 게임 단계의 장면
    const bg = this.background("all", env, size, scale, LAYERS.odor && m !== "odor", LAYERS.co2 && m !== "co2");
    const floor = (img) => { ctx.save(); ctx.beginPath(); ctx.arc(size / 2, size / 2, ARENA.radius * scale, 0, 2 * Math.PI); ctx.clip(); ctx.drawImage(img, 0, 0, size, size); ctx.restore(); };   // 냄새는 경기장 안에만
    ctx.imageSmoothingEnabled = true;
    ctx.fillStyle = rgb(OUTSIDE); ctx.fillRect(0, 0, size, size);
    floor(bg);
    ctx.beginPath(); ctx.arc(size / 2, size / 2, ARENA.radius * scale, 0, 2 * Math.PI);
    ctx.strokeStyle = "rgb(150,156,168)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // 포식자: 초파리를 향해 걷는 거미
    const spider = ({ p, walk, alpha = 1 }, face = env.pos) => {
      const r = ARENA.predatorRadius * scale;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(...px(p)); ctx.rotate(-Math.atan2(face[1] - p[1], face[0] - p[0])); ctx.scale(r, r);   // 화면은 y가 아래로
      drawPredator(ctx, walk / PACE);
      ctx.restore();
    };
    if (sc) {
      const cue = `${sc.key ?? ""}|${sc.cue ?? ""}`;
      if (cue !== this.cueShown) { this.cueShown = cue; LAYERS.onCue?.({ key: sc.key, cue: sc.cue }); }
    }
    if (LAYERS.food && !sc?.food) drawFood(ctx, ...px(env.food), ARENA.foodRadius * scale);   // 너비 = 먹는 거리 (반지름 foodRadius)
    const pred = !LAYERS.predator || !env.predator || sc?.spider ? null : exact ? { p: env.predator, walk: this.glide.walk } : this.real ? { ...this.predatorAt(now), p: env.predator } : this.predatorAt(now);
    if (this.gone && now - this.gone.t0 > 350) this.gone = null;
    this.pops = m ? [] : this.pops.filter((p) => now - p.t0 < POP.ms);
    this.moving = this.pops.length > 0 || !!this.gone || (!!sc && !still()) || !!pred?.moving;
    if (pred) spider(pred);
    if (this.gone && !exact && !m) spider({ ...this.gone, alpha: 1 - ease((now - this.gone.t0) / 350) });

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
    if (LAYERS.fly && !sc) this.fly(here, env.heading, scale, REAL_FLY, { gait: this.gait, fly: env.cooldown >= ARENA.jumpCooldown - 2 });

    // 튜토리얼: 게임 화면을 옅게 덮어 흐리게 하고, 장면만 그 위에 또렷하게 그린 뒤 소개하는 것에 동그라미 (사용자 2026-12-27 "게임관련 튜토리얼에서는 해당되는거에 동그라미 쳐도 될거같아")
    if (sc?.fly) {
      ctx.fillStyle = SOFT;
      ctx.fillRect(0, 0, size, size);
      if (m === "odor" || m === "co2") {   // 구름은 잉크처럼 곱해 겹침 (밑의 흐린 그림이 비치게)
        ctx.globalCompositeOperation = "multiply";
        floor(this.background("mark", env, size, scale, m === "odor", m === "co2"));
        ctx.globalCompositeOperation = "source-over";
      }
      if (sc.ring?.alpha > 0) {   // r: 아레나 단위 (mm). 초파리 · 숫자보다 먼저 그려 글자를 가로지르지 않게
        ctx.globalAlpha = sc.ring.alpha;
        ctx.strokeStyle = "rgb(27,30,38)";
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(...px(sc.ring.at), sc.ring.r * scale, 0, 2 * Math.PI); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      this.trail(sc, px, scale);
      if (sc.food) {
        ctx.globalAlpha = sc.foodAlpha ?? 1;
        drawFood(ctx, ...px(sc.food), ARENA.foodRadius * scale);
        ctx.globalAlpha = 1;
      }
      if (sc.spider?.alpha > 0) spider(sc.spider, sc.face);
      if (sc.fly.alpha > 0) this.fly(px(sc.fly.pos), sc.fly.heading, scale, REAL_FLY, { gait: sc.fly.gait, fly: sc.fly.wings }, sc.fly.alpha);
      this.cooldownRing(sc, px, scale);
      if (sc.nose) this.noses(sc, px);
    }
    if (sc?.clock != null) this.clock(sc.clock);

    // 떠오르는 보상 숫자. DreamerV3가 읽어 가는 정확한 장면(exact)에는 그리지 않음
    if (!exact) for (const p of sc ? sc.pops ?? [] : this.pops) this.number(p, p.age ?? now - p.t0, px);
    if (this.real && !exact && this.veil > 0) { ctx.fillStyle = `rgba(255,255,255,${clamp(this.veil).toFixed(3)})`; ctx.fillRect(0, 0, size, size); }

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
