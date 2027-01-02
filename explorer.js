// 왼쪽 2/3 화면: 왼쪽 세로 칸에 월드모델(위)과 초파리 뇌(아래)의 층 구조를 하나의 그림으로 그리고,
// 칸을 누르면 오른쪽 상세 화면(위: 월드모델, 아래: 뇌)에 그 층의 실제 값(또는 State map · 3D 뇌 지도 · 행동 궤적)을 그린다.
// 화면 위 "Real play / Imagination" 전환으로 실제 플레이 값과 상상 속 값을 오간다.
//
// main.js가 setupExplorer(init)와 explorerFrame(frame, rates)를 부른다. app.html에만 있는 요소를 쓰므로
// 해당 요소가 없으면(legacy.html) 아무것도 하지 않는다.

import { PAL, rgb, shade } from "./palette.js";
import { drawCompute, hitCompute, plain, scaleBarHTML, scaleInfo, runs } from "./compute_view.js";
import { mathHTML, SUB_DY, SUP_DY } from "./mathtext.js";
import { actionText } from "./actions.js";
import { actionOf } from "./sim/agents.js";
import { QL, qlState, showQFlow, updateQFlow, focusQFlow, blurQFlow, tutMark, WF_BRAIN } from "./qflow.js";

const NS = "http://www.w3.org/2000/svg";
const $ = (id) => document.getElementById(id);

const SUPER_NAMES = {
  ascending: "Ascending (body → brain)", central: "Central brain", endocrine: "Endocrine", optic: "Optic lobe",
  sensory: "Other sensory", sensory_ascending: "Sensory ascending", visual_centrifugal: "Visual centrifugal",
  visual_projection: "Visual projection", "": "Unknown",
};
// f = 틀 바탕, in = 상자 바탕(틀보다 조금 진하게), s = 선, t = 제목, u = 부제,
// hov = 마우스를 올린 상자 바탕, hovSub = 마우스를 올린 작은 상자(흰 바탕) 바탕
const TEAL = { f: "#EAF7F2", s: "#0F6E56", t: "#085041", u: "#2f7d68", in: "#D3EEE3", hov: "#BBE2D1", hovSub: "#E4F4EC" };
const PUR = { f: "#F1F0FD", s: "#534AB7", t: "#3C3489", u: "#5d55b8", in: "#E3E0FA", hov: "#D0C9F7", hovSub: "#ECE9FD" };
// 비교 모델(DQN)의 틀 · 칸: 월드모델(보라)도 뇌(청록)도 아니므로 무채색 (한 색 = 한 뜻)
const NEU = { f: "#F3F4F6", s: "#5b6472", t: "#2f3540", u: "#5b6472", in: "#E4E7EB", hov: "#D4D9E0", hovSub: "#EEF0F3" };
// 누를 수 있는 칸: class "hit" + 마우스를 올렸을 때 바탕색 --hov (style.css)
const hit = (hov) => ({ class: "hit", style: `cursor:pointer; --hov:${hov}` });
// 색 규칙은 palette.js: 실제 = 검정, 월드모델이 만든 것(상상) = 파랑, 감각 = 초록·노랑·빨강, 걷기 = 주황, 점프 = 자홍.
// 값의 크기만 나타내는 칸은 색 없이 회색 농도로 그린다. 보라(월드모델)·청록(뇌)은 틀과 상자에만 쓴다.
const DIM = "#aab0bc", INK = rgb(PAL.real), SUB = "#646b7a", EDGE = "#cfd4dc";
const flowColor = () => (mode === "real" ? INK : rgb(PAL.dream));     // 지금 흐르는 화살표·막대: 실제 = 검정, 상상 = 파랑
const f2 = (x) => (x < 0 ? "−" : "") + Math.abs(x).toFixed(2);

let onArchChange = () => {};
let init = null, mode = "real", wmSel = "enc", brSel = "sens", last = null;   // 3D 뇌 지도(brainmap)는 지금 그림에서 뺐음
let groups = null, onModeChange = () => {};
// 머리줄 구조 선택 (#arch): "full" 지금 모델 fly-worldmodel(월드모델 + 뇌) · "noh" h_t 없는 월드모델 · "noz" z_t 없는 월드모델 ·
//   "dv3" 논문 DreamerV3 (월드모델 + MLP Actor · Critic, 뇌 없음) · "dqn" DQN (월드모델 없이 관측 → 행동).
// 비교 구조(noh, noz, dv3)는 학습한 모델 없이 구조만 보여 준다: 왼쪽 그림과 오른쪽 계산 화면의 식 · 크기만 바뀌고 값은 빈 칸.
// ql · dqn은 학습한 모델이 있어 (sim/agents.js) 뇌 대신 게임을 하고 값도 실제 값이다 (onArch → main.js가 게임에 알림)
// "ql" Q-learning (관측을 이산 상태로 나눠 Q-table로 행동 고르기). DQN과 같은 틀 하나 배치라 dqn 플래그를 함께 켜고, ql로 칸 내용만 다르게
let arch = "full", noH = false, noZ = false, dqn = false, ql = false, dv3 = false;
// wf: fly-worldmodel · without h · without z · DreamerV3도 Q-learning처럼 흐름 그림 하나로 (qflow.js FRAMED, 사용자 2026-12-26).
// 이제 여섯 구조 모두 흐름 그림이고, 칸 그림 코드는 남겨 둠. FLOW_MODE: 단계 줄 이름 → qflow.js mode
const FLOW_MODE = { ql: "ql", dqn: "dqn", noh: "noh", noz: "noz", full: "wm", dv3: "dv3" };
let wf = false;
const flowView = () => dqn || wf;   // 왼쪽 2/3이 흐름 그림(qflow.js)인 구조
const W = {}, B = {}, G = {}, D = {};   // 그림 요소 참조 (월드모델, 뇌, 게임, DQN)
const TT = {};                          // 두 틀의 이름 글자 (튜토리얼에서 틀과 함께 나타남)

