// Q-learning · DQN 흐름 그림 (Transformer Explainer처럼 옅은 띠가 값이 옮겨 가는 길을 보여 줌).
// DQN은 같은 그림에서 가운데 세 단계만 바뀐다 (특징 → layer 1, 상태 ξ_t → φ_t, Q-table → Q head W^Q_3; Q-learning을 고친 것으로 보이게).
// 검은 영역 테두리: Q-learning에서만 ξ_t 칸과 그 Q-table 열 하나를 감싼다 (DQN에는 없음).
// 아래는 Q-learning 기준 설명:
//   오른쪽 게임 화면 위쪽 (두껍게 나옴) → 한 색의 얇은 띠 → 다시 두꺼워져 Sensory input 카드를 감쌈 (input 벡터 가운데 위)
//   → 띠가 넓어지며 36가닥으로 펼쳐짐(벡터화) → input o_t (36칸)
//   → 특징 d_t · l_t · c_t · p_t → 상태 ξ_t (72칸 원-핫) → Q-table (72 상태 × 18 행동)의 ξ_t 열
//   → action: Q(ξ_t, ·) → ε-greedy → a_t → 세 띠 → 게임 화면 아래의 세 입력 (전진 · 회전 · 점프)
// 구조 선택이 Q-learning이면 왼쪽 2/3을 이 그림 하나가 쓴다 (explorer.js setArch, style.css .left.qlmode).
// 게임 화면은 따로 그리지 않고 오른쪽 게임 칸의 실제 화면(#game)을 쓴다. 게임과 오가는 띠는 두 칸 위에 겹친 투명한 층(.qf-link)에
// 그리고, Q-learning 동안에는 게임 칸 아래 내용(점수 · 보상 그래프 · 사건)을 숨기고 게임 화면의 위치 · 크기를 이 그림에 맞춘다
// (layoutLinks: 위 띠가 카드 줄 높이에서 꺾여 게임 화면 위에서 넓어지고, 아래 세 입력이 a_t보다 위에 오게). 좁은 화면(게임 칸이 아래로)에서는 띠를 숨긴다.
// 학습한 Q-table이 없어서 Q 값 · 행동은 빈 칸이고, 관측 · 특징 · 상태 번호는 지금 게임의 실제 값이다.
// 띠나 칸(또는 왼쪽 단계 이름)을 누르면 그림이 왼쪽 빈 자리로 옮겨 가며 가운데 그림이 찌그러지고, 비운 자리에
// 그 부분의 계산 화면(explorer.js 상세 칸: 단계 구조도 · 식 · 행렬 연산)이 뜬다 (focusOn, placeFocus).
// 색 (palette.js, 한 색 = 한 뜻): 감각 = 초록(먹이) · 노랑(CO₂) · 빨강(눈), 걷기 = 주황, 점프 = 자홍, 값의 크기 = 회색 농도
import { PAL, rgb, shade } from "./palette.js";

// ---------- Q-learning 규칙 (baselines/qlearning.py와 같은 문턱값) ----------
// d_t 먹이 방향 (좌우 차이 ±0.02 밖이면 그쪽), l_t 먹이 세기 (최댓값 > 0.3), c_t CO₂ (최댓값 < 0.2면 없음, 아니면 센 쪽),
// p_t 접근 신호 (왼눈 · 오른눈 최댓값 > 0.05),  ξ_t = ((2·d_t + l_t)·3 + c_t)·4 + p_t  → 3 × 2 × 3 × 4 = 72
export const QL = { n: 72, alpha: 0.1, gamma: 0.99, D: ["left", "ahead", "right"], L: ["low", "high"], C: ["none", "left", "right"], P: ["none", "left", "right", "both"] };
export function qlState(o) {
  const diff = o[0] - o[1], d = diff > 0.02 ? 0 : diff < -0.02 ? 2 : 1, l = Math.max(o[0], o[1]) > 0.3 ? 1 : 0;
  const co2 = Math.max(o[2], o[3]), c = co2 < 0.2 ? 0 : o[2] >= o[3] ? 1 : 2;
  const eyeL = Math.max(...o.slice(4, 20)) > 0.05, eyeR = Math.max(...o.slice(20, 36)) > 0.05, p = (eyeL ? 1 : 0) + (eyeR ? 2 : 0);
  return { d, l, c, p, xi: ((2 * d + l) * 3 + c) * 4 + p };
}
const decode = (xi) => ({ p: xi % 4, c: Math.floor(xi / 4) % 3, d: Math.floor(xi / 24), l: Math.floor(xi / 12) % 2 });
const stateText = (s) => `food ${QL.D[s.d]} / ${QL.L[s.l]}, CO₂ ${QL.C[s.c]}, looming ${QL.P[s.p]}`;

// ---------- 배치 (viewBox 단위) ----------
const NS = "http://www.w3.org/2000/svg";
const VBW = 840, VBH = 664;
const INK = rgb(PAL.real), SUB = "#646b7a", EDGE = "#cfd4dc", NEU_T = "#2f3540", BLANK = "#f3f3f7";
const BAND = "#e3e6ec";                                                   // 게임 → input 띠 (한 색, 불투명: 두 층이 이어지는 곳에 이음매가 안 보이게)
const LX = 94, CX = 362;                                                 // 왼쪽 단계 이름 (오른쪽 맞춤, DQN 영역 테두리와 7만큼 띄움) · 가운데 줄
// 게임 → input 띠 (사용자 스케치 그대로): 게임 화면 위쪽 가운데에서 곧은 두꺼운 기둥이 올라와 → 위 모서리에서 왼쪽으로 꺾여 얇은 띠
// → 카드를 감싼 두꺼운 상자 (얇은 띠의 윗변 = 상자의 윗변, input 벡터 가운데 위) → 상자 양옆이 아래로 내려와 input 벡터 양끝으로 퍼짐
// → 36가닥이 카드에서 가늘게 나와 점점 굵어지며 input 칸 하나하나의 너비로 내려앉음 (벡터화). input 칸 뒤에 바탕 도형은 없음 (사용자)
const THIN = 22;                                                          // 가운데 얇은 띠 굵기 (viewBox)
const CARD = { w: 200, h: 100, y: 38 + THIN, m: 12, Lx: 70, bw: 56, gLR: 6, rowY: [45, 64, 83], rh: 11 };
CARD.x = CX - CARD.w / 2;
// 카드를 감싼 두꺼운 상자: 위 여백 = 얇은 띠 굵기 (카드 윗변 = 얇은 띠 아랫변과 한 높이), 옆 · 아래 여백 = m
const ENC = { x: CARD.x - CARD.m, y: CARD.y - THIN, w: CARD.w + 2 * CARD.m, h: THIN + CARD.h + CARD.m, r: 14 };
// 게임 쪽 두꺼운 기둥: 게임 화면 가운데(너비의 l ~ r 비율 구간)에서 곧게 올라옴, 얇은 띠 아래로 h(viewBox)만큼, 바깥 모서리 둥글기 rc · 안쪽 이음 fi (px)
const COL = { l: 0.22, r: 0.78, h: 36, rc: 10, fi: 8 };
const ROWS = [{ name: "Food odor", c: PAL.food, idx: [0, 1] }, { name: "CO₂", c: PAL.co2, idx: [2, 3] }, { name: "Eyes", c: PAL.pred, idx: null }];
// 띠는 닿는 칸 · 칩의 너비(또는 높이)에 꼭 맞게 닿는다 (삐져나오거나 틈이 생기지 않게). 칸 뒤 바탕 알약은 없음 (사용자)
// input 칸: 윗변 cy (카드 아래 47), 높이 ch, 너비 cw, 간격 pitch, 감각 묶음 사이 gg. 바탕 알약 없이 칸만
const IN = { cy: 207, ch: 20, cw: 8, pitch: 9, gg: 7 };
const FIB = { w0: 1.4 };                                                  // 가닥의 카드 쪽 굵기 (칸 쪽 굵기 = 칸 너비 cw)
const GROUPS = [
  { name: "food odor", n: 2, c: PAL.food }, { name: "CO₂", n: 2, c: PAL.co2 },
  { name: "left eye", n: 16, c: PAL.pred }, { name: "right eye", n: 16, c: PAL.pred },
];
// 특징 칩: 들어오고 나가는 띠가 칩 너비에 꼭 맞게 닿는다 (input 칸처럼). 그래서 모서리는 input 칸과 같은 작은 둥글기 r
const CHIP = { y: 276, h: 28, w: 86, gap: 12, r: 1.5 };
const VEC = { y: 338, h: 14, cw: 7.1 };
const TAB = { y: VEC.y + VEC.h + 10, rows: 18 };                         // 칸 크기 = VEC.cw (상태 열이 ξ 칸 바로 아래)
// action 줄 (바탕 알약 없이 칸만, input과 같음): Q 18칸 —gap— ε-greedy (너비 eps) —gap2— a_t 세로 3칸. h = 줄 높이 (칸들의 세로 가운데 맞춤)
//   Q 줄 → ε-greedy: Q 칸 높이(qw)로 나와 가늘어지며(w0) 들어감 · ε-greedy → a_t: 가늘게 나와 a_t 칸 높이(ah)로 굵어지며 칸에 꼭 맞게
const ACT = { y: 596, h: 56, qw: 12, qp: 13, gap: 30, eps: 50, gap2: 34, aw: 16, ah: 12, ap: 14, w0: 1.4 };
const A_COL = [PAL.action, PAL.action, PAL.jump];
const A_NAME = ["forward", "turn", "jump"];
const A_NOTE = ["forward speed 0, 0.5 or 1", "turn −1, 0 or +1 (+ = left)", "jump: no or yes"];
const PORT = { h: 22, gap: 10, below: 8 };                               // 게임 화면 아래 세 입력 (화면 px)
// ---------- 눌러서 계산 보기 (사용자: 선이나 구조를 누르면 그림이 왼쪽으로 스르르 찌그러지고 관련 연산이 가운데쯤 나타남) ----------
// 그림의 부분(data-part)을 누르면 그림 전체가 왼쪽 빈 자리로 옮겨 가고(svg가 칸보다 납작해 양옆이 빈 경우), 가운데 그림(qf-stage)이
// 왼쪽 끝을 축으로 가로로 s배 찌그러지며, 비운 오른쪽에 그 부분의 계산 화면이 뜬다 (explorer.js의 상세 칸 .half.wm: 단계 구조도 · 식 · 행렬 연산을 한꺼번에).
// 왼쪽 단계 이름은 찌그러지지 않는다. s는 계산 칸 폭이 panel(px) 이상 남는 한 크게 (min ~ max; 사용자: 너무 찌그러지지 않게 널널하게)
//   gap 찌그러진 그림 오른쪽 끝 ~ 계산 칸 왼쪽 (viewBox), pr 계산 칸 오른쪽 여백 (px, style.css와 같음)
const SQ = { min: 0.4, max: 0.72, gap: 26, panel: 500, pr: 18 };
// 부분 → 보여 줄 계산 [칸 키 (explorer.js wmSel), 단계]. 카드(+ 36가닥) · input 칸은 두 구조 모두 Sensory input → o_t (qobs, 감각을 이어 붙임)
const CLICK = {
  ql: { card: ["qobs", 0], in: ["qobs", 0], fb: ["qdisc", 0], chip: ["qdisc", 0], cv: ["qdisc", 1], xi: ["qdisc", 1], tab: ["qtab", 0], q: ["act", 0], qe: ["act", 0], ea: ["act", 0] },
  dqn: { card: ["qobs", 0], in: ["qobs", 0], w1: ["qenc", 0], l1: ["qenc", 0], w2: ["qenc", 1], l2: ["qenc", 1], w3: ["qhead", 0], head: ["qhead", 0], q: ["act", 0], qe: ["act", 0], ea: ["act", 0] },
};
// 계산 → 또렷하게 남길 부분 (그 계산의 입력 · 띠 · 출력). 나머지는 흐리게 (누른 부분은 늘 또렷)
const LIT = {
  "qobs:0": ["card", "in"], "qdisc:0": ["in", "fb", "chip"], "qdisc:1": ["chip", "cv", "xi"], "qtab:0": ["xi", "tab", "q"], "qtab:1": ["tab"], "act:0": ["q", "qe", "ea"],
  "qenc:0": ["in", "w1", "l1"], "qenc:1": ["l1", "w2", "l2"], "qhead:0": ["l2", "w3", "head", "q"],
};
const NARROW = "(max-width: 1100px)";                                     // style.css와 같은 경계: 이보다 좁으면 게임 칸이 아래로

// ---------- SVG 도우미 ----------
function el(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent?.appendChild(e);
  return e;
}
// "ξ_t", "Q(ξ_t, ·)", "ξ_{t+1}" 같은 아래첨자와 "x^Q_1" 같은 위첨자를 tspan으로
function setSub(t, s) {
  t.textContent = "";
  for (const part of String(s).split(/([_^]\{[^}]*\}|[_^].)/)) {
    if (!part) continue;
    const ts = el("tspan", {}, t);
    if ((part[0] === "_" || part[0] === "^") && part.length > 1) {
      ts.setAttribute("baseline-shift", part[0] === "_" ? "sub" : "super");
      ts.setAttribute("font-size", "72%");
      ts.textContent = part[1] === "{" ? part.slice(2, -1) : part.slice(1);
    } else ts.textContent = part;
  }
  return t;
}
function text(parent, x, y, s, o = {}) {
  const t = el("text", { x, y, "text-anchor": o.a || "start", "font-size": o.size || 12, "font-weight": o.w || 400, fill: o.fill || INK }, parent);
  return setSub(t, s);
}
const sub = (s) => String(s).replace(/_\{([^}]*)\}/g, "<sub>$1</sub>").replace(/_(.)/g, "<sub>$1</sub>").replace(/\^(.)/g, "<sup>$1</sup>");
const f1 = (v) => v.toFixed(1);
// 띠: 위 [a0, a1] (높이 ya) → 아래 [b0, b1] (높이 yb), 양옆은 부드러운 S자
function band(a0, a1, ya, b0, b1, yb) {
  const m = (ya + yb) / 2;
  return `M${f1(a0)},${f1(ya)} L${f1(a1)},${f1(ya)} C${f1(a1)},${f1(m)} ${f1(b1)},${f1(m)} ${f1(b1)},${f1(yb)} L${f1(b0)},${f1(yb)} C${f1(b0)},${f1(m)} ${f1(a0)},${f1(m)} ${f1(a0)},${f1(ya)} Z`;
}
// 가로로 흐르는 띠: 왼쪽 x = xa에서 [a0, a1] (세로) → 오른쪽 x = xb에서 [b0, b1], 양끝은 수평
function hband(xa, a0, a1, xb, b0, b1) {
  const m = (xa + xb) / 2;
  return `M${f1(xa)},${f1(a0)} C${f1(m)},${f1(a0)} ${f1(m)},${f1(b0)} ${f1(xb)},${f1(b0)} L${f1(xb)},${f1(b1)} C${f1(m)},${f1(b1)} ${f1(m)},${f1(a1)} ${f1(xa)},${f1(a1)} Z`;
}
// 꺾인 길 하나: (x0, y0)에서 출발 방향으로 가다가 모서리 (cx, cy)에서 둥글게 꺾여 (x1, y1)로
const corner = (x0, y0, cx, cy, x1, y1) => `M${f1(x0)},${f1(y0)} C${f1(cx)},${f1(cy)} ${f1(cx)},${f1(cy)} ${f1(x1)},${f1(y1)}`;
// 움직이는 띠: d 속성(예전 브라우저)과 CSS d(바뀔 때 미끄러지게) 둘 다
function setD(p, d) {
  p.setAttribute("d", d);
  p.style.d = `path("${d}")`;
}