// ---------- SVG 도우미 ----------
function el(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent.appendChild(e);
  return e;
}
function text(parent, x, y, s, o = {}) {
  const e = el("text", { x, y, "text-anchor": o.a || "middle", "font-size": o.size || 11, "font-weight": o.w || 400, fill: o.fill || INK }, parent);
  setText(e, s);
  return e;
}
let gCtx = null;
function textW(s, size, weight = 400, italic = false) {
  gCtx ??= document.createElement("canvas").getContext("2d");
  gCtx.font = `${italic ? "italic " : ""}${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  return gCtx.measureText(s).width;
}
// "h_t", "ẑ_{t+1}" 같은 첨자를 tspan으로. x^e_1처럼 위·아래첨자가 붙어 오면 같은 자리에 위아래로 쌓는다
// (계산 화면 · 수식 줄과 같은 모양): 두 번째 첨자를 첫 첨자 폭만큼 왼쪽으로 당기고, 그 뒤 글자는 넓은 쪽 끝에서 이어 쓴다
function setText(e, s) {
  e.textContent = "";
  const rs = runs(s);
  if (rs.length < 2 && !rs[0]?.[0].it) { e.textContent = s; return; }   // 수학 기호가 없는 글
  const size = +e.getAttribute("font-size") || 11, wt = e.getAttribute("font-weight") || 400;
  let carry = 0;
  for (const run of rs) {
    const ws = run.map((p) => (p.mode === "base" ? 0 : textW(p.t, size * 0.72, wt, p.it)));
    run.forEach((p, j) => {
      const t = document.createElementNS(NS, "tspan");
      if (p.mode !== "base") { t.setAttribute("baseline-shift", (p.mode === "sub" ? -SUB_DY * size : SUP_DY * size).toFixed(1)); t.setAttribute("font-size", "72%"); }
      if (p.it) t.setAttribute("font-style", "italic");   // 수학 기호는 이탤릭 (mathtext.js)
      const dx = j === 0 ? carry : -ws[0];
      if (dx) t.setAttribute("dx", dx.toFixed(2));
      t.textContent = p.t;
      e.appendChild(t);
    });
    carry = run.length === 2 ? Math.max(0, ws[0] - ws[1]) : 0;
  }
}
function defs(svg) {
  el("defs", {}, svg).innerHTML = `<marker id="${svg.id}-ar" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></marker>`;
}
// ---------- 값이 흐르는 길 ----------
// 화살표 머리 없이 같은 굵기의 얇은 선으로 값이 옮겨 가는 길을 그린다.
// 실제 플레이와 상상을 한 그림에 함께 그린다: 게임과 오가는 값(o_t, a_t) = 검정(실제), 복원 감각 ô_t → 감각 = 파랑(상상),
// 월드모델 안 = 보라, 뇌 안 = 청록 (palette.js 색 규칙).
// 이전 스텝에서 넘어온 값(t−1: h_{t−1}, z_{t−1}, a_{t−1}, ρ_{t−1})은 옅은 점선으로 그려 이번 스텝(t)의 값과 구분한다.
// 고른 칸(월드모델 하나, 뇌 하나)과 이어진 길만 보이고 나머지는 숨긴다 (applyFlow, style.css .rib.fade)
const RW = 3.2;                                         // 길 굵기 (viewBox 단위, 모두 같음). 두 길이 합쳐질 때도 이 간격으로 나란히
// 꺾은선의 모서리를 둥글린 경로
function rounded(pts, r = 8) {
  pts = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.01);
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    const l1 = Math.hypot(x1 - x0, y1 - y0), l2 = Math.hypot(x2 - x1, y2 - y1), q = Math.min(r, l1 / 2, l2 / 2);
    d += ` L${x1 + ((x0 - x1) * q) / l1} ${y1 + ((y0 - y1) * q) / l1} Q${x1} ${y1} ${x1 + ((x2 - x1) * q) / l2} ${y1 + ((y2 - y1) * q) / l2}`;
  }
  return d + ` L${pts.at(-1)[0]} ${pts.at(-1)[1]}`;
}
// 길 하나 (같은 굵기의 실선). prev: t−1 값이면 속이 빈 선(테두리 두 줄)으로 그린다.
// 고른 칸과 이어진 길은 점선이 되어 흐름 방향으로 움직이므로(style.css .rib.on), t−1은 점선이 아닌 속 빈 선으로 구분한다.
// 속 빈 선은 마스크로 가운데를 비운다 (바탕색이 월드모델 · 뇌 · 그 사이마다 달라도 그대로 비어 보이게)
let maskN = 0;
function hollow(svg, body, d) {
  const id = `${svg.id}-m${maskN++}`;
  const m = el("mask", { id, maskUnits: "userSpaceOnUse", x: -2000, y: -2000, width: 5000, height: 5000 }, svg.querySelector("defs"));
  el("path", { d, fill: "none", stroke: "#fff", "stroke-width": RW + 1, "stroke-linejoin": "round" }, m);
  el("path", { d, fill: "none", stroke: "#000", "stroke-width": RW - 1.6, "stroke-linejoin": "round" }, m);
  body.setAttribute("mask", `url(#${id})`);
}
function ribbon(svg, d, color, prev = false) {
  const g = el("g", { class: prev ? "rib prev" : "rib" }, svg);
  const body = el("path", { d, class: "rb", fill: "none", stroke: color, "stroke-width": RW, "stroke-linejoin": "round" }, g);
  if (prev) hollow(svg, body, d);
  return { g, body, d, prev, label: null };
}
// 움직이는 점선의 무늬를 길 끝에 맞춘다 (끝에서 무늬가 0에서 시작하도록). ref: 길이를 잴 경로
function alignDash(svg, r, ref = r.d) {
  const t = el("path", { d: ref }, svg), L = t.getTotalLength();
  t.remove();
  r.body.style.setProperty("--o", `${-(L % 11).toFixed(2)}px`);
  return r;
}
// 이어 붙인 입력(concatenate)은 합쳐지는 점부터 한 줄로 들어간다 (굵기는 다른 길과 같음).
// 길 하나 = 제 길(approach, 합쳐지는 점까지) + 함께 쓰는 구간(center: 점 목록 또는 갈래 목록, 합쳐지는 점에서 시작).
// 함께 쓰는 구간은 따로 그려 점선 무늬를 합쳐지는 점에서 0부터 시작하게 하고, 제 길의 무늬도 그 점에서 0이 되게 맞춘다.
// 그래서 합쳐진 뒤 겹치는 두 길의 점선이 어긋나지 않고 한 줄로 보인다. extra: 합쳐지지 않고 따로 가는 갈래 (h_t → Prior 등)
function joinRib(svg, { approach, extra = "", center, color, prev = false, rA = 7, rC = 7 }) {
  const dA = rounded(approach, rA), branches = Array.isArray(center[0][0]) ? center : [center];
  const r = ribbon(svg, extra ? `${dA} ${extra}` : dA, color, prev);
  alignDash(svg, r, dA);
  const dC = branches.map((c) => rounded(c, rC)).join(" ");
  const body = el("path", { d: dC, class: "rb", fill: "none", stroke: color, "stroke-width": RW, "stroke-linejoin": "round" }, r.g);
  if (prev) hollow(svg, body, dC);
  r.d = `${r.d} ${dC}`;
  return r;
}
// 길 설명 창: 길(또는 옆 글자)에 마우스를 올리면 그 값의 이름 · 차원 수 · 한 줄 설명이 뜬다.
// 가는 길도 맞추기 쉽게 같은 경로에 보이지 않는 넓은 선(.arr-hit)을 겹친다.
// 길은 상자보다 먼저 그리므로 길 끝이 상자와 겹치는 곳에서는 상자 클릭이 그대로 먹힌다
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
// r: 길, name: 값 이름 (z_{t-1} 꼴), dim: 차원 수 (괄호 안에, 스칼라면 ""), note: 한 줄 설명, label: 길 옆 글자
function tip(r, name, dim, note = "", label = null) {
  el("path", { d: r.d, class: "arr-hit", "stroke-width": 12 }, r.g);
  const html = `<div><b>${mathHTML(plain(name))}</b>${dim ? ` <span class="dm">(${dim})</span>` : ""}</div>` + (note ? `<div class="d">${mathHTML(note)}</div>` : "");
  r.label = label;
  if (label) label.classList.add("arr-lab");
  for (const t of [r.g, label]) {
    if (!t) continue;
    t.addEventListener("mouseenter", (e) => { r.g.classList.add("hov"); showTip(e, html); });
    t.addEventListener("mousemove", (e) => showTip(e));
    t.addEventListener("mouseleave", () => { r.g.classList.remove("hov"); hideTip(); });
  }
  return r;
}
// 층 상자 (옅은 색 바탕): 제목과 부제, 가운데 정렬
// shape: 사다리꼴 폭 = 차원. "widen" = 아래로 넓어짐 (인코더 o_t 36 → e_t 256),
//        "narrow" = 아래로 좁아짐 (출력 머리 [h_t; z_t] 512 → ô_t 36, r̂_t 1)
function box(svg, { x, y, w, h, c, title, sub, shape }, onClick) {
  const g = el("g", hit(c.hov), svg);
  const st = { fill: c.in, stroke: c.s, "stroke-width": 1.3, "stroke-linejoin": "round" };
  const d = w * 0.12, [t0, t1, b0, b1] = shape === "narrow" ? [x, x + w, x + d, x + w - d] : shape === "widen" ? [x + d, x + w - d, x, x + w] : [];
  const sh = shape === "narrow" ? -3 : 0;   // 아래가 좁으면 부제가 비스듬한 변에 닿지 않게 글자를 조금 올림
  const rect = shape ? el("polygon", { points: `${t0},${y} ${t1},${y} ${b1},${y + h} ${b0},${y + h}`, ...st }, g)
                     : el("rect", { x, y, width: w, height: h, rx: 3, ...st }, g);
  text(g, x + w / 2, y + h / 2 - 3 + sh, title, { size: 14, w: 600, fill: c.t });
  const subEl = text(g, x + w / 2, y + h / 2 + 13 + sh, sub, { size: 11, fill: c.u });
  g.addEventListener("click", onClick);
  return { g, rect, sub: subEl, w, c };
}
// 묶음 상자 (z_t, Heads): 다른 칸과 같은 크기. 닫혀 있으면 보통 칸처럼 제목과 부제만 보이고,
// 안의 작은 칸(kids) 하나가 골라지면 열려서 작은 칸들이 상자를 채운다(setOpen). 열렸을 때는 제목을 따로 쓰지 않는다
function groupBox(svg, { x, y, w, h, c, title, sub, subSize = 11 }, onClick) {
  const g = el("g", hit(c.hov), svg);
  const rect = el("rect", { x, y, width: w, height: h, rx: 3, fill: c.in, stroke: c.s, "stroke-width": 1.3 }, g);
  const closed = el("g", {}, g);
  text(closed, x + w / 2, y + h / 2 - 3, title, { size: 14, w: 600, fill: c.t });
  text(closed, x + w / 2, y + h / 2 + 13, sub, { size: subSize, fill: c.u });
  g.addEventListener("click", onClick);
  return { g, rect, closed, c, kids: [] };
}
function setOpen(G, open) {
  if (!G) return;
  G.closed.setAttribute("display", open ? "none" : "inline");
  for (const k of G.kids) k.g.setAttribute("display", open ? "inline" : "none");
}
// 묶음 상자 안의 작은 상자: 흰 바탕(누를 수 있는 칸), 작은 글자. shape는 box()와 같음
function subBox(svg, { x, y, w, h, c, title, sub, shape, size = 11.5, subSize = 8.5 }, onClick) {
  const g = el("g", hit(c.hovSub), svg);
  const st = { fill: "#ffffff", stroke: c.s, "stroke-width": 1.3, "stroke-linejoin": "round" };
  const d = w * 0.12, [t0, t1, b0, b1] = shape === "narrow" ? [x, x + w, x + d, x + w - d] : [];
  const rect = shape ? el("polygon", { points: `${t0},${y} ${t1},${y} ${b1},${y + h} ${b0},${y + h}`, ...st }, g)
                     : el("rect", { x, y, width: w, height: h, rx: 3, ...st }, g);
  text(g, x + w / 2, y + h / 2 + (sub ? -1.5 : shape === "narrow" ? 1 : 4), title, { size, w: 600, fill: c.t });
  const subEl = sub ? text(g, x + w / 2, y + h / 2 + 11, sub, { size: subSize, fill: c.u }) : null;
  g.addEventListener("click", onClick);
  return { g, rect, sub: subEl, w, c };
}
// 회색 칸 (Brain map 3D): 다른 칸과 같은 높이, 제목과 부제를 가운데에
function tile(svg, { x, y, w, h, title, sub }, onClick) {
  const g = el("g", hit("#E9ECF1"), svg);
  const rect = el("rect", { x, y, width: w, height: h, rx: 3, fill: "#f7f8fa", stroke: "#a9b0bc", "stroke-width": 1.2 }, g);
  text(g, x + w / 2, y + h / 2 - 3, title, { size: 14, w: 600 });
  text(g, x + w / 2, y + h / 2 + 13, sub, { size: 11, fill: SUB });
  g.addEventListener("click", onClick);
  return { g, rect, tile: true };
}
// Middle: 다른 칸과 같은 크기. 왼쪽에 작은 순환 신경망 그림(0.6배), 이름과 부제는 칸 안 나머지 자리 가운데
function netBox(svg, { x, y, w, h, c, title, sub }, onClick) {
  const g = el("g", hit(c.hov), svg);
  const rect = el("rect", { x, y, width: w, height: h, rx: 3, fill: c.in, stroke: c.s, "stroke-width": 1.3 }, g);
  const k = 0.6, cx = x + 26, cy = y + h / 2, tx = x + 50 + (w - 50) / 2;
  const N = [[-30, -9], [-30, 9], [-11, -14], [-11, 0], [-11, 14], [10, -9], [10, 9], [30, 0]].map(([a, b]) => [a * k, b * k]);
  const E = [[0, 2], [0, 3], [1, 3], [1, 4], [2, 5], [3, 5], [3, 6], [4, 6], [5, 7], [6, 7], [2, 3], [5, 6], [6, 3], [7, 5]];
  for (const [a, b] of E) el("line", { x1: cx + N[a][0], y1: cy + N[a][1], x2: cx + N[b][0], y2: cy + N[b][1], stroke: c.u, "stroke-width": 0.6 }, g);
  for (const [dx, dy] of N) el("circle", { cx: cx + dx, cy: cy + dy, r: 2.4, fill: "#ffffff", stroke: c.s, "stroke-width": 0.9 }, g);
  text(g, tx, y + h / 2 - 3, title, { size: 14, w: 600, fill: c.t });
  text(g, tx, y + h / 2 + 13, sub, { size: 11, fill: c.u });
  g.addEventListener("click", onClick);
  return { g, rect, w, c };
}
// 출력 값 꼬리표: 월드모델이 만든 값이라 파랑 (palette.js 규칙)
function tag(svg, x, y, w, s, onClick) {
  const g = el("g", hit(rgb(PAL.dream, 0.2)), svg);
  el("rect", { x, y, width: w, height: 17, rx: 3, fill: rgb(PAL.dream, 0.1), stroke: rgb(PAL.dream, 0.75), "stroke-width": 1.1 }, g);
  text(g, x + w / 2, y + 12.5, s, { size: 12, fill: rgb(PAL.dream) });
  g.addEventListener("click", onClick);
  return g;
}
// ---------- 그림: 월드모델(위) · 뇌(아래), 게임은 왼쪽 가장자리 ----------
// 칸은 모두 같은 크기(180 × bh)로 한 열(틀 가운데, 보통 x 115~295)에 쌓는다.
//   월드모델: Encoder → h_t → z_t (누르면 Posterior · Prior) → Heads (누르면 Reward r̂_t · Decoder ô_t · Value v̂_t)
//   뇌:       Sensory → Middle → Descending
// 길이 합쳐지는 곳: z_t 위 = e_t(왼쪽에서 돌아옴) + h_t(바로 위에서) = 사후의 입력, Heads 위 = z_t + h_t(오른쪽에서 돌아옴) = [h_t; z_t].
// 열 왼쪽 줄 76: e_t (Encoder → z_t, h_t 칸을 비켜 감). 열 오른쪽 줄: 284 z_{t−1}, 302 h_t → Heads, 332 a_{t−1}.
// t−1 길(옅은 점선): z_t → h_t (z_{t−1}), Descending → h_t (a_{t−1}), h_t 위 고리 (h_{t−1}), Middle 오른쪽 고리 (ρ_{t−1}).
// 게임 상자는 틀 왼쪽 바깥(x 4~32), 두 틀 사이 높이: 위로 o_t → Encoder, 아래로 o_t → Sensory, Descending → a_t → 게임.
// Decoder → Sensory (복원 감각 ô_t, 파랑)는 상상 속에서 o_t 대신 뇌에 들어가는 길이다.
// 세로 위치는 화면에 맞춘다(fitFlow): 월드모델 틀은 오른쪽 월드모델 칸이 끝나는 줄에서 끝나고, 뇌 틀은 뇌 칸과 같은 줄에서 시작한다.
const VW = 370;                        // viewBox 가로
const BX = 40;                         // 틀(띠) 왼쪽 끝. 그 왼쪽 줄에 게임 상자와 게임으로 오가는 길
const WT0 = 8;                         // 월드모델 틀 위 (viewBox y)
const NEED_WM = 343, NEED_BR = 278;    // 내용이 들어가는 최소 높이 (viewBox 단위): 맨 위~월드모델 틀 아래, 뇌 틀 위~맨 아래
const NATURAL = { key: "natural", vb: `0 0 ${VW} 616`, wmTop: WT0, wmBot: 338, brTop: 348, brBot: 612 };   // 좁은 화면용 기본 배치

// 남는 높이를 위아래 여백과 상자 사이 n곳에 고르게 나눈다. 상자 사이는 36까지만 늘리고 나머지는 위아래 여백으로
function spread(extra, n) {
  const e = Math.max(0, extra), gap = Math.min(e / (n + 2), 36);
  return { pad: (e - n * gap) / 2, gap };
}
// 그림 칸과 오른쪽 두 칸의 실제 위치를 재서 viewBox와 두 틀의 세로 위치를 정한다
function flowGeometry() {
  const svg = $("flow-svg"), a = document.querySelector(".explorer .half.wm"), b = document.querySelector(".explorer .half.br");
  const left = document.querySelector(".explorer .left");
  if (!svg || !a || !b || !left) return null;
  const r = svg.getBoundingClientRect(), ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(), L = left.getBoundingClientRect();
  // 좁은 화면에서는 오른쪽 칸들이 그림 아래로 내려가 맞출 대상이 없다
  if (r.width < 100 || r.height < 200 || ra.left < r.right - 1) return null;
  if (dqn) {
    // DQN: 틀 하나. 크기는 월드모델 구조의 띠 하나와 같고, 두 띠 사이(그림 세로 가운데)에 놓는다.
    // 월드모델 구조와 같은 눈금 k가 되도록 balanceRows와 같은 방법으로 두 띠의 경계 d를 구한다
    const rh = r.height;
    let dp = rh / 2, k = 1;
    for (let i = 0; i < 4; i++) { k = Math.max(VW / r.width, NEED_WM / dp, NEED_BR / (rh - dp)); dp = (rh + (WT0 - 3) / k) / 2; }
    const vbw = r.width * k, vbh = rh * k, x0 = (VW - vbw) / 2, d = dp * k, hb = d - 5 - WT0;
    return { key: ["dqn", r.width, r.height, L.width, L.height].map((v) => (typeof v === "number" ? Math.round(v) : v)).join("x"),
             vb: `${x0} 0 ${vbw} ${vbh}`, wmTop: d - hb / 2, wmBot: d + hb / 2, brTop: d + hb / 2, brBot: d + hb / 2,
             banded: true, single: true, px: { r, k, x0 } };
  }
  const div = (ra.bottom + rb.top) / 2 - r.top;                 // 두 칸 사이 줄 (그림 위에서부터 px)
  const k = Math.max(VW / r.width, NEED_WM / div, NEED_BR / (r.height - div));   // px 하나당 viewBox 단위 (가로 또는 모자란 쪽 높이에 맞춤)
  const vbw = r.width * k, vbh = r.height * k, d = div * k, x0 = (VW - vbw) / 2;
  return { key: [r.width, r.height, div, L.width, L.height].map(Math.round).join("x"), vb: `${x0} 0 ${vbw} ${vbh}`,
           wmTop: WT0, wmBot: d - 5, brTop: d + 5, brBot: vbh - 3, banded: true, px: { r, k, x0 } };
}
let flowKey = "";
// 월드모델 띠와 뇌 띠의 높이를 같게 오른쪽 두 칸의 경계(--wm-row)를 옮긴다. 경계 d(그림 위에서부터 px)에서
//   월드모델 띠 = WT0/k ~ d − 5/k,  뇌 띠 = d + 5/k ~ 높이 − 3/k  →  같게 하면 d = (높이 + (WT0 − 3)/k) / 2
// k(px 하나당 viewBox 단위)가 d에 따라 달라질 수 있어 몇 번 되풀이해 맞춘다
function balanceRows() {
  const left = document.querySelector(".explorer .left"), svg = $("flow-svg"), a = document.querySelector(".explorer .half.wm");
  if (!left || !svg || !a) return;
  const r = svg.getBoundingClientRect(), L = left.getBoundingClientRect(), ra = a.getBoundingClientRect();
  if (r.width < 100 || r.height < 200 || ra.left < r.right - 1 || dqn) { left.style.removeProperty("--wm-row"); return; }
  const rh = r.height;
  let d = rh / 2;
  for (let i = 0; i < 4; i++) {
    const k = Math.max(VW / r.width, NEED_WM / d, NEED_BR / (rh - d));
    d = (rh + (WT0 - 3) / k) / 2;
  }
  left.style.setProperty("--wm-row", `${(r.top - L.top + d - 0.5).toFixed(1)}px`);
}
function fitFlow(force = false) {
  if (!$("flow-svg") || !init) return;
  balanceRows();
  const geo = flowGeometry() || NATURAL;
  if (!force && geo.key === flowKey) return;
  flowKey = geo.key;
  buildFlow(geo);
  drawBands(geo);
  // 다시 그린 그림에 선택 · 모드 표시를 되살림
  applyPorts();
  render();
}

function buildFlow(geo) {
  const svg = $("flow-svg");
  svg.innerHTML = "";
  hideTip();
  for (const k in W) delete W[k];
  for (const k in B) delete B[k];
  for (const k in D) delete D[k];
  svg.classList.toggle("dqn", dqn);
  svg.setAttribute("viewBox", geo.vb);
  defs(svg);
  const pw = (k) => () => selectWM(k), pb = (k) => () => selectBrain(k);
  const WT = geo.wmTop, WB = geo.wmBot, BT = geo.brTop, BB = geo.brBot;
  // 가로: 왼쪽 줄(게임) 4~32 · 왼쪽 줄 CX−14 (칸 하나를 건너뛰는 e_t · h_t → Heads) · 칸 열 CX~CX+180 ·
  //       오른쪽 줄 +14 · +42 (이전 스텝에서 오는 z_{t−1} · a_{t−1})
  // 칸 열은 틀(띠) 가운데에: 틀 왼쪽 BX ~ 그림 오른쪽 끝(넓은 화면은 상세 칸과의 경계선) 사이 가운데.
  // 단 오른쪽 줄(a_{t−1})과 그 이름(약 32)이 들어갈 자리는 남긴다
  // (넓은 화면의 경계선은 그림 칸 안쪽 여백 8px만큼 그림 오른쪽 끝보다 바깥)
  const [vbx, , vbw] = geo.vb.split(" ").map(Number), right = geo.banded ? vbx + vbw + 8 * geo.px.k : VW - 8, CW = 180;
  // z_{t−1} 줄(XZ)과 a_{t−1} 줄(XA)은 28 띄운다: z_{t−1} 이름은 두 줄 사이, a_{t−1} 이름은 뇌 틀 쪽 a 줄 왼쪽에 써서 헷갈리지 않게
  const CX = Math.min((BX + right) / 2 - CW / 2, right - 8 - (CW + 42));
  const CM = CX + CW / 2, CR = CX + CW, EL = CX - 14, XZ = CR + 14, XA = XZ + 28;
  // 세로: 칸은 모두 같은 높이 bh. 남는 높이가 있으면 칸을 먼저 키우고(최대 +16) 나머지는 간격과 여백으로.
  // DQN(틀 하나)은 띠 크기가 월드모델 띠와 같으므로 칸 크기도 같다
  const RG = 34;   // 칸 사이 최소 간격 (옆 줄로 가는 길이 간격 가운데쯤에서 꺾을 자리)
  // 틀 위 여백 TM: 틀 이름(아래 끝 +22)과 첫 칸 사이에 게임에서 오는 길이 꺾을 자리. 뇌 틀 아래 여백 22: a_t가 Descending 아래에서 꺾을 자리
  const TM = 42;
  const exW = WB - WT - 330, exB = (dqn ? WB - WT : BB - BT) - 264;   // 330, 264 = 남는 높이가 없을 때 두 틀의 높이 (월드모델 4칸, 뇌 3칸)
  const g = Math.max(0, Math.min(16, exW / 8, exB / 6)), bh = 44 + g;
  const sw = spread(exW - 4 * g, 3), sb = spread(exB - 3 * g, 2);
  let encY = WT + TM + sw.pad, hY = encY + bh + RG + sw.gap, zY = hY + bh + RG + sw.gap, headY = zY + bh + RG + sw.gap;
  if (noH || noZ) {   // h_t나 z_t가 빠지면 남은 세 칸(Encoder · h_t 또는 z_t · Heads)을 같은 틀 높이에 다시 고르게 놓는다 (칸 크기는 그대로)
    const s3 = spread(WB - WT - TM - 10 - 3 * bh - 2 * RG, 2), y2 = WT + TM + s3.pad + bh + RG + s3.gap;
    encY = WT + TM + s3.pad; hY = noH ? null : y2; zY = noZ ? null : y2; headY = y2 + bh + RG + s3.gap;
  }
  // DQN: 틀 하나에 Q-network · Action 두 칸
  // 두 칸 묶음의 가운데를 띠 가운데(= Game 상자 가운데)에 맞춰, Game과 오가는 두 선이 위아래 대칭이 되게
  const s2 = spread(WB - WT - TM - 10 - 3 * bh - 2 * RG, 2), qStep = bh + RG + s2.gap;
  const qY1 = Math.max(WT + TM, (WT + WB) / 2 - (3 * bh + 2 * (RG + s2.gap)) / 2), qY2 = qY1 + qStep, qY3 = qY2 + qStep;
  const sensY = BT + TM + sb.pad, midY = sensY + bh + RG + sb.gap, dnY = midY + bh + RG + sb.gap;
  // DreamerV3: 아래 틀에 두 칸. 위가 Critic, 아래가 Actor (행동 a_t는 맨 아래 칸에서 나가므로)
  const sv = spread(BB - BT - TM - 22 - 2 * bh - RG, 1), critY = BT + TM + sv.pad, actY = critY + bh + RG + sv.gap;
  const mid = (a, b) => (a + b) / 2 + 4;   // 두 상자 사이 길 옆 글자의 높이
  const LS = 11;                            // 길 옆 글자 크기
  const lab = (x, y, s, fill, a = "start") => text(svg, x, y, s, { a, size: LS, fill });

  // 틀: 넓은 화면에서는 오른쪽 상세 칸까지 이어지는 띠로 따로 그린다(drawBands). 좁은 화면에서만 여기서 그림
  const TOP = dqn ? NEU : PUR, BOT = TEAL;   // 아래 틀 = 행동 쪽 (뇌, DreamerV3는 Actor · Critic): 초록
  if (!geo.banded) {
    el("rect", { x: BX, y: WT, width: VW - 8 - BX, height: WB - WT, rx: 12, fill: TOP.f, stroke: TOP.s, "stroke-width": 0.6 }, svg);
    if (!dqn) el("rect", { x: BX, y: BT, width: VW - 8 - BX, height: BB - BT, rx: 12, fill: BOT.f, stroke: BOT.s, "stroke-width": 0.6 }, svg);
  }
  TT.wm = text(svg, BX + 12, WT + 18, ql ? "Q-learning" : dqn ? "DQN" : "World model", { a: "start", size: 13.5, w: 700, fill: TOP.t });
  // DreamerV3의 아래 틀 이름은 Critic · Actor로 내려가는 왼쪽 줄(EL)의 오른쪽에 둔다 (줄이 이름을 가로지르지 않게)
  TT.br = dqn ? null : text(svg, dv3 ? EL + 10 : BX + 12, BT + 18, dv3 ? "Actor · Critic" : "Fly brain", { a: "start", size: 13.5, w: 700, fill: BOT.t });

  // 게임 상자 자리: 틀 왼쪽 바깥, 두 틀 사이 높이 (DQN은 틀 하나의 가운데 = 같은 높이)
  // 높이 52: 아래로 나가는 o_t가 Sensory 위에서 꺾기 전에 곧게 나올 자리를 남긴다
  const GX = 4, GW = 28, GH = 52, gT = (dqn ? (WT + WB) / 2 : (WB + BT) / 2) - GH / 2, gB = gT + GH;
  // 묶음 상자 안의 작은 칸: z_t = Posterior · Prior (각 83.5), Heads = Reward · Decoder · Value (각 54.7, Decoder가 가운데라 ô_t 길이 가운데로 나감)
  const IN = CX + 4, ZW = (CW - 13) / 2, HD = (CW - 16) / 3;
  const zx = [IN, IN + ZW + 5], hx = [0, 1, 2].map((i) => IN + i * (HD + 4)), hc = hx.map((v) => v + HD / 2);
  const pc = zx[0] + ZW / 2, qc = zx[1] + ZW / 2;   // Posterior · Prior 가운데
  FLOWS.length = 0;
  // ends: 이 길이 잇는 칸 (튜토리얼: 양쪽 칸이 다 나타난 뒤에 길이 보임, applyTut). 키는 tutBoxes와 같음
  const flow = (r, keys, ends) => { FLOWS.push({ r, keys, ends }); return r; };
  const P = PUR.s, T = TEAL.s;
  const zM = zY + bh / 2, yZH = (zY + bh + headY) / 2;

  // 길 규칙: 모든 길은 칸 위 가운데(CM)로 들어오고 아래 가운데로 나간다.
  //   한 칸으로 들어오는 길이 여럿이면 위 가운데 한 점으로 모이고(합쳐짐), 한 칸에서 나가는 길이 여럿이면 아래 가운데에서 갈라진다.
  //   옆 줄을 타는 길은 칸에서 조금 나오자마자 꺾지 않고, 두 칸 사이 간격의 가운데쯤까지 곧게 나온 뒤 꺾는다.
  //   한 간격에서 나가는 길과 들어오는 길이 함께 보일 수 있어, 나가는 길은 가운데보다 S 위, 들어오는 길은 S 아래에서 꺾는다.
  //   맨 위 칸(Encoder · Sensory)으로 들어오는 길은 틀 이름 아래 ~ 칸 위 사이 가운데에서 꺾는다.
  // 고른 칸과 이어진 길만 보이므로(나머지는 숨김) 겹쳐 보이는 일이 적다
  const OBS = "odor 4 + eyes 32", ACT = "forward, turn, jump", gx = GX + GW / 2, S = 5;
  const gm = (top, bot) => (top + bot) / 2;
  const outY = ([top, bot]) => gm(top, bot) - S, inY = ([top, bot]) => gm(top, bot) + S;
  const topIn = (T0, y) => gm(T0 + 22, y);   // 틀 이름(아래 끝 T0 + 22) ~ 칸 위 사이 가운데
  if (dqn) {
    // DQN: Game 위 → Encoder 위 가운데,  Action 아래 가운데 → Game 아래 (Game 가운데를 두고 위아래 대칭: 꺾는 높이도 칸에서 같은 거리)
    // Q-learning: 같은 세 칸 자리에 State (관측 → 이산 상태 ξ_t) · Q-table (ξ_t 행 읽기) · Action
    const [K1, K2] = ql ? ["qdisc", "qtab"] : ["qenc", "qhead"], Q = ql ? "Q(ξ_t, ·)" : "Q(o_t, ·)";
    const yA = qY3 + bh, yO = topIn(WT, qY1), yAo = yA + (qY1 - yO);
    flow(tip(ribbon(svg, rounded([[gx, gT], [gx, yO], [CM, yO], [CM, qY1]]), INK), "o_t", "36", OBS,
             lab(gx + 5, (gT + yO) / 2 + 4, "o_t", SUB)), () => [K1]);
    if (ql) flow(tip(ribbon(svg, `M${CM} ${qY1 + bh} V${qY2}`, NEU.s), "ξ_t", "", `discrete state: one of ${QL.n} (row of the Q-table)`,
             lab(CM + 5, mid(qY1 + bh, qY2), "ξ_t", NEU.u)), () => [K1, K2]);
    else flow(tip(ribbon(svg, `M${CM} ${qY1 + bh} V${qY2}`, NEU.s), "φ_t", "256", "DQN encoder output (features)",
             lab(CM + 5, mid(qY1 + bh, qY2), "φ_t", NEU.u)), () => [K1, K2]);
    flow(tip(ribbon(svg, `M${CM} ${qY2 + bh} V${qY3}`, NEU.s), Q, "18", "estimated return of each of the 18 discrete actions",
             lab(CM + 5, mid(qY2 + bh, qY3), Q, NEU.u)), () => [K2, "act"]);
    flow(tip(ribbon(svg, rounded([[CM, yA], [CM, yAo], [gx, yAo], [gx, gB]]), INK), "a_t", "3", ACT + " (one of 18 discrete actions)",
             lab(gx + 5, (gB + yAo) / 2 + 4, "a_t", SUB)), () => ["act"]);
  } else {
    // Descending 아래 가운데: a_t가 나가 Descending 아래 ~ 틀 아래 가운데에서 게임(왼쪽)과 다음 스텝의 h_t 또는 z_t(오른쪽, a_{t−1})로 갈라짐
    // 행동이 나가는 맨 아래 칸: 뇌는 Descending, DreamerV3는 Actor. OUTK = 그 칸의 키, lowY = 아래 틀 첫 칸 높이 (a_{t−1} 이름 자리)
    const OUTK = dv3 ? "pi" : "dn", lowY = dv3 ? critY : sensY, HEADK = dv3 ? ["rew", "dec", "con"] : ["rew", "ret", "dec"];
    const OX = CM, yD = (dv3 ? actY : dnY) + bh, yDo = gm(yD, BB), yEo = topIn(WT, encY), ySo = topIn(BT, sensY);
    // 게임 위 → Encoder 위 가운데 (o_t),  Descending(또는 Actor) 아래 가운데 → 게임 아래 (a_t)
    // 선 색: 월드모델 쪽 선은 보라, 행동 쪽(뇌 · Actor) 선은 초록. 게임과 오가는 값도 들어가는 쪽 · 나오는 쪽 색을 따른다
    //   o_t → Encoder 보라, o_t → Sensory 초록, ô_t(Decoder가 만듦) 보라, a_t · a_{t−1}(뇌 · Actor가 만듦) 초록
    // DreamerV3는 감각 36개가 아니라 게임 화면 그림 x_t (64×64×3)를 CNN으로 받는다 (다른 기호로 구분)
    flow(tip(ribbon(svg, rounded([[gx, gT], [gx, yEo], [CM, yEo], [CM, encY]]), P), dv3 ? "x_t" : "o_t", dv3 ? "64×64×3" : "36",
             dv3 ? "game screen image (DreamerV3 sees pixels)" : OBS, lab(gx + 5, (gT + yEo) / 2 + 4, dv3 ? "x_t" : "o_t", PUR.u)), () => ["enc"], ["game", "enc"]);
    flow(tip(ribbon(svg, rounded([[OX, yD], [OX, yDo], [11, yDo], [11, gB]]), T), "a_t", "3", ACT,
             lab(16, (gB + yDo) / 2 + 4, "a_t", TEAL.u)), () => [OUTK], [OUTK, "game"]);
    // 감각 입력은 둘 중 하나: 실제 플레이는 게임의 o_t(검정), 상상은 Decoder가 만든 ô_t(파랑).
    // 이어 붙이는 입력이 아니라 갈아 끼우는 입력이라 한 줄로 합치지 않고, Sensory 바로 위의 고르기 점(작은 원)에서 만나게 그린다:
    // o_t는 왼쪽에서, ô_t는 위에서 이 점으로 들어오고, 점에서 Sensory 위 가운데까지는 짧은 회색 선 (어느 쪽이든 이 선으로 들어감)
    // DreamerV3에는 뇌가 없어 이 길들이 없다 (Decoder의 ô_t는 학습 손실과 화면 표시에만 쓰임)
    if (!dv3) {
    const SWR = 4.5, ySw = Math.min(ySo, sensY - 10);
    flow(tip(ribbon(svg, rounded([[25, gB], [25, ySw], [CM - SWR, ySw]]), T), "o_t", "36", `${OBS} · input in real play`,
             lab(30, ySw - 5, "o_t", TEAL.u)), () => ["sens"], ["game", "sens"]);
    // 고르기 점과 Sensory까지의 짧은 선은 ô_t 길에 붙여 둔다 (ô_t는 Decoder · Sensory를 고를 때, o_t는 Sensory를 고를 때 보여 점은 늘 함께 보임)
    const rImg = ribbon(svg, `M${CM} ${headY + bh} V${ySw - SWR}`, P);
    el("path", { d: `M${CM} ${ySw + SWR} V${sensY}`, fill: "none", stroke: T, "stroke-width": RW }, rImg.g);
    el("circle", { cx: CM, cy: ySw, r: SWR, fill: "#ffffff", stroke: T, "stroke-width": 1.2 }, rImg.g);
    flow(tip(rImg, "ô_t", "36", "reconstructed o<sub>t</sub>, the brain's input while imagining (replaces o<sub>t</sub>)",
             lab(CM + 7, ySw - 7, "ô_t", PUR.u)), () => ["dec", "sens"], ["heads", "sens"]);
    }
    if (noH) {
      // h_t 없는 구조: e_t (Encoder → z_t, 곧게), a_{t−1} (Descending 아래 → 바깥 줄 → z_t 위 가운데, e_t와 합쳐짐), z_t → Heads.
      // z_{t−1} → z_t는 자기 칸으로 돌아오는 길이라 그리지 않는다
      // 닫힌 z_t: a_{t−1}은 이 간격에서 꺾는 유일한 길이라 간격 한가운데에서 꺾어 위 가운데로. e_t 이름은 a_{t−1}이 오는 오른쪽을 피해 왼쪽에
      // 열린 z_t (Posterior · Prior를 고름): e_t는 나가는 높이에서 왼쪽으로 꺾어 Posterior로만,
      //   a_{t−1}은 들어오는 높이에서 Prior 위를 지나며 갈라져 Prior · Posterior 둘 다로 (Posterior 위에서 e_t와 합쳐짐)
      //   Posterior에는 [z_{t−1}; a_{t−1}; e_t]를 이어 붙여 넣으므로 a_{t−1}과 e_t는 Posterior 위에서 한 줄로 합쳐져 들어간다
      const gEZ = [encY + bh, zY], yA1 = gm(encY + bh, zY);
      const aT = (tail) => rounded([[CM, yD], [CM, yDo], [XA, yDo], ...tail], 9);
      flow(tip(ribbon(svg, aT([[XA, yA1], [CM, yA1], [CM, zY]]), T, true),
               "a_{t-1}", "3", "previous step's action", lab(XA - 4, sensY + bh / 2 + 4, "a_{t-1}", TEAL.u, "end")), () => ["dn"], ["dn", "z"]);
      // 열린 z_t: e_t(나가는 높이, 왼쪽으로)와 a_{t−1}(들어오는 높이, 오른쪽에서)이 Posterior 위에서 만나 한 줄로 내려간다
      const yNJ = inY(gEZ) + 7, postN = [[pc, yNJ], [pc, zY]], aDown = [[CM, yD], [CM, yDo], [XA, yDo], [XA, inY(gEZ)]];
      flow(tip(joinRib(svg, { approach: [...aDown, [pc, inY(gEZ)], [pc, yNJ]], rA: 9, center: postN, color: T, prev: true,
                                extra: aT([[XA, inY(gEZ)], [qc, inY(gEZ)], [qc, zY]]) }),
               "a_{t-1}", "3", "previous step's action", lab(XA - 4, sensY + bh / 2 + 4, "a_{t-1}", TEAL.u, "end")), () => ["zprior", "zpost"], ["dn", "z"]);
      flow(tip(ribbon(svg, `M${CM} ${encY + bh} V${zY}`, P), "e_t", "256", "encoder output", lab(CM - 5, mid(encY + bh, zY), "e_t", PUR.u, "end")),
           () => ["enc"], ["enc", "z"]);
      flow(tip(joinRib(svg, { approach: [[CM, encY + bh], [CM, outY(gEZ)], [pc, outY(gEZ)], [pc, yNJ]], center: postN, color: P }),
               "e_t", "256", "encoder output", lab(CM + 5, gEZ[0] + 12, "e_t", PUR.u)), () => ["zpost"], ["enc", "z"]);
      // z_t → Heads: 닫히면 곧게. Heads가 열리면(Reward · Decoder · Value 중 하나를 고름) 간격 가운데에서 세 갈래로 나뉘어 각 칸 위 가운데로
      const gZn = [zY + bh, headY], yS = gm(...gZn);
      flow(tip(ribbon(svg, `M${CM} ${zY + bh} V${headY}`, P), "z_t", "256", "16 × 16 one-hot", lab(CM + 5, mid(zY + bh, headY), "z_t", PUR.u)),
           () => ["zprior", "zpost"], ["z", "heads"]);
      flow(tip(ribbon(svg, hc.map((x, i) => rounded(i === 1 ? [[CM, gZn[0]], [CM, headY]] : [[CM, gZn[0]], [CM, yS], [x, yS], [x, headY]], 7)).join(" "), P),
               "z_t", "256", "16 × 16 one-hot", lab(CM + 5, gZn[0] + 12, "z_t", PUR.u)), () => ["rew", "ret", "dec"], ["z", "heads"]);
    } else if (noZ) {
      // z_t 없는 구조: 관측이 들어갈 곳이 h_t뿐이라 e_t가 GRU 입력으로 바로 들어간다.
      // GRU 입력 [e_t; a_{t−1}]은 이어 붙인 입력이라 a_{t−1}이 오른쪽 줄에서 와 h_t 위에서 e_t와 한 줄로 합쳐진다.
      // 머리들은 h_t만 받는다: 닫힌 Heads(h_t를 고름)는 곧게, 열린 Heads는 간격 가운데에서 세 갈래로. h_{t−1}은 자기 칸으로 돌아오는 길이라 그리지 않는다
      const gE = [encY + bh, hY], gZn = [hY + bh, headY], yJ = inY(gE) + 7, yS = gm(...gZn), gruIn = [[CM, yJ], [CM, hY]];
      flow(tip(joinRib(svg, { approach: [[CM, encY + bh], [CM, yJ]], center: gruIn, color: P }), "e_t", "256", "encoder output",
               lab(CM - 6, gm(...gE) + 4, "e_t", PUR.u, "end")), () => ["enc", "gru"], ["enc", "gru"]);
      flow(tip(joinRib(svg, { approach: [[CM, yD], [CM, yDo], [XA, yDo], [XA, inY(gE)], [CM, inY(gE)], [CM, yJ]], rA: 9, center: gruIn,
                                color: T, prev: true }),
               "a_{t-1}", "3", "previous step's action", lab(XA - 4, lowY + bh / 2 + 4, "a_{t-1}", TEAL.u, "end")), () => [OUTK, "gru"], [OUTK, "gru"]);
      flow(tip(ribbon(svg, `M${CM} ${hY + bh} V${headY}`, P), "h_t", "256", "GRU state", lab(CM + 5, mid(hY + bh, headY), "h_t", PUR.u)), () => ["gru"],
           ["gru", "heads"]);
      flow(tip(ribbon(svg, hc.map((x, i) => rounded(i === 1 ? [[CM, gZn[0]], [CM, headY]] : [[CM, gZn[0]], [CM, yS], [x, yS], [x, headY]], 7)).join(" "), P),
               "h_t", "256", "GRU state", lab(CM + 5, gZn[0] + 12, "h_t", PUR.u)), () => ["rew", "ret", "dec"], ["gru", "heads"]);
    } else {
      // 선 설명 창의 크기: DreamerV3는 공식 size12m (h_t 2048, z_t 32×16 = 512, CNN 출력 e_t 1024), 나머지는 지금 모델 (256)
      const DH = dv3 ? String(DV.deter) : "256", DZ = dv3 ? String(DV.stoch) : "256", DE = dv3 ? String(DV.emb) : "256";
      const ZTXT = dv3 ? `${DV.groups} × ${DV.classes} one-hot` : "16 × 16 one-hot";
      // GRU 입력 (t−1, 속 빈 선): z_{t−1} (z_t 아래 가운데 → 안쪽 줄 XZ → h_t 위 가운데),
      // a_{t−1} (Descending 아래 가운데 → 바깥 줄 XA → 더 높이 꺾어 h_t 위 가운데): 두 길이 h_t 위 가운데로 합쳐진다.
      // 자기 칸에서 나와 자기 칸으로 돌아가는 값(h_{t−1}, ρ_{t−1})은 길을 그리지 않는다 (계산 화면에는 그대로 나옴)
      // 세 간격: Encoder~h_t (gE), h_t~z_t (gH), z_t~Heads (gZ)
      // 이어 붙인 입력(concatenate)은 합쳐지는 점부터 한 줄로 들어간다 (joinRib):
      //   h_t ← [z_{t−1}; a_{t−1}], Posterior ← [h_t; e_t], Reward · Decoder · Value ← [h_t; z_t].
      const gE = [encY + bh, hY], gH = [hY + bh, zY], gZ = [zY + bh, headY], yZo = outY(gZ);
      // GRU 입력: a_{t−1}(바깥 줄 XA)이 gE 가운데 높이로 들어오고, z_{t−1}(안쪽 줄 XZ)이 그 줄에 합쳐져
      // [z_{t−1}; a_{t−1}] 한 줄로 h_t 위 가운데까지
      const yB = gm(...gE) + 2, XJ = XZ - 12, gruIn = [[XJ, yB], [CM, yB], [CM, hY]];
      flow(tip(joinRib(svg, { approach: [[OX, yD], [OX, yDo], [XA, yDo], [XA, yB], [XJ, yB]], rA: 9, center: gruIn, color: T, prev: true }),
               "a_{t-1}", "3", "previous step's action", lab(XA - 4, lowY + bh / 2 + 4, "a_{t-1}", TEAL.u, "end")), () => [OUTK, "gru"], [OUTK, "gru"]);
      flow(tip(joinRib(svg, { approach: [[CM, zY + bh], [CM, yZo], [XZ, yZo], [XZ, yB], [XJ, yB]], rA: 6, center: gruIn, color: P, prev: true }),
               "z_{t-1}", DZ, "previous step's z", lab(XZ + 4, zM + 4, "z_{t-1}", PUR.u)), () => ["zprior", "zpost", "gru"], ["z", "gru"]);
      // z_t 칸이 열리면(Posterior · Prior 중 하나를 고름) 길은 작은 칸 각각의 위 가운데로 들어간다:
      //   e_t는 Posterior로만, h_t는 갈라져 Posterior · Prior 둘 다로.
      //   그래서 e_t · h_t → z_t는 닫힌 z_t로 가는 길(Encoder · h_t를 골랐을 때)과 열린 z_t로 가는 길(Posterior · Prior를 골랐을 때)을 따로 그린다
      // 열린 z_t: e_t(왼쪽에서)와 h_t(가운데에서 갈라진 왼쪽 갈래)가 같은 높이 yP로 와서 Posterior 위에서 만나 [h_t; e_t] 한 줄로 내려간다
      const yP = outY(gH), yPJ = yP + 7, postIn = [[pc, yPJ], [pc, zY]];
      // e_t: Encoder 아래 가운데 → 왼쪽 줄로 h_t 칸을 비켜 내려가 → z_t 위 가운데 / 열리면 Posterior 위에서 h_t와 합쳐짐
      const eDown = [[CM, encY + bh], [CM, outY(gE)], [EL, outY(gE)]];
      flow(tip(ribbon(svg, rounded([...eDown, [EL, inY(gH)], [CM, inY(gH)], [CM, zY]], 7), P), "e_t", DE, "encoder output",
               lab(EL - 4, hY + bh / 2 + 4, "e_t", PUR.u, "end")), () => ["enc"], ["enc", "z"]);
      flow(tip(joinRib(svg, { approach: [...eDown, [EL, yP], [pc, yP], [pc, yPJ]], center: postIn, color: P }),
               "e_t", DE, "encoder output", lab(EL - 4, hY + bh / 2 + 4, "e_t", PUR.u, "end")), () => ["zpost"], ["enc", "z"]);
      // h_t → z_t: 닫히면 곧게 (이름은 왼쪽에서 꺾이는 h_t → Heads · e_t를 피해 오른쪽에).
      // 열리면 yP에서 둘로 갈라져 Posterior(e_t와 합쳐짐) · Prior 위 가운데로.
      // Prior 갈래도 h_t에서 시작하는 길로 그려 갈라지기 전까지 점선 무늬가 겹친다
      flow(tip(ribbon(svg, `M${CM} ${hY + bh} V${zY}`, P), "h_t", DH, "GRU state", lab(CM + 5, mid(hY + bh, zY), "h_t", PUR.u)), () => ["gru"],
           ["gru", "z"]);
      flow(tip(joinRib(svg, { approach: [[CM, hY + bh], [CM, yP], [pc, yP], [pc, yPJ]], center: postIn, color: P,
                                extra: rounded([[CM, hY + bh], [CM, yP], [qc, yP], [qc, zY]], 7) }),
               "h_t", DH, "GRU state", lab(CM + 5, zY - 5, "h_t", PUR.u)), () => ["zprior", "zpost"], ["gru", "z"]);
      // h_t → Heads: h_t 아래 가운데에서 나와 gH 가운데쯤에서 왼쪽 줄(EL)로 갈라져 z_t를 비켜 내려가 Heads 위 가운데로.
      // 칸 하나를 건너뛰는 길(e_t, h_t)은 왼쪽, 이전 스텝에서 오는 길(z_{t−1}, a_{t−1})은 오른쪽이라 서로 엇갈리지 않는다.
      // e_t와 같은 줄을 쓰지만 둘이 함께 보이는 일은 없다 (e_t: Encoder · Posterior, 이 길: h_t · Heads)
      // 닫힌 Heads (h_t를 고름): Heads 위 가운데로 / 열린 Heads (Reward · Decoder · Value를 고름): z_t와 합쳐져 세 갈래로
      const hDown = [[CM, hY + bh], [CM, outY(gH)], [EL, outY(gH)]];
      flow(tip(ribbon(svg, rounded([...hDown, [EL, inY(gZ)], [CM, inY(gZ)], [CM, headY]], 7), P), "h_t", DH, "GRU state",
               lab(EL - 4, zM + 4, "h_t", PUR.u, "end")), () => ["gru"], ["gru", "heads"]);
      // z_t → Heads: 닫힌 Heads (Posterior · Prior를 고름)면 곧게. 이름은 오른쪽 위로 나가는 z_{t−1}과 왼쪽에서 들어오는 h_t를 피해 오른쪽 아래에
      flow(tip(ribbon(svg, `M${CM} ${zY + bh} V${headY}`, P), "z_t", DZ, ZTXT, lab(CM + 5, gZ[1] - 6, "z_t", PUR.u)),
           () => ["zprior", "zpost"], ["z", "heads"]);
      // 열린 Heads: h_t(왼쪽 줄에서 y1 높이로 들어옴)가 z_t(위에서 곧게)와 가운데에서 합쳐져 [h_t; z_t] 한 줄이 되고,
      // y2에서 세 갈래로 나뉘어 Reward · Decoder · Value 위 가운데로 (Decoder는 곧게)
      const y1 = gZ[0] + 6, yJ = y1 + 7, y2 = Math.max(yJ + 6, gZ[1] - 13);
      const headIn = hc.map((x, i) => (i === 1 ? [[CM, yJ], [CM, headY]] : [[CM, yJ], [CM, y2], [x, y2], [x, headY]]));
      flow(tip(joinRib(svg, { approach: [...hDown, [EL, y1], [CM, y1], [CM, yJ]], center: headIn, color: P, rC: 6 }),
               "h_t", DH, "GRU state", lab(EL - 4, zM + 4, "h_t", PUR.u, "end")), () => HEADK, ["gru", "heads"]);
      flow(tip(joinRib(svg, { approach: [[CM, zY + bh], [CM, yJ]], center: headIn, color: P, rC: 6 }),
               "z_t", DZ, ZTXT, lab(CM + 8, gZ[0] + 10, "z_t", PUR.u)), () => HEADK, ["z", "heads"]);
      if (dv3) {
        // DreamerV3: Critic · Actor도 [h_t; z_t]를 받는다. 칸을 건너뛰는 길이라 다른 구조처럼 왼쪽 줄(EL)로.
        // h_t는 EL로 내려오고, z_t는 z_t~Heads 간격 가운데에서 왼쪽으로 나와 EL에서 합쳐진다.
        // 합쳐진 한 줄은 Heads 왼쪽을 지나 아래 틀로 내려가, Critic 위(틀 이름 아래 ~ Critic 사이 가운데)에서 꺾어 Critic 위 가운데로,
        // 이어서 Critic을 왼쪽으로 비켜 Critic~Actor 간격 가운데에서 꺾어 Actor 위 가운데로 (아래 틀 이름은 이 줄 오른쪽에 둔다)
        const yQ = gm(...gZ), yCe = topIn(BT, critY), yAe = gm(critY + bh, actY);
        const acIn = [[[EL, yQ], [EL, yCe], [CM, yCe], [CM, critY]], [[EL, yQ], [EL, yAe], [CM, yAe], [CM, actY]]];
        flow(tip(joinRib(svg, { approach: [...hDown, [EL, yQ]], center: acIn, color: P }), "h_t", DH, "GRU state",
                 lab(EL - 4, zM + 4, "h_t", PUR.u, "end")), () => ["crit", "pi"], ["gru", "crit"]);
        flow(tip(joinRib(svg, { approach: [[CM, zY + bh], [CM, yQ], [EL, yQ]], center: acIn, color: P }), "z_t", DZ, ZTXT,
                 lab(EL - 4, headY + bh / 2 + 4, "[h_t; z_t]", PUR.u, "end")), () => ["crit", "pi"], ["z", "crit"]);
      }
    }
    // 뇌 안: Sensory → (I_t) → Middle → (ρ_t) → Descending (아래 가운데 → 위 가운데, 곧게). DreamerV3에는 없음
    if (!dv3) {
    flow(tip(ribbon(svg, `M${CM} ${sensY + bh} V${midY}`, T), "I_t", "580", "sensory neuron input", lab(CM + 5, mid(sensY + bh, midY), "I_t", TEAL.u)),
         () => ["sens", "mid"], ["sens", "mid"]);
    flow(tip(ribbon(svg, `M${CM} ${midY + bh} V${dnY}`, T), "ρ_t", "15,000", "firing rates", lab(CM + 5, mid(midY + bh, dnY), "ρ_t", TEAL.u)),
         () => ["mid", "dn"], ["mid", "dn"]);
    }
  }

  // 게임: 네모 하나. 좁은 줄에 맞게 세로로 세우고 글자도 세로로
  G.g = el("g", {}, svg);
  G.rect = el("rect", { x: GX, y: gT, width: GW, height: GH, rx: 3, fill: "#ffffff", stroke: "#8a919e", "stroke-width": 1 }, G.g);
  const gcx = GX + GW / 2, gcy = gT + GH / 2;
  text(G.g, gcx, gcy + 4.5, "Game", { size: 13, w: 600 }).setAttribute("transform", `rotate(-90 ${gcx} ${gcy})`);

  if (dqn) {
    // DQN 칸 (180 × bh, 무채색)
    // Q-network를 앞(Encoder: 관측 → 특징 φ_t)과 뒤(Q head: 특징 → 행동별 Q)로 나눠 월드모델의 Encoder · Heads와 나란히 비교
    if (ql) {
      // Q-learning: 감각 36개를 작은 수의 이산 상태로 나누고(State), 표의 그 행을 읽어(Q-table) 행동을 고른다
      D.qdisc = box(svg, { x: CX, y: qY1, w: CW, h: bh, c: NEU, title: "State", sub: "o_t → ξ_t (discretize)" }, pw("qdisc"));
      D.qtab = box(svg, { x: CX, y: qY2, w: CW, h: bh, c: NEU, title: "Q-table", sub: `Q[ξ_t, ·]  (${QL.n} × 18)` }, pw("qtab"));
    } else {
      D.qenc = box(svg, { x: CX, y: qY1, w: CW, h: bh, c: NEU, title: "Encoder", sub: "o_t → φ_t" }, pw("qenc"));
      D.qhead = box(svg, { x: CX, y: qY2, w: CW, h: bh, c: NEU, title: "Q head", sub: "φ_t → Q(o_t, ·)" }, pw("qhead"));
    }
    D.act = box(svg, { x: CX, y: qY3, w: CW, h: bh, c: NEU, title: "Action", sub: "ε-greedy argmax" }, pw("act"));
  } else {
  // 월드모델 칸 (모두 180 × bh 직사각형)
  W.enc = box(svg, { x: CX, y: encY, w: CW, h: bh, c: PUR, title: "Encoder", sub: dv3 ? "CNN · x_t → e_t" : "o_t → e_t" }, pw("enc"));
  W.gru = noH ? null : box(svg, { x: CX, y: hY, w: CW, h: bh, c: PUR, title: "h_t", sub: dv3 ? "block GRU" : "GRU" }, pw("gru"));
  const sy = (y) => ({ y: y + 5, h: bh - 10 });     // 작은 칸: 묶음 상자를 꽉 채움
  if (!noZ) {   // z_t 없는 구조에는 Prior · Posterior가 없다
  W.zc = groupBox(svg, { x: CX, y: zY, w: CW, h: bh, c: PUR, title: "z_t", sub: "Prior · Posterior" }, pw("zpost"));
  // h_t 없는 구조에서는 사전 · 사후가 이전 z, a를 직접 받는다
  W.zpost = subBox(svg, { x: zx[0], ...sy(zY), w: ZW, c: PUR, title: "Posterior", sub: noH ? "q(z_t|z_{t-1},a_{t-1},e_t)" : "q(z_t | h_t, e_t)",
                          subSize: noH ? 8.5 : 9 }, pw("zpost"));
  W.zprior = subBox(svg, { x: zx[1], ...sy(zY), w: ZW, c: PUR, title: "Prior", sub: noH ? "p(ẑ_t|z_{t-1},a_{t-1})" : "p(ẑ_t | h_t)",
                           subSize: noH ? 8.5 : 9 }, pw("zprior"));
  W.zc.kids.push(W.zpost, W.zprior);
  }
  // Heads: 출력은 칸 안에 (Reward r̂_t, Decoder ô_t, Value v̂_t)
  // DreamerV3는 논문대로 Heads = Reward · Decoder · Continue (가치 v̂_t는 아래 틀의 Critic이 맡음)
  W.hc = groupBox(svg, { x: CX, y: headY, w: CW, h: bh, c: PUR, title: "Heads", sub: dv3 ? "r̂_t · x̂_t · ĉ_t" : "r̂_t · ô_t · v̂_t" }, pw("rew"));
  W.rew = subBox(svg, { x: hx[0], ...sy(headY), w: HD, c: PUR, title: "Reward", sub: "r̂_t", subSize: 10.5 }, pw("rew"));
  W.dec = subBox(svg, { x: hx[1], ...sy(headY), w: HD, c: PUR, title: "Decoder", sub: dv3 ? "x̂_t" : "ô_t", subSize: 10.5 }, pw("dec"));
  if (dv3) W.con = subBox(svg, { x: hx[2], ...sy(headY), w: HD, c: PUR, title: "Continue", sub: "ĉ_t", subSize: 10.5 }, pw("con"));
  else W.ret = subBox(svg, { x: hx[2], ...sy(headY), w: HD, c: PUR, title: "Value", sub: "v̂_t", subSize: 10.5 }, pw("ret"));
  W.hc.kids.push(W.rew, W.dec, dv3 ? W.con : W.ret);
  }

  // DreamerV3 아래 틀: Critic (위) · Actor (아래). 행동 쪽이라 뇌와 같은 초록 칸. 아래 상세 칸에 보여 주므로 뇌 칸과 같은 B에 둔다
  if (dv3) {
  B.crit = box(svg, { x: CX, y: critY, w: CW, h: bh, c: TEAL, title: "Critic", sub: "v(h_t, z_t) → v̂_t" }, pb("crit"));
  B.pi = box(svg, { x: CX, y: actY, w: CW, h: bh, c: TEAL, title: "Actor", sub: "π(a_t | h_t, z_t)" }, pb("pi"));
  }
  // 뇌 칸 (모두 180 × bh). DQN · DreamerV3에는 없음
  if (!dqn && !dv3) {
  B.sens = box(svg, { x: CX, y: sensY, w: CW, h: bh, c: TEAL, title: "Sensory", sub: "" }, pb("sens"));
  // 부제: 감각 색 점 세 개(먹이 · CO₂ · 포식자) + 뉴런 수
  for (const c of [PAL.food, PAL.co2, PAL.pred]) el("tspan", { fill: rgb(c) }, B.sens.sub).textContent = "●";
  el("tspan", {}, B.sens.sub).textContent = " 580 neurons";
  B.mid = netBox(svg, { x: CX, y: midY, w: CW, h: bh, c: TEAL, title: "Middle", sub: "13,144 neurons" }, pb("mid"));
  B.dn = box(svg, { x: CX, y: dnY, w: CW, h: bh, c: TEAL, title: "Descending", sub: "1,276 neurons" }, pb("dn"));
  }
}

// 넓은 화면: 왼쪽 그림의 틀과 오른쪽 상세 칸을 한 색 띠로 잇는다 (위 = 월드모델, 아래 = 뇌, DQN은 띠 하나).
// 그래서 오른쪽 칸에는 제목을 따로 달지 않는다. 띠는 모두 왼쪽 틀과 같은 높이에서 시작하는 직사각형이고,
// 그림과 상세 칸 사이는 세로선으로 나눈다. 좌표는 .left 안의 px.
// 구조를 바꿀 때(bandAnim): DQN → 월드모델이면 띠 하나가 위(보라) · 아래(청록) 둘로 갈라지고, 반대면 둘이 하나(회색)로 합쳐진다
const BAND_MS = 520;
let lastBands = null, bandAnim = false;
function tween(ms, fn) {
  const t0 = performance.now();
  let done = false;
  const step = (now) => {
    if (done) return;
    const t = Math.min(1, (now - t0) / ms);
    fn(1 - (1 - t) ** 3);
    if (t < 1) requestAnimationFrame(step); else done = true;
  };
  requestAnimationFrame(step);
  setTimeout(() => { if (!done) { done = true; fn(1); } }, ms + 40);   // 화면이 그려지지 않는 동안에도 끝 상태는 맞춘다
}
function drawBands(geo) {
  const left = document.querySelector(".explorer .left"), band = $("band-svg"), flow = document.querySelector(".explorer .flow");
  const wmHalf = document.querySelector(".explorer .half.wm"), num = wmHalf?.querySelector(".panel-head.num-only");
  if (!left || !band || !flow || !wmHalf) return;
  left.classList.toggle("banded", !!geo.banded);
  band.innerHTML = "";
  wmHalf.style.paddingTop = "";
  wmHalf.style.paddingBottom = "";
  if (num) num.style.top = "";
  const anim = bandAnim && lastBands;
  bandAnim = false;
  if (!geo.banded) { lastBands = null; return; }
  const Lr = left.getBoundingClientRect(), { r, k, x0 } = geo.px;
  const X = (u) => r.left - Lr.left + (u - x0) / k, Y = (u) => r.top - Lr.top + u / k;
  band.setAttribute("viewBox", `0 0 ${Lr.width} ${Lr.height}`);
  const x1 = X(BX), xc = flow.getBoundingClientRect().right - Lr.left, x2 = Lr.width - 8, R = 12;
  const yW = Y(geo.wmTop), yWB = Y(geo.wmBot), yBT = Y(geo.brTop), yBB = Y(geo.brBot);
  const st = (c) => ({ fill: c.f, stroke: c.s, "stroke-width": 0.8, "stroke-opacity": 0.7 });
  // 아래 띠: 행동 쪽 (뇌, DreamerV3는 Actor · Critic) 초록
  const LOW = TEAL;
  const bands = geo.single ? [[NEU, yW, yWB]] : [[PUR, yW, yWB], [LOW, yBT, yBB]];
  const prev = lastBands;
  lastBands = { single: !!geo.single, yW, yWB, yBT, yBB, low: LOW };
  const rects = [], lines = [];
  bands.forEach(([c, y0, y1], i) => {   // data-fr: 어느 틀의 띠인지 (튜토리얼 applyTut)
    rects.push(el("rect", { ...st(c), x: x1, y: y0, width: x2 - x1, height: y1 - y0, rx: R, "data-fr": i ? "br" : "wm" }, band));
    lines.push(el("line", { x1: xc, y1: y0, x2: xc, y2: y1, stroke: c.s, "stroke-width": 1, "stroke-opacity": 0.45, "data-fr": i ? "br" : "wm" }, band));
  });
  if (anim && prev.single !== !!geo.single) {
    // 세포 분열: 가운데 띠 하나가 같은 크기 둘로 나뉘어 위(보라) · 아래(청록)로 벌어지고, 반대는 둘이 가운데로 모여 하나(회색)가 된다
    const lerp = (a, b, t) => a + (b - a) * t;
    const fade = (e, c) => { e.style.transition = `fill ${BAND_MS}ms, stroke ${BAND_MS}ms`; getComputedStyle(e).fill; e.setAttribute("fill", c.f); e.setAttribute("stroke", c.s); };
    for (const l of lines) l.style.opacity = "0";
    if (!geo.single) {
      const from = prev.yW, to = [yW, yBT];
      rects.forEach((e) => { e.setAttribute("y", from); e.setAttribute("fill", NEU.f); e.setAttribute("stroke", NEU.s); });
      rects.forEach((e, i) => fade(e, [PUR, LOW][i]));
      tween(BAND_MS, (t) => {
        rects.forEach((e, i) => e.setAttribute("y", lerp(from, to[i], t)));
        if (t >= 1) { rects.forEach((e) => (e.style.transition = "")); lines.forEach((l) => (l.style.opacity = "")); }
      });
    } else {
      const [one] = rects;
      one.style.opacity = "0";
      const ghosts = [[PUR, prev.yW], [prev.low || TEAL, prev.yBT]].map(([c, y]) => el("rect", { ...st(c), x: x1, y, width: x2 - x1, height: yWB - yW, rx: R }, band));
      ghosts.forEach((e) => fade(e, NEU));
      tween(BAND_MS, (t) => {
        ghosts.forEach((e, i) => e.setAttribute("y", lerp([prev.yW, prev.yBT][i], yW, t)));
        if (t >= 1) { ghosts.forEach((e) => e.remove()); one.style.opacity = ""; lines.forEach((l) => (l.style.opacity = "")); }
      });
    }
  }
  // 뇌 ↔ DreamerV3: 아래 띠 위치는 그대로, 색만 청록 ↔ 회색으로 서서히 바뀐다
  if (anim && !prev.single && !geo.single && prev.low && prev.low !== LOW) {
    const low = rects[1];
    low.setAttribute("fill", prev.low.f); low.setAttribute("stroke", prev.low.s);
    low.style.transition = `fill ${BAND_MS}ms, stroke ${BAND_MS}ms`; getComputedStyle(low).fill;
    low.setAttribute("fill", LOW.f); low.setAttribute("stroke", LOW.s);
    setTimeout(() => (low.style.transition = ""), BAND_MS + 40);
  }
  // 상세 칸 내용은 띠 안에서 시작 (DQN은 띠가 가운데에만 있으므로 아래도 띠 안에서 끝나게)
  const hr = wmHalf.getBoundingClientRect();
  const padTop = yW - (hr.top - Lr.top) + 12;
  wmHalf.style.paddingTop = `${padTop}px`;
  if (geo.single) wmHalf.style.paddingBottom = `${hr.bottom - Lr.top - yWB + 14}px`;
  // 구석 색 눈금 막대도 띠 아래 끝에 맞춤
  const sc = wmHalf.querySelector(":scope > .xd-scale");
  if (sc) sc.style.bottom = geo.single ? `${hr.bottom - Lr.top - yWB + 10}px` : "";
  if (num) num.style.top = `${padTop}px`;
}

// ---------- 뉴런 묶음 ----------
function buildGroups() {
  const g = init.groups, side = init.side, sc = init.super_class;
  const readout = init.readout?.neurons || [...new Set(Object.keys(g).filter((k) => k.startsWith("out_")).flatMap((k) => g[k]))];
  const inSet = new Set([...g.in_odor_food, ...g.in_odor_co2, ...g.in_looming]), dnSet = new Set(readout);
  const sens = [];
  for (const [k, name, color] of [["in_odor_food", "Food odor ORN", PAL.food], ["in_odor_co2", "CO₂ ORN", PAL.co2], ["in_looming", "LPLC2 · LC4", PAL.pred]]) {
    for (const [s, sn] of [["left", "left"], ["right", "right"]]) sens.push({ name: `${name} ${sn}`, color, idx: g[k].filter((i) => side[i] === s) });
  }
  const byClass = new Map();
  for (let i = 0; i < init.n; i++) {
    if (inSet.has(i) || dnSet.has(i)) continue;
    const k = sc[i] || "";
    if (!byClass.has(k)) byClass.set(k, []);
    byClass.get(k).push(i);
  }
  const mid = [...byClass.entries()].sort((a, b) => b[1].length - a[1].length).map(([k, idx]) => ({ name: SUPER_NAMES[k] || k, idx }));
  groups = { sens, mid, dn: [{ name: "Descending neurons", idx: readout }], readout };
  if (init.sim) groups.disp = buildDisplay(init.sim, groups);
}

// 계산 화면용: 뉴런 표시 순서(감각 → 중간 → 하행), 감각 입력 행렬, 연결 행렬(구역별 합), 읽기 행렬
function buildDisplay(sim, gr) {
  const sideL = (id) => (init.side[id] === "left" ? " L" : init.side[id] === "right" ? " R" : "");
  const all = [...gr.sens, ...gr.mid, ...gr.dn], order = all.flatMap((g) => g.idx), gname = [];
  for (const g of all) for (let k = 0; k < g.idx.length; k++) gname.push(g.name);
  const name = (k) => `${gname[k]} · ${init.cell_type[order[k]] || "neuron"}${sideL(order[k])}`;
  // 감각 입력 행렬 (580 × 36), 행은 감각 묶음 순서
  const sensOrder = gr.sens.flatMap((g) => g.idx), inRow = new Map(Array.from(sim.in_neurons, (id, k) => [id, k]));
  const U = new Float32Array(sensOrder.length * 36);
  sensOrder.forEach((id, k) => { const r = inRow.get(id) * 36; U.set(sim.in_w.subarray(r, r + 36), k * 36); });
  // 연결 행렬: 15,000 × 15,000을 200 × 200 구역으로 묶어 연결 세기 합을 칠한다 (진할수록 강함)
  const NB = 200, N = order.length, pos = new Int32Array(sim.n), bin = (k) => Math.min(NB - 1, Math.floor((k * NB) / N));
  order.forEach((id, k) => (pos[id] = k));
  const P = new Float32Array(NB * NB), Q = new Float32Array(NB * NB), C = new Uint32Array(NB * NB);
  for (let i = 0; i < sim.n; i++) {
    const rb = bin(pos[i]) * NB;
    for (let e = sim.ptr[i]; e < sim.ptr[i + 1]; e++) {
      const c = rb + bin(pos[sim.col[e]]), v = sim.val[e];
      if (v > 0) P[c] += v; else Q[c] += v;
      C[c]++;
    }
  }
  const mags = [];
  for (let c = 0; c < NB * NB; c++) if (C[c]) mags.push(P[c] - Q[c]);
  mags.sort((x, y) => x - y);
  const top = Math.log1p(mags[Math.floor(mags.length * 0.99)] || 1);
  const img = document.createElement("canvas");
  img.width = img.height = NB;
  const g2 = img.getContext("2d"), id2 = g2.createImageData(NB, NB);
  for (let c = 0; c < NB * NB; c++) {
    const t = C[c] ? Math.min(1, Math.log1p(P[c] - Q[c]) / top) * 0.92 : 0;
    for (let ch = 0; ch < 3; ch++) id2.data[4 * c + ch] = Math.round(255 + (PAL.real[ch] - 255) * t);
    id2.data[4 * c + 3] = 255;
  }
  g2.putImageData(id2, 0, 0);
  const conn = { img, rows: N, cols: N, hit: (r, c) => {
    const k = bin(r) * NB + bin(c);
    return { text: `W · to ${gname[r]} ← from ${gname[c]} · ${C[k].toLocaleString()} connections in this block (excitatory Σ ${f2(P[k])}, inhibitory Σ ${f2(Q[k])})` };
  } };
  const ro = init.readout, dnName = (j) => `${init.cell_type[ro.neurons[j]] || "DN"}${sideL(ro.neurons[j])}`;
  const B = { data: ro.w, rows: 3, cols: ro.neurons.length,
    hit: (r, c) => ({ text: `B[${["forward", "turn", "jump"][r]}, ${dnName(c)}] = ${(ro.w[r * ro.neurons.length + c] < 0 ? "−" : "") + Math.abs(ro.w[r * ro.neurons.length + c]).toFixed(3)}` }) };
  // 감각 입력은 감각 색으로: 열(관측 칸) = 먹이 2 · CO₂ 2 · 눈 32, 행(감각뉴런) = 자기 묶음의 색
  const obsHue = (c) => (c < 2 ? PAL.food : c < 4 ? PAL.co2 : PAL.pred);
  const sensHue = gr.sens.flatMap((g) => g.idx.map(() => g.color));
  return { order, name, sensOrder, inRow, U: { data: U, rows: sensOrder.length, cols: 36, hue: (r, c) => obsHue(c) }, sensHue,
           sensName: (k) => name(k), conn, B, dnName };
}

// ---------- 공개 함수 ----------
export function setupExplorer(msg, { onMode, onArch } = {}) {
  if (!$("flow-svg")) return false;
  init = msg;
  onModeChange = onMode || (() => {});
  onArchChange = onArch || (() => {});
  buildGroups();
  fitFlow(true);
  document.querySelectorAll("#src-mode button").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.src)));
  // 구조 단계 줄: 누른 뒤 포커스를 빼 둔다 (키보드 플레이의 스페이스 · 화살표가 단추를 누르지 않게)
  $("arch")?.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-v]");
    if (b) { setArch(b.dataset.v); b.blur(); }
  });
  // 식을 누르면 행렬 연산 그림을 펼치고, 다시 누르면 접는다 (칸마다 따로)
  for (const which of ["wm", "br"]) $(PANELS[which].tex)?.addEventListener("click", () => toggleCalc(which));
  document.fonts?.addEventListener?.("loadingdone", () => { if (last) { detailDirty = true; render(); } });   // KaTeX fonts arrived: refit the formula even while the game is paused
  for (const b of document.querySelectorAll(".xd-close")) b.addEventListener("click", () => toggleCalc(b.dataset.panel));
  for (const id of ["wml-canvas", "brl-canvas"]) { $(id).addEventListener("mousemove", hover); $(id).addEventListener("mouseleave", unhover); }
  for (const which of ["wm", "br"]) {
    $(PANELS[which].steps).addEventListener("click", (e) => {
      const b = e.target.closest("[data-k]");
      if (b) goStep(which, 0, +b.dataset.k);
    });
    // 트랙패드 가로 쓸기: 한 번 쓸 때 한 단계만 (손을 뗀 뒤 관성으로 오는 움직임은 무시)
    const det = $(PANELS[which].detail);
    let acc = 0, lastW = 0, fired = false;
    det.addEventListener("wheel", (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || !layerShown(which)) return;
      e.preventDefault();
      const now = performance.now();
      if (now - lastW > 250) { acc = 0; fired = false; }
      lastW = now;
      if (fired) return;
      acc += e.deltaX;
      if (Math.abs(acc) > 40) { fired = true; goStep(which, Math.sign(acc)); }
    }, { passive: false });
    // 터치 화면: 손가락으로 옆으로 밀기
    let sx = null;
    det.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") sx = e.clientX; });
    det.addEventListener("pointerup", (e) => {
      if (sx != null && Math.abs(e.clientX - sx) > 50 && layerShown(which)) goStep(which, e.clientX < sx ? 1 : -1);
      sx = null;
    });
  }
  for (const b of document.querySelectorAll(".side-nav")) b.addEventListener("click", () => { if (!b.disabled) goStep(b.dataset.panel, +b.dataset.nav); });
  // Q-learning · DQN 계산 화면 닫기: 닫기 단추 · Esc (칸을 닫고 그림을 편다)
  for (const b of document.querySelectorAll(".qf-close")) b.addEventListener("click", blurQFlow);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && qfOpen && !rewOpen && !document.querySelector("dialog[open]")) blurQFlow();
  });
  setupRewardInset();
  for (const el of document.querySelectorAll(".xd-scale")) el.innerHTML = scaleBarHTML();
  setMode("real");
  selectWM(wmSel);
  selectBrain(brSel);
  const gp = document.querySelector(".explorer > .panel.game");
  if (gp) {
    const ro = new ResizeObserver(() => fitGame());
    for (const e of [gp, $("hint"), gp.querySelector(".ghost-toggle"), gp.querySelector(".stats")]) if (e) ro.observe(e);
    window.addEventListener("resize", fitGame);
    fitGame();
  }
  // 창 · 칸 크기가 바뀌면 왼쪽 그림의 세로 배치를 다시 맞춘다
  const left = document.querySelector(".explorer .left");
  if (left) new ResizeObserver(() => fitFlow()).observe(left);
  window.addEventListener("resize", () => fitFlow());
  // 처음 구조 = 단계 줄에서 켜 둔 것 (app.html 기본값 Q-learning). 처음이므로 움직임 없이 바로 바꾼다
  const a0 = archShown();
  if (a0 && a0 !== arch) setArch(a0, true);
  else if (a0 === "full") {   // 처음부터 fly-worldmodel (arch의 처음 값): setArch를 거치지 않으므로 흐름 그림을 여기서 켬 (뉴런 묶음 포함)
    wf = true;
    left?.classList.add("qlmode");
    showQFlow(true, { obsName: OBS_NAME, actName: QNAME, mode: "wm", onFocus: onQFocus, groups });
  }
  return true;
}