// ---------- 풍선 도움말 (explorer.js와 같은 .flow-tip 모양) ----------
let tipEl = null;
function showTip(e, html) {
  if (!tipEl) { tipEl = document.createElement("div"); tipEl.className = "flow-tip"; document.body.appendChild(tipEl); }
  if (html != null) tipEl.innerHTML = html;
  tipEl.hidden = false;
  const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
  let x = e.clientX + 14, y = e.clientY + 16;
  if (x + w > innerWidth - 4) x = e.clientX - w - 10;
  if (y + h > innerHeight - 4) y = e.clientY - h - 10;
  tipEl.style.left = `${Math.max(4, x)}px`;
  tipEl.style.top = `${Math.max(4, y)}px`;
}
function hideTip() { if (tipEl) tipEl.hidden = true; }
const tipHTML = (name, dim, note) => `<div><b>${name}</b>${dim ? ` <span class="dm">(${dim})</span>` : ""}</div>${note ? `<div class="d">${note}</div>` : ""}`;
// html: 글 또는 (마우스가 올라간 요소 → 글) 함수. 함수면 움직일 때마다 다시 만든다 (값이 바뀌는 칸)
function tipOn(node, html) {
  const get = (e) => (typeof html === "function" ? html(e.target) : html);
  node.addEventListener("mouseover", (e) => { const h = get(e); if (h) showTip(e, h); else hideTip(); });
  node.addEventListener("mousemove", (e) => { const h = get(e); if (h) showTip(e, h); else hideTip(); });
  node.addEventListener("mouseleave", hideTip);
}

// ---------- 켜고 끄기 ----------
let host = null, R = null;
const opts = { obsName: (i) => `o_t[${i}]`, actName: (k) => `action ${k}`, mode: "ql" };
const ARIA = {
  ql: "Q-learning: the game's senses are read out, flattened into 36 values, turned into one of 72 discrete states, which picks a column of the Q-table; the chosen action's forward, turn and jump go back into the game",
  dqn: "DQN: the same flow as Q-learning, but the hand-made features, the 72 discrete states and the Q-table are replaced by a neural network (36 → 256 → 256 → 18 Q values); the Q head uses all of φ_t instead of one column of the table",
};

// Q-learning ↔ DQN: 같은 그림에서 가운데 단계만 겹쳐 바뀐다 (style.css .qf-only-ql / .qf-only-dqn)
function setMode(m) {
  R.mode = m === "dqn" ? "dqn" : "ql";
  R.svg.classList.toggle("qf-dqn", R.mode === "dqn");
  R.svg.setAttribute("aria-label", ARIA[R.mode]);
  placeHL();
}

// 영역 테두리: Q-learning에서만 고른 상태의 열을 감싼다 (첫 관측 전에는 숨김).
// DQN에는 테두리가 없다 (사용자 요청 2026-12-06 "윤곽 없애줘"): 흐려져 사라지고, 열 자리는 계속 따라가 둔다
function placeHL() {
  if (R.xi >= 0) R.hl.style.transform = `translate(${(R.vx0 + R.xi * VEC.cw).toFixed(2)}px, 0px)`;
  R.hl.style.opacity = R.mode !== "dqn" && R.xi >= 0 ? "" : "0";
}

// 게임 화면에 준 위치 · 크기를 되돌린다 (explorer.js fitGame이 다시 맞춤)
function releaseGame() {
  const g = document.getElementById("game");
  if (g) { g.style.marginTop = ""; g.style.width = ""; }
}

// 구조가 Q-learning 또는 DQN이면 켠다 (o.mode = "ql" | "dqn"). 처음 켤 때 그림을 만든다
// o.onFocus({ key, step } | null): 부분을 눌러 계산 화면을 열거나 닫을 때 (explorer.js가 상세 칸을 띄움)
export function showQFlow(on, o = {}) {
  host ??= document.getElementById("qflow");
  if (!host) return;
  Object.assign(opts, o);
  if (R?.focus && (!on || opts.mode !== R.mode)) unfocus();   // 구조를 바꾸면 계산 화면을 닫고 그림을 편다
  host.hidden = !on;
  if (on && !R) build();
  if (!R) return;
  R.visible = on;
  if (on) setMode(opts.mode);
  R.linkKey = "";
  if (on) requestAnimationFrame(layoutLinks);   // 칸 배치가 바뀐 뒤에 잰다
  else { R.link.style.display = "none"; hideTip(); releaseGame(); }
}

// ---------- 눌러서 계산 보기 ----------
// 부분을 누르면: 가운데 그림이 찌그러지고(qf-focus), 그 계산과 이어진 부분만 또렷하게, 게임과 오가는 띠는 숨김
function focusOn(key, step, part) {
  R.focus = { key, step, part };
  R.svg.classList.add("qf-focus");
  R.link.classList.add("qf-off");
  hideTip();
  litParts();
  placeFocus();
  opts.onFocus?.({ key, step });
}
// 계산 화면 안에서 단계를 넘겼을 때 (explorer.js goStep): 또렷한 부분만 새 단계에 맞춘다
export function focusQFlow(key, step) {
  if (!R?.focus || (R.focus.key === key && R.focus.step === step)) return;
  R.focus = { key, step, part: null };
  litParts();
}
// 계산 화면을 닫고 그림을 편다 (닫기 단추 · Esc · 그림의 빈 곳 · 구조 바꾸기)
export function blurQFlow() { if (R?.focus) unfocus(); }
function unfocus() {
  R.focus = null;
  R.svg.classList.remove("qf-focus");
  R.svg.style.transform = "translateX(0px)";
  R.stage.style.transform = "scaleX(1)";
  R.link.classList.remove("qf-off");
  for (const e of R.svg.querySelectorAll(".qf-dim")) e.classList.remove("qf-dim");
  opts.onFocus?.(null);
}
function litParts() {
  const on = new Set(LIT[`${R.focus.key}:${R.focus.step}`] || []);
  if (R.focus.part) on.add(R.focus.part);
  for (const e of R.svg.querySelectorAll("[data-part]")) e.classList.toggle("qf-dim", !e.dataset.part.split(" ").some((p) => on.has(p)));
}
// 계산 화면을 열 때의 배치 (움직임 중의 화면 위치가 아니라 CSS 배치 크기로 잼):
//   1) svg를 왼쪽으로 shift만큼 옮김 = 그림 왼쪽의 빈 자리 (preserveAspectRatio xMid). viewBox 0이 칸 안쪽 왼쪽 끝에 옴
//   2) 가운데 그림을 s배로 찌그러뜨림 (계산 칸이 SQ.panel 이상 남는 가장 큰 s, SQ.min ~ SQ.max)
//   3) 계산 칸의 왼쪽 끝 = 찌그러진 그림의 오른쪽 끝 + gap (왼쪽 2/3 칸 기준 px). style.css가 --qf-pl로 씀
function placeFocus() {
  const left = host.parentElement, w = R.svg.clientWidth, h = R.svg.clientHeight;
  if (!left || !w || !h) return;
  const lr = left.getBoundingClientRect(), hr = host.getBoundingClientRect();
  const k = Math.min(w / VBW, h / VBH), shift = Math.max(0, (w - VBW * k) / 2);
  const x0 = hr.left - lr.left + parseFloat(getComputedStyle(host).paddingLeft), span = R.sqr - R.sqx;
  const s = Math.min(SQ.max, Math.max(SQ.min, ((lr.width - SQ.pr - SQ.panel - x0) / k - SQ.gap - R.sqx) / span));
  R.svg.style.transform = `translateX(${(-shift).toFixed(1)}px)`;
  R.stage.style.transform = `scaleX(${s.toFixed(3)})`;
  left.style.setProperty("--qf-pl", `${Math.round(x0 + (R.sqx + s * span + SQ.gap) * k)}px`);
}

// ---------- 그리기 ----------
function build() {
  host.innerHTML = "";
  const svg = el("svg", { viewBox: `0 0 ${VBW} ${VBH}`, preserveAspectRatio: "xMidYMin meet", role: "img", "aria-label": ARIA.ql }, host);
  // 게임과 오가는 띠를 그리는 층: 화면 전체에 겹친 투명한 svg (좌표 = 화면 px)
  const link = el("svg", { class: "qf-link", "aria-hidden": "true" });
  document.body.appendChild(link);
  R = { svg, link, cells: [], fibers: [], chips: [], conv: [], band: null, ribs: [], ports: [], bars: [], ticks: [],
        visible: true, xi: -1, obs: null, linkKey: "", mode: "ql" };

  // 가로 위치들
  const cellX = [], cellG = [];
  let x = CX - (36 * IN.pitch - (IN.pitch - IN.cw) + 3 * IN.gg) / 2;
  GROUPS.forEach((g, j) => { if (j) x += IN.gg; for (let i = 0; i < g.n; i++) { cellX.push(x); cellG.push(j); x += IN.pitch; } });
  const inL = cellX[0], inR = cellX[35] + IN.cw;   // input 벡터 양끝
  const gRange = GROUPS.map((_, j) => { const xs = cellX.filter((_, i) => cellG[i] === j); return [xs[0], xs[xs.length - 1] + IN.cw]; });
  const chipX = [0, 1, 2, 3].map((j) => CX - (4 * CHIP.w + 3 * CHIP.gap) / 2 + j * (CHIP.w + CHIP.gap));
  const vx0 = CX - (QL.n * VEC.cw) / 2, vx1 = vx0 + QL.n * VEC.cw, tabBot = TAB.y + TAB.rows * VEC.cw;
  const qTot = 18 * ACT.qp - (ACT.qp - ACT.qw);
  // Q 18칸 줄을 가운데 줄(CX, 위 Q-table · Q head의 가운데)에 맞춘다 (사용자: 띠가 한쪽으로 휘지 않게). ε-greedy · a_t는 그 오른쪽으로
  const qx0 = CX - qTot / 2, epsX = qx0 + qTot + ACT.gap, ax = epsX + ACT.eps + ACT.gap2;
  const qy = ACT.y + (ACT.h - ACT.qw) / 2, acy = ACT.y + ACT.h / 2;                  // Q 칸 윗변 · 줄 가운데 높이
  const aY = (i) => ACT.y + (ACT.h - (2 * ACT.ap + ACT.ah)) / 2 + i * ACT.ap;
  Object.assign(R, { vx0, tabBot, qx0, qTot, qy, cellX, cellG, ax, aY, chipX });

  // ----- 띠의 그림 쪽 부분 (한 도형): 그림 오른쪽 끝에서 얇은 띠 → 카드를 감싼 상자 (띠 윗변 = 상자 윗변, 띠 아랫변은 상자 오른쪽에 둥글게 이음)
  //       → 상자 양옆이 내려와 input 벡터 양끝으로 퍼짐 (벡터화). 그림 오른쪽 끝부터 게임 화면까지는 .qf-link 층이 이어 그림 -----
  //   퍼지는 곳(상자 아랫변 eB ~ 칸 윗변)은 아래 가닥과 같은 높이 구간 · 같은 곡선(band: 위 · 아래 끝이 수직)이라
  //   가닥이 늘 회색 안에 들고, 맨 바깥 가닥의 바깥 변은 회색의 끝과 input 벡터 양끝에서 만난다
  const eB = ENC.y + ENC.h, eM = (eB + IN.cy) / 2;
  {
    //   상자(위 두 모서리 둥긂) + 오른쪽으로 나가는 얇은 띠(qf-tail)를 따로 그린다: 계산 화면을 열면 띠만 사라지고 상자는 찌그러진 채 남음.
    //   얇은 띠는 상자의 오른쪽 위 둥근 모서리를 덮고 상자 안으로 2만큼 겹쳐서 둘이 합친 모양 = 한 도형 (이음매 없음)
    const x0 = ENC.x, x1 = ENC.x + ENC.w, yT = ENC.y, yb = ENC.y + THIN, r = ENC.r, f = 8;
    el("path", { d: `M${x0},${yT + r} A${r} ${r} 0 0 1 ${x0 + r},${yT} H${x1 - r} A${r} ${r} 0 0 1 ${x1},${yT + r} V${eB}`
      + ` C${x1},${eM} ${inR},${eM} ${inR},${IN.cy} H${inL} C${inL},${eM} ${x0},${eM} ${x0},${eB} Z`, fill: BAND, "data-part": "card" }, svg);
    el("path", { class: "qf-tail", d: `M${x1 - r},${yT} H${VBW} V${yb} H${x1 + f} Q${x1},${yb} ${x1},${yb + f} H${x1 - 2} V${yT + r} H${x1 - r} Z`, fill: BAND }, svg);
  }

  // ----- 카드 → input: 카드 아랫변에서 36가닥이 가늘게(FIB.w0) 곧장 내려와, 상자 아랫변부터 펼쳐지며 점점 굵어져
  //   input 칸 하나의 너비(cw)로 칸 윗변에 꼭 맞게 내려앉음 (진하기 = 그 값). 이웃 가닥과는 겹치지 않음 -----
  const gF = el("g", { "data-part": "card" }, svg), fy0 = CARD.y + CARD.h, hw = FIB.w0 / 2;
  for (let i = 0; i < 36; i++) {
    const x0 = CARD.x + 10 + ((i + 0.5) * (CARD.w - 20)) / 36, xl = cellX[i], xr = xl + IN.cw;
    const d = `M${f1(x0 - hw)},${fy0} V${eB} C${f1(x0 - hw)},${eM} ${f1(xl)},${eM} ${f1(xl)},${IN.cy}`
      + ` H${f1(xr)} C${f1(xr)},${eM} ${f1(x0 + hw)},${eM} ${f1(x0 + hw)},${eB} Z`;
    R.fibers.push(el("path", { d, fill: rgb(GROUPS[cellG[i]].c), "fill-opacity": 0.2 }, gF));
  }

  // ----- input 칸 36개 (값 = 감각 색 농도) -----
  const gIn = el("g", { class: "qf-cells", "data-part": "in" }, svg);
  for (let i = 0; i < 36; i++) R.cells.push(el("rect", { x: cellX[i], y: IN.cy, width: IN.cw, height: IN.ch, rx: 1.5, fill: shade(GROUPS[cellG[i]].c, 0), "data-i": i }, gIn));
  tipOn(gIn, (t) => {
    const i = t.dataset?.i;
    if (i == null) return null;
    const v = R.obs ? R.obs[+i] : null;
    return tipHTML(`${opts.obsName(+i)}`, "", v == null ? "o<sub>t</sub>" : `o<sub>t</sub>[${+i}] = ${v.toFixed(3)}`);
  });

  // ----- Sensory input 카드 (띠의 두꺼운 곳 안). 뇌 칸의 Sensory input과 같은 모양: L 막대는 가운데에서 왼쪽으로, R 막대는 오른쪽으로 참 -----
  const cg = el("g", { class: "qf-card", "data-part": "card" }, svg);
  el("rect", { x: CARD.x, y: CARD.y, width: CARD.w, height: CARD.h, rx: 9, fill: "#fff", stroke: EDGE, "stroke-width": 1 }, cg);
  text(cg, CARD.x + 12, CARD.y + 20, "Sensory input o_t", { size: 12.5, w: 650, fill: NEU_T });
  const Lx = CARD.x + CARD.Lx, Rx = Lx + CARD.bw + CARD.gLR;
  text(cg, Lx + CARD.bw / 2, CARD.y + 38, "L", { size: 9.5, w: 600, fill: SUB, a: "middle" });
  text(cg, Rx + CARD.bw / 2, CARD.y + 38, "R", { size: 9.5, w: 600, fill: SUB, a: "middle" });
  ROWS.forEach((row, r) => {
    const y = CARD.y + CARD.rowY[r];
    text(cg, CARD.x + 12, y + 9, row.name, { size: 10.5, fill: INK });
    if (row.idx) {
      for (const [k, bx] of [[0, Lx], [1, Rx]]) {
        el("rect", { x: bx, y, width: CARD.bw, height: CARD.rh, rx: CARD.rh / 2, fill: "#e7e9ee" }, cg);
        // 값 막대: L은 오른쪽 끝(가운데)에서 왼쪽으로, R은 왼쪽 끝(가운데)에서 오른쪽으로 자람
        R.bars.push({ e: el("rect", { y, height: CARD.rh, rx: CARD.rh / 2, fill: rgb(row.c), width: 0, x: k ? bx : bx + CARD.bw }, cg), i: row.idx[k], x0: bx, right: !k });
      }
    } else {
      const tw = CARD.bw / 16;
      for (let k = 0; k < 32; k++) {
        const bx = (k < 16 ? Lx : Rx) + (k % 16) * tw;
        R.ticks.push(el("rect", { x: f1(bx + 0.4), y, width: f1(tw - 0.8), height: CARD.rh, rx: 0.8, fill: shade(PAL.pred, 0) }, cg));
      }
    }
  });
  tipOn(cg, tipHTML("Sensory input o<sub>t</sub>", "36", "what the fly senses this step: food odor L/R, CO₂ L/R, left and right eye 16 cells each"));

  // ===== 구조마다 다른 가운데 부분 (input 아래 ~ action 위). Q-learning(gQL)과 DQN(gDQN)을 같은 자리에 겹쳐 그리고
  //       R.mode에 따라 하나만 보인다. 게임 ↔ 카드 ↔ input, action ↔ 게임은 두 구조가 같이 쓴다 (DQN = Q-learning을 고친 것) =====
  const gQL = el("g", { class: "qf-only-ql" }, svg), gDQN = el("g", { class: "qf-only-dqn" }, svg);
  // 제목 · 왼쪽 단계 이름은 가운데 그림(qf-stage)과 따로 둔다 (계산 화면을 열어도 찌그러지지 않게). 맨 끝에 svg에 붙임
  const tAll = el("g", {}), tQL = el("g", { class: "qf-only-ql" }), tDQN = el("g", { class: "qf-only-dqn" });
  text(tQL, 24, 30, "Q-learning", { size: 16, w: 650, fill: NEU_T });
  text(tDQN, 24, 30, "DQN", { size: 16, w: 650, fill: NEU_T });
  text(tDQN, 24, 48, "Q-table → Q-network", { size: 11, fill: SUB });

  // ----- [Q-learning] input → 특징 띠: 먹이 냄새 → d_t, l_t · CO₂ → c_t · 두 눈 → p_t -----
  const gB = el("g", { "data-part": "fb" }, gQL), pb = IN.cy + IN.ch;   // input 칸 아랫변에서 나감
  const eyes = [gRange[2][0], gRange[3][1]];
  const srcs = [gRange[0], gRange[0], gRange[1], eyes], cols = [PAL.food, PAL.food, PAL.co2, PAL.pred];
  srcs.forEach((s, j) => el("path", { d: band(s[0], s[1], pb, chipX[j], chipX[j] + CHIP.w, CHIP.y), fill: rgb(cols[j], 0.16) }, gB));   // 칩 너비에 꼭 맞게

  // 특징 칩 4개
  const FEAT = [
    { sym: "d_t", name: "food side", rule: "left if food odor L − R > 0.02, right if < −0.02, else ahead" },
    { sym: "l_t", name: "food level", rule: "high if the stronger food odor > 0.3, else low" },
    { sym: "c_t", name: "CO₂ side", rule: "none if both CO₂ < 0.2, else the stronger side" },
    { sym: "p_t", name: "looming side", rule: "an eye counts if any of its 16 cells > 0.05: none, left, right or both" },
  ];
  FEAT.forEach((f, j) => {
    const g = el("g", { class: "qf-chip", "data-part": "chip" }, gQL);
    el("rect", { x: chipX[j], y: CHIP.y, width: CHIP.w, height: CHIP.h, rx: CHIP.r, fill: shade(cols[j], 0.1), stroke: rgb(cols[j], 0.55), "stroke-width": 1 }, g);
    const t = text(g, chipX[j] + CHIP.w / 2, CHIP.y + 18.5, f.sym, { size: 12, fill: SUB, a: "middle" });
    const v = el("tspan", { dx: 6, "font-weight": 650, fill: INK }, t);
    v.textContent = "–";
    R.chips.push(v);
    tipOn(g, () => tipHTML(`${sub(f.sym)} · ${f.name}`, "", f.rule));
  });

  // 특징 → ξ_t 칸: 네 띠가 고른 상태 칸 하나로 모인다 (상태가 바뀌면 미끄러져 옮겨 감)
  const gConv = el("g", { "data-part": "cv" }, gQL);
  for (let j = 0; j < 4; j++) R.conv.push(el("path", { class: "qf-band", fill: rgb(cols[j], 0.24) }, gConv));

  // Q-table → action: 옅은 꽃병 모양(표 전체) 위에 ξ_t 열에서 나온 진한 띠. 둘 다 Q 18칸 줄의 너비로 칸 윗변에 꼭 맞게 닿는다.
  // 진한 띠는 늘 옅은 꽃병 안에 든다 (위는 안쪽, 아래는 같은 자리이고 곡선 모양이 같음)
  const gTB = el("g", { "data-part": "tab" }, gQL);
  el("path", { d: band(vx0, vx1, tabBot, qx0, qx0 + qTot, qy), fill: "#eef0f3" }, gTB);
  R.colBand = el("path", { class: "qf-band", fill: rgb([91, 100, 114], 0.2) }, gTB);

  // ξ_t: 72칸 원-핫 (실제 값: 고른 칸 = 1, 나머지 = 0)
  const gVec = el("g", { class: "qf-cells", "data-part": "xi" }, gQL);
  for (let i = 0; i < QL.n; i++) el("rect", { x: vx0 + i * VEC.cw, y: VEC.y, width: VEC.cw - 0.6, height: VEC.h, fill: shade(PAL.real, 0), "data-xi": i }, gVec);
  tipOn(gVec, (t) => {
    const i = t.dataset?.xi;
    if (i == null) return null;
    return tipHTML(`state ξ = ${i}`, "", `${stateText(decode(+i))}${+i === R.xi ? " · <b>now</b>" : ""}`);
  });

  // Q-table: 가로 = 상태 ξ (72, 위 원-핫 칸과 같은 줄), 세로 = 행동 k (18). 학습 전이라 빈 칸
  const gTab = el("g", { class: "qf-cells", "data-part": "tab" }, gQL);
  for (let k = 0; k < TAB.rows; k++) for (let i = 0; i < QL.n; i++) {
    el("rect", { x: vx0 + i * VEC.cw, y: TAB.y + k * VEC.cw, width: VEC.cw - 0.6, height: VEC.cw - 0.6, fill: BLANK, "data-xi": i, "data-k": k }, gTab);
  }
  tipOn(gTab, (t) => {
    const i = t.dataset?.xi, k = t.dataset?.k;
    if (i == null || k == null) return null;
    return tipHTML(`Q[${i}, ${k}]`, "", `state ξ = ${i}: ${stateText(decode(+i))}<br>action k = ${k}: ${opts.actName(+k)}`);
  });

  // 영역 테두리 (Q-learning만: 고른 상태의 원-핫 칸(검정)과 그 아래 Q-table 열). 열 하나 크기로 그리고 무리 이동(transform)으로 ξ_t 열에 옮긴다.
  // DQN에서는 숨긴다 (placeHL)
  R.hl = el("g", { class: "qf-hl", "pointer-events": "none" });
  el("rect", { x: -1, y: f1(VEC.y - 3), width: f1(VEC.cw + 1.4), height: f1(tabBot - VEC.y + 6), rx: 2,
    fill: "rgba(27,30,38,.05)", stroke: INK, "stroke-width": 1.2, "data-part": "tab" }, R.hl);
  el("rect", { class: "qf-hl-cell", x: 0, y: VEC.y, width: VEC.cw - 0.6, height: VEC.h, fill: INK, "data-part": "xi" }, R.hl);

  // ----- [DQN] Q-learning의 세 단계를 같은 자리에서 학습하는 층으로 바꾼다 (baselines/dqn.py QNetwork) -----
  //   특징 d, l, c, p (손으로 정한 규칙)  → layer 1 x^Q_1 (256, ReLU): 36개 입력이 모두 모든 칸으로 (W^Q_1, 256 × 36)
  //   원-핫 상태 ξ_t (72)               → layer 2 φ_t (256, ReLU) (W^Q_2, 256 × 256)
  //   Q-table (72 × 18)에서 ξ_t 열 하나 읽기 → Q head W^Q_3 (18 × 256): φ_t로 모든 열을 가중해 더함 → Q(o_t, ·)
  //   학습 전이라 층 값 · 가중치는 빈 칸. 256칸은 무늬(pattern)로 그린다
  {
    const DN = 256, dw = (vx1 - vx0) / DN, L1y = CHIP.y + (CHIP.h - VEC.h) / 2, NEUB = rgb([91, 100, 114], 0.07);
    const defs = el("defs", {}, gDQN);
    const pv = el("pattern", { id: "qf-v256", patternUnits: "userSpaceOnUse", x: vx0, y: 0, width: dw, height: 1000 }, defs);
    el("rect", { width: dw - 0.45, height: 1000, fill: shade(PAL.real, 0) }, pv);
    const pm = el("pattern", { id: "qf-m256", patternUnits: "userSpaceOnUse", x: vx0, y: TAB.y, width: dw, height: VEC.cw }, defs);
    el("rect", { width: dw - 0.45, height: VEC.cw - 0.6, fill: BLANK }, pm);
    const gW = el("g", {}, gDQN);
    el("path", { d: band(cellX[0], cellX[35] + IN.cw, pb, vx0, vx1, L1y), fill: NEUB, "data-part": "w1" }, gW);                // W^Q_1: 36 → 256
    el("path", { d: band(vx0, vx1, L1y + VEC.h, vx0, vx1, VEC.y), fill: NEUB, "data-part": "w2" }, gW);                         // W^Q_2: 256 → 256
    el("path", { d: band(vx0, vx1, tabBot, qx0, qx0 + qTot, qy), fill: rgb([91, 100, 114], 0.2), "data-part": "w3" }, gW);  // W^Q_3 φ_t: 모든 열 → Q 18칸
    // 층 값 · 가중치: 흰 바탕 위 256칸 무늬 + 테두리 (사이의 띠와 구분되게)
    const layer = (y, h, id, part, name, dim, note) => {
      const g = el("g", { "data-part": part }, gDQN);
      el("rect", { x: vx0 - 2, y: y - 2, width: vx1 - vx0 + 4, height: h + 4, rx: 2.5, fill: "#fff", stroke: EDGE, "stroke-width": 1 }, g);
      el("rect", { x: vx0, y, width: vx1 - vx0, height: h, fill: `url(#${id})` }, g);
      tipOn(g, tipHTML(name, dim, note));
    };
    const S = (m, k) => `${m}<sup>Q</sup><sub>${k}</sub>`;
    layer(L1y, VEC.h, "qf-v256", "l1", `${S("x", 1)} = ReLU(${S("W", 1)} o<sub>t</sub> + ${S("b", 1)})`, "256",
      `layer 1: every unit mixes all 36 inputs (${S("W", 1)}: 256 × 36), learned features in place of the hand-made d, l, c, p. Not trained yet`);
    layer(VEC.y, VEC.h, "qf-v256", "l2", `φ<sub>t</sub> = ReLU(${S("W", 2)} ${S("x", 1)} + ${S("b", 2)})`, "256",
      `layer 2: the network's own description of the situation, in place of the one-hot state ξ<sub>t</sub> (${S("W", 2)}: 256 × 256). Not trained yet`);
    layer(TAB.y, TAB.rows * VEC.cw, "qf-m256", "head", `Q head ${S("W", 3)}`, "18 × 256",
      `Q(o<sub>t</sub>, ·) = ${S("W", 3)} φ<sub>t</sub> + ${S("b", 3)}: every column is weighted by φ<sub>t</sub> and added up (the Q-table read only the one column ξ<sub>t</sub>). Not trained yet`);
  }
  svg.appendChild(R.hl);   // 영역 테두리는 두 구조의 가운데 부분 위에
  placeHL();

  // action 줄 (바탕 도형 없이 칸만): Q(ξ_t, ·) 18칸 → ε-greedy → a_t (전진 · 회전 · 점프 세로 3칸, 여기서 게임으로 띠가 나감)
  //   Q 줄 → ε-greedy: Q 칸 높이로 Q 줄 오른쪽 끝에서 나와 가늘어지며 ε-greedy로 (18개 값이 모두 들어감)
  //   ε-greedy → a_t: 가는 세 띠가 펼쳐지며 굵어져 a_t 칸 하나하나의 높이로 칸 왼쪽 변에 꼭 맞게 (색 = 그 행동의 색)
  {
    const gE = el("g", {}, svg), hw = ACT.w0 / 2, gx1 = epsX + ACT.eps;
    el("path", { d: hband(qx0 + qTot, qy, qy + ACT.qw, epsX, acy - hw, acy + hw), fill: rgb([91, 100, 114], 0.2), "data-part": "qe" }, gE);
    const gEA = el("g", { "data-part": "ea" }, gE);
    for (let i = 0; i < 3; i++) {
      const c = acy + (i - 1) * (ACT.w0 + 1);   // 나가는 곳에서 세 띠는 1만큼씩 띄워 쌓임
      el("path", { d: hband(gx1, c - hw, c + hw, ax, aY(i), aY(i) + ACT.ah), fill: rgb(A_COL[i], 0.45) }, gEA);
    }
  }
  const gQ = el("g", { class: "qf-cells", "data-part": "q" }, svg);
  for (let k = 0; k < 18; k++) el("rect", { x: qx0 + k * ACT.qp, y: qy, width: ACT.qw, height: ACT.qw, rx: 1.5, fill: BLANK, stroke: EDGE, "stroke-width": 0.6, "data-k": k }, gQ);
  const qArg = () => (R.mode === "dqn" ? "o<sub>t</sub>" : "ξ<sub>t</sub>");
  tipOn(gQ, (t) => {
    const k = t.dataset?.k;
    if (k == null) return null;
    return tipHTML(`Q(${qArg()}, ${k})`, "", `${opts.actName(+k)}<br>= ${R.mode === "dqn" ? `row ${k} of W<sup>Q</sup><sub>3</sub> φ<sub>t</sub> + b<sup>Q</sup><sub>3</sub>` : `Q[ξ<sub>t</sub>, ${k}], the column above`}`);
  });
  const te = text(svg, epsX + ACT.eps / 2, ACT.y + ACT.h / 2 + 4, "ε-greedy", { size: 11, fill: SUB, a: "middle" });
  te.dataset.part = "qe";
  tipOn(te, () => tipHTML("ε-greedy", "", `with probability 1 − ε the k with the largest Q(${qArg()}, k), otherwise a random k; a<sub>t</sub> = A[k<sub>t</sub>] (18 actions = forward {0, 0.5, 1} × turn {−1, 0, 1} × jump {no, yes})`));
  const gA = el("g", { class: "qf-cells", "data-part": "ea" }, svg);
  for (let i = 0; i < 3; i++) el("rect", { x: ax, y: aY(i), width: ACT.aw, height: ACT.ah, rx: 1.5, fill: BLANK, stroke: rgb(A_COL[i], 0.7), "stroke-width": 1, "data-a": i }, gA);
  tipOn(gA, (t) => {
    const i = t.dataset?.a;
    return i == null ? null : tipHTML(`a<sub>t</sub>[${i}] · ${A_NAME[+i]}`, "", A_NOTE[+i]);
  });

  // 왼쪽 단계 이름 (a 이름 · b 크기 · c DQN에서 무엇을 바꿨는지). 두 구조가 같이 쓰는 이름은 tAll, 다른 것은 tQL · tDQN.
  // 이름도 누를 수 있다 (그 줄의 계산). part = 그 줄의 부분 (계산 화면에서 그 줄이 흐려지고 또렷해지는 것도 그림과 같이)
  const label = (y, part, a, b, p = tAll, c) => {
    const g = el("g", { "data-part": part, "font-style": "italic" }, p);   // 이름 · 크기 · 설명 모두 이탤릭 (사용자: 통일)
    if (a) text(g, LX, y, a, { size: 12.5, w: 600, fill: NEU_T, a: "end" });
    const t = b != null ? text(g, LX, y + 15, b, { size: 11, fill: SUB, a: "end" }) : null;
    if (c) text(g, LX, y + 29, c, { size: 10, fill: "#8d94a3", a: "end" });
    return t;
  };
  label(IN.cy + 8, "in", "input", "o_t · 36");
  label(ACT.y + 26, "q qe ea", "action");
  label(CHIP.y + 12, "chip fb", "features", "d, l, c, p", tQL);
  R.xiLab = label(VEC.y + 11, "xi cv", "state", "ξ_t = –", tQL);
  label(TAB.y + 60, "tab", "Q-table", `${QL.n} × 18`, tQL);
  label(ACT.y + 26, "q qe ea", null, "Q(ξ_t, ·) → a_t", tQL);
  label(CHIP.y + 12, "l1 w1", "layer 1", "x^Q_1 · 256, ReLU", tDQN, "replaces d, l, c, p");
  label(VEC.y + 11, "l2 w2", "layer 2", "φ_t · 256, ReLU", tDQN, "replaces ξ_t");
  label(TAB.y + 60, "head w3", "Q head", "W^Q_3 · 18 × 256", tDQN, "replaces Q-table");
  label(ACT.y + 26, "q qe ea", null, "Q(o_t, ·) → a_t", tDQN);

  // ----- 가운데 그림을 한 무리(qf-stage)로: 계산 화면을 열면 이 무리만 왼쪽 끝(φ_t · Q head 테두리 왼쪽)을 축으로 가로로 찌그러진다.
  //   제목 · 단계 이름은 그 위에 따로 (찌그러지지 않음) -----
  R.stage = el("g", { class: "qf-stage" });
  while (svg.firstChild) R.stage.appendChild(svg.firstChild);
  svg.append(R.stage, tAll, tQL, tDQN);
  R.sqx = vx0 - 5; R.sqr = vx1 + 5;   // 찌그러지는 축 · 그림 오른쪽 끝 (영역 테두리 DQN 자리의 양끝)
  R.stage.style.transformOrigin = `${f1(R.sqx)}px 0px`;
  R.stage.style.transform = "scaleX(1)";
  // 누르기: 부분 → 그 계산, 빈 곳 → 계산 화면 닫기 (계산 화면이 열려 있을 때)
  host.addEventListener("click", (e) => {
    const part = e.target.closest?.("[data-part]")?.dataset.part.split(" ")[0], f = part && CLICK[R.mode][part];
    if (f) focusOn(f[0], f[1], part);
    else if (R.focus) unfocus();
  });

  // ----- 게임과 오가는 띠 (.qf-link 층). 경로는 layoutLinks가 화면 위치를 재서 정한다 -----
  //   게임 → 카드: 게임 화면 위쪽 가운데에서 곧은 두꺼운 기둥이 올라와, 위 모서리에서 왼쪽으로 꺾여 얇은 띠가 되고
  //   그림 오른쪽 끝에서 그림 쪽 얇은 띠와 이어진다 (윗변이 한 줄)
  R.band = el("path", { fill: BAND }, link);
  //   a_t → 게임: 세 띠가 오른쪽으로 가다 위로 꺾여 게임 화면 아래의 세 입력(전진 · 회전 · 점프)으로 들어감
  const gR = el("g", {}, link);
  for (let i = 0; i < 3; i++) R.ribs.push(el("path", { fill: "none", stroke: rgb(A_COL[i], 0.45) }, gR));
  for (let i = 0; i < 3; i++) {
    const g = el("g", { class: "qf-port" }, link);
    const r = el("rect", { rx: 5, fill: shade(A_COL[i], 0.14), stroke: rgb(A_COL[i]), "stroke-width": 1, height: PORT.h }, g);
    const t = el("text", { "text-anchor": "middle", "font-size": 11.5, "font-weight": 600, fill: rgb(A_COL[i]) }, g);
    t.textContent = A_NAME[i];
    tipOn(g, tipHTML(`${A_NAME[i]} (game input)`, "", A_NOTE[i]));
    R.ports.push({ r, t });
  }

  // 화면 · 칸 크기가 바뀌면 띠를 다시 잰다
  const relayout = () => { R.linkKey = ""; layoutLinks(); if (R.focus) placeFocus(); };
  const ro = new ResizeObserver(relayout);
  for (const e of [host, svg, document.getElementById("game"), document.querySelector(".explorer > .panel.game")]) if (e) ro.observe(e);
  addEventListener("resize", relayout);
}