let frames = 0;
export function explorerFrame(f, rates) {
  if (!init) return;
  last = { f, rates };
  pushReward(f);
  if (++frames % 20 === 0) { fitGame(); fitFlow(); }   // 창 크기가 바뀐 직후 놓친 경우를 대비한 확인 (1초에 한 번)
  render();
}

// 튜토리얼의 예시 게임 한 스텝 (main.js): 그림만 바꾸고 보상 기록에는 넣지 않음
export function explorerDemo(f, rates) {
  if (!init || !f) return;
  last = { f, rates };
  render();
}

function setMode(m) {
  detailDirty = true;
  mode = m;
  document.querySelectorAll("#src-mode button").forEach((b) => b.classList.toggle("on", b.dataset.src === m));
  applyPorts();
  onModeChange(m);
  render();
}
// 상세 칸: 단계 구조도 · 식만(eq-mode) ↔ 식을 누르면 칸 전체가 행렬 연산 화면, 오른쪽 위 ×(또는 식)로 돌아감
function toggleCalc(which) {
  const half = document.querySelector(`.explorer .half.${which}`);
  if (!half || qfOpen) return;   // 흐름 그림의 계산 칸은 늘 행렬 연산까지 보임 (onQFocus)
  half.classList.toggle("eq-mode");
  detailDirty = true;
  render();
}