// 게임과 오가는 띠의 경로. 그림 안 칸들의 화면 위치(px)를 재서
//   1) 게임 화면을 얇은 띠보다 아래로 내리고(두꺼운 기둥이 올라올 자리), 아래 세 입력이 a_t보다 위에 오도록 크기를 맞춘 뒤
//   2) 게임 화면(#game)과 띠 끝 · a_t를 잇는 띠를 다시 그린다
function layoutLinks() {
  if (!R) return;
  // 계산 화면을 열 때 svg를 왼쪽으로 옮긴 만큼(움직이는 중이면 그 순간 값)은 빼고 잰다: 띠는 늘 그림이 제자리일 때의 경로
  // (계산 화면 동안은 띠가 숨겨지고, 닫으면 제자리로 돌아온 그림에 맞음. 멈춘 게임에서도 다시 잴 일이 없게)
  const g = document.getElementById("game"), m0 = R.svg.getScreenCTM(), t = m0 && getComputedStyle(R.svg).transform;
  const m = t && t !== "none" ? DOMMatrix.fromMatrix(m0).preMultiplySelf(new DOMMatrix(t).inverse()) : m0;
  const show = R.visible && !matchMedia(NARROW).matches && g && m && m.a > 0.2;
  R.link.style.display = show ? "" : "none";
  if (!show) { if (R.visible) releaseGame(); return; }
  const P = (x, y) => new DOMPoint(x, y).matrixTransform(m), s = m.a;
  const end = P(VBW, ENC.y), bT = end.y, bB = bT + THIN * s, aTop = P(0, R.aY(0)).y;
  // 1) 게임 화면 자리: 위 = 얇은 띠 아랫변 + 기둥 높이, 아래 + 세 입력 ≤ a_t 위 − 26px. 너비는 칸 안쪽 너비를 넘지 않게
  const panel = g.parentElement, cs = getComputedStyle(panel);
  const wMax = panel.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const base = g.getBoundingClientRect().top - (parseFloat(g.style.marginTop) || 0);
  const top = bB + COL.h * s, size = Math.floor(Math.max(160, Math.min(wMax, aTop - 26 - PORT.h - PORT.below - top)));
  const mt = `${Math.max(0, Math.round(top - base))}px`, wd = `${size}px`;
  if (g.style.marginTop !== mt) g.style.marginTop = mt;
  if (g.style.width !== wd) g.style.width = wd;
  const gr = g.getBoundingClientRect();
  const key = [gr.left, gr.top, gr.width, m.a, m.e, m.f].map((v) => Math.round(v)).join(",");
  if (key === R.linkKey) return;
  R.linkKey = key;
  // 2a) 게임 → 띠 (한 도형): 그림 오른쪽 끝에서 얇은 띠가 오른쪽으로 가다, 위 모서리에서 아래로 꺾여 곧은 두꺼운 기둥이 되어
  //     게임 화면 위쪽 가운데(너비의 COL.l ~ COL.r)에 붙는다 (경로는 그림 쪽에서 게임 쪽으로 적었지만 같은 띠)
  const x0 = end.x - 1, xr = gr.left + COL.r * gr.width, xl = Math.max(x0 + 2 * COL.fi, gr.left + COL.l * gr.width), rc = COL.rc, fi = COL.fi;
  R.band.setAttribute("d", `M${f1(x0)},${f1(bT)} H${f1(xr - rc)} Q${f1(xr)},${f1(bT)} ${f1(xr)},${f1(bT + rc)} V${f1(gr.top)} H${f1(xl)}`
    + ` V${f1(bB + fi)} Q${f1(xl)},${f1(bB)} ${f1(xl - fi)},${f1(bB)} H${f1(x0)} Z`);
  // 2b) a_t → 게임 화면 아래 세 입력: 오른쪽으로 가다 위로 꺾여 입력 칸 아래로 들어감 (위 칸 = 왼쪽 입력 = 안쪽 고리)
  const pw = (gr.width - 2 * PORT.gap) / 3, py = gr.bottom + PORT.below, rw = Math.max(5, ACT.ah * s * 0.62);
  for (let i = 0; i < 3; i++) {
    const a = P(R.ax + ACT.aw, R.aY(i) + ACT.ah / 2), px = gr.left + i * (pw + PORT.gap);
    R.ribs[i].setAttribute("d", corner(a.x, a.y, px + pw / 2, a.y, px + pw / 2, py + PORT.h));
    R.ribs[i].setAttribute("stroke-width", f1(rw));
    const { r, t } = R.ports[i];
    r.setAttribute("x", f1(px)); r.setAttribute("y", f1(py)); r.setAttribute("width", f1(pw));
    t.setAttribute("x", f1(px + pw / 2)); t.setAttribute("y", f1(py + PORT.h / 2 + 4));
  }
}