// ---------- Q-learning · DQN: 흐름 그림의 부분을 누르면 그 계산 화면 (qflow.js focusOn → onQFocus) ----------
// 상세 칸(.half.wm)을 찌그러진 흐름 그림 오른쪽 빈 자리에 띄운다 (style.css .left.qlmode.qf-focus).
// 자리가 넉넉하므로 식 화면(eq-mode)을 거치지 않고 단계 구조도 · 식 · 행렬 연산을 한꺼번에 보인다 (사용자: "그냥 저기에 보여줘도")
// 열린 채 다른 부분을 누르면 단계를 넘길 때처럼 화면이 옆으로 밀려 바뀐다 (그림에서 아래쪽 부분이면 오른쪽에서 들어옴)
// 두 틀 구조: 아래 틀(뇌의 감각 · 중간 · 하행, DreamerV3의 Critic · Actor)을 누르면 아래 상세 칸(.half.br)을 같은 자리에 띄운다 (qfPanel, .half.qf-panel)
let qfOpen = false, qfOutTimer = 0, qfPanel = "wm";
const WF_KEYS = ["qobs", "enc", "gru", "zpost", "zprior", "rew", "ret", "con", "dec", ...WF_BRAIN, "crit", "pi"];   // 그림 위 → 아래 순서 (넘기는 방향)
function onQFocus(f) {
  const left = document.querySelector(".explorer .left");
  if (!left) return;
  clearTimeout(qfOutTimer);
  if (!f) {   // 닫기: 칸이 흐려지며 사라진 뒤 자리에서 빼고, 다른 구조에서 쓸 식 화면(eq-mode)으로 되돌려 둔다
    qfOpen = false;
    left.classList.add("qf-out");
    qfOutTimer = setTimeout(() => {
      left.classList.remove("qf-focus", "qf-out");
      for (const h of left.querySelectorAll(":scope > .half")) { h.classList.add("eq-mode"); h.classList.remove("qf-panel"); }
    }, 180);
    return;
  }
  const which = wf && [...WF_BRAIN, ...DV3_LOW].includes(f.key) ? "br" : "wm", half = document.querySelector(`.explorer .half.${which}`);
  if (!half) return;
  const was = qfOpen, same = was && qfPanel === which, cur = which === "br" ? brSel : wmSel;
  left.classList.remove("qf-out");
  left.classList.add("qf-focus");
  for (const h of left.querySelectorAll(":scope > .half")) h.classList.toggle("qf-panel", h === half);
  if (which === "wm") { $("wmv-statemap").hidden = true; $("wmv-layer").hidden = false; }
  else { $("brv-map").hidden = true; $("brv-layer").hidden = false; }
  if (same && cur === f.key && (stepSel[f.key] || 0) === f.step) return;
  const MK = wf ? WF_KEYS : ql ? QL_KEYS : DQN_KEYS, pos = (k, i) => MK.indexOf(k) * 10 + i;
  // 같은 칸에서 다른 부분으로: 옆으로 밀려 바뀜. 위 ↔ 아래 칸이 바뀌면 새 칸이 그냥 나타남
  const done = same ? slide(which, Math.sign(pos(f.key, f.step) - pos(cur, stepSel[cur] || 0)) || 1) : () => {};
  enterBox(which, f.key, cur);
  half.classList.remove("eq-mode");   // 행렬 연산까지 (enterBox가 eq-mode를 붙인 뒤에 뺌)
  if (which === "br") brSel = f.key; else wmSel = f.key;
  qfPanel = which;
  stepSel[f.key] = f.step;
  qfOpen = true;
  detailDirty = true;
  $(PANELS[which].cv)._hover = null;
  render();
  done();
}

// ---------- 구조 바꾸기 (Full world model · without h · without z · DQN) ----------
// 다시 그리기 전 칸 자리를 재 두고, 새로 그린 칸 중 전에도 있던 칸은 옛 자리만큼 당겨 놓았다가 제자리로 미끄러지게 한다.
// 빠지는 칸(예: without h의 h_t, DQN의 월드모델 칸)은 옛 그림에서 떼어 와 그 자리에서 흐려지며 사라지고, 새 칸은 제자리에서 나타난다.
// 움직이는 동안 길(선)은 숨겼다가 칸이 자리를 잡은 뒤 새 배치로 다시 나타난다
const MOVE_MS = 520;
function flowBoxes() {
  const m = {};
  for (const [p, obj] of [["W", W], ["B", B], ["D", D]]) for (const [k, o] of Object.entries(obj)) if (o?.g && o.rect) m[`${p}.${k}`] = o;
  if (G.g && G.rect) m["G.game"] = G;
  return m;
}
function boxPos() {
  const m = {};
  for (const [k, o] of Object.entries(flowBoxes())) { const b = o.rect.getBBox(); if (b.width) m[k] = [b.x, b.y]; }
  return m;
}
function setArch(a, instant = false) {   // instant: 처음 화면을 정할 때처럼 움직임 없이
  if (!init || a === arch) return;
  const svg = $("flow-svg"), before = boxPos(), old = flowBoxes();
  arch = a; noH = a === "noh"; noZ = a === "noz"; ql = a === "ql"; dqn = a === "dqn" || ql; dv3 = a === "dv3"; wf = !dqn;
  for (const b of $("arch")?.querySelectorAll("button[data-v]") ?? []) {
    const on = b.dataset.v === a;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on);
  }
  onArchChange(a);
  document.querySelector(".explorer .left")?.classList.toggle("single", dqn);   // DQN: 오른쪽 상세 칸도 하나 (style.css)
  document.querySelector(".explorer .left")?.classList.toggle("dv3", dv3);      // DreamerV3 표시 (아래 칸 = Actor · Critic, 색은 뇌와 같은 초록)
  // Q-learning · DQN: 왼쪽 2/3 전체를 흐름 그림 하나로 (qflow.js). 둘은 같은 그림에서 가운데 단계만 바뀜 (DQN = Q-learning을 고친 것).
  // 다른 구조로 돌아오면 그림 · 상세 칸이 다시 보인 뒤 fitFlow가 잰다
  document.querySelector(".explorer .left")?.classList.toggle("qlmode", flowView());
  showQFlow(flowView(), { obsName: OBS_NAME, actName: QNAME, mode: FLOW_MODE[a], onFocus: onQFocus, groups, agents: init.agents, instant, now: wf ? source() : null });   // now: 이 구조의 지금 값 (전환이 새 값으로 시작하게)
  // DQN 때 띠에 맞추려고 준 위아래 여백을 먼저 지워야 두 칸의 경계를 제대로 잰다
  const wmHalf = document.querySelector(".explorer .half.wm");
  if (wmHalf) { wmHalf.style.paddingTop = ""; wmHalf.style.paddingBottom = ""; }
  // 보고 있던 칸이 새 구조에 없으면 그 구조의 첫 칸으로. 다시 그리기(fitFlow → render) 전에 바꿔야
  // 새 구조에 없는 칸(예: DreamerV3로 바꿨는데 아직 Descending)을 그리려다 멈추지 않는다
  const reselect = (domain, k) => {
    if (domain === "wm") { enterBox("wm", k, wmSel); wmSel = k; } else { enterBox("br", k, brSel); brSel = k; }
  };
  const MK = ql ? QL_KEYS : DQN_KEYS;   // 단일 틀 구조(DQN · Q-learning)의 칸
  if (dqn && !MK.includes(wmSel)) reselect("wm", MK[0]);
  else if (!dqn && [...DQN_KEYS, ...QL_KEYS].includes(wmSel)) reselect("wm", "enc");
  else if (noH && wmSel === "gru") reselect("wm", "zpost");
  else if (noZ && (wmSel === "zpost" || wmSel === "zprior")) reselect("wm", "gru");
  else if (dv3 && wmSel === "ret") reselect("wm", "rew");            // DreamerV3의 Heads에는 Value가 없음 (Critic은 아래 틀)
  else if (!dv3 && wmSel === "con") reselect("wm", "rew");
  // 아래 틀: 뇌 칸(sens · mid · dn) ↔ DreamerV3 칸(crit · pi)
  if (dv3 && !DV3_LOW.includes(brSel)) reselect("br", "pi");
  else if (!dv3 && DV3_LOW.includes(brSel)) reselect("br", "sens");
  bandAnim = !instant;
  detailDirty = true;
  flowKey = "";
  fitGame();   // Q-learning에서 나오면 게임 칸 아래 내용이 돌아오므로 게임 화면 크기를 다시
  fitFlow(true);
  if (instant || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const after = boxPos(), boxes = flowBoxes();
  const leaving = Object.keys(old).filter((k) => !boxes[k]).map((k) => old[k].g);
  const coming = Object.keys(boxes).filter((k) => !old[k]).map((k) => boxes[k].g);
  svg.classList.add("moving-boxes");
  for (const [k, o] of Object.entries(boxes)) {
    const p = after[k], q = before[k];
    if (!p || !q || (p[0] === q[0] && p[1] === q[1])) continue;
    o.g.style.transition = "none";
    o.g.style.transform = `translate(${q[0] - p[0]}px, ${q[1] - p[1]}px)`;
  }
  for (const g of coming) { g.style.transition = "none"; g.style.opacity = "0"; }
  for (const g of leaving) {
    g.classList.remove("dim");
    Object.assign(g.style, { transition: "none", pointerEvents: "none", transformBox: "fill-box", transformOrigin: "center" });
    svg.appendChild(g);
  }
  // 당겨 놓은 자리를 스타일에 먼저 반영한 뒤(getComputedStyle) 바로 제자리로 → 그 사이가 움직임이 된다
  for (const g of [...Object.values(boxes).map((o) => o.g), ...leaving]) getComputedStyle(g).transform;
  for (const o of Object.values(boxes)) {
    o.g.style.transition = `transform ${MOVE_MS}ms cubic-bezier(.3,.7,.2,1), opacity ${MOVE_MS}ms`;
    o.g.style.transform = "";
  }
  for (const g of coming) g.style.opacity = "";
  for (const g of leaving) Object.assign(g.style, { transition: `opacity ${MOVE_MS * 0.6}ms, transform ${MOVE_MS * 0.6}ms`, opacity: "0", transform: "scale(.92)" });
  setTimeout(() => {
    for (const g of leaving) g.remove();
    for (const o of Object.values(flowBoxes())) { o.g.style.transition = ""; o.g.style.transform = ""; o.g.style.opacity = ""; }
    svg.classList.remove("moving-boxes");
  }, MOVE_MS + 20);
}

// 그림을 다시 그린 뒤 선택 표시를 되살린다 (실제 · 상상 길은 늘 함께 그리므로 모드에 따라 켜고 끌 것이 없음)
function applyPorts() {
  applyDim();
}

// 다른 칸으로 넘어가면 그 칸은 첫 계산 단계의 식 화면(eq-mode)에서 시작한다.
// 보던 칸에서 행렬 연산 화면을 열어 두었어도 새 칸에서는 띄우지 않고, 단계도 처음(1단계)으로
function enterBox(which, k, prev) {
  if (k === prev) return;
  document.querySelector(`.explorer .half.${which}`)?.classList.add("eq-mode");
  if (k in stepSel) stepSel[k] = 0;
}
// 마지막으로 누른 쪽 (위 월드모델 칸 "wm" · 아래 칸 "br"). DreamerV3에서는 이쪽 칸과 이어진 길만 보인다 (applyFlow)
let focusPanel = "wm";
function selectWM(k) {
  detailDirty = true;
  focusPanel = "wm";
  enterBox("wm", k, wmSel);
  wmSel = k;
  applyDim();
  $("wmv-statemap").hidden = k !== "statemap";
  $("wmv-layer").hidden = k === "statemap";
  render();
}
function selectBrain(k) {
  detailDirty = true;
  focusPanel = "br";
  enterBox("br", k, brSel);
  brSel = k;
  applyDim();
  $("brv-map").hidden = k !== "brainmap";
  $("brv-layer").hidden = k === "brainmap";
  render();
}
// 선택 표시: 고른 칸은 그대로 두고 같은 틀(월드모델 · 뇌)의 나머지 칸을 흐리게 한다.
// 묶음 상자(z_t, Heads)는 안의 작은 칸 하나가 골라지면 열린다(작은 칸들이 보임)
// 흐린 정도는 style.css (#flow-svg g.dim). 마우스를 올리면 흐린 칸도 진해진다
function applyDim() {
  const set = (g, on) => { if (g) g.classList.toggle("dim", !on); };
  const zOpen = wmSel === "zprior" || wmSel === "zpost", hOpen = ["rew", "ret", "dec", "con"].includes(wmSel);
  setOpen(W.zc, zOpen);
  setOpen(W.hc, hOpen);
  for (const k of ["enc", "zprior", "zpost", "gru", "rew", "ret", "dec", "con"]) set(W[k]?.g, k === wmSel);
  set(W.zc?.g, zOpen);
  set(W.hc?.g, hOpen);
  for (const k of [...DQN_KEYS, "qdisc", "qtab"]) set(D[k]?.g, k === wmSel);
  for (const k of ["sens", "mid", "dn", ...DV3_LOW]) set(B[k]?.g, k === brSel);
  applyFlow();
}
// 고른 칸(월드모델 쪽 하나, 뇌 쪽 하나)과 이어진 길은 점선이 되어 흐름 방향으로 움직이고(.on),
// 이어지지 않은 길은 흐리게 한다(.fade)
const FLOWS = [];
function applyFlow() {
  for (const f of FLOWS) {
    // DreamerV3: Actor · Critic의 입력 [h_t; z_t]가 월드모델 틀 안을 지나가서, 위 · 아래 두 칸의 길을 함께 보이면
    // 같은 줄 · 같은 높이에서 겹쳐 헷갈린다. 그래서 마지막으로 누른 칸과 이어진 길만 보인다
    const keys = f.keys();
    const on = dv3 ? keys.includes(focusPanel === "wm" ? wmSel : brSel) : keys.includes(wmSel) || keys.includes(brSel);
    f.r.g.classList.toggle("on", on);
    f.r.g.classList.toggle("fade", !on);
    f.r.label?.classList.toggle("fade", !on);
  }
  // 점선 움직임을 모두 같은 시각에 시작한 것으로 맞춘다 (먼저 켜진 길과 새로 켜진 길이 합쳐진 구간에서 어긋나지 않게)
  for (const a of $("flow-svg")?.getAnimations?.({ subtree: true }) || []) if (a.animationName === "flow-dash") a.startTime = 0;
  applyTut();   // 그림을 다시 그리거나 고른 칸이 바뀌어도 튜토리얼에서 아직 안 나온 칸 · 길은 계속 숨김
}

// ---------- 단계별 튜토리얼 (tutorial.js, 월드모델 구조: without h · without z · fly-worldmodel · DreamerV3) ----------
// 칸을 하나씩 나타내고(tutWM), 나타난 칸을 골라(tutSelect) 오른쪽 상세 칸에 그 칸을 눌렀을 때 뜨는 계산 화면을 보인다.
// 길은 양쪽 칸(flow ends)이 다 나타난 뒤에, 틀(띠 · 이름 · 상세 칸)은 그 틀의 칸이 하나라도 나타나면 보인다.
//   키: game · enc · gru · z (Posterior · Prior) · heads (Reward · Decoder · Value/Continue) · sens · mid · dn · crit · pi
let tutSt = null, tutHintK = null, hintWM = [];
function tutBoxes() {
  return { game: [G.g], enc: [W.enc?.g], gru: [W.gru?.g], z: [W.zc?.g, W.zpost?.g, W.zprior?.g],
           heads: [W.hc?.g, W.rew?.g, W.dec?.g, W.ret?.g, W.con?.g], sens: [B.sens?.g], mid: [B.mid?.g], dn: [B.dn?.g], crit: [B.crit?.g], pi: [B.pi?.g] };
}
const FRAME_KEYS = { wm: ["enc", "gru", "z", "heads"], br: ["sens", "mid", "dn", "crit", "pi"] };
function applyTut() {
  const left = document.querySelector(".explorer .left");
  if (!left) return;
  const st = flowView() ? null : tutSt;   // 흐름 그림(Q-learning · DQN · fly-worldmodel)은 qflow.js가 맡음
  left.classList.toggle("tut-wm", !!st);
  const on = (k) => !st || st.all || st.show.includes(k), hide = (e, h) => e?.classList.toggle("tut-hide", h);
  for (const [k, gs] of Object.entries(tutBoxes())) for (const g of gs) hide(g, !on(k));
  for (const f of FLOWS) { const h = !!f.ends && !f.ends.every(on); hide(f.r.g, h); hide(f.r.label, h); }
  for (const fr of ["wm", "br"]) {
    const h = !FRAME_KEYS[fr].some(on);
    hide(TT[fr], h);
    hide(document.querySelector(`.explorer .half.${fr}`), h);
    for (const e of document.querySelectorAll(`#band-svg [data-fr="${fr}"]`)) hide(e, h);
  }
  if (tutHintK && !hintWM[0]?.isConnected) applyHintWM();   // 그림을 다시 그렸으면 노란 표시도 다시
}
// st = null: 끝 (모두 보통). st.show: 나타난 칸 키, st.all: 모두
export function tutWM(st) { tutSt = st; applyTut(); }
// 누를 수 있는 곳 노란 표시 (사용자 2026-12-24, qflow.js tutMark와 같은 형광펜): 칸 이름 (enc gru zpost zprior rew dec ret con
//   sens mid dn crit pi) 또는 "tex" · "btex" = 위 · 아래 상세 칸의 식 (누르면 행렬 연산 화면). null = 없음 (상태 tutHintK · hintWM은 위 tutSt 옆)
const HINT_BOX = () => ({ enc: W.enc, gru: W.gru, zpost: W.zpost, zprior: W.zprior, rew: W.rew, dec: W.dec, ret: W.ret, con: W.con,
                          sens: B.sens, mid: B.mid, dn: B.dn, crit: B.crit, pi: B.pi });
function applyHintWM() {
  for (const e of hintWM) e.remove();
  hintWM = [];
  $("wml-tex")?.classList.toggle("tut-mark-el", tutHintK === "tex");
  $("brl-tex")?.classList.toggle("tut-mark-el", tutHintK === "btex");
  const o = flowView() ? null : HINT_BOX()[tutHintK], t = o?.g.querySelector("text");
  if (t) hintWM = tutMark(t);
}
export function tutHintWM(k) { tutHintK = k || null; applyHintWM(); }
// 칸을 누른 것과 같게 (오른쪽 상세 칸이 그 칸의 계산 화면으로)
export function tutSelect(which, k) { if (!flowView()) (which === "br" ? selectBrain : selectWM)(k); }
// 상세 칸의 행렬 연산 화면 열기 · 닫기 (식을 누른 것과 같음)
export function tutCalc(which, open) {
  const half = document.querySelector(`.explorer .half.${which}`);
  if (!half || flowView() || half.classList.contains("eq-mode") !== open) return;
  half.classList.toggle("eq-mode", !open);
  detailDirty = true;
  render();
}
// 설명 풍선이 가리킬 사각형: 칸 키들 + "wmp" · "brp" (오른쪽 위 · 아래 상세 칸). 보이지 않아도 자리는 잰다
export function tutRectWM(keys) {
  const bx = tutBoxes(), els = [];
  for (const k of [keys].flat()) {
    if (k === "wmp" || k === "brp") els.push(document.querySelector(`.explorer .half.${k === "wmp" ? "wm" : "br"}`));
    else els.push(bx[k]?.[0]);
  }
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (const e of els) {
    const q = e?.getBoundingClientRect();
    if (!q || (!q.width && !q.height)) continue;
    l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
  }
  return r > l ? { rect: new DOMRect(l, t, r - l, b - t), el: els.find(Boolean) } : null;
}

// ---------- 값 꺼내기 ----------
// 지금 보여 줄 값: 실제 플레이면 이번 프레임, 상상이면 재생 중인 상상 스텝
function source() {
  if (!last) return null;
  const { f, rates } = last;
  if (mode === "real") {
    const wm = f.wm;
    // 뇌가 게임을 하는 구조로 막 바꿔 (멈춘 채일 수도) 이 프레임을 Q-learning · DQN이 했으면, 같은 관측에서 뇌가 고른 행동을 보여 준다 (agentStep과 같은 규칙)
    const act = !ql && !dqn && f.agent && f.mode !== "human" && f.brain_action ? f.brain_action : f.action;
    // without z · without h: 학습한 그 모델이 이번 스텝에 계산한 값 (sim/compare_models.js). of = 값의 주인, x = 계산 화면용 가중치
    const key = noZ ? "noz" : noH ? "noh" : null, own = key && init.compare?.[key] && f.compare?.[key];
    if (own) return { label: `step ${f.step}`, obs: f.obs, act, rates, of: key, x: init.compare[key].x, wm: own, hPrev: own.hPrev, zPrev: own.zPrev, aIn: own.aIn, io: f.brain_io };
    return {
      label: `step ${f.step}`, obs: f.obs, act, rates, agent: agentStep(f),
      wm: wm && { h: wm.h, z: wm.z, prior: wm.prior_probs, post: wm.z_probs, e: wm.embed, aIn: wm.a_prev, recon: wm.recon,
                  reward: wm.reward_pred, cont: wm.cont, value: wm.value, kl: wm.surprise },
      hPrev: wm?.h_prev, zPrev: wm?.z_prev, aIn: wm?.a_prev, io: f.brain_io,
    };
  }
  const d = f.dream;
  if (!d) return { waiting: true };
  return {
    label: `imagined step +${d.step}/${d.of} (from step ${d.originStep})`, obs: d.obs, act: d.action, rates: d.rates,
    wm: { h: d.h, z: d.z, prior: d.prior, recon: d.obs, aIn: d.action, reward: d.reward, cont: d.cont, value: d.value },
    hPrev: d.h_prev, zPrev: d.z_prev, aIn: d.action, io: d.io,
  };
}

// Q-learning · DQN: 그 모델의 이번 스텝 (sim/agents.js). act = 게임에 들어간 행동 (키보드로 조종 중이면 사람의 것)
//   구조를 막 바꿔 (멈춘 채일 수도) 이 프레임을 그 모델이 하지 않았으면, 같은 관측에서 고를 행동을 여기서 계산해 보여 준다
let agentMemo = null;
function agentStep(f) {
  const key = ql ? "ql" : dqn ? "dqn" : null, A = key && init.agents?.[key];
  if (!A) return null;
  if (agentMemo?.f !== f || agentMemo.key !== key) {
    const a = f.agent?.key === key ? f.agent : A.choose(f.obs, 0);
    agentMemo = { f, key, a: { ...a, act: f.mode === "human" ? f.action : a.action } };
  }
  return agentMemo.a;
}

// ---------- 그리기 ----------
let lastDetail = 0, detailDirty = true;
function render() {
  if (!init) return;
  const s = source();
  if (!s || s.waiting) {
    setHTML($("wml-head"), head("Waiting for the first imagined rollout…", ""));
    setHTML($("brl-head"), head("Waiting for the first imagined rollout…", ""));
    return;
  }
  if (flowView()) {   // 흐름 그림 (지금은 모든 구조). 그림의 부분을 눌렀을 때만 상세 칸(계산 화면)이 그림 오른쪽에 뜬다 (onQFocus)
    updateQFlow(s.obs, wf ? s : s.agent);
    if (!qfOpen || (dqn && !(ql ? QL_KEYS : DQN_KEYS).includes(wmSel))) return;
    const now = performance.now();
    if (detailDirty || now - lastDetail > 95) {
      detailDirty = false;
      lastDetail = now;
      if (qfPanel === "br") renderSteps("br", brSel, symbolic(dv3 ? dv3Layer(s) : brainLayer(s)));
      else {
        renderRewardInset();   // Reward head 창 단추를 숨김
        renderSteps("wm", wmSel, symbolic(wmLayer(s)));
      }
    }
    return;
  }
  // 상세 칸(계산 그림)은 초당 10번까지만 다시 그린다. 칸·단계·모드를 바꾸면 바로 그린다
  const now = performance.now();
  if (detailDirty || now - lastDetail > 95) {
    detailDirty = false;
    lastDetail = now;
    renderWMDetail(s);
    renderBrainDetail(s);
  }
}

const head = (t, sub) => `<div class="xd-head"><span class="xd-title">${mathHTML(t)}</span><span class="muted">${mathHTML(sub)}</span></div>`;

// 상세 화면 안에서 캔버스에 쓸 수 있는 높이: 상세 칸 높이 − (제목·감각 막대·안내·설명 높이)
// 그림을 이 높이에 맞춰 그려서 스크롤 없이 한 화면에 들어가게 한다.
function rawRoom(detailId, ids) {
  let used = 0;
  for (const id of ids) { const e = $(id); if (e && !e.hidden) used += e.offsetHeight; }
  return $(detailId).clientHeight - used - 24;   // 24 = 구역 사이 여백(margin)과 여유
}
const room = (detailId, ids) => Math.max(30, rawRoom(detailId, ids));

// 칸이 낮으면(작은 화면) 그림이 들어갈 자리 need가 생길 때까지 단계적으로 줄인다:
// 1단계 보조 설명(xd-note) 숨김, 2단계 글자 크기 축소·감각 범례 숨김·DN 표 3줄
function tighten(detailId, ids, need) {
  const d = $(detailId);
  let lv = 0;
  d.dataset.tight = "0";
  while (lv < 3 && rawRoom(detailId, ids) < need) d.dataset.tight = String(++lv);
}

// 게임 칸: 게임 화면 크기를 칸에 남은 높이에 맞춘다 (Events 목록은 남는 자리만 쓴다)
function fitGame() {
  const p = document.querySelector(".explorer > .panel.game"), g = $("game");
  if (!p || !g || flowView()) return;   // 흐름 그림 구조: 게임 화면의 위치 · 크기는 qflow.js layoutLinks가 흐름 그림에 맞춘다
  if (matchMedia("(max-width: 1100px)").matches) { g.style.width = ""; return; }
  const cs = getComputedStyle(p);
  let used = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  for (const c of p.children) {
    if (c === g || c.id === "events") continue;
    const m = getComputedStyle(c);
    if (m.display === "none") continue;
    used += c.offsetHeight + parseFloat(m.marginTop) + parseFloat(m.marginBottom);
  }
  const wMax = p.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  g.style.width = `${Math.floor(Math.max(160, Math.min(wMax, p.clientHeight - used - 44)))}px`;
}

// ---------- 계산 화면: 층을 누르면 단계별로 "W · x + b = y → 활성화" ----------
// 표기는 RSSM 논문을 따른다: o_t 관측, a_t 행동, h_t 결정적 상태, z_t 확률적 상태(사후), ẑ_t 사전,
// e_t 인코더 출력, ô_t 복원 관측, r̂_t 보상. 뇌: ρ 발화율, v 막전위, I 감각 입력.
const stepSel = { qobs: 0, qdisc: 0, qtab: 0, enc: 0, gru: 0, zprior: 0, zpost: 0, dec: 0, rew: 0, ret: 0, con: 0, sens: 0, mid: 0, dn: 0, crit: 0, pi: 0, qenc: 0, qhead: 0, act: 0 };
const V = (v, label, kind = "signed", space = null, extra = {}) => ({ t: "vec", v, label, kind, space, ...extra });
const M = (m, label, rowSpace = "j", colSpace = "i", extra = {}) => ({ t: "mat", m, label, rowSpace, colSpace, ...extra });
const G16 = (v, label, kind = "unit", space = "g") => ({ t: "grid", v, label, kind, space });
const op = (s) => ({ t: "op", s });
const fn = (s) => ({ t: "fn", s });
const num = (text, label) => ({ t: "num", text, label });
const add = (a, b) => Float32Array.from(a, (v, i) => v + b[i]);
// 관측 36칸의 구간 이름 (계산 그림에서 첫 관측 벡터 왼쪽에 붙임)
const OBS_SEGS = [
  { from: 0, to: 0, label: "food odor L", c: PAL.food }, { from: 1, to: 1, label: "food odor R", c: PAL.food },
  { from: 2, to: 2, label: "CO₂ L", c: PAL.co2 }, { from: 3, to: 3, label: "CO₂ R", c: PAL.co2 },
  { from: 4, to: 19, label: "left eye ×16", c: PAL.pred }, { from: 20, to: 35, label: "right eye ×16", c: PAL.pred },
];
// 관측 36칸 그리기: 냄새 4칸을 크게, 먹이 / CO₂ / 왼눈 / 오른눈 사이를 띄움 (같은 화면의 관측 벡터 모두에 줘서 줄을 맞춤)
const OBS_CELLS = { big: [0, 1, 2, 3], gapsBefore: [2, 4, 20] };
const OBS_NAME = (i) => (i < 2 ? `food odor ${i ? "right" : "left"}` : i < 4 ? `CO₂ ${i === 3 ? "right" : "left"}` : i < 20 ? `left eye cell ${i - 3}` : `right eye cell ${i - 19}`);
const OBS = { names: OBS_NAME, cells: OBS_CELLS }, OBS_L = { ...OBS, segs: OBS_SEGS };   // 관측 벡터 옵션. OBS_L은 구간 이름도 붙임
const ACT_NAME = (i) => ["forward", "turn (− left, + right)", "jump"][i];   // 값의 뜻: actions.js
const ZNAME = (i) => `group ${Math.floor(i / 16) + 1}, class ${(i % 16) + 1}`;

// 한 층의 Linear: W · x + b = y (→ LN, SiLU → x')
function linearItems(st, W, inItem, bLab, yLab, outLab) {
  return [M(st.W, W), op("·"), inItem, op("+"), V(st.b.data, bLab, "signed", "j"), op("="),
    V(st.pre, outLab && !yLab ? outLab : yLab, "signed", "j"), ...(outLab && yLab ? [fn("LN, SiLU"), V(st.post, outLab, "signed", "j")] : [])];
}

// ---------- without h_t: 계산 화면도 h_t 없이 (구조만) ----------
// 학습한 모델(data/noh_weights)이 있으면 쓰지 않는다 (2026-12-30부터, without z와 같음). 파일이 없을 때만 이것:
// h_t 없는 모델은 학습하지 않았으므로 가중치 · 편향 · 출력은 값 없는 칸(blank)으로, 지금 실제로 있는 입력
// (z_{t−1}, a_{t−1}, e_t, z_t)만 값으로 보여 준다. 식 · 단계 · 행렬 크기는 h_t 없는 구조를 따른다:
//   사전 p(ẑ_t | z_{t−1}, a_{t−1}), 사후 q(z_t | z_{t−1}, a_{t−1}, e_t), 머리들은 z_t만 입력 (256)
const blankCache = new Map();
const nanArr = (n) => { if (!blankCache.has(n)) blankCache.set(n, new Float32Array(n).fill(NaN)); return blankCache.get(n); };
const BV = (n, label, kind = "signed", extra = {}) => ({ ...V(nanArr(n), label, kind, "j", extra), blank: true });
const BM = (rows, cols, label) => ({ ...M({ rows, cols, data: nanArr(rows * cols) }, label), blank: true });
const BG = (label) => ({ ...G16(nanArr(256), label), blank: true });
const cat = (...a) => { const o = new Float32Array(a.reduce((n, v) => n + v.length, 0)); let k = 0; for (const v of a) { o.set(v, k); k += v.length; } return o; };
const SILU = "\\mathrm{SiLU}\\big(\\mathrm{LN}";
function wmLayerNoH(s) {
  const w = s.wm, x = init.explain, z = w.z, zp = s.zPrev || nanArr(256), ap = s.aIn || nanArr(3);
  const sub = `${s.label} · structure only (no model without h<sub>t</sub>)`;
  const za = cat(zp, ap), zaName = (i) => (i < 256 ? `z_{t−1} ${ZNAME(i)}` : `a_{t−1} ${ACT_NAME(i - 256)}`);
  if (wmSel === "zprior") return { title: "Prior p(ẑ_t | z_{t-1}, a_{t-1})", sub, steps: [
    { chip: "Prior 1", tex: `y^{p}=W^{p}_{1}\\,[z_{t-1};\\,a_{t-1}]+b^{p}_{1},\\qquad x^{p}=${SILU}(y^{p})\\big)`,
      items: [BM(256, 259, "W^p_1"), op("·"), V(za, "[z_{t-1}; a_{t-1}]", "signed", "i", { names: zaName }), op("+"), BV(256, "b^p_1"), op("="),
        BV(256, "y^p"), fn("LN, SiLU"), BV(256, "x^p")] },
    { chip: "Prior 2", tex: "p(\\hat z_t\\mid z_{t-1},a_{t-1})=\\mathrm{softmax}_{16}\\big(W^{p}_{2}\\,x^{p}+b^{p}_{2}\\big)",
      items: [BM(256, 256, "W^p_2"), op("·"), BV(256, "x^p"), fn("+ b^p_2, softmax"), BG("p(ẑ_t | z_{t-1}, a_{t-1})")] },
  ] };
  if (wmSel === "zpost") {
    const e = w.e || x.encoder(s.obs)[2].pre, zae = cat(zp, ap, e);
    const name = (i) => (i < 259 ? zaName(i) : `e_t #${i - 258}`);
    return { title: "Posterior q(z_t | z_{t-1}, a_{t-1}, e_t)", sub, steps: [
      { chip: "Posterior 1", tex: `y^{q}=W^{q}_{1}\\,[z_{t-1};\\,a_{t-1};\\,e_t]+b^{q}_{1},\\qquad x^{q}=${SILU}(y^{q})\\big)`,
        items: [BM(256, 515, "W^q_1"), op("·"), V(zae, "[z_{t-1}; a_{t-1}; e_t]", "signed", "i", { names: name }), op("+"), BV(256, "b^q_1"), op("="),
          BV(256, "y^q"), fn("LN, SiLU"), BV(256, "x^q")] },
      { chip: "Posterior 2", tex: "q(z_t\\mid z_{t-1},a_{t-1},e_t)=\\mathrm{softmax}_{16}\\big(W^{q}_{2}\\,x^{q}+b^{q}_{2}\\big),\\quad z_t\\sim q",
        items: [BM(256, 256, "W^q_2"), op("·"), BV(256, "x^q"), fn("+ b^q_2, softmax"), BG("q(z_t | z_{t-1}, a_{t-1}, e_t)"), fn("sample"), BG("z_t")] },
    ] };
  }
  // 머리: 입력은 z_t (256)뿐
  return headsBlank(sub, V(z, "z_t", "signed", "i", { names: ZNAME }), "z_t");
}
// 구조만 보여 주는 머리(Reward · Value · Decoder): 입력 벡터 하나(256, without h는 z_t · without z는 h_t)만 값으로, 나머지는 빈 칸
function headsBlank(sub, inItem, inTex) {
  const hid = (m, k) => `y^{${m}}_{${k}}=W^{${m}}_{${k}}\\,${k === 1 ? inTex : `x^{${m}}_{1}`}+b^{${m}}_{${k}},\\qquad x^{${m}}_{${k}}=${SILU}(y^{${m}}_{${k}})\\big)`;
  const hidden = (m, chip) => [
    { chip: `${chip} 1`, tex: hid(m, 1), items: [BM(256, 256, `W^${m}_1`), op("·"), { ...inItem }, op("+"), BV(256, `b^${m}_1`), op("="), BV(256, `y^${m}_1`), fn("LN, SiLU"), BV(256, `x^${m}_1`)] },
    { chip: `${chip} 2`, tex: hid(m, 2), items: [BM(256, 256, `W^${m}_2`), op("·"), BV(256, `x^${m}_1`), op("+"), BV(256, `b^${m}_2`), op("="), BV(256, `y^${m}_2`), fn("LN, SiLU"), BV(256, `x^${m}_2`)] },
  ];
  if (wmSel === "rew" || wmSel === "ret") {
    const [m, title, chip, out] = wmSel === "rew" ? ["r", "Reward head", "Reward", "r̂"] : ["v", "Value head", "Value", "v̂"];
    return { title, sub, steps: [...hidden(m, chip),
      { chip: `${chip} 3`, tex: `\\hat ${m}_t=\\mathrm{symexp}\\Big(\\sum_{k=1}^{255}\\mathrm{softmax}(\\ell^{${m}})_k\\,\\beta_k\\Big),\\quad \\ell^{${m}}=W^{${m}}_{3}\\,x^{${m}}_{2}+b^{${m}}_{3}`,
        items: [BM(255, 256, `W^${m}_3`), op("·"), BV(256, `x^${m}_2`), fn(`+ b^${m}_3, softmax`), BV(255, `softmax(ℓ^${m})`, "unit"),
          fn("symexp(Σ_k · β_k)"), num("–", `${out}_t`)] },
    ] };
  }
  return { title: "Decoder", sub, steps: [...hidden("d", "Decoder"),
    { chip: "Decoder 3", tex: "\\hat o_t=\\mathrm{clip}_{[0,1]}\\big(W^{d}_{3}\\,x^{d}_{2}+b^{d}_{3}\\big)",
      items: [BM(36, 256, "W^d_3"), op("·"), BV(256, "x^d_2"), op("+"), BV(36, "b^d_3"), op("="), BV(36, "ô_t", "obs", OBS_L)] },
  ] };
}

// ---------- without z_t: 계산 화면도 z_t 없이 (구조만) ----------
// 학습한 모델(data/noz_weights)이 있으면 쓰지 않는다 (2026-12-30부터): wmLayer가 그 모델의 값으로 fly-worldmodel과 같은 화면을 그림. 파일이 없을 때만 이것
// z_t가 없으면 관측이 들어갈 곳이 h_t뿐이라 GRU 입력이 [e_t; a_{t−1}] (256 + 3)이 되고, 머리들은 h_t (256)만 받는다.
// 지금 실제로 있는 입력(e_t, a_{t−1}, 머리의 h_t)만 값으로 보여 주고, 가중치 · 출력과 이 모델의 h_{t−1} · g_t · 게이트는 빈 칸
function wmLayerNoZ(s) {
  const w = s.wm, x = init.explain, ap = s.aIn || nanArr(3);
  const sub = `${s.label} · structure only (no model without z<sub>t</sub>)`;
  if (wmSel !== "gru") return headsBlank(sub, V(w.h, "h_t", "signed", "i", { names: (i) => `h_t #${i + 1}` }), "h_t");
  const e = w.e || x.encoder(s.obs)[2].pre, ea = cat(e, ap);
  const name = (i) => (i < 256 ? `e_t #${i + 1}` : `a_{t−1} ${ACT_NAME(i - 256)}`);
  const gate = (g, chip, tex) => ({ chip, tex, items: [BM(256, 256, `W_{g${g}}`), op("·"), BV(256, "g_t"), op("+"),
    BM(256, 256, `W_{h${g}}`), op("·"), BV(256, "h_{t-1}"), op("+"), BV(256, `b_${g}`), fn("σ"), BV(256, `Γ_${g}`)] });
  return { title: "Deterministic state h_t (GRU)", sub, steps: [
    { chip: "Input g_t", tex: "y^{g}=W_{g}\\,[e_t;\\,a_{t-1}]+b_{g},\\qquad g_t=\\mathrm{SiLU}\\big(\\mathrm{LN}(y^{g})\\big)",
      items: [BM(256, 259, "W_g"), op("·"), V(ea, "[e_t; a_{t-1}]", "signed", "i", { names: name }), op("+"), BV(256, "b_g"), op("="),
        BV(256, "y^g"), fn("LN, SiLU"), BV(256, "g_t")] },
    gate("u", "Update Γ_u", "\\Gamma_u=\\sigma\\big(W_{gu}\\,g_t+W_{hu}\\,h_{t-1}+b_u\\big)"),
    gate("r", "Reset Γ_r", "\\Gamma_r=\\sigma\\big(W_{gr}\\,g_t+W_{hr}\\,h_{t-1}+b_r\\big)"),
    { chip: "Candidate h̃_t", tex: "\\tilde h_t=\\tanh\\big(W_{gc}\\,g_t+b_{gc}+\\Gamma_r\\odot(W_{hc}\\,h_{t-1}+b_{hc})\\big)",
      items: [BM(256, 256, "W_{gc}"), op("·"), BV(256, "g_t"), op("+"), BV(256, "b_{gc}"), op("+"),
        BV(256, "Γ_r"), op("⊙"), BV(256, "W_{hc}h_{t-1}+b_{hc}"), fn("tanh"), BV(256, "h̃_t")] },
    { chip: "h_t", tex: "h_t=(1-\\Gamma_u)\\odot\\tilde h_t+\\Gamma_u\\odot h_{t-1}",
      items: [BV(256, "1−Γ_u"), op("⊙"), BV(256, "h̃_t"), op("+"), BV(256, "Γ_u"), op("⊙"), BV(256, "h_{t-1}"), op("="), BV(256, "h_t")] },
  ] };
}

// ---------- DreamerV3 계산 화면 (구조만, 공식 코드 danijar/dreamerv3 기준) ----------
// 학습한 DreamerV3가 없으므로 모든 칸이 값 없는 구조 화면이다 (a_{t−1}처럼 지금 실제로 있는 값만 숫자로).
// 크기는 공식 설정의 작은 모델 size12m: h_t 2048, 은닉 256, z_t = 32묶음 × 16범주 (512), CNN depth 16.
// 공식 코드와 같게: 정규화는 RMSNorm, 활성화는 SiLU, 화면 입력 x_t (64×64×3)는 CNN으로,
//   시퀀스 모델은 h_{t−1} · z_{t−1} · a_{t−1}을 각각 임베딩한 뒤 8블록 block GRU,
//   층 수는 Prior 2 · Posterior 1 · Reward 1 · Continue 1 · Critic 3 · Actor 3 (은닉층), Decoder는 화면을 다시 그리는 CNN.
const DV = { deter: 2048, hidden: 256, groups: 32, classes: 16, chans: [32, 48, 64, 64] };
DV.stoch = DV.groups * DV.classes;               // 512
DV.emb = 4 * 4 * DV.chans[3];                    // 64 → 32 → 16 → 8 → 4: 4×4×64 = 1024
const NAN1 = new Float32Array(1).fill(NaN);
// 큰 빈 행렬: 칸 상자(sym)로만 그리므로 값 배열을 만들지 않는다
const BMs = (rows, cols, label) => ({ ...M({ rows, cols, data: NAN1 }, label), blank: true, sym: true });
const RMS_SILU = "\\mathrm{SiLU}\\big(\\mathrm{RMS}";
// 은닉층 n개: y^m_k = W^m_k · (입력) + b^m_k,  x^m_k = SiLU(RMS(y^m_k))
function dvHidden(m, mTex, chip, inTex, inLabel, inDim, n) {
  const steps = [];
  for (let k = 1; k <= n; k++) {
    const src = k === 1 ? inTex : `x^{${mTex}}_{${k - 1}}`;
    steps.push({ chip: `${chip} ${k}`,
      tex: `y^{${mTex}}_{${k}}=W^{${mTex}}_{${k}}\\,${src}+b^{${mTex}}_{${k}},\\qquad x^{${mTex}}_{${k}}=${RMS_SILU}(y^{${mTex}}_{${k}})\\big)`,
      items: [BMs(DV.hidden, k === 1 ? inDim : DV.hidden, `W^${m}_${k}`), op("·"), BV(k === 1 ? inDim : DV.hidden, k === 1 ? inLabel : `x^${m}_${k - 1}`), op("+"),
        BV(DV.hidden, `b^${m}_${k}`), op("="), BV(DV.hidden, `y^${m}_${k}`), fn("RMS, SiLU"), BV(DV.hidden, `x^${m}_${k}`)] });
  }
  return steps;
}
const HZ_TEX = "[h_t;\\,z_t]", HZ_DIM = DV.deter + DV.stoch;
// 255구간 twohot 출력 (보상 · 가치): 구간 점수 → softmax → symexp(Σ 확률 · β_k)
const twohotOut = (m, chip, k, out) => ({ chip: `${chip} ${k}`,
  tex: `\\hat ${out}_t=\\mathrm{symexp}\\Big(\\sum_{k=1}^{255}\\mathrm{softmax}(\\ell^{${m}})_k\\,\\beta_k\\Big),\\quad \\ell^{${m}}=W^{${m}}_{${k}}\\,x^{${m}}_{${k - 1}}+b^{${m}}_{${k}}`,
  items: [BMs(255, DV.hidden, `W^${m}_${k}`), op("·"), BV(DV.hidden, `x^${m}_${k - 1}`), fn(`+ b^${m}_${k}, softmax`), BV(255, `softmax(ℓ^${m})`, "unit"),
    fn("symexp(Σ_k · β_k)"), num("–", `${out === "r" ? "r̂" : "v̂"}_t`)] });
function dv3WMLayer(s) {
  const ap = s.aIn || nanArr(3);
  if (wmSel === "enc") {
    const shape = (side, c) => `${side}×${side}×${c}`;
    const steps = DV.chans.map((c, i) => {
      const k = i + 1, inSide = 64 >> i, outSide = 64 >> k, inC = i === 0 ? 3 : DV.chans[i - 1];
      const last = k === DV.chans.length;
      return { chip: `Conv ${k}`,
        tex: `x^{e}_{${k}}=${RMS_SILU}\\big(\\mathrm{maxpool}_{2\\times2}(\\mathrm{conv}_{5\\times5}(${i === 0 ? "x_t" : `x^{e}_{${i}}`}))\\big)\\big)` + (last ? ",\\quad e_t=\\mathrm{flatten}(x^{e}_{4})" : ""),
        items: [num(shape(inSide, inC), i === 0 ? "x_t" : `x^e_${i}`), fn(`conv 5×5 → ${c} ch`), fn("max-pool 2×2, RMS, SiLU"), num(shape(outSide, c), `x^e_${k}`),
          ...(last ? [fn("flatten"), BV(DV.emb, "e_t")] : [])] };
    });
    return { title: "Encoder (CNN)", steps };
  }
  if (wmSel === "gru") {
    const G = DV.deter;
    return { title: "Sequence model h_t (block GRU)", steps: [
      { chip: "Inputs", tex: `x^{h}=${RMS_SILU}(W^{h}h_{t-1})\\big),\\quad x^{z}=${RMS_SILU}(W^{z}z_{t-1})\\big),\\quad x^{a}=${RMS_SILU}(W^{a}a_{t-1})\\big)`,
        items: [BMs(DV.hidden, DV.stoch, "W^z"), op("·"), BV(DV.stoch, "z_{t-1}"), fn("RMS, SiLU"), BV(DV.hidden, "x^z"), op(";"),
          BMs(DV.hidden, 3, "W^a"), op("·"), V(ap, "a_{t-1}", "act", "i", { names: ACT_NAME }), fn("RMS, SiLU"), BV(DV.hidden, "x^a")] },
      { chip: "Block hidden", tex: `y=${RMS_SILU}\\big(\\mathrm{BlockLinear}_{8}([x^{h};\\,x^{z};\\,x^{a}],\\,h_{t-1})\\big)\\big)`,
        items: [BV(3 * DV.hidden, "[x^h; x^z; x^a]"), op("+"), BV(G, "h_{t-1}"), fn("block-linear ×8, RMS, SiLU"), BV(G, "y")] },
      { chip: "Gates", tex: "[\\,\\Gamma_r;\\ \\tilde h;\\ \\Gamma_u\\,]=\\mathrm{BlockLinear}_{8}(y)",
        items: [BMs(3 * G, G, "W_blk (8 blocks)"), op("·"), BV(G, "y"), op("="), BV(G, "Γ_r (pre)"), BV(G, "h̃ (pre)"), BV(G, "Γ_u (pre)")] },
      { chip: "h_t", tex: "\\Gamma_r=\\sigma(\\cdot),\\quad \\tilde h_t=\\tanh(\\Gamma_r\\odot\\tilde h),\\quad \\Gamma_u=\\sigma(\\cdot-1),\\quad h_t=\\Gamma_u\\odot\\tilde h_t+(1-\\Gamma_u)\\odot h_{t-1}",
        items: [BV(G, "Γ_u"), op("⊙"), BV(G, "h̃_t"), op("+"), BV(G, "1−Γ_u"), op("⊙"), BV(G, "h_{t-1}"), op("="), BV(G, "h_t")] },
    ] };
  }
  // 32묶음 각각 16범주 softmax, 균등분포 1%를 섞음 (unimix)
  if (wmSel === "zprior") return { title: "Prior p(ẑ_t | h_t)", steps: [...dvHidden("p", "p", "Prior", "h_t", "h_t", DV.deter, 2),
    { chip: "Prior 3", tex: `p(\\hat z_t\\mid h_t)=\\mathrm{softmax}_{${DV.classes}}\\big(W^{p}_{3}\\,x^{p}_{2}+b^{p}_{3}\\big)\\ \\text{per group, 1\\% uniform mix}`,
      items: [BMs(DV.stoch, DV.hidden, "W^p_3"), op("·"), BV(DV.hidden, "x^p_2"), fn("+ b^p_3, softmax per group"), BV(DV.stoch, "p(ẑ_t | h_t)", "unit")] }] };
  if (wmSel === "zpost") return { title: "Posterior q(z_t | h_t, e_t)", steps: [...dvHidden("q", "q", "Posterior", "[h_t;\\,e_t]", "[h_t; e_t]", DV.deter + DV.emb, 1),
    { chip: "Posterior 2", tex: `q(z_t\\mid h_t,e_t)=\\mathrm{softmax}_{${DV.classes}}\\big(W^{q}_{2}\\,x^{q}_{1}+b^{q}_{2}\\big)\\ \\text{per group},\\quad z_t\\sim q`,
      items: [BMs(DV.stoch, DV.hidden, "W^q_2"), op("·"), BV(DV.hidden, "x^q_1"), fn("+ b^q_2, softmax per group"), BV(DV.stoch, "q(z_t | h_t, e_t)", "unit"), fn("sample"), BV(DV.stoch, "z_t")] }] };
  if (wmSel === "rew") return { title: "Reward head", steps: [...dvHidden("r", "r", "Reward", HZ_TEX, "[h_t; z_t]", HZ_DIM, 1), twohotOut("r", "Reward", 2, "r")] };
  if (wmSel === "con") return { title: "Continue head", steps: [...dvHidden("c", "c", "Continue", HZ_TEX, "[h_t; z_t]", HZ_DIM, 1),
    { chip: "Continue 2", tex: "\\hat c_t=\\sigma\\big(W^{c}_{2}\\,x^{c}_{1}+b^{c}_{2}\\big)\\quad(\\text{probability that the episode goes on})",
      items: [BMs(1, DV.hidden, "W^c_2"), op("·"), BV(DV.hidden, "x^c_1"), fn("+ b^c_2, σ"), num("–", "ĉ_t")] }] };
  // Decoder: 화면을 다시 그린다. h_t(블록 선형) + z_t(MLP)를 더해 4×4×64 지도 → ×2 키우기 + conv 5×5를 거듭해 64×64×3 → sigmoid
  return { title: "Decoder (CNN)", steps: [
    { chip: "Decoder 1", tex: "x^{d}_{0}=\\mathrm{BlockLinear}_{8}(h_t)+\\mathrm{MLP}(z_t)\\ \\to\\ 4\\times4\\times64",
      items: [BV(DV.deter, "h_t"), fn("block-linear ×8"), op("+"), BV(DV.stoch, "z_t"), fn("Linear, RMS, SiLU, Linear"), op("="), num("4×4×64", "x^d_0")] },
    { chip: "Decoder 2", tex: `x^{d}_{k}=${RMS_SILU}\\big(\\mathrm{conv}_{5\\times5}(\\mathrm{upsample}_{\\times2}(x^{d}_{k-1}))\\big)\\big),\\quad k=1,2,3`,
      items: [num("4×4×64", "x^d_0"), fn("×2, conv 5×5, RMS, SiLU"), num("8×8×64", "x^d_1"), fn("×2, conv"), num("16×16×48", "x^d_2"), fn("×2, conv"), num("32×32×32", "x^d_3")] },
    { chip: "Decoder 3", tex: "\\hat x_t=\\mathrm{sigmoid}\\big(\\mathrm{conv}_{5\\times5}(\\mathrm{upsample}_{\\times2}(x^{d}_{3}))\\big)\\quad(64\\times64\\times3)",
      items: [num("32×32×32", "x^d_3"), fn("×2, conv 5×5 → 3 ch, sigmoid"), num("64×64×3", "x̂_t")] },
  ] };
}
// 아래 칸 (Critic · Actor): 은닉층 3개 + 출력. Critic은 255구간 twohot, Actor는 연속 행동 3개의 bounded normal (σ는 0.1 ~ 1)
function dv3Layer(s) {
  if (brSel === "crit") return { title: "Critic v(h_t, z_t)", steps: [...dvHidden("v", "v", "Critic", HZ_TEX, "[h_t; z_t]", HZ_DIM, 3), twohotOut("v", "Critic", 4, "v")] };
  return { title: "Actor π(a_t | h_t, z_t)", steps: [...dvHidden("π", "\\pi", "Actor", HZ_TEX, "[h_t; z_t]", HZ_DIM, 3),
    { chip: "Actor 4", tex: "\\mu_t,\\ \\sigma_t=W^{\\pi}_{4}\\,x^{\\pi}_{3}+b^{\\pi}_{4}\\ \\ (\\sigma_t\\in[0.1,\\,1]),\\qquad a_t\\sim\\mathcal{N}(\\mu_t,\\sigma_t^2)\\ \\text{bounded to }[-1,1]",
      items: [BMs(6, DV.hidden, "W^π_4"), op("·"), BV(DV.hidden, "x^π_3"), fn("+ b^π_4 → μ, σ"), BV(3, "μ_t", "act", { names: ACT_NAME }),
        BV(3, "σ_t", "unit", { names: ACT_NAME }), fn("sample"), BV(3, "a_t", "act", { names: ACT_NAME })] }] };
}
// DreamerV3 단계 구조도 (위 계산 화면과 단계 수가 같다)
const GRAPHS_DV3 = {
  enc: () => ({ nodes: [{ col: 1 }, { col: 2 }, { col: 3 }, { col: 4 }], srcs: [{ label: "x_t", row: 0, to: [0] }],
    edges: [{ from: 0, to: 1, label: "x^e_1" }, { from: 1, to: 2, label: "x^e_2" }, { from: 2, to: 3, label: "x^e_3" }], outs: [{ from: 3, label: "e_t → posterior" }] }),
  gru: () => ({ nodes: [{ col: 1 }, { col: 2 }, { col: 3 }, { col: 4 }], srcs: [{ label: "z_{t-1}, a_{t-1}", row: 0, to: [0] }],
    lanes: [{ side: "top", label: "h_{t-1}", to: [1, 3] }],
    edges: [{ from: 0, to: 1, label: "x^z, x^a" }, { from: 1, to: 2, label: "y" }, { from: 2, to: 3, label: "Γ, h̃" }], outs: [{ from: 3, label: "h_t" }] }),
  zprior: () => ({ nodes: [{ col: 1 }, { col: 2 }, { col: 3 }], srcs: [{ label: "h_t", row: 0, to: [0] }],
    edges: [{ from: 0, to: 1, label: "x^p_1" }, { from: 1, to: 2, label: "x^p_2" }], outs: [{ from: 2, label: "p(ẑ_t | h_t)" }] }),
  zpost: () => ({ nodes: [{ col: 1 }, { col: 2 }], srcs: [{ label: "[h_t; e_t]", row: 0, to: [0] }],
    edges: [{ from: 0, to: 1, label: "x^q_1" }], outs: [{ from: 1, label: "q(z_t | h_t, e_t) → z_t" }] }),
  rew: () => ({ nodes: [{ col: 1 }, { col: 2 }], srcs: [{ label: "[h_t; z_t]", row: 0, to: [0] }],
    edges: [{ from: 0, to: 1, label: "x^r_1" }], outs: [{ from: 1, label: "r̂_t" }] }),
  con: () => ({ nodes: [{ col: 1 }, { col: 2 }], srcs: [{ label: "[h_t; z_t]", row: 0, to: [0] }],
    edges: [{ from: 0, to: 1, label: "x^c_1" }], outs: [{ from: 1, label: "ĉ_t" }] }),
  dec: () => ({ nodes: [{ col: 1 }, { col: 2 }, { col: 3 }], srcs: [{ label: "h_t, z_t", row: 0, to: [0] }],
    edges: [{ from: 0, to: 1, label: "x^d_0" }, { from: 1, to: 2, label: "x^d_3" }], outs: [{ from: 2, label: "x̂_t" }] }),
  crit: () => ({ nodes: [{ col: 1 }, { col: 2 }, { col: 3 }, { col: 4 }], srcs: [{ label: "[h_t; z_t]", row: 0, to: [0] }],
    edges: [{ from: 0, to: 1, label: "x^v_1" }, { from: 1, to: 2, label: "x^v_2" }, { from: 2, to: 3, label: "x^v_3" }], outs: [{ from: 3, label: "v̂_t" }] }),
  pi: () => ({ nodes: [{ col: 1 }, { col: 2 }, { col: 3 }, { col: 4 }], srcs: [{ label: "[h_t; z_t]", row: 0, to: [0] }],
    edges: [{ from: 0, to: 1, label: "x^π_1" }, { from: 1, to: 2, label: "x^π_2" }, { from: 2, to: 3, label: "x^π_3" }], outs: [{ from: 3, label: "a_t → game" }] }),
};
// 칸에 맞는 단계 구조도: DreamerV3면 위 표를, 아니면 GRAPHS를
const graphFor = (key, k = 0) => (dv3 && GRAPHS_DV3[key] ? GRAPHS_DV3 : GRAPHS)[key]?.(mode, k);