// 게임 한 스텝마다: 관측 → 카드 막대 · 가닥 진하기 · input 칸 · 특징 · 상태 칸 · Q-table 열
export function updateQFlow(obs) {
  if (!obs || !R) return;
  layoutLinks();   // 바뀐 것이 없으면 바로 돌아옴
  const o = Array.from(obs), cl = (v) => Math.min(1, Math.max(0, v || 0));
  R.obs = o;
  for (let i = 0; i < 36; i++) {
    const v = cl(o[i]);
    R.cells[i].setAttribute("fill", shade(GROUPS[R.cellG[i]].c, v));
    R.fibers[i].setAttribute("fill-opacity", (0.16 + 0.84 * v).toFixed(2));
  }
  for (const b of R.bars) {
    const w = cl(o[b.i]) * CARD.bw;
    b.e.setAttribute("width", f1(w));
    b.e.setAttribute("x", f1(b.right ? b.x0 + CARD.bw - w : b.x0));
  }
  R.ticks.forEach((t, k) => t.setAttribute("fill", shade(PAL.pred, cl(o[4 + k]))));
  const st = qlState(o);
  R.chips[0].textContent = QL.D[st.d];
  R.chips[1].textContent = QL.L[st.l];
  R.chips[2].textContent = QL.C[st.c];
  R.chips[3].textContent = QL.P[st.p];
  if (st.xi === R.xi) return;
  // 처음 자리를 잡을 때는 미끄러지지 않고 바로 (그 뒤 상태가 바뀔 때만 미끄러짐)
  if (R.xi < 0) { R.svg.classList.add("qf-still"); requestAnimationFrame(() => requestAnimationFrame(() => R.svg.classList.remove("qf-still"))); }
  R.xi = st.xi;
  const ax = R.vx0 + st.xi * VEC.cw, w = VEC.cw - 0.6;
  for (let j = 0; j < 4; j++) setD(R.conv[j], band(R.chipX[j], R.chipX[j] + CHIP.w, CHIP.y + CHIP.h, ax + (j * w) / 4, ax + ((j + 1) * w) / 4, VEC.y));
  setD(R.colBand, band(ax, ax + w, R.tabBot, R.qx0, R.qx0 + R.qTot, R.qy));
  placeHL();   // 테두리가 새 열로 (DQN에서는 숨긴 채로)
  setSub(R.xiLab, `ξ_t = ${st.xi}`);
}