// ---------- DQN 계산 화면 ----------
// Q-network = Encoder (o_t (36) → 256 → φ_t (256), ReLU) + Q head (φ_t → Q(o_t, ·) (18)). 행동은 18가지로 나눔:
// 전진 {0, 0.5, 1} × 회전 {−1 왼쪽, 0, +1 오른쪽} × 점프 {−1 안 함, +1 함} (actions.js). 행동 고르기: 확률 1−ε로 Q가 가장 큰 행동, ε로 아무 행동
const DQN_KEYS = ["qobs", "qenc", "qhead", "act"];   // DQN 칸 (wmSel). qobs = Sensory input → o_t (Q-learning과 같음)
const DV3_LOW = ["crit", "pi"];               // DreamerV3 아래 틀 칸 (brSel): Critic · Actor
const QNAME = (k) => actionText(actionOf(k));
// 학습한 모델이 있으면 그 값 (s.agent = 이번 스텝, agentStep), 없으면 빈 칸. Q 18개는 고른 행동 k_t의 칸이 꼭 보이게 (pick, compute_view)
const QV = (a, label) => (a ? V(a.q, label, "signed", "j", { names: QNAME, pick: a.k }) : BV(18, label, "signed", { names: QNAME }));
const qHit = (T) => (i, k) => { const v = T.data[i * T.cols + k]; return { text: `Q[${i}, ${k}] · ${QNAME(k)} · ${Number.isNaN(v) ? "state never visited in training" : `${v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}`}` }; };
const pickItems = (a, label) => [QV(a, label), fn(a?.random ? "random (ε)" : "argmax (ε)"), num(a ? String(a.k) : "–", "k_t"), fn("A[k]"),
  a ? V(a.action, "a_t", "act", null, { names: ACT_NAME }) : BV(3, "a_t", "act", { names: ACT_NAME })];
function dqnLayer(s) {
  if (wmSel === "qobs") return obsLayer(s);
  const a = s.agent, W = a && init.agents.dqn.net.W;
  if (wmSel === "act") return { title: "Action selection (ε-greedy)", steps: [
    { chip: "ε-greedy", tex: "k_t=\\begin{cases}\\arg\\max_k Q(o_t,k) & \\text{prob. }1-\\varepsilon\\\\ \\text{random }k & \\text{prob. }\\varepsilon\\end{cases},\\qquad a_t=A[k_t]",
      items: pickItems(a, "Q(o_t, ·)") },
  ] };
  const vec = (v, n, label, space = "j") => (a ? V(v, label, "signed", space) : BV(n, label));
  const lin = (k, inItem, rows, cols) => [W ? M(W[`W${k}`], `W^Q_${k}`) : BM(rows, cols, `W^Q_${k}`), op("·"), inItem, op("+"), vec(W?.[`b${k}`].data, rows, `b^Q_${k}`), op("=")];
  if (wmSel === "qhead") return { title: "Q head", steps: [
    { chip: "Q head", tex: "Q(o_t,\\cdot)=W^{Q}_{3}\\,\\phi_t+b^{Q}_{3}",
      items: [...lin(3, vec(a?.phi, 256, "φ_t", "i"), 18, 256), QV(a, "Q(o_t, ·)")] },
  ] };
  return { title: "Encoder (DQN)", steps: [
    { chip: "Layer 1", tex: "y^{Q}_{1}=W^{Q}_{1}\\,o_t+b^{Q}_{1},\\qquad x^{Q}_{1}=\\mathrm{ReLU}(y^{Q}_{1})",
      items: [...lin(1, V(s.obs, "o_t", "obs", "i", OBS_L), 256, 36), vec(a?.y1, 256, "y^Q_1"), fn("ReLU"), vec(a?.x1, 256, "x^Q_1")] },
    { chip: "Layer 2", tex: "y^{Q}_{2}=W^{Q}_{2}\\,x^{Q}_{1}+b^{Q}_{2},\\qquad \\phi_t=\\mathrm{ReLU}(y^{Q}_{2})",
      items: [...lin(2, vec(a?.x1, 256, "x^Q_1", "i"), 256, 256), vec(a?.y2, 256, "y^Q_2"), fn("ReLU"), vec(a?.phi, 256, "φ_t")] },
  ] };
}
// ---------- Q-learning 계산 화면 ----------
// Q-table은 이산 상태가 필요해서 관측 o_t (36)를 네 가지 특징으로 나눈다 (baselines/qlearning.py와 같은 규칙 · 같은 문턱값):
//   d_t 먹이 방향 (왼쪽 · 앞 · 오른쪽: 먹이 냄새 좌우 차이가 ±0.02 밖이면 그쪽), l_t 먹이 세기 (냄새 최댓값 > 0.3이면 high),
//   c_t CO₂ (최댓값 < 0.2면 없음, 아니면 센 쪽), p_t 접근 신호 (왼눈 · 오른눈 최댓값 > 0.05: 없음 · 왼쪽 · 오른쪽 · 양쪽)
//   ξ_t = ((2·d_t + l_t)·3 + c_t)·4 + p_t   → 3 × 2 × 3 × 4 = 72개 상태 (Q-table의 행)
// 표는 학습한 Q-table (sim/agents.js). 게임을 하는 동안 더 배우지는 않으므로 Update 단계는 식과 지금 값 Q(ξ_t, k_t)만 보여 준다.
// QL · qlState는 qflow.js에 있다 (화면에는 지금 qflow.js의 흐름 그림이 쓰이고, 아래 칸 · 계산 화면은 숨겨져 있음)
const QL_KEYS = ["qobs", "qdisc", "qtab", "act"];   // Q-learning 칸 (wmSel). Sensory input · Action은 DQN과 같은 키
// Sensory input → o_t (사용자: "sensory input vectorize하는 것도 쪼개서"): 감각 네 묶음을 차례로 이어 붙인 36개 값.
// 흐름 그림의 카드 → 36가닥 → input 칸. 묶음마다 그 감각 색 (compute_view.js vec.off), 값은 지금 게임의 실제 관측
//   묶음 이름은 식과 같은 짧은 이름 (눈 막대가 가늘어서 긴 이름은 옆 이름과 겹침). 자세한 이름은 o_t 왼쪽 구간 이름 · 칸에 마우스
const OBS_PARTS = [["food", 0, 2], ["CO₂", 2, 4], ["eye L", 4, 20], ["eye R", 20, 36]];
function obsLayer(s) {
  const o = s.obs ? Array.from(s.obs) : new Array(36).fill(0);
  const parts = OBS_PARTS.map(([name, a, b]) => V(o.slice(a, b), name, "obs", null, { off: a, names: (i) => OBS_NAME(a + i) }));
  return { title: "Sensory input → o_t", steps: [
    { chip: "Vectorize", tex: "o_t=\\big[\\,\\text{food}_{L},\\ \\text{food}_{R},\\ \\text{CO}_{2,L},\\ \\text{CO}_{2,R},\\ \\text{eye}_{L}\\,(16),\\ \\text{eye}_{R}\\,(16)\\,\\big]",
      // 식의 쉼표처럼 조각 사이에 쉼표를 둔다 (좁은 눈 벡터 두 개의 이름이 붙지 않게)
      items: [...parts.flatMap((p, i) => (i ? [op(","), p] : [p])), fn("concat"), V(o, "o_t", "obs", "i", OBS_L)] },
  ] };
}
function qlLayer(s) {
  if (wmSel === "qobs") return obsLayer(s);
  const st = s.obs ? qlState(Array.from(s.obs)) : null, a = s.agent, T = a && init.agents.ql.net.shown;
  if (wmSel === "act") return { title: "Action selection (ε-greedy)", steps: [
    { chip: "ε-greedy", tex: "k_t=\\begin{cases}\\arg\\max_k Q(\\xi_t,k) & \\text{prob. }1-\\varepsilon\\\\ \\text{random }k & \\text{prob. }\\varepsilon\\end{cases},\\qquad a_t=A[k_t]",
      items: pickItems(a, "Q(ξ_t, ·)") },
  ] };
  if (wmSel === "qtab") return { title: `Q-table (${QL.n} states × 18 actions)`, steps: [
    { chip: "Lookup", tex: "Q(\\xi_t,\\cdot)=Q[\\xi_t,\\,:\\,]",
      items: [T ? { ...M({ ...T, hit: qHit(T) }, "Q", "s", "j"), values: true } : BM(QL.n, 18, "Q"), fn(`row ξ_t${st ? ` = ${st.xi}` : ""}`), QV(a, "Q(ξ_t, ·)")] },
    { chip: "Update", tex: `Q(\\xi_t,k_t)\\leftarrow Q(\\xi_t,k_t)+\\alpha\\big(r_t+\\gamma\\max_{k'}Q(\\xi_{t+1},k')-Q(\\xi_t,k_t)\\big),\\quad \\alpha=${QL.alpha},\\ \\gamma=${QL.gamma}`,
      items: [num(a ? `${a.q[a.k] < 0 ? "−" : ""}${Math.abs(a.q[a.k]).toFixed(2)}` : "–", "Q(ξ_t, k_t)"), op("+"), num(String(QL.alpha), "α"), op("×"), num("–", "r_t + γ max Q(ξ_t+1, ·) − Q(ξ_t, k_t)"), op("="), num("–", "new Q(ξ_t, k_t)")] },
  ] };
  const f = st || { d: 1, l: 0, c: 0, p: 0, xi: 0 }, v = (x) => (st ? x : "–");
  return { title: "State (discretize o_t)", steps: [
    { chip: "Features", tex: "d_t=\\text{food side},\\quad l_t=[\\max(\\text{food})>0.3],\\quad c_t=\\text{CO}_2\\text{ side},\\quad p_t=\\text{looming side}",
      items: [V(s.obs, "o_t", "obs", "i", OBS_L), fn("discretize"), num(v(QL.D[f.d]), "d_t"), num(v(QL.L[f.l]), "l_t"), num(v(QL.C[f.c]), "c_t"), num(v(QL.P[f.p]), "p_t")] },
    { chip: "State index", tex: `\\xi_t=\\big((2d_t+l_t)\\cdot3+c_t\\big)\\cdot4+p_t\\quad(${QL.n}\\text{ states})`,
      items: [num(v(String(f.d)), "d_t"), num(v(String(f.l)), "l_t"), num(v(String(f.c)), "c_t"), num(v(String(f.p)), "p_t"), fn("index"), num(v(String(f.xi)), "ξ_t")] },
  ] };
}

function wmLayer(s) {
  if (wf && wmSel === "qobs") return obsLayer(s);   // fly-worldmodel 흐름 그림의 카드 · input 칸 (Q-learning과 같은 계산)
  if (ql && QL_KEYS.includes(wmSel)) return qlLayer(s);
  if (dqn && DQN_KEYS.includes(wmSel)) return dqnLayer(s);
  if (noH && !s.x && ["zprior", "zpost", "rew", "ret", "dec"].includes(wmSel) && mode === "real") return { ...wmLayerNoH(s), note: "structure only · no model without h" };
  if (noZ && !s.x && ["gru", "rew", "ret", "dec"].includes(wmSel) && mode === "real") return { ...wmLayerNoZ(s), note: "structure only · no model without z" };
  if (dv3) return dv3WMLayer(s);   // DreamerV3: 공식 코드 구조 (CNN, block GRU, RMSNorm …), 구조만
  // nz: 학습한 without z. GRU는 z_{t−1} 대신 e_t를, 머리들은 [h_t; z_t] 대신 h_t만 받고 나머지 계산은 같다
  // nh: 학습한 without h. 사전 · 사후는 h_t 대신 [z_{t−1}; a_{t−1}]를, 머리들은 z_t만 받는다
  const w = s.wm, x = s.x || init.explain, nz = s.of === "noz", nh = s.of === "noh", real = mode === "real", NO = new Float32Array(0), h = nh ? NO : w.h, z = nz ? NO : w.z;
  // 사전 · 사후의 조건: h_t (fly-worldmodel) 또는 [z_{t−1}; a_{t−1}] (without h). cond* = 값 · 식 · 이름 · 조건부 기호 속 글자
  const zaName = (i) => (i < 256 ? `z_{t−1} ${ZNAME(i)}` : `a_{t−1} ${ACT_NAME(i - 256)}`);
  const cond = nh ? cat(s.zPrev, s.aIn) : h, condTex = nh ? "z_{t-1};\\,a_{t-1}" : "h_t", condName = nh ? "z_{t-1}; a_{t-1}" : "h_t";
  const given = nh ? "z_{t-1},a_{t-1}" : "h_t", givenName = nh ? "z_{t-1}, a_{t-1}" : "h_t";
  // 표기 규칙 (legend.js의 Symbols 표와 같음): 층 k의 가중치 · 편향 W^m_k, b^m_k, 활성화 전 y^m_k, 후 x^m_k.
  // 모듈 m: e 인코더, d 디코더, p 사전, q 사후, r 보상, R 리턴(가치), g GRU 입력. GRU 게이트는 Γ_u, Γ_r, 후보 h̃_t
  if (wmSel === "enc") {
    if (!real) return { title: "Encoder", sub: `${s.label} · not used`, steps: [{ chip: "off", tex: "e_t=\\mathrm{enc}(o_t)" }] };
    const L = x.encoder(s.obs);
    return { title: "Encoder", sub: `${s.label} · 142,080 parameters`, steps: [
      { chip: "Linear 1", tex: "y^{e}_{1}=W^{e}_{1}\\,o_t+b^{e}_{1},\\qquad x^{e}_{1}=\\mathrm{SiLU}\\big(\\mathrm{LN}(y^{e}_{1})\\big)",
        items: linearItems(L[0], "W^e_1", V(s.obs, "o_t", "obs", "i", OBS_L), "b^e_1", "y^e_1", "x^e_1") },
      { chip: "Linear 2", tex: "y^{e}_{2}=W^{e}_{2}\\,x^{e}_{1}+b^{e}_{2},\\qquad x^{e}_{2}=\\mathrm{SiLU}\\big(\\mathrm{LN}(y^{e}_{2})\\big)",
        items: linearItems(L[1], "W^e_2", V(L[1].input, "x^e_1", "signed", "i"), "b^e_2", "y^e_2", "x^e_2") },
      { chip: "Linear 3", tex: "e_t=W^{e}_{3}\\,x^{e}_{2}+b^{e}_{3}",
        items: linearItems(L[2], "W^e_3", V(L[2].input, "x^e_2", "signed", "i"), "b^e_3", null, "e_t") },
    ] };
  }
  if (wmSel === "gru") {
    const q = x.sequence(s.hPrev, nz ? w.e : s.zPrev, s.aIn), W = x.W;
    const inTex = nz ? "e_t" : "z_{t-1}", inName = nz ? (i) => `e_t #${i + 1}` : (i) => `z_{t−1} ${ZNAME(i)}`;
    const gt = () => V(q.x, "g_t", "signed", "i"), hp = () => V(q.hPrev, "h_{t-1}", "signed", "k");
    // PyTorch 게이트 이름(u, r) → 화면 이름 Γ_u, Γ_r.
    // 게이트(0~1)도 다른 값과 같은 회색 눈금(−4 ~ 4)으로 칠한다: GRU 단계마다 눈금이 하나뿐이라 구석 막대 하나로 읽힌다
    // (0~1 눈금은 z 확률 · 보상 구간 확률처럼 확률 분포에만 쓴다)
    const gate = (g, chip, tex) => ({ chip, tex, items: [M(W[`gru.${g}_ih`], `W_{g${g}}`, "j", "i"), op("·"), gt(), op("+"),
      M(W[`gru.${g}_hh`], `W_{h${g}}`, "j", "k"), op("·"), hp(), op("+"), V(add(W[`gru.b${g}_ih`].data, W[`gru.b${g}_hh`].data), `b_${g}`, "signed", "j"),
      fn("σ"), V(q[g], `Γ_${g}`, "signed", "j")] });
    return { title: "Deterministic state h_t (GRU)", sub: `${s.label} · 461,824 parameters`, steps: [
      { chip: "Input g_t", tex: `y^{g}=W_{g}\\,[${inTex};\\,a_{t-1}]+b_{g},\\qquad g_t=\\mathrm{SiLU}\\big(\\mathrm{LN}(y^{g})\\big)`,
        items: [M(W["img_in.0.weight"], "W_g"), op("·"), V(q.inp, `[${inTex}; a_{t-1}]`, "signed", "i", { names: (i) => (i < 256 ? inName(i) : `a_{t−1} ${ACT_NAME(i - 256)}`) }),
          op("+"), V(W["img_in.0.bias"].data, "b_g", "signed", "j"), op("="), V(q.pre, "y^g", "signed", "j"), fn("LN, SiLU"), V(q.x, "g_t", "signed", "j")] },
      gate("u", "Update Γ_u", "\\Gamma_u=\\sigma\\big(W_{gu}\\,g_t+W_{hu}\\,h_{t-1}+b_u\\big)"),
      gate("r", "Reset Γ_r", "\\Gamma_r=\\sigma\\big(W_{gr}\\,g_t+W_{hr}\\,h_{t-1}+b_r\\big)"),
      { chip: "Candidate h̃_t", tex: "\\tilde h_t=\\tanh\\big(W_{gc}\\,g_t+b_{gc}+\\Gamma_r\\odot(W_{hc}\\,h_{t-1}+b_{hc})\\big)",
        items: [M(W["gru.n_ih"], "W_{gc}"), op("·"), gt(), op("+"), V(W["gru.bn_ih"].data, "b_{gc}", "signed", "j"), op("+"),
          V(q.r, "Γ_r", "signed", "j"), op("⊙"), V(q.hn, "W_{hc}h_{t-1}+b_{hc}", "signed", "j"), fn("tanh"), V(q.n, "h̃_t", "signed", "j")] },
      { chip: "h_t", tex: "h_t=(1-\\Gamma_u)\\odot\\tilde h_t+\\Gamma_u\\odot h_{t-1}",
        items: [V(q.oneMinusU, "1−Γ_u", "signed", "j"), op("⊙"), V(q.n, "h̃_t", "signed", "j"), op("+"), V(q.u, "Γ_u", "signed", "j"), op("⊙"),
          V(q.hPrev, "h_{t-1}", "signed", "j"), op("="), V(q.h, "h_t", "signed", "j")] },
    ] };
  }
  if (wmSel === "zprior") {
    const pr = x.prior(cond), p0 = pr.steps[0], p1 = pr.steps[1];
    return { title: `Prior p(ẑ_t | ${givenName})`, sub: `${s.label} · ${nh ? "132,864" : "132,096"} parameters`, steps: [
      { chip: "Prior 1", tex: `y^{p}=W^{p}_{1}\\,${nh ? `[${condTex}]` : condTex}+b^{p}_{1},\\qquad x^{p}=\\mathrm{SiLU}\\big(\\mathrm{LN}(y^{p})\\big)`,
        items: linearItems(p0, "W^p_1", V(cond, nh ? `[${condName}]` : condName, "signed", "i", nh ? { names: zaName } : {}), "b^p_1", "y^p", "x^p") },
      // 상상 중에는 이 사전 분포에서 그룹마다 범주를 하나씩 뽑은 것이 z_t (실행 중인 모델이 실제로 뽑은 z를 보여 줌)
      { chip: "Prior 2", tex: `p(\\hat z_t\\mid ${given})=\\mathrm{softmax}_{16}\\big(W^{p}_{2}\\,x^{p}+b^{p}_{2}\\big)` + (real ? "" : ",\\quad z_t\\sim p(\\hat z_t\\mid h_t)"),
        items: [M(p1.W, "W^p_2", "g", "i"), op("·"), V(p1.input, "x^p", "signed", "i"), fn("+ b^p_2, softmax"), G16(pr.probs, `p(ẑ_t | ${givenName})`),
          ...(real ? [] : [fn("sample"), G16(z, "z_t", "onehot")])] },
    ] };
  }
  if (wmSel === "zpost") {
    if (!real) return { title: "Posterior q(z_t | h_t, e_t)", sub: `${s.label} · not used`, steps: [{ chip: "off", tex: "q(z_t\\mid h_t,e_t)" }] };
    const e = w.e || x.encoder(s.obs)[2].pre, po = x.posterior(cond, e), q0 = po.steps[0], q1 = po.steps[1];
    return { title: `Posterior q(z_t | ${givenName}, e_t)`, sub: `${s.label} · ${nh ? "198,400" : "197,632"} parameters`, steps: [
      { chip: "Posterior 1", tex: `y^{q}=W^{q}_{1}\\,[${condTex};\\,e_t]+b^{q}_{1},\\qquad x^{q}=\\mathrm{SiLU}\\big(\\mathrm{LN}(y^{q})\\big)`,
        items: linearItems(q0, "W^q_1", V(q0.input, `[${condName}; e_t]`, "signed", "i", { names: (i) => (i >= cond.length ? `e_t #${i - cond.length + 1}` : nh ? zaName(i) : `h_t #${i + 1}`) }), "b^q_1", "y^q", "x^q") },
      // z_t: 이 사후 분포에서 그룹마다 범주를 하나씩 뽑은 것 (실행 중인 모델이 실제로 뽑은 z)
      { chip: "Posterior 2", tex: `q(z_t\\mid ${given},e_t)=\\mathrm{softmax}_{16}\\big(W^{q}_{2}\\,x^{q}+b^{q}_{2}\\big),\\quad z_t\\sim q${nh ? "" : "(z_t\\mid h_t,e_t)"}`,
        items: [M(q1.W, "W^q_2", "g", "i"), op("·"), V(q1.input, "x^q", "signed", "i"), fn("+ b^q_2, softmax"), G16(po.probs, `q(z_t | ${givenName}, e_t)`), fn("sample"), G16(z, "z_t", "onehot")] },
    ] };
  }
  // 출력 머리: 보상 r̂_t, 가치 v̂_t (critic, 앞으로 받을 보상의 합), 복원 관측 ô_t. 보상 · 가치는 255 구간(symlog 눈금 β_k)의 확률로 예측
  const hzName = (i) => (nh ? `z_t ${ZNAME(i)}` : i < 256 ? `h_t #${i + 1}` : `z_t ${ZNAME(i - 256)}`), hz = nz ? "h_t" : nh ? "z_t" : "[h_t; z_t]", hzTex = nz ? "h_t" : nh ? "z_t" : "[h_t;\\,z_t]";
  // 디코더와 같은 모양으로 세 단계: 은닉층 1 · 2 (LN, SiLU) → 출력층(255 구간 점수 → 확률 → symexp)
  const binHead = (hd, m, title, chip, out, params, binWord) => {
    const [l0, l1, l2] = hd.steps;
    const hid = (k) => `y^{${m}}_{${k}}=W^{${m}}_{${k}}\\,${k === 1 ? hzTex : `x^{${m}}_{1}`}+b^{${m}}_{${k}},\\qquad x^{${m}}_{${k}}=\\mathrm{SiLU}\\big(\\mathrm{LN}(y^{${m}}_{${k}})\\big)`;
    return { title, sub: `${s.label} · ${params} parameters`, steps: [
      { chip: `${chip} 1`, tex: hid(1),
        items: linearItems(l0, `W^${m}_1`, V(l0.input, hz, "signed", "i", { names: hzName }), `b^${m}_1`, `y^${m}_1`, `x^${m}_1`) },
      { chip: `${chip} 2`, tex: hid(2),
        items: linearItems(l1, `W^${m}_2`, V(l1.input, `x^${m}_1`, "signed", "i"), `b^${m}_2`, `y^${m}_2`, `x^${m}_2`) },
      { chip: `${chip} 3`, tex: `\\hat ${out}_t=\\mathrm{symexp}\\Big(\\sum_{k=1}^{255}\\mathrm{softmax}(\\ell^{${m}})_k\\,\\beta_k\\Big),\\quad \\ell^{${m}}=W^{${m}}_{3}\\,x^{${m}}_{2}+b^{${m}}_{3}`,
        items: [M(l2.W, `W^${m}_3`), op("·"), V(l2.input, `x^${m}_2`, "signed", "i"), fn(`+ b^${m}_3, softmax`),
          V(hd.probs, `softmax(ℓ^${m})`, "unit", "j", { names: (k) => `bin ${k + 1} (symlog ${binWord} β = ${x.bins[k].toFixed(2)})`, values: true }),
          fn("symexp(Σ_k · β_k)"), num(f2(hd.value), `${out === "r" ? "r̂" : "v̂"}_t`)] },
    ] };
  };
  if (wmSel === "rew") return binHead(x.reward(h, z), "r", "Reward head", "Reward", "r", nz || nh ? "198,143" : "263,679", "reward");
  if (wmSel === "ret") return binHead(x.ret(h, z), "v", "Value head", "Value", "v", nz || nh ? "198,143" : "263,679", "value");
  const dec = x.decoder(h, z), d0 = dec.steps[0], d1 = dec.steps[1], d2 = dec.steps[2];
  return { title: "Decoder", sub: `${s.label} · ${nz || nh ? "141,860" : "207,396"} parameters`, steps: [
    { chip: "Decoder 1", tex: `y^{d}_{1}=W^{d}_{1}\\,${hzTex}+b^{d}_{1},\\qquad x^{d}_{1}=\\mathrm{SiLU}\\big(\\mathrm{LN}(y^{d}_{1})\\big)`,
      items: linearItems(d0, "W^d_1", V(d0.input, hz, "signed", "i", { names: hzName }), "b^d_1", "y^d_1", "x^d_1") },
    { chip: "Decoder 2", tex: "y^{d}_{2}=W^{d}_{2}\\,x^{d}_{1}+b^{d}_{2},\\qquad x^{d}_{2}=\\mathrm{SiLU}\\big(\\mathrm{LN}(y^{d}_{2})\\big)",
      items: linearItems(d1, "W^d_2", V(d1.input, "x^d_1", "signed", "i"), "b^d_2", "y^d_2", "x^d_2") },
    { chip: "Decoder 3", tex: "\\hat o_t=\\mathrm{clip}_{[0,1]}\\big(W^{d}_{3}\\,x^{d}_{2}+b^{d}_{3}\\big)",
      items: [M(d2.W, "W^d_3"), op("·"), V(d2.input, "x^d_2", "signed", "i"), op("+"), V(d2.b.data, "b^d_3", "signed", "j"), op("="),
        V(dec.recon, "ô_t", "obs", "j", OBS_L), ...(real ? [op("vs"), V(s.obs, "o_t", "obs", "j", OBS)] : [])] },
  ] };
}

// Middle의 하위 단계(substep). 뇌(sim/brain.js step)가 하위 단계마다 남긴 막전위로 나머지 값을 만든다:
//   ρ^{(k)} = tanh(max(V^{(k)}, 0)),  u^{(k)} = Wρ^{(k-1)} + I_t + θ  (u는 보여 줄 뉴런 rows만 계산)
//   V^{(0)} = V_{t-1} (io.vPrev), V^{(k)} = io.vSub[k−1], ρ_t = ρ^{(K)}.  vs[k] = V^{(k)}, us[k] = u^{(k+1)}, rs[k] = ρ^{(k)}
//   막전위는 대문자 V (소문자 v̂_t는 월드모델의 가치)
// 같은 스텝(io)이면 한 번만 계산해 둔다
const subCache = new WeakMap();
function brainSubsteps(io, sim, rows) {
  if (!io?.vPrev || !io.vSub) return null;
  let c = subCache.get(io);
  if (c) return c;
  const { n, ptr, col, val, bias } = sim, I = new Float32Array(n);
  sim.in_neurons.forEach((id, k) => (I[id] = io.I[k]));
  const vs = [io.vPrev, ...io.vSub];
  const rs = vs.map((v) => { const r = new Float32Array(n); for (let i = 0; i < n; i++) r[i] = v[i] > 0 ? Math.tanh(v[i]) : 0; return r; });
  const us = io.vSub.map((_, k) => {
    const u = new Float32Array(n), r = rs[k];
    for (const i of rows) { let syn = 0; for (let e = ptr[i], end = ptr[i + 1]; e < end; e++) syn += r[col[e]] * val[e]; u[i] = syn + I[i] + bias[i]; }
    return u;
  });
  c = { I, vs, us, rs };
  subCache.set(io, c);
  return c;
}

function brainLayer(s) {
  const io = s.io, sim = init.sim, r = s.rates, real = mode === "real", oLab = real ? "o_t" : "ô_t";
  // 뇌 표기: κ 적응 세기(냄새 4칸 8, 나머지 0), c_t 최근 평균, s_t 적응 뒤 감각, U · M 입력 가중치와 연결 허용,
  // I_t 감각 입력, W 연결(FlyWire), ρ 발화율, θ 세포 종류별 기저 입력, u_t 입력 합, v 막전위, α 새는 정도,
  // B · d 하행뉴런 읽기 가중치와 편향, m_t tanh 전 운동 출력
  if (!io || !sim) return { title: "Fly brain", sub: s.label, steps: [{ chip: "", tex: "" }] };
  if (brSel === "sens") {
    const D = groups.disp;
    const I = Float32Array.from(D.sensOrder, (id) => io.I[D.inRow.get(id)]);
    const o = real ? "o_t" : "\\hat o_t";
    return { title: "Sensory neurons · 580", sub: `${s.label} · input: ${real ? "real observation o<sub>t</sub>" : "reconstruction ô<sub>t</sub>"}`, steps: [
      { chip: "Adaptation", tex: `s_t=\\max\\big(0,\\;${o}+\\kappa\\odot(${o}-c_{t-1})\\big),\\qquad c_t=c_{t-1}+0.3\\,(${o}-c_{t-1})`,
        items: [V(s.obs, oLab, "obs", "i", OBS_L), op("−"), V(io.c, "c_{t-1}", "obs", "i", OBS), fn("×κ, +" + oLab + ", max(0, ·)"), V(io.s, "s_t", "obs", "i", OBS)] },
      { chip: "Input weights", tex: "I_{t}=\\big(\\mathrm{softplus}(U)\\odot M\\big)\\,s_t",
        items: [M(D.U, "softplus(U)⊙M", "k", "i"), op("·"), V(io.s, "s_t", "obs", "i", OBS_L), op("="),
          V(I, "I_t", "signed", "k", { names: D.sensName, hue: (k) => D.sensHue[k] })] },
    ] };
  }
  if (brSel === "mid") {
    // 한 게임 스텝 안에서 하위 단계(substep)를 K = 3번 돈다. 하위 단계마다 입력 합 → 막전위 → 발화율 세 단계로 나눠 보여 준다.
    // 단계 순서: (k = 1: Input sum, Membrane, Rate), (k = 2: …), (k = 3: …) — 구조도에서는 세 단계 + 되돌아가는 화살표(×3)
    const D = groups.disp, ss = brainSubsteps(io, sim, D.order), K = sim.substeps;
    if (!ss) return { title: "Middle neurons · 13,144", sub: s.label, steps: [{ chip: "", tex: "" }] };
    const dv = (arr) => Float32Array.from(D.order, (id) => arr[id]), nm = { names: D.name };
    const a = dv(sim.alpha), th = dv(sim.bias), Io = dv(ss.I);
    const vN = (k) => (k === 0 ? "V_{t-1}" : `V^{(${k})}`), rN = (k) => (k === 0 ? "ρ_{t-1}" : k === K ? "ρ_t" : `ρ^{(${k})}`);
    const vT = (k) => (k === 0 ? "V_{t-1}" : `V^{(${k})}`), rT = (k) => (k === 0 ? "\\rho_{t-1}" : `\\rho^{(${k})}`);
    const steps = [];
    for (let k = 1; k <= K; k++) {
      const v0 = dv(ss.vs[k - 1]), v1 = dv(ss.vs[k]), u = dv(ss.us[k - 1]), r0 = dv(ss.rs[k - 1]), r1 = dv(ss.rs[k]);
      steps.push(
        { chip: "Input sum", tex: `u^{(${k})}=W\\,${rT(k - 1)}+I_t+\\theta`,
          items: [M(D.conn, "W", "i", "j"), op("·"), V(r0, rN(k - 1), "unit", "j", nm), op("+"), V(Io, "I_t", "signed", "i", nm),
            op("+"), V(th, "θ", "signed", "i", nm), op("="), V(u, `u^{(${k})}`, "signed", "i", nm)] },
        { chip: "Membrane", tex: `V^{(${k})}=${vT(k - 1)}+\\alpha\\odot\\big(u^{(${k})}-${vT(k - 1)}\\big)`,
          items: [V(v0, vN(k - 1), "signed", "i", nm), op("+"), V(a, "α", "unit", "i", nm), op("⊙"),
            V(u.map((x, i) => x - v0[i]), `u^{(${k})} − ${vN(k - 1)}`, "signed", "i", nm), op("="), V(v1, vN(k), "signed", "i", nm)] },
        { chip: "Rate", tex: `\\rho^{(${k})}=\\tanh\\big(\\max(V^{(${k})},0)\\big)` + (k === K ? "=\\rho_t" : ""),
          items: [V(v1, vN(k), "signed", "i", nm), fn("max(0, ·), tanh"), V(r1, rN(k), "unit", "i", nm)] });
    }
    return { title: "Middle neurons · 13,144", sub: `${s.label} · all 15,000 neurons, recurrent`, steps };
  }
  // 하행뉴런 → 행동
  const ro = init.readout, rho = Float32Array.from(ro.neurons, (id) => r[id] / 255);
  const y = Float32Array.from(io.y), a = y.map(Math.tanh);
  return { title: "Descending neurons · 1,276", sub: `${s.label} · brain → action a<sub>t</sub>`, steps: [
    { chip: "Readout", tex: "m_t=B\\,\\rho_{\\mathrm{DN}}+d,\\qquad a_t=\\tanh(m_t)",
      items: [M(groups.disp.B, "B", "a", "n"), op("·"), V(rho, "ρ_{DN}", "unit", "n", { names: groups.disp.dnName }), op("+"),
        V(Float32Array.from(ro.b), "d", "signed", "a", { names: ACT_NAME }), op("="), V(y, "m_t", "signed", "a", { names: ACT_NAME }), fn("tanh"),
        V(a, "a_t", "act", "a", { names: ACT_NAME })] },
  ] };
}

// 글이 바뀌었을 때만 다시 쓴다 (매 프레임 다시 쓰면 화면 배치를 계속 다시 계산함)
function setHTML(el, html) {
  if (el._html !== html) { el.innerHTML = html; el._html = html; }
}

// 보이는 식의 폭. scrollWidth는 KaTeX가 화면 낭독기용으로 숨겨 둔 MathML까지 재서, 좁은 칸의 긴 식이 잘리거나 너무 작아졌다
function texWidth(el) {
  const b = el.querySelectorAll(".katex-html > .base");
  if (!b.length) return el.scrollWidth;
  const z = b[b.length - 1];
  return z.offsetLeft + z.offsetWidth - b[0].offsetLeft;
}
// 수식 (KaTeX). 같은 수식이면 다시 그리지 않고, 칸보다 넓으면 글자를 줄인다
function setTex(el, tex) {
  const ready = !!window.katex, big = !!el.closest(".eq-mode"), w = el.clientWidth;
  // 같은 식이라도 그려 둔 폭(_sw)이 달라졌으면 다시 맞춘다 (처음 그릴 때 KaTeX 글꼴이 아직 안 와서 좁게 잰 경우)
  if (el._tex === tex && el._ready === ready && el._big === big && el._w === w && texWidth(el) === el._sw) return;
  el._tex = tex; el._ready = ready; el._big = big; el._w = w;
  el.style.fontSize = "";
  const base = parseFloat(getComputedStyle(el).fontSize) || 12.5;   // CSS 글자 크기 (식만 크게 보일 때 24px)
  if (ready) window.katex.render(tex, el, { throwOnError: false, displayMode: false });
  else el.textContent = tex;
  const tw = texWidth(el);
  if (tw > el.clientWidth) el.style.fontSize = `${Math.max(7.5, base * ((el.clientWidth - 2) / tw))}px`;
  el._sw = texWidth(el);
}

// ---------- 단계 구조도: 단계 버튼을 노드로, 단계 사이에 오가는 값을 화살표로 ----------
// 노드 번호는 layer.steps의 순서와 같다. col/row는 격자 위치(0열은 외부 입력 글자).
//   srcs : 외부 입력 { label, row, to: [노드] } 또는 노드 위에서 내려오는 입력 { label, above: true, to: [노드] }
//   edges: 노드 → 노드 { from, to, label } (via: "bottom2"면 아래 둘째 줄로 돌아감)
//   lanes: 여러 노드가 함께 쓰는 값 { side: "top", label, to } (위 줄) / { side: "bottom", from, label, to } (아래 줄)
//   outs : 나가는 값 { from, label }
const GRAPHS = {
  enc: (m) => (m !== "real" ? null : {
    nodes: [{ col: 1 }, { col: 2 }, { col: 3 }],
    srcs: [{ label: "o_t", row: 0, to: [0] }],
    edges: [{ from: 0, to: 1, label: "x^e_1" }, { from: 1, to: 2, label: "x^e_2" }],
    outs: [{ from: 2, label: noZ ? "e_t → h_t" : "e_t → posterior" }],
  }),
  gru: () => ({
    nodes: [{ col: 1 }, { col: 2 }, { col: 3 }, { col: 4 }, { col: 5 }],
    srcs: [{ label: noZ ? "[e_t; a_{t-1}]" : "[z_{t-1}; a_{t-1}]", above: true, to: [0] }],
    lanes: [{ side: "top", label: "h_{t-1}", to: [1, 2, 3, 4] }, { side: "bottom", from: 0, label: "g_t", to: [1, 2, 3] }],
    edges: [{ from: 2, to: 3, label: "Γ_r" }, { from: 3, to: 4, label: "h̃_t" }, { from: 1, to: 4, label: "Γ_u", via: "bottom2" }],
  }),
  qobs: () => ({
    nodes: [{ col: 1 }],
    srcs: [{ label: "senses", row: 0, to: [0] }],
    outs: [{ from: 0, label: ql ? "o_t → Features" : "o_t → Layer 1" }],
  }),
  qenc: () => ({
    nodes: [{ col: 1 }, { col: 2 }],
    srcs: [{ label: "o_t", row: 0, to: [0] }],
    edges: [{ from: 0, to: 1, label: "x^Q_1" }],
    outs: [{ from: 1, label: "φ_t → Q head" }],
  }),
  qhead: () => ({
    nodes: [{ col: 1 }],
    srcs: [{ label: "φ_t", row: 0, to: [0] }],
    outs: [{ from: 0, label: "Q(o_t, ·) → Action" }],
  }),
  act: () => ({
    nodes: [{ col: 1 }],
    srcs: [{ label: ql ? "Q(ξ_t, ·)" : "Q(o_t, ·)", row: 0, to: [0] }],
    outs: [{ from: 0, label: "a_t → game" }],
  }),
  // Q-learning: State (특징 → 상태 번호) · Q-table (읽기, 그리고 학습 때의 갱신 규칙을 아래 줄에)
  qdisc: () => ({
    nodes: [{ col: 1 }, { col: 2 }],
    srcs: [{ label: "o_t", row: 0, to: [0] }],
    edges: [{ from: 0, to: 1, label: "d, l, c, p" }],
    outs: [{ from: 1, label: "ξ_t → Q-table" }],
  }),
  qtab: () => ({
    nodes: [{ col: 1 }, { col: 1, row: 1 }],
    srcs: [{ label: "ξ_t", row: 0, to: [0] }, { label: "r_t, ξ_{t+1}", row: 1, to: [1] }],
    outs: [{ from: 0, label: "Q(ξ_t, ·) → Action" }, { from: 1, label: "Q[ξ_t, k_t] (learning)" }],
  }),
  zprior: (m) => ({
    nodes: [{ col: 1 }, { col: 2 }],
    srcs: [{ label: noH ? "[z_{t-1}; a_{t-1}]" : "h_t", row: 0, to: [0] }],
    edges: [{ from: 0, to: 1, label: "x^p" }],
    outs: [{ from: 1, label: noH ? "p(ẑ_t | z_{t-1}, a_{t-1})" : m === "real" ? "p(ẑ_t | h_t)" : "p(ẑ_t | h_t) → z_t" }],
  }),
  zpost: (m) => (m !== "real" ? null : {
    nodes: [{ col: 1 }, { col: 2 }],
    srcs: [{ label: noH ? "[z_{t-1}; a_{t-1}; e_t]" : "[h_t; e_t]", row: 0, to: [0] }],
    edges: [{ from: 0, to: 1, label: "x^q" }],
    outs: [{ from: 1, label: noH ? "q(z_t | z_{t-1}, a_{t-1}, e_t) → z_t" : "q(z_t | h_t, e_t) → z_t" }],
  }),
  dec: () => ({
    nodes: [{ col: 1 }, { col: 2 }, { col: 3 }],
    srcs: [{ label: noH ? "z_t" : noZ ? "h_t" : "[h_t; z_t]", row: 0, to: [0] }],
    edges: [{ from: 0, to: 1, label: "x^d_1" }, { from: 1, to: 2, label: "x^d_2" }],
    outs: [{ from: 2, label: "ô_t" }],
  }),
  rew: () => ({
    nodes: [{ col: 1 }, { col: 2 }, { col: 3 }],
    srcs: [{ label: noH ? "z_t" : noZ ? "h_t" : "[h_t; z_t]", row: 0, to: [0] }],
    edges: [{ from: 0, to: 1, label: "x^r_1" }, { from: 1, to: 2, label: "x^r_2" }],
    outs: [{ from: 2, label: "r̂_t" }],
  }),
  ret: () => ({
    nodes: [{ col: 1 }, { col: 2 }, { col: 3 }],
    srcs: [{ label: noH ? "z_t" : noZ ? "h_t" : "[h_t; z_t]", row: 0, to: [0] }],
    edges: [{ from: 0, to: 1, label: "x^v_1" }, { from: 1, to: 2, label: "x^v_2" }],
    outs: [{ from: 2, label: "v̂_t" }],
  }),
  // DreamerV3 칸(Continue · Critic · Actor 등)의 단계 구조도는 GRAPHS_DV3
  sens: (m) => ({
    nodes: [{ col: 1 }, { col: 2 }],
    srcs: [{ label: m === "real" ? "o_t, c_{t-1}" : "ô_t, c_{t-1}", row: 0, to: [0] }],
    edges: [{ from: 0, to: 1, label: "s_t" }],
    outs: [{ from: 1, label: "I_t → Middle" }],
  }),
  // Middle: 단계는 하위 단계 K개 × (Input sum, Membrane, Rate) = 3K개지만 노드는 셋. 지금 하위 단계 j = ⌊k/3⌋.
  // Rate → Input sum으로 되돌아가는 아래 화살표에 하위 단계 번호(1 · 2 · 3)를 달아 눌러서 고른다
  mid: (m, k = 0) => {
    const K = init?.sim?.substeps || 3, j = Math.floor(k / 3), o = k % 3;
    return {
      nodes: [{ col: 1 }, { col: 2 }, { col: 3 }],
      srcs: [{ label: "ρ_{t-1}, I_t", row: 0, to: [0] }],
      edges: [{ from: 0, to: 1, label: `u^{(${j + 1})}` }, { from: 1, to: 2, label: `V^{(${j + 1})}` },
              { from: 2, to: 0, via: "bottom", label: `×${K} substeps`, subs: { n: K, cur: j, step: (i) => i * 3 + o } }],
      outs: [{ from: 2, label: "ρ_t → Descending" }],
      nodeOf: (kk) => kk % 3, stepOf: (node) => j * 3 + node,
    };
  },
  dn: () => ({
    nodes: [{ col: 1 }],
    srcs: [{ label: "ρ_{DN}", row: 0, to: [0] }],
    outs: [{ from: 0, label: "a_t → game, h_{t+1}" }],
  }),
};

// 글자 폭 (쌓인 위·아래첨자는 넓은 쪽 폭만)
const tw = (s, size) => {
  let w = 0;
  for (const run of runs(s)) w += Math.max(...run.map((p) => textW(p.t, p.mode === "base" ? size : size * 0.72, 400, p.it)));
  return w;
};

// 단계 구조도의 가로 폭 (viewBox 단위). renderStepGraph의 열 배치와 같은 계산
const SG = { NH: 20, RG: 12, FN: 11, FL: 10 };
function stepGraphW(steps, g) {
  const { FN, FL } = SG;
  const nodes = g.nodes.map((n, i) => ({ col: n.col, w: tw(steps[i].chip, FN) + 18 }));
  const edges = g.edges || [], srcs = g.srcs || [], outs = g.outs || [];
  const nCols = Math.max(...nodes.map((n) => n.col)) + 1;
  const colW = new Array(nCols).fill(0), gap = new Array(nCols).fill(16);
  colW[0] = Math.max(0, ...srcs.filter((s) => !s.above).map((s) => tw(s.label, FL) + 2));
  nodes.forEach((n) => (colW[n.col] = Math.max(colW[n.col], n.w)));
  edges.filter((e) => !e.via).forEach((e) => { const c = nodes[e.to].col; gap[c] = Math.max(gap[c], tw(e.label, FL) + 24); });
  if (!colW[0]) gap[1] = 0;
  const colX = [];
  let x = 2;
  for (let c = 0; c < nCols; c++) { if (c > 0) x += gap[c]; colX[c] = x; x += colW[c]; }
  const outR = Math.max(0, ...outs.map((o) => colX[nodes[o.from].col] + nodes[o.from].w + 16 + tw(o.label, FL)));
  return Math.max(x, outR) + 4;
}
// 단계 구조도 크기는 모든 칸에서 같게: 가장 넓은 구조도(지금 구조의 월드모델 칸 + 뇌 세 칸)가 칸 폭에 들어가는 배율 하나를 모두에 쓴다.
// 단계 이름(chip)은 층을 만들어야 나오므로 구조 · 모드가 바뀔 때만 한 번 모든 칸의 층을 만들어 잰다
let stepWCache = { key: "", w: 0 };
function maxStepGraphW() {
  const s = source(), key = `${arch}|${mode}|${!!s?.wm}|${!!s?.io}`;
  if (stepWCache.key === key) return stepWCache.w;
  let w = 0;
  const keep = [wmSel, brSel];
  const wmKeys = dqn ? (ql ? QL_KEYS : DQN_KEYS) : ["enc", "gru", "zprior", "zpost", "rew", "dec", dv3 ? "con" : "ret"].filter((k) => !(noH && k === "gru") && !(noZ && (k === "zprior" || k === "zpost")));
  try {
    if (s?.wm && init.explain) for (const k of wmKeys) { wmSel = k; const g = graphFor(k); if (g) w = Math.max(w, stepGraphW(wmLayer(s).steps, g)); }
    if (s?.io) for (const k of ["sens", "mid", "dn"]) { brSel = k; const g = GRAPHS[k]?.(mode, 0); if (g) w = Math.max(w, stepGraphW(brainLayer(s).steps, g)); }
    if (dv3 && s?.wm && init.explain) for (const k of DV3_LOW) { brSel = k; const g = graphFor(k); if (g) w = Math.max(w, stepGraphW(dv3Layer(s).steps, g)); }
  } catch (e) {
    console.warn("step graph widths", e);
  } finally {
    [wmSel, brSel] = keep;
  }
  stepWCache = { key, w };
  return w;
}

// k: 지금 단계. 노드와 단계가 일대일이 아니면(Middle) g.nodeOf · g.stepOf로 바꾼다
function renderStepGraph(host, steps, g, k) {
  const { NH, RG, FN, FL } = SG, LINE = "#9aa1ad";
  const sel = g.nodeOf ? g.nodeOf(k) : k, stepOf = g.stepOf || ((i) => i);
  // 폭은 비우기 전에 잰다 (비어 있으면 .xd-steps:empty로 숨겨져 폭이 0)
  const hostW = host.clientWidth || host.parentNode?.clientWidth || 0;
  host.innerHTML = "";
  const nodes = g.nodes.map((n, i) => ({ col: n.col, row: n.row || 0, k: i, label: steps[i].chip, w: tw(steps[i].chip, FN) + 18 }));
  const lanes = g.lanes || [], edges = g.edges || [], srcs = g.srcs || [], outs = g.outs || [];
  const hasTop = lanes.some((l) => l.side === "top") || srcs.some((s) => s.above);
  const nBottom = lanes.filter((l) => l.side === "bottom").length + edges.filter((e) => e.via).length;
  const nRows = Math.max(...nodes.map((n) => n.row)) + 1;
  const top = hasTop ? 23 : 3;
  const rowY = (r) => top + r * (NH + RG);
  const rowsBottom = rowY(nRows - 1) + NH;
  const laneY = { top: top - 9, bottom: rowsBottom + 9, bottom2: rowsBottom + 20 };
  const H = rowsBottom + (nBottom ? 9 + 11 * (nBottom - 1) + 9 : 3);
  // 열 위치: 열 폭 = 가장 넓은 노드, 열 사이 = 그 사이 화살표 글자가 들어갈 만큼
  const nCols = Math.max(...nodes.map((n) => n.col)) + 1;
  const colW = new Array(nCols).fill(0), gap = new Array(nCols).fill(16);
  colW[0] = Math.max(0, ...srcs.filter((s) => !s.above).map((s) => tw(s.label, FL) + 2));
  nodes.forEach((n) => (colW[n.col] = Math.max(colW[n.col], n.w)));
  edges.filter((e) => !e.via).forEach((e) => { const c = nodes[e.to].col; gap[c] = Math.max(gap[c], tw(e.label, FL) + 24); });
  if (!colW[0]) gap[1] = 0;
  const colX = [];
  let x = 2;
  for (let c = 0; c < nCols; c++) { if (c > 0) x += gap[c]; colX[c] = x; x += colW[c]; }
  nodes.forEach((n) => { n.x = colX[n.col]; n.y = rowY(n.row); n.r = n.x + n.w; n.cx = n.x + n.w / 2; n.cy = n.y + NH / 2; n.b = n.y + NH; });
  const outR = Math.max(0, ...outs.map((o) => nodes[o.from].r + 16 + tw(o.label, FL)));
  const W = Math.max(x, outR) + 4;

  const multi = nodes.length > 1;
  const svg = document.createElementNS(NS, "svg");
  svg.id = `${host.id}-svg`;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Steps of this layer and the values passed between them. Click a step to show its computation.");
  // 식만 보일 때(eq-mode)는 구조도를 크게: 모든 칸이 같은 배율(최대 2.2, 가장 넓은 구조도가 칸 폭에 맞는 만큼)
  const room = hostW || W, wMax = Math.max(W, maxStepGraphW());
  // Q-learning · DQN 계산 칸(.qf-focus)도 행렬 연산과 함께지만 자리가 넉넉하므로 같은 큰 배율
  const scale = host.closest(".eq-mode, .qf-focus") ? Math.min(2.2, room / wMax) : Math.min(1, room / W);
  svg.style.width = `${W * scale}px`;
  host.appendChild(svg);
  defs(svg);
  const mk = `url(#${svg.id}-ar)`;
  const path = (d, end = true) => el("path", { d, fill: "none", stroke: LINE, "stroke-width": 1.1, ...(end ? { "marker-end": mk } : {}) }, svg);
  // 글자 뒤에 칸 바탕색(월드모델 · 뇌 띠 색)을 깔아 선 위에 바로 쓴다
  const BG = host.closest(".qf-focus") ? "#f7f8fa" : host.id.startsWith("wml") ? (dqn ? NEU.f : PUR.f) : TEAL.f;
  const tag = (cx, cy, s, anchor = "middle") => {
    const w = tw(s, FL), x0 = anchor === "middle" ? cx - w / 2 : cx;
    el("rect", { x: x0 - 2, y: cy - 6.5, width: w + 4, height: 12, fill: BG }, svg);
    text(svg, anchor === "middle" ? cx : cx, cy + 3.5, s, { a: anchor === "middle" ? "middle" : "start", size: FL, fill: SUB });
  };

  // 하위 단계 고르기: "×3 substeps" 글자 + 번호 단추 (지금 번호 = 검은 칸, 나머지 = 누를 수 있는 흰 칸, 노드와 같음)
  const subPicker = (cx, cy, e) => {
    const lw = tw(e.label, FL), P = 14, G = 3, n = e.subs.n, w = lw + 5 + n * P + (n - 1) * G, x0 = cx - w / 2;
    el("rect", { x: x0 - 3, y: cy - 7.5, width: w + 6, height: 15, fill: BG }, svg);
    text(svg, x0, cy + 3.5, e.label, { a: "start", size: FL, fill: SUB });
    for (let i = 0; i < n; i++) {
      const px = x0 + lw + 5 + i * (P + G), on = i === e.subs.cur;
      const gr = el("g", { "data-k": e.subs.step(i), class: on ? "on" : "dim" }, svg);
      el("rect", { x: px, y: cy - 6.5, width: P, height: 13, rx: 6.5, "stroke-width": 1 }, gr);
      text(gr, px + P / 2, cy + 3.5, String(i + 1), { size: FL, fill: INK, w: on ? 600 : 400 });
      el("title", {}, gr).textContent = `Substep ${i + 1} of ${n}`;
    }
  };
  // 외부 입력
  for (const s of srcs) {
    for (const t of s.to) {
      const n = nodes[t];
      if (s.above) { path(`M${n.cx} ${top - 8} V${n.y - 1}`); continue; }
      const sy = rowY(s.row) + NH / 2, sx = colX[0] + colW[0] + 3;
      if (n.row === s.row) path(`M${sx} ${sy} H${n.x - 1}`);
      else {
        const xm = sx + 5;
        path(`M${sx} ${sy} H${xm} V${n.cy} H${n.x - 1}`);
        if (s.labels?.[t]) tag((xm + n.x) / 2, n.cy, s.labels[t]);
      }
    }
    if (s.above) { const n = nodes[s.to[0]]; text(svg, n.cx, top - 13, s.label, { size: FL, fill: SUB }); }
    else text(svg, colX[0] + colW[0], rowY(s.row) + NH / 2 + 3.5, s.label, { a: "end", size: FL, fill: SUB });
  }
  // 함께 쓰는 값 (위·아래 줄)
  for (const l of lanes) {
    const ts = l.to.map((t) => nodes[t]);
    if (l.side === "top") {
      const y = laneY.top, x0 = ts[0].cx - 38;
      path(`M${x0} ${y} H${ts.at(-1).cx}`, false);
      for (const n of ts) path(`M${n.cx} ${y} V${n.y - 1}`);
      tag(x0 + 1, y, l.label, "start");
    } else {
      const f = nodes[l.from], y = laneY.bottom;
      path(`M${f.cx} ${f.b} V${y} H${ts.at(-1).cx - 5}`, false);
      for (const n of ts) path(`M${n.cx - 5} ${y} V${n.b + 1}`);
      tag((f.cx + ts[0].cx - 5) / 2, y, l.label);
    }
  }
  // 노드 → 노드
  for (const e of edges) {
    const a = nodes[e.from], b = nodes[e.to];
    if (e.via) {
      const y = laneY[e.via] ?? laneY.bottom2;
      path(`M${a.cx + 5} ${a.b} V${y} H${b.cx} V${b.b + 1}`);
      if (e.subs) subPicker((a.cx + b.cx) / 2, y, e);
      else tag((a.cx + b.cx) / 2, y, e.label);
    } else if (a.row === b.row) {
      path(`M${a.r} ${a.cy} H${b.x - 1}`);
      tag((a.r + b.x) / 2, a.cy, e.label);
    } else {
      const xm = b.x - 10;
      path(`M${a.r} ${a.cy} H${xm} V${b.cy} H${b.x - 1}`);
      tag(xm, (a.cy + b.cy) / 2, e.label);
    }
  }
  // 나가는 값
  for (const o of outs) {
    const n = nodes[o.from];
    path(`M${n.r} ${n.cy} H${n.r + 13}`);
    text(svg, n.r + 16, n.cy + 3.5, o.label, { a: "start", size: FL, fill: SUB });
  }
  // 노드 (단계 버튼): 지금 단계 = 검은 칸 (on), 누를 수 있는 다른 단계 = 흰 칸 (dim). 색은 style.css .xd-steps
  //   전에는 다른 단계를 흐리게 했는데, 못 누르는 ‹ › 와 똑같이 보여서 바꿈 (사용자 2026-12-29 "이것들 구분되게 해줘")
  for (const n of nodes) {
    const on = n.k === sel;
    const gr = el("g", { "data-k": stepOf(n.k), class: on || !multi ? "on" : "dim" }, svg);
    el("rect", { x: n.x, y: n.y, width: n.w, height: NH, rx: 10, "stroke-width": 1 }, gr);
    text(gr, n.cx, n.cy + 4, n.label, { size: FN, fill: INK });
    el("title", {}, gr).textContent = `Step ${n.k + 1}: ${n.label.replace(/[_^{}]/g, "")}`;
  }
}

const PANELS = {
  wm: { head: "wml-head", top: "wml-top", steps: "wml-steps", tex: "wml-tex", sec: "wml-sec", cv: "wml-canvas", detail: "wm-detail" },
  br: { head: "brl-head", steps: "brl-steps", tex: "brl-tex", sec: "brl-sec", cv: "brl-canvas", detail: "brain-detail" },
};
// ---------- 단계 넘기기: 양옆 ‹ › 단추, 단계 노드, 가로 쓸기 ----------
const stepCount = { wm: 1, br: 1 };
const layerShown = (which) => (which === "wm" ? wmSel !== "statemap" : brSel !== "brainmap");
// d: −1 이전, +1 다음 / abs: 바로 그 단계로
function goStep(which, d, abs = null) {
  if (!layerShown(which)) return;
  const key = which === "wm" ? wmSel : brSel, n = stepCount[which] || 1, cur = Math.min(stepSel[key] || 0, n - 1);
  const k = abs != null ? abs : Math.max(0, Math.min(n - 1, cur + d));
  if (k === cur) return;
  const done = slide(which, k > cur ? 1 : -1);
  stepSel[key] = k;
  if (flowView() && qfOpen) focusQFlow(key, k);   // 흐름 그림에서 또렷한 부분도 새 단계에 맞춤
  detailDirty = true;
  $(PANELS[which].cv)._hover = null;
  render();
  done();
}
// 쓸어 넘기는 효과: 지금 수식 · 계산 그림을 사진처럼 떠 두고(ghost), 새 단계를 그린 뒤
// 옛것은 반대쪽으로 밀려 나가고 새것은 진행 방향에서 밀려 들어온다
function slide(which, dir) {
  const box = $(which === "wm" ? "wml-slide" : "brl-slide");
  if (!box || !box.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};
  box._ghost?.remove();
  const ghost = box.cloneNode(true);
  ghost.removeAttribute("id");
  for (const e of ghost.querySelectorAll("[id]")) e.removeAttribute("id");
  // 식만 보이는 상태(eq-mode)면 숨겨 둔 행렬 그림 · 감각 막대도 사진에서 뺀다.
  // (id를 지우면 숨기는 CSS 규칙이 안 맞아 지난 행렬 그림이 미끄러지는 동안 잠깐 보였음)
  if (box.closest(".eq-mode")) for (const e of ghost.querySelectorAll("canvas, .xd-row, .xd-sec")) e.remove();
  const src = box.querySelectorAll("canvas"), dst = ghost.querySelectorAll("canvas");
  if (dst.length === src.length)   // 행렬 그림을 뺀 사진(eq-mode)에는 옮겨 그릴 캔버스가 없음
    src.forEach((c, i) => { if (c.width && c.height) { dst[i].width = c.width; dst[i].height = c.height; dst[i].getContext("2d").drawImage(c, 0, 0); } });
  Object.assign(ghost.style, { position: "absolute", left: `${box.offsetLeft}px`, top: `${box.offsetTop}px`, width: `${box.offsetWidth}px`, margin: "0", pointerEvents: "none" });
  box.parentNode.appendChild(ghost);
  box._ghost = ghost;
  return () => {
    const opt = { duration: 320, easing: "cubic-bezier(.22,.7,.2,1)" };
    ghost.animate([{ transform: "translateX(0)", opacity: 1 }, { transform: `translateX(${-dir * 100}%)`, opacity: 0 }], opt).onfinish = () => {
      ghost.remove();
      if (box._ghost === ghost) box._ghost = null;
    };
    box.animate([{ transform: `translateX(${dir * 100}%)`, opacity: 0 }, { transform: "translateX(0)", opacity: 1 }], opt);
  };
}

const SCALE_BAR_H = 26;
// 행렬 연산 화면의 크기: 모든 칸 · 단계에서 같은 상자 높이와 배율 (compute_view.js drawCompute spec.fixed)
// 배율 1: 거의 모든 단계가 이 크기로 칸 폭에 들어가고, 아주 넓은 몇 단계(GRU 게이트, Posterior 2 등)만 폭에 맞춰 조금(3~11%) 줄어든다
const CALC_SIZE = { Hm: 140, s: 1 };   // 칸 오른쪽 아래 구석 눈금 막대 자리: 막대 + 눈금 (계산 그림이 그 위까지만 오게)
// 층 제목 · 단계 구조도 · 수식 · 계산 그림만 그린다 (설명 글과 마우스 위치 설명 줄은 두지 않음)
function renderSteps(which, key, layer) {
  const P = PANELS[which], k = Math.min(stepSel[key] || 0, layer.steps.length - 1), st = layer.steps[k];
  stepCount[which] = layer.steps.length;
  for (const b of document.querySelectorAll(`.side-nav[data-panel="${which}"]`)) {
    b.hidden = layer.steps.length < 2;
    b.disabled = +b.dataset.nav < 0 ? k <= 0 : k >= layer.steps.length - 1;
  }
  setHTML($(P.head), head(plain(layer.title), layer.note ? ` · ${layer.note}` : ""));
  // 단계 구조도: 칸·단계·모드·폭이 바뀔 때만 다시 그린다
  // 단계 구조도의 노드 수가 층의 단계 수보다 많으면(칸과 층이 어긋난 순간) 구조도를 그리지 않는다
  const g0 = graphFor(key, k), graph = g0 && g0.nodes.length <= layer.steps.length ? g0 : null, host = $(P.steps);
  const eqOnly = !!host.closest(".eq-mode"), big = eqOnly || !!host.closest(".qf-focus");
  const gkey = graph ? `${key}|${mode}|${arch}|${big}|${k}|${host.clientWidth}|${layer.steps.map((x) => x.chip).join(",")}` : "";
  if (host.dataset.key !== gkey) {
    host.dataset.key = gkey;
    if (graph) renderStepGraph(host, layer.steps, graph, k);
    else host.innerHTML = layer.steps.length > 1 ? layer.steps.map((x, i) => `<button data-k="${i}"${i === k ? ' class="on"' : ""}>${i + 1} · ${mathHTML(plain(x.chip))}</button>`).join("") : "";
  }
  setTex($(P.tex), st.tex);
  // 제목 줄(오른쪽 위 문구 포함) · 단계 구조 · 식 · "Computation" 제목 높이만큼 그림 자리를 뺀다
  const cv = $(P.cv), ids = [P.top || P.head, P.steps, P.tex, P.sec];
  cv.hidden = !st.items;
  $(P.sec).hidden = !st.items;
  // 색 눈금: 월드모델에서 눈금이 둘 이상 섞인 단계는 계산 그림 안, 해당 행렬 · 벡터 바로 아래에 막대.
  // 눈금이 하나뿐인 단계와 뇌는 칸 오른쪽 아래 구석 막대. 뇌는 회색 칸을 한 눈금(−4 ~ 4)으로 통일한다 (0~1 발화율 ρ도 같은 회색 눈금)
  const unifyGray = which === "br";
  const bar = document.querySelector(`.half.${which} > .xd-scale`), info = scaleInfo(st.items, { unifyGray });
  const nScales = +info.gray + +info.unit + +!!info.hue.length + +!!info.obs.length + +!!info.act.length;
  const inline = which === "wm" && nScales >= 2;
  if (bar) {
    const bkey = JSON.stringify(info);
    if (bar.dataset.key !== bkey) { bar.dataset.key = bkey; bar.innerHTML = scaleBarHTML(info); }
    bar.hidden = !st.items || inline;
  }
  if (st.items && !eqOnly) {
    tighten(P.detail, ids, 130);
    drawCompute(cv, { items: st.items, legend: inline, unifyGray, fixed: CALC_SIZE },
      room(P.detail, ids) - (inline ? 0 : SCALE_BAR_H + 5 * Math.max(info.hue.length, info.obs.length, info.act.length)));
  } else {
    tighten(P.detail, ids, 0);
    cv._placed = null; cv._hover = null;
  }
}

function renderWMDetail(s) {
  if (wmSel === "statemap") return;   // State map 칸은 지금 그림에서 뺐지만 화면은 남겨 둠
  if (!s.wm || !init.explain) {
    setHTML($("wml-head"), head(s.wm ? "Computation view needs web/data/wm_weights.json" : "World model not loaded", s.wm ? "run: python -m worldmodel.export_weights" : ""));
    $("wml-canvas").hidden = true;
    return;
  }
  renderRewardInset();      // 제목 줄 높이가 정해진 뒤 그림 자리를 재도록 먼저
  renderSteps("wm", wmSel, symbolic(wmLayer(s)));
}

// ---------- Reward head 오른쪽 위 창: 예측 보상 r̂_t(파랑 점선)와 실제 보상 r_t(검정) ----------
// 실제 플레이: 이번 에피소드의 최근 150스텝. 상상: 상상 15스텝의 예측 보상과 지금 재생 중인 스텝.
// 세로 눈금은 보상 크기가 ±0.01부터 ±10까지라 symlog (0 근처를 넓게): ±10, ±1, 0 줄
const REW_N = 150, rewHist = { pred: [], real: [], ep: null, step: null };
function pushReward(f) {
  if (!f.wm) return;
  if (rewHist.ep !== f.episode) { rewHist.pred.length = 0; rewHist.real.length = 0; rewHist.ep = f.episode; rewHist.step = null; }
  if (rewHist.step === f.step) return;      // 같은 프레임을 다시 넘겨받은 경우 (멈춘 채 시작할 때)
  rewHist.step = f.step;
  rewHist.pred.push(f.wm.reward_pred);
  rewHist.real.push(f.wm.reward_real);
  if (rewHist.pred.length > REW_N) { rewHist.pred.shift(); rewHist.real.shift(); }
}
const symR = (v) => Math.sign(v) * Math.log1p(Math.abs(v) / 0.05) / Math.log1p(10 / 0.05);
// 문구(오른쪽 위)를 누르면 그래프 창이 열리고, 다시 누르거나 바깥을 누르거나 Esc면 닫힌다
let rewOpen = false;
function setRewOpen(v) {
  rewOpen = v;
  $("wml-rnum")?.setAttribute("aria-expanded", String(v));
  renderRewardInset();
}
function setupRewardInset() {
  const btn = $("wml-rnum"), box = $("wml-inset");
  if (!btn || !box) return;
  btn.addEventListener("click", (e) => { e.stopPropagation(); setRewOpen(!rewOpen); btn.blur(); });
  document.addEventListener("click", (e) => { if (rewOpen && !box.contains(e.target)) setRewOpen(false); });
  document.addEventListener("keydown", (e) => { if (rewOpen && e.key === "Escape") setRewOpen(false); });
}
function renderRewardInset() {
  const box = $("wml-inset"), btn = $("wml-rnum");
  if (!box || !btn) return;
  const f = last?.f, show = wmSel === "rew" && !!f?.wm && arch === "full";
  if (!show && rewOpen) rewOpen = false;
  btn.hidden = !show;
  box.hidden = !show || !rewOpen;
  if (!show) return;
  const real = mode === "real", d = f.dream, im = f.wm.imagined;
  const k = (v) => `<b>${f2(v)}</b>`;
  const icon = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 12.5 6 8l3 2.5L14 4"/></svg>`;
  // 글자는 span 하나로 묶는다 (단추가 flex라 묶지 않으면 아래첨자가 따로 떨어져 보임)
  setHTML(btn, mathHTML(`<span>${real
    ? `predicted r̂<sub>t</sub> ${k(f.wm.reward_pred)} · actual r<sub>t</sub> ${k(f.wm.reward_real)}`
    : `imagined r̂ (step +${d?.step ?? 0}) ${k(d?.reward ?? 0)}`}</span>`) + icon);
  if (box.hidden) return;
  setHTML($("wml-inset-title"), mathHTML(real
    ? `<i class="k real"></i>actual r<sub>t</sub> <i class="k pred"></i>predicted r̂<sub>t</sub> <span>· last ${REW_N} steps</span>`
    : `<i class="k pred"></i>imagined r̂ <span>· ${im?.reward?.length || 0} imagined steps</span>`));
  const cv = $("wml-inset-cv"), dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return;
  if (cv.width !== Math.round(w * dpr)) cv.width = Math.round(w * dpr);
  if (cv.height !== Math.round(h * dpr)) cv.height = Math.round(h * dpr);
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const L = 28, top = 7, bot = h - 7, y = (v) => (top + bot) / 2 - ((bot - top) / 2) * symR(v);
  // 눈금 줄과 글자 (창이 낮으면 ±1 글자는 생략)
  ctx.font = "10.5px Segoe UI"; ctx.textAlign = "right"; ctx.fillStyle = SUB;
  for (const v of [10, 1, 0, -1, -10]) {
    ctx.strokeStyle = v === 0 ? "#c3c8d1" : "#eceef2"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(L, y(v)); ctx.lineTo(w, y(v)); ctx.stroke();
    if (Math.abs(v) !== 1 || h > 120) ctx.fillText(v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0", L - 4, y(v) + 3.5);
  }
  const line = (vals, n, color, dash) => {
    if (!vals.length) return;
    const x = (i) => L + ((i + n - vals.length) / Math.max(1, n - 1)) * (w - L - 2);
    ctx.strokeStyle = color; ctx.lineWidth = 1.8; ctx.setLineDash(dash);
    ctx.beginPath();
    vals.forEach((v, i) => (i ? ctx.lineTo(x(i), y(v)) : ctx.moveTo(x(i), y(v))));
    ctx.stroke(); ctx.setLineDash([]);
    return x;
  };
  if (real) {
    line(rewHist.real, REW_N, INK, []);
    line(rewHist.pred, REW_N, rgb(PAL.dream), [4, 3]);
  } else if (im?.reward?.length) {
    const x = line(im.reward, im.reward.length, rgb(PAL.dream), [4, 3]);
    if (d) { const i = d.step - 1; ctx.fillStyle = rgb(PAL.dream); ctx.beginPath(); ctx.arc(x(i), y(im.reward[i] ?? 0), 3.5, 0, 2 * Math.PI); ctx.fill(); }
  }
}
// 월드모델 층의 학습된 가중치 행렬과 은닉 값 벡터는 숫자 무늬에 뜻이 없어서 이름만 쓴 상자로 그린다.
// 관측(o_t, ô_t), 확률·범주(z 격자, 보상 구간 p), 몇 개짜리 값(행동)은 실제 값을 그대로 칠한다
function symbolic(layer) {
  for (const st of layer.steps) for (const it of st.items || []) {
    if (it.values) continue;
    if ((it.t === "mat" && it.m.data) || (it.t === "vec" && (it.kind === "signed" || it.kind === "unit") && it.v.length > 8)) it.sym = true;
  }
  return layer;
}

function renderBrainDetail(s) {
  if (brSel === "brainmap") return;
  // Sensory → Adaptation: 계산 그림 옆에 감각 막대. 그림 폭이 달라지므로 계산 그림보다 먼저 정한다.
  // 칸이 좁으면(520px 미만, 그림 자리가 320px 아래로 줄어듦) 그림이 너무 작아지므로 막대를 두지 않는다
  // 감각 막대 칸(164 + 사이 12)을 옆에 두고도 계산 그림에 290px 이상 남을 때만 보인다
  const side = $("brl-sense"), show = !!side && brSel === "sens" && stepSel.sens === 0 && !!s.obs && $("brain-detail").clientWidth - 176 >= 290;
  if (side) side.hidden = !show;
  if (show) renderSenseSide(s.obs, mode === "real");
  if (dv3) {   // DreamerV3: 아래 칸은 Critic · Actor
    if (!s.wm || !init.explain) { setHTML($("brl-head"), head("World model not loaded", "")); $("brl-canvas").hidden = true; return; }
    renderSteps("br", brSel, symbolic(dv3Layer(s)));
    return;
  }
  renderSteps("br", brSel, brainLayer(s));
}

// 감각 막대: 지금 뇌가 받는 관측 (실제 플레이 o_t, 상상 중 ô_t = 계산 그림 첫 벡터와 같은 값).
// 냄새는 막대 하나에 왼쪽(가운데 → 왼쪽) · 오른쪽(가운데 → 오른쪽), 눈은 왼눈 16칸 · 오른눈 16칸
let senseBars = null;
function renderSenseSide(obs, real) {
  if (!senseBars) {
    const lr = (id, color) => [0, 1].map((side) => {
      const track = document.createElement("div"), fill = document.createElement("div");
      track.className = "track"; fill.className = "fill";
      fill.style.background = rgb(color);
      fill.style[side === 0 ? "right" : "left"] = "0";
      track.appendChild(fill);
      $(id).appendChild(track);
      return fill;
    });
    senseBars = { food: lr("bs-food", PAL.food), co2: lr("bs-co2", PAL.co2) };
  }
  setHTML($("brl-sense-title"), mathHTML(real ? "Sensory input o<sub>t</sub>" : "Imagined input ô<sub>t</sub>"));
  senseBars.food.forEach((f, i) => (f.style.width = `${Math.min(1, obs[i]) * 100}%`));
  senseBars.co2.forEach((f, i) => (f.style.width = `${Math.min(1, obs[2 + i]) * 100}%`));
  // 눈: 왼눈은 바깥 → 앞 순서로 보이게 뒤집어 그린다 (main.js drawEyes와 같은 배치)
  const c = $("bs-eyes"), dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  if (!w || !h) return;
  if (c.width !== Math.round(w * dpr)) c.width = Math.round(w * dpr);
  if (c.height !== Math.round(h * dpr)) c.height = Math.round(h * dpr);
  const ctx = c.getContext("2d"), n = init.n_eye || 16, gap = 6, cw = (w - gap) / (2 * n);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  for (let i = 0; i < 2 * n; i++) {
    const col = i < n ? n - 1 - i : i;
    ctx.fillStyle = shade(PAL.pred, obs[4 + i]);
    ctx.fillRect(col * cw + (i >= n ? gap : 0), 0, cw - 0.8, h);
  }
}

// 마우스: 계산 그림이면 같은 첨자의 행·열·칸을 함께 강조한다
function hover(e) {
  const cv = e.currentTarget;
  const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
  if (cv._placed) {
    const h = hitCompute(cv, px, py);
    cv._hover = h && h.space ? { space: h.space, idx: h.idx } : null;
    drawCompute(cv, cv._spec, cv._maxH);
  }
}
function unhover(e) {
  const cv = e.currentTarget;
  if (cv._placed && cv._hover) { cv._hover = null; drawCompute(cv, cv._spec, cv._maxH); }
}

// 자료를 불러오는 동안: 처음 구조가 Q-learning · DQN이면 월드모델 칸 그림 대신 흐름 그림을 먼저 보인다
// (값은 비어 있다가 setupExplorer 뒤에 채워짐. 지금은 모든 구조가 흐름 그림). 파일 끝에 두어야 OBS_NAME · QNAME이 이미 정해져 있다
function archShown() { return $("arch")?.querySelector("button.on")?.dataset.v; }   // 단계 줄에서 켜진 구조
{
  const a0 = archShown(), left = document.querySelector(".explorer .left");
  if (FLOW_MODE[a0] && left && $("qflow")) {
    left.classList.add("qlmode");
    if (a0 === "ql" || a0 === "dqn") left.classList.add("single");
    showQFlow(true, { obsName: OBS_NAME, actName: QNAME, mode: FLOW_MODE[a0], onFocus: onQFocus });
  }
}
