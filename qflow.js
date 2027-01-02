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
// 값은 모두 실제 값: Q-table · Q-network는 학습한 것 (sim/agents.js, 사용자 2026-12-27)이고, 그 모델이 고른 행동으로 게임이 진행된다. 파일이 없으면 빈 칸.
// 띠나 칸(또는 왼쪽 단계 이름)을 누르면 그림이 왼쪽 빈 자리로 옮겨 가며 가운데 그림이 찌그러지고, 비운 자리에
// 그 부분의 계산 화면(explorer.js 상세 칸: 단계 구조도 · 식 · 행렬 연산)이 뜬다 (focusOn, placeFocus).
// 색 (palette.js, 한 색 = 한 뜻): 감각 = 초록(먹이) · 노랑(CO₂) · 빨강(눈), 걷기 = 주황, 점프 = 자홍, 값의 크기 = 회색 농도
// fly-worldmodel (mode "wm", 사용자 2026-12-26: "파리 두뇌 부분을 작게 만들고 world model이 들어가도록 … 두 모델이 각각 별개의 모델이고
//   상호작용한다는걸"): 위쪽(게임 → 카드 → input o_t)은 Q-learning과 같고, 그 아래를 보라 틀의 월드모델(크게)과
//   오른쪽 청록 틀의 초파리 뇌(작게)가 나눠 쓴다. 두 틀 사이를 지나는 것은 둘뿐: 뇌의 행동 a_{t−1} → 월드모델 h_t,
//   월드모델의 복원 ô_t → 뇌 감각뉴런 (상상할 때). 뇌는 아래(감각) → 위(행동)로 흘러 두 띠가 가로로 곧게 지나간다.
//   뇌는 실제 감각 o_t를 게임 화면에서 따로 받고(오른쪽에서 들어옴), 행동 a_t는 게임 화면 왼쪽의 세 입력으로 나간다.
import { PAL, rgb, shade } from "./palette.js";
import { fScale } from "./compute_view.js";
import { pieces, mathHTML, SUB_DY, SUP_DY } from "./mathtext.js";
import { A_NAME, A_SCALE, signed, actionWord } from "./actions.js";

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
const IN = { cy: 207, cyW: 192, ch: 20, cw: 8, pitch: 9, gg: 7 };   // cyW: fly-worldmodel (가닥 구간을 납작하게, placeIn)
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
//   행동이 나오는 부분 (갈라지는 세 띠 actFan · a_t 칸 actCells · 게임으로 가는 띠의 굵기 rib = 칸 높이의 비율)은 여섯 구조가 같은 모양 · 크기: Q-learning이 기준,
//   두 틀 구조는 자리만 다름 (WA. 사용자 2026-12-27 "qlearning은 원래거 그대로 놔두고 다른것들을 바꿔 위치는 조금 달라도 괜찮아")
const ACT = { y: 596, h: 56, qw: 12, qp: 13, gap: 30, eps: 50, gap2: 34, aw: 16, ah: 12, ap: 14, w0: 1.4, rib: 0.62 };
const A_COL = [PAL.action, PAL.action, PAL.jump];
// 게임 화면 아래의 키보드 모형 (화면 px. 사용자 2027-01-02 "키보드 모형같은걸 만들어서 action이 결정됐을때 그 키를 누르는 느낌으로"):
//   h = 판 높이, below = 게임 화면과의 사이, pad = 판 안쪽 여백, lab = 이름 · 값 글자의 아랫선, ky = 키 윗변, kh = 키 높이 (옆면 side 포함), down = 끝까지 눌렸을 때 내려가는 길이,
//   kw = 키 너비 (판 안쪽 너비의 비율), in · out = 두 키 사이 · 묶음 사이, min = 판의 가장 좁은 너비, fork = 줄이 두 키로 갈라지는 높이
//   큰 화면에서는 그림이 커진 만큼 (kbScale) 모두 함께 커짐
const PORT = { h: 57, below: 8, pad: 9, lab: 15.5, ky: 22, kh: 29, side: 4, down: 3.2, kw: 0.122, in: 5, out: 20, min: 330, fork: 34 };
// 묶음마다 키 [모양, 값의 부호]: 전진 ↑ + · ↓ −, 회전 ← − · → +, 점프 Space (0.5보다 크면)
//   ↑ ↓ ← →를 한 줄로: 진짜 키보드처럼 ↓ 양옆에 ← →를 두면 회전 줄이 전진 줄과 엇갈림
const KEYS = [[["up", 1], ["down", -1]], [["left", -1], ["right", 1]], [["space", 1]]];
const kbScale = (s) => Math.max(1, Math.min(1.6, s / 1.12));
const ARROW = { up: 0, right: 90, down: 180, left: 270 };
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
// Q-learning은 부분을 눌러도 계산 화면을 열지 않음 (사용자 2027-01-01 "qlearning 에서 모델 클릭하면 뜨는 설명하는 칸 일단 없애봐"). true로 바꾸면 다시 켜짐.
//   튜토리얼에서도 같음: 눌러도 안 뜨므로 그림에 노란 표시도 없음 (사용자 2027-01-02 "모델은 이제 클릭해도 안뜨니까 모델에서는 노란색 그냥 없애자")
const QL_PANEL = false;
const noClick = () => R.mode === "ql" && !QL_PANEL;
const clickOf = (part) => (noClick() ? null : CLICK[R.mode][part]);
// 계산 → 또렷하게 남길 부분 (그 계산의 입력 · 띠 · 출력). 나머지는 흐리게 (누른 부분은 늘 또렷)
const LIT = {
  "qobs:0": ["card", "in"], "qdisc:0": ["in", "fb", "chip"], "qdisc:1": ["chip", "cv", "xi"], "qtab:0": ["xi", "tab", "q"], "qtab:1": ["tab"], "act:0": ["q", "qe", "ea"],
  "qenc:0": ["in", "w1", "l1"], "qenc:1": ["l1", "w2", "l2"], "qhead:0": ["l2", "w3", "head", "q"],
};
const NARROW = "(max-width: 1100px)";                                     // style.css와 같은 경계: 이보다 좁으면 게임 칸이 아래로

// ---------- fly-worldmodel 배치 (viewBox 단위, 위쪽 카드 · input 줄은 Q와 같음) ----------
// 사용자 스케치 그대로 (2026-12-26 "이런 느낌으로"): input 줄 바로 아래 월드모델 틀, 그 아래 뇌 틀. 두 틀 모두 input 줄보다 양옆으로 조금 넓다.
//   월드모델: input →(encoder 깔때기)→ 왼쪽 e_t 줄 · 오른쪽 GRU h_t 줄. e_t 아래 사후 z_t (h_t가 오른쪽에서 합류), h_t 아래 사전 ẑ_t.
//            사후에서 왼쪽 아래 r̂_t · v̂_t, 오른쪽 아래 (decoder) ô_t 줄.
//   ô_t 줄 → 틀 경계를 넘어 퍼지며 뇌 감각 줄 → 중간 → 하행 (위 → 아래) → 오른쪽 a_t 세로 3칸 → 게임 화면 아래 세 입력.
//   a_t는 오른쪽 길로 올라가 GRU 오른쪽 끝으로도 들어간다 (a_{t−1}).
//   벡터 이름은 칸 바로 왼쪽 (사용자 2026-12-26 "옆으로", 크기 숫자는 뺌). 256칸 벡터는 DQN 층과 같은 모양 (흰 바탕 + 테두리)
// 틀 색은 explorer.js의 PUR · TEAL과 같음 (보라 = 월드모델, 청록 = 뇌). 띠는 같은 색을 옅게
const PURC = { f: "#F1F0FD", t: "#3C3489", line: "rgba(83,74,183,.3)", c: [83, 74, 183] };
const TEALC = { f: "#EAF7F2", t: "#085041", line: "rgba(15,110,86,.3)", c: [15, 110, 86] };
// 두 틀은 같은 크기 (사용자 2026-12-26 "크기 맞춰줘"), 가운데 CX. 왼쪽 단계 이름(LX) 바로 옆부터, 아래로는 그림 끝까지
//   크게 (사용자 2026-12-27 "더 크게 만들어도 될거같아 위아래로든 옆으로든": 450 × 192 → 516 × 210, 벡터 높이 14 → 16).
//   모든 벡터는 Sensory input의 가운데(CX)를 기준으로 좌우 대칭 (사용자 2026-12-27 "sensory input을 기준삼아 대칭을 맞춰줘 칸 크기를 양옆으로 키워도 좋아"):
//   두 열은 CX에서 같은 거리, 뇌 세 벡터 · 두 틀도 가운데가 CX. 왼쪽 여백 (이름 자리) = 오른쪽 여백 (행동이 나오고 a_{t−1}이 들어오는 자리)
//   줄마다 [이름][칸]: 이름은 칸 바로 왼쪽에 오른쪽 맞춤 (DQN 단계 이름처럼, lab만큼 띄움). 칸 = 왼쪽 열 [c0, e0] · 오른쪽 열 [c1, e1] (ô_t도 오른쪽 열).
//   뇌 세 벡터 = [c0, e1] (두 열 전체). 띠는 늘 벡터의 양끝에 꼭 맞게 닿는다
const WG = { c0: CX - 198, e0: CX - 27, c1: CX + 27, e1: CX + 198, lab: 6 };
const WMF = { x: CX - 262, y: 218, w: 524, h: 210 };                           // 월드모델 틀
const BRF = { x: CX - 262, y: 442, w: 524, h: 210 };                           // 뇌 틀 (두 틀 사이 14)
const RW = { a: 250, b: 314, vh: 16 };                                     // e_t · h_t 벡터 윗변, z_t · ẑ_t 벡터 윗변, 벡터 높이
const HD = { y: 370, h: 20, r: [-44, 44].map((d) => (WG.c0 + WG.e0) / 2 + d), tip: 372 };   // ô_t 줄 윗변 · 높이 (칸은 오른쪽 열), r̂ · v̂ 띠가 모이는 점의 x (왼쪽 열 가운데에서 같은 거리) · y = tip
// 뇌 세 벡터: 감각 · 중간 · 하행의 윗변. 높이 · 모양은 월드모델 벡터와 같음 (사용자 2026-12-26 GRU · Prior를 가리키며 "이런 칸 느낌으로")
//   n = 벡터마다 칸 수 (뉴런이 더 많으므로 칸 하나 = 뉴런 몇 개의 평균 발화율, makeBins)
//   중간은 뉴런이 가장 많아 칸 수를 두 배로: 같은 크기 칸 256개씩 두 줄 (mr줄, 줄 사이 1. 사용자 2026-12-26 "늘이는게 아니라 칸 수를 두배로"). 벡터 사이 간격 42.5, 틀 위아래 여백 30으로 같음
const BR = { sy: 472, my: 530.5, dy: 606, h: RW.vh, mr: 2, mh: 2 * RW.vh + 1, n: 256 };
// a_t 세로 3칸 (뇌 틀 안 오른쪽 여백, 하행 벡터와 가운데 맞춤). 칸 크기 · 간격 · 갈라지는 띠의 길이는 Q-learning과 같음 (ACT)
//   x0 = 하행 벡터 상자의 오른쪽 변 (세 띠가 가늘게 나오는 곳), rw = 게임으로 가는 띠와 a_{t−1} 길의 굵기 (사용자 2026-12-26 "두 선 두께 맞추고 gru들어가는 부분에서 좁아지도록")
//   a_{t−1} 길: 게임으로 가는 띠에서 위로 갈라져 → 길 x(lane, 띠 가운데)로 곧게 올라가 → 둥근 모서리 (안쪽 반지름 r) → 간격 p로 나란히 → 가늘게 좁아지며 GRU 벡터의 오른쪽 변으로.
//   좁아지며 들어가는 모양 = 행동이 나오는 모양 (actFan)과 같음: 길이 gap2 · 곡선 · 끝의 굵기 w0와 간격 · 위아래 순서. 칸은 없음
//   (사용자 2026-12-27 "3개 칸은 만들필요 없어 그냥 좁아지면서 들어가는 느낌이 나오는 느낌이랑 똑같았으면"). 순서가 같으려면 위 칸(전진)이 바깥 길, 아래 칸(점프)이 안쪽 길
const WA = { x0: WG.e1 + 2, x: WG.e1 + 2 + ACT.gap2, w: ACT.aw, h: ACT.ah, p: ACT.ap, rw: ACT.ah * ACT.rib, lane: [52, 41, 30].map((d) => WG.e1 + 2 + ACT.gap2 + ACT.aw + d), r: 5 };
WA.yc = BR.dy + BR.h / 2;
WA.y = (i) => WA.yc - WA.h / 2 + (i - 1) * WA.p;
// 행동이 나오는 부분의 그림 (여섯 구조가 같이 씀). (x0, yc)에서 가는 세 띠(w0, 1만큼씩 띄워 쌓임)가 펼쳐지며 굵어져 a_t 칸 하나하나의 높이로 칸 왼쪽 변에 꼭 맞게. 색 = 그 행동의 색
//   flat = 흰 바탕 위 0.45와 같은 색이지만 불투명: 두 틀 구조에서 틀 테두리가 띠에 비치지 않게
const flat = (c, a = 0.45) => rgb(c.map((v) => Math.round(v * a + 255 * (1 - a))));
function actFan(g, x0, yc, x1, yTop, col) {
  const hw = ACT.w0 / 2;
  return A_COL.map((k, i) => { const c = yc + (i - 1) * (ACT.w0 + 1); return el("path", { class: "qf-glow", d: hband(x0, c - hw, c + hw, x1, yTop(i), yTop(i) + ACT.ah), fill: col(k) }, g); });
}
// a_t 칸: 게임 입력 키와 같은 눈금 (가운데 0에서 +는 오른쪽, −는 왼쪽으로 차는 막대)
const actCells = (g, x, yTop) => A_COL.map((c, i) => {
  const e = el("rect", { x, y: yTop(i), width: ACT.aw, height: ACT.ah, rx: 1.5, fill: BLANK, stroke: rgb(c, 0.7), "stroke-width": 1, "data-a": i }, g), m = x + ACT.aw / 2;
  const bar = el("rect", { class: "qf-abar", x: m, y: yTop(i) + 0.9, width: 0, height: ACT.ah - 1.8, fill: rgb(c), "pointer-events": "none" }, g);
  const zero = el("path", { d: `M${m},${yTop(i) + 0.5}V${yTop(i) + ACT.ah - 0.5}`, stroke: rgb(c, 0.55), "stroke-width": 0.7, "pointer-events": "none", visibility: "hidden" }, g);
  return { e, bar, zero, m };
});
// 행동이 정해지는 모습 (사용자 2027-01-02 "action설정되는게 저 네모에만 표시되는게 아쉬워 직관적으로 action이 설정되는게 잘 드러났으면"):
//   갈라지는 띠 → a_t 칸 → 게임으로 가는 띠 → 게임 입력 키가 한 길로 함께 켜진다. 길의 진하기 = 이번 스텝에 그 행동이 하는 일의 크기 (방향은 칸 · 키의 막대가 보임).
//   하는 일: 전진 · 회전은 |값|, 점프는 뛰는지 (0.5보다 큰지). 값이 없으면 (DreamerV3) 모두 none
const does = (i, v) => (i === 2 ? +(v > 0.5) : Math.min(1, Math.abs(v || 0)));
const TONE = { none: 0.45, lo: 0.15, hi: 0.88 };
//   부호가 sign인 키가 눌리는 깊이 0 ~ 1 (값이 클수록 깊게: 연속 값)
const press = (i, sign, v) => (v == null || (i < 2 && v * sign <= 0) ? 0 : does(i, v));
const tone = (a, i) => (a ? TONE.lo + (TONE.hi - TONE.lo) * does(i, a[i]) : TONE.none);
//   켜질 때는 바로, 꺼질 때는 천천히 (한 스텝뿐인 점프도 눈에 남게). v = 세기 (클수록 켜짐)
function glow(e, i, v, set) {
  if (e._g === v) return;
  e.style.transitionDuration = v > (e._g ?? 0) ? "0ms" : i === 2 ? "900ms" : "280ms";
  e._g = v;
  set(v);
}
//   a = 이번 스텝의 행동 a_t, prev = a_{t−1} (두 틀 구조에서 월드모델로 올라가는 길)
function paintAct(a, prev) {
  R.act = a ?? null;
  const wm = framed(), fan = wm ? R.fanW : R.fanQ, cells = wm ? R.wf.a : R.qa;
  for (let i = 0; i < 3; i++) {
    const s = tone(a, i), c = cells[i], v = a ? Math.max(-1, Math.min(1, a[i] || 0)) : 0, w = Math.abs(v) * (ACT.aw / 2 - 0.9);
    glow(R.ribs[i], i, s, (o) => R.ribs[i].setAttribute("stroke", flat(A_COL[i], o)));
    for (const b of R.forks[i]) {   // 두 키로 갈라진 가지: 눌리는 키 쪽만 켜짐 (켜진 것이 위에)
      const on = press(i, b.sign, a?.[i]);
      glow(b.e, i, a ? TONE.lo + (TONE.hi - TONE.lo) * on : TONE.none, (o) => b.e.setAttribute("stroke", flat(A_COL[i], o)));
      if (on > 0 && b.e.nextSibling) b.e.parentNode.append(b.e);
    }
    glow(fan[i], i, s, (o) => fan[i].setAttribute("fill", wm ? flat(A_COL[i], o) : rgb(A_COL[i], o)));
    c.bar.setAttribute("x", (v < 0 ? c.m - w : c.m).toFixed(2));
    c.bar.setAttribute("width", w.toFixed(2));
    c.bar.classList.toggle("idle", i === 2 && !does(2, v));
    c.zero.setAttribute("visibility", a ? "visible" : "hidden");
    setFill(c.e, a ? "#fff" : BLANK);
  }
  for (const L of R.lanes) glow(L.path, L.i, tone(prev, L.i), (o) => { L.path.setAttribute("fill", flat(A_COL[L.i], o)); L.stub?.setAttribute("fill", flat(A_COL[L.i], o)); });
  paintPorts();
}
// ---------- 같은 두 틀을 쓰는 다른 구조 (사용자 2026-12-26 "다른 모델들도 지금 느낌으로") ----------
// "wm" fly-worldmodel · "noh" h_t 없는 월드모델 · "noz" z_t 없는 월드모델 · "dv3" DreamerV3. 틀 · 뇌 · a_t · 게임과 오가는 띠의 자리는 모두 같다 (buildWM)
export const FRAMED = ["wm", "noh", "noz", "dv3"];
const framed = (m = R.mode) => FRAMED.includes(m);
// without z: 벡터가 한 줄뿐이라 e_t · h_t는 가운데(CX)에 [x0, x1], Heads (r̂ · v̂ · ô_t)는 다른 구조와 같은 자리
//   (사용자 2026-12-27 "이거 위치만 중앙으로 옮기고 head는 그대로 둬줘")
const NZ = { x0: CX - (WG.e0 - WG.c0) / 2, x1: CX + (WG.e0 - WG.c0) / 2 };
const SHOW_RV = false;   // r̂_t · v̂_t 이름 아래의 숫자 (사용자 2026-12-27 "밑에 값도 일단 없애줘"). 값은 풍선 도움말에 있음
// DreamerV3: GRU가 가장 커서 (2,048) 칸을 두 줄로 (a = 윗변, e_t는 아랫변을 맞춤), b = z_t · ẑ_t 줄, r · tip = r̂ · ĉ 띠가 모이는 점의 x · y,
//   sx · s = 다시 그린 화면 x̂_t (정사각형, 왼쪽 열 한가운데, r̂ · ĉ는 그 양옆. 아랫변 = tip + 2: 세 이름이 한 줄에), tr = [h_t; z_t] 줄기 [z | h]의 x (가운데 CX), ty = z가 줄기에 닿는 높이,
//   fy = 줄기가 Critic · Actor로 갈라지기 시작하는 높이, vx = v̂_t 띠가 모이는 점 (Critic 왼쪽, a_t와 마주 봄)
const D3 = { a: 238, b: 318, tip: 402, r: [-58, 58].map((d) => (WG.c0 + WG.e0) / 2 + d), sx: (WG.c0 + WG.e0) / 2 - 20, s: 40, tr: [CX - 8.5, CX, CX + 8.5], ty: 371, fy: 434, vx: WG.c0 - 29 };
const CLICK_WM = {
  card: ["qobs", 0], in: ["qobs", 0], oe: ["enc", 0], enc: ["enc", 0], gru: ["gru", 0], ah: ["gru", 0],
  ez: ["zpost", 0], hz: ["zpost", 0], post: ["zpost", 0], hp: ["zprior", 0], prior: ["zprior", 0],
  zr: ["rew", 0], rew: ["rew", 0], zv: ["ret", 0], ret: ["ret", 0], zd: ["dec", 0], dec: ["dec", 0],
  ds: ["sens", 0], sens: ["sens", 0], sm: ["mid", 0], mid: ["mid", 0], md: ["dn", 0], dn: ["dn", 0], da: ["dn", 0], act: ["dn", 0],
};
CLICK.wm = CLICK_WM;
CLICK.noh = { ...CLICK_WM, zp: ["zprior", 0], ah: ["zprior", 0] };        // [z_{t−1}; a_{t−1}]는 Prior의 입력
CLICK.noz = { ...CLICK_WM, eh: ["gru", 0] };
CLICK.dv3 = { ...CLICK_WM, card: ["enc", 0], zc: ["con", 0], con: ["con", 0], hs: ["crit", 0],
  k1: ["crit", 0], k12: ["crit", 1], k2: ["crit", 1], k23: ["crit", 2], k3: ["crit", 2], kv: ["crit", 3],
  p1: ["pi", 0], p12: ["pi", 1], p2: ["pi", 1], p23: ["pi", 2], p3: ["pi", 2], da: ["pi", 3], act: ["pi", 3] };
// 계산 → 또렷하게 남길 부분 (단계와 상관없이 칸 키로). 머리들은 [h_t; z_t]를 읽으므로 GRU도
Object.assign(LIT, {
  qobs: ["card", "in"], enc: ["in", "oe", "enc"], gru: ["gru", "ah", "act"], zpost: ["enc", "ez", "gru", "hz", "post"],
  zprior: ["gru", "hp", "prior"], dec: ["post", "gru", "zd", "dec"], rew: ["post", "gru", "zr", "rew"], ret: ["post", "gru", "zv", "ret"],
  sens: ["dec", "ds", "sens"], mid: ["sens", "sm", "mid"], dn: ["mid", "md", "dn", "da", "act"],
});
// 구조마다 다른 것 (없으면 위의 것)
const LIT_M = {
  noh: { zpost: ["enc", "ez", "zp", "ah", "hz", "post"], zprior: ["zp", "ah", "act", "hp", "prior"], dec: ["post", "zd", "dec"], rew: ["post", "zr", "rew"], ret: ["post", "zv", "ret"] },
  noz: { gru: ["enc", "eh", "gru", "ah", "act"], dec: ["gru", "zd", "dec"], rew: ["gru", "zr", "rew"], ret: ["gru", "zv", "ret"] },
  dv3: { enc: ["card", "oe", "enc"], con: ["post", "gru", "zc", "con"],
    "crit:0": ["post", "gru", "hs", "k1"], "crit:1": ["k1", "k12", "k2"], "crit:2": ["k2", "k23", "k3"], "crit:3": ["k3", "kv"],
    "pi:0": ["post", "gru", "hs", "p1"], "pi:1": ["p1", "p12", "p2"], "pi:2": ["p2", "p23", "p3"], "pi:3": ["p3", "da", "act"] },
};
export const WF_BRAIN = ["sens", "mid", "dn"];                             // 뇌 칸 (계산 화면은 아래 상세 칸 .half.br)
// 값 색: 계산 화면(compute_view.js)과 같은 눈금. 부호 있는 값 = symlog 회색(음수 밝음 · 0 중간 · 양수 진함), 0~1 값 = 옅은 회색 → 진함
const LIGHT = [250, 250, 251];
const sgn = (v) => shade(PAL.real, 0.5 + 0.46 * fScale(v), LIGHT);
const unitC = (v) => shade(PAL.real, 0.92 * Math.min(1, Math.max(0, v || 0)));

// ---------- SVG 도우미 ----------
function el(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent?.appendChild(e);
  return e;
}
// "ξ_t", "Q(ξ_t, ·)", "ξ_{t+1}" 같은 아래첨자와 "x^Q_1" 같은 위첨자를 tspan으로, 수학 기호는 이탤릭으로 (mathtext.js)
function setSub(t, s) {
  t.textContent = "";
  const size = +t.getAttribute("font-size") || 12;
  for (const p of pieces(s)) {
    const ts = el("tspan", p.it ? { "font-style": "italic" } : {}, t);
    if (p.mode !== "base") { ts.setAttribute("baseline-shift", f1(p.mode === "sub" ? -SUB_DY * size : SUP_DY * size)); ts.setAttribute("font-size", "72%"); }
    ts.textContent = p.t;
  }
  return t;
}
function text(parent, x, y, s, o = {}) {
  const t = el("text", { x, y, "text-anchor": o.a || "start", "font-size": o.size || 12, "font-weight": o.w || 400, fill: o.fill || INK }, parent);
  return setSub(t, s);
}
const sub = (s) => String(s).replace(/_\{([^}]*)\}/g, "<sub>$1</sub>").replace(/_(.)/g, "<sub>$1</sub>").replace(/\^(.)/g, "<sup>$1</sup>");
const f1 = (v) => v.toFixed(1);
const put = (e, attrs) => { for (const k in attrs) e.setAttribute(k, typeof attrs[k] === "number" ? +attrs[k].toFixed(3) : attrs[k]); };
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
  for (const q of p._under ?? []) setD(q, d);   // 튜토리얼의 노란 바탕 (bandMark)도 함께
}

// ---------- 풍선 도움말 (explorer.js와 같은 .flow-tip 모양) ----------
let tipEl = null;
// under: 풍선이 가리면 안 되는 것이 위에 있을 때 { y: 그 아래쪽 끝, x: 오른쪽 끝, top } → 그 아래에, 자리가 없으면 오른쪽 옆에
function showTip(e, html, under) {
  if (!tipEl) { tipEl = document.createElement("div"); tipEl.className = "flow-tip"; document.body.appendChild(tipEl); }
  if (html != null) tipEl.innerHTML = html;
  tipEl.hidden = false;
  const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
  let x = e.clientX + 14, y = e.clientY + 16;
  if (x + w > innerWidth - 4) x = e.clientX - w - 10;
  if (y + h > innerHeight - 4) y = e.clientY - h - 10;
  if (under) {
    y = under.y + 10;
    if (y + h > innerHeight - 4) { x = Math.min(under.x + 12, innerWidth - w - 4); y = under.top - h - 24; }
  }
  tipEl.style.left = `${Math.max(4, x)}px`;
  tipEl.style.top = `${Math.max(4, y)}px`;
}
function hideTip() { if (tipEl) tipEl.hidden = true; }
const tipHTML = (name, dim, note) => `<div><b>${mathHTML(name)}</b>${dim ? ` <span class="dm">(${dim})</span>` : ""}</div>${note ? `<div class="d">${mathHTML(note)}</div>` : ""}`;
// 행동 한 칸의 풍선 (a_t 칸 · 게임 입력, 모든 구조가 같은 글): 지금 값 → 파리가 하는 일, 그 아래 값의 뜻 (actions.js). i = 0 전진 · 1 회전 · 2 점프
const actTip = (i, v, name = `a<sub>t</sub>[${i}] · ${A_NAME[i]}`, more = "") => tipHTML(`${name}${v == null ? "" : ` = ${signed(v)}`}`, "", `${v == null ? "" : `this step the fly ${actionWord(i, v)}<br>`}${A_SCALE[i]}${more}`);
// html: 글 또는 (마우스가 올라간 요소 → 글) 함수. 함수면 움직일 때마다 다시 만든다 (값이 바뀌는 칸)
//   튜토리얼 동안에는 뜨지 않음: 설명은 튜토리얼 풍선 하나만 (사용자 2027-01-02 "튜토리얼 상태에서 마우스 올렸을때 저 툴팁같은거 안뜨도록"). 글 함수는 그대로 부름 (DQN의 가중치 선은 튜토리얼에서도 보임)
function tipOn(node, html, under) {
  const get = (e) => (typeof html === "function" ? html(e.target) : html);
  // 칸 사이 틈(.qf-hit)에서는 보이던 풍선을 그대로 (칸을 지날 때 깜빡이지 않게)
  const on = (e) => { if (e.target.classList?.contains("qf-hit")) return; const h = get(e); if (h && !R?.tut) showTip(e, h, under?.()); else hideTip(); };
  node.addEventListener("mouseover", on);
  node.addEventListener("mousemove", on);
  node.addEventListener("mouseleave", hideTip);
}

// ---------- 켜고 끄기 ----------
let host = null, R = null;
const opts = { obsName: (i) => `o_t[${i}]`, actName: (k) => `action ${k}`, mode: "ql" };
const ARIA = {
  ql: "Q-learning: the game's senses are read out, flattened into 36 values, turned into one of 72 discrete states, which picks a column of the Q-table; the chosen action's forward, turn and jump go back into the game",
  dqn: "DQN: the same flow as Q-learning, but the hand-made features, the 72 discrete states and the Q-table are replaced by a neural network (36 → 256 → 256 → 18 Q values); the Q head uses all of φ_t instead of one column of the table",
  wm: "fly-worldmodel: two separate models. The world model encodes the senses into e_t, keeps a memory h_t, picks a discrete state z_t and predicts reward, value and the senses back (ô_t). The fruit fly's connectome brain turns senses into the action a_t. The brain's action feeds the world model's memory, and while imagining, the world model's ô_t replaces the brain's senses",
  noh: "World model without h: the same two models as fly-worldmodel, but the world model has no memory h_t. Only the last state and action, z_{t−1} and a_{t−1}, reach the posterior and the prior. The fly brain below chooses the actions",
  noz: "World model without z: the encoder output e_t and the last action a_{t−1} go straight into the GRU memory h_t, and the heads read h_t alone. There is no posterior and no prior. The fly brain below chooses the actions",
  dv3: "DreamerV3: the game screen x_t (64 by 64 pixels) goes through a CNN encoder into e_t; a large GRU keeps h_t; a posterior and a prior give z_t; heads predict the reward, whether the episode continues, and the screen. A learned Critic and Actor read h_t and z_t in place of a fly brain, and the Actor's action a_t goes to the game and back into the GRU. Structure only, not trained",
};
// 두 틀 구조의 제목 · 그 아래 한 줄 · 아래 틀 이름 (build의 R.ttl …)
const NAMES = {
  wm: ["fly-worldmodel", "world model + fly brain", "Fly brain"],
  noh: ["Without h", "no memory h_t, only z_t", "Fly brain"],
  noz: ["Without z", "no uncertain state z_t", "Fly brain"],
  dv3: ["DreamerV3", "world model + Actor · Critic", "Actor · Critic"],
};

// Q-learning ↔ DQN ↔ 두 틀 구조: 같은 그림에서 가운데 부분만 겹쳐 바뀐다 (style.css .qf-only-ql / -dqn / -q / -wm).
//   두 틀 구조끼리는 다른 부분만 (.qf-m: data-ms에 이 구조가 없으면 qf-away)
function setMode(m) {
  R.mode = m === "dqn" || framed(m) ? m : "ql";
  weightLines(null);
  const wm = framed();
  R.svg.classList.toggle("qf-dqn", R.mode === "dqn");
  R.svg.classList.toggle("qf-wm", wm);
  R.svg.classList.toggle("qf-noclick", noClick());
  R.svg.classList.toggle("qf-dv3", R.mode === "dv3");   // Sensory input 카드 속 · 36가닥 · input 칸 → 화면 그림 x_t
  // Q-learning / DQN(wm = false): only parts outside the framed picture (the card's x_t); the rest fades out whole with it
  for (const g of R.svg.querySelectorAll(".qf-m")) if (wm || !g.closest(".qf-only-wm")) g.classList.toggle("qf-away", !g.dataset.ms.split(" ").includes(R.mode));
  if (wm) {
    NAMES[R.mode].forEach((s, i) => setSub(R.ttl[i], s));
    updateWM(R.wx);   // 이 구조에 있는 값만 (멈춘 게임에서도 바로)
  }
  R.svg.setAttribute("aria-label", ARIA[R.mode]);
  // 찌그러지는 축 · 그림 오른쪽 끝: 두 틀 구조는 두 틀 왼쪽 끝 ~ a_{t−1} 길까지 (찌그러지면 글자는 숨음)
  R.sqx = wm ? WMF.x + 5 : R.vx0 - 5;   // +5: 찌그러진 카드가 왼쪽 위 제목 · 부제목에 닿지 않게
  R.sqr = wm ? WA.lane[0] + 8 : R.vx1 + 5;
  R.stage.style.transformOrigin = `${f1(R.sqx)}px 0px`;
  placeIn(wm ? IN.cyW : IN.cy);
  placeHL();
}

// input 줄 높이: fly-worldmodel은 카드 → input 가닥이 퍼지는 구간을 납작하게 (사용자 2026-12-26 "조금만 납작하게 해서 공간 확보").
//   Q-learning · DQN은 그대로 (IN.cy). 퍼지는 회색 · 36가닥 · input 칸 · 왼쪽 "input" 이름을 함께 옮긴다
function placeIn(cy) {
  if (R.inY === cy) return;
  R.inY = cy;
  const eB = ENC.y + ENC.h, eM = (eB + cy) / 2, x0 = ENC.x, x1 = ENC.x + ENC.w, inL = R.cellX[0], inR = R.cellX[35] + IN.cw;
  R.spread.setAttribute("d", `M${x1},${eB} C${x1},${eM} ${inR},${eM} ${inR},${cy} H${inL} C${inL},${eM} ${x0},${eM} ${x0},${eB} Z`);
  const fy0 = CARD.y + CARD.h, hw = FIB.w0 / 2;
  R.fibers.forEach((p, i) => {
    const xf = CARD.x + 10 + ((i + 0.5) * (CARD.w - 20)) / 36, xl = R.cellX[i], xr = xl + IN.cw;
    p.setAttribute("d", `M${f1(xf - hw)},${fy0} V${eB} C${f1(xf - hw)},${eM} ${f1(xl)},${eM} ${f1(xl)},${cy}`
      + ` H${f1(xr)} C${f1(xr)},${eM} ${f1(xf + hw)},${eM} ${f1(xf + hw)},${eB} Z`);
  });
  for (const c of R.cells) c.setAttribute("y", cy);
  R.inLab.setAttribute("transform", cy === IN.cy ? "" : `translate(0 ${cy - IN.cy})`);
}

// 영역 테두리: Q-learning에서만 고른 상태의 열을 감싼다 (첫 관측 전에는 숨김).
// DQN에는 테두리가 없다 (사용자 요청 2026-12-06 "윤곽 없애줘"): 흐려져 사라지고, 열 자리는 계속 따라가 둔다
function placeHL() {
  if (R.xi >= 0) R.hl.style.transform = `translate(${(R.vx0 + R.xi * VEC.cw).toFixed(2)}px, 0px)`;
  R.hl.style.opacity = R.mode === "ql" && R.xi >= 0 ? "" : "0";
}

// 게임 화면에 준 위치 · 크기를 되돌린다 (explorer.js fitGame이 다시 맞춤)
function releaseGame() {
  const g = document.getElementById("game");
  if (g) { g.style.marginTop = ""; g.style.width = ""; g.style.marginLeft = ""; g.style.marginRight = ""; }
}

// 흐름 그림을 켠다 (o.mode = "ql" | "dqn" | "wm" | "noh" | "noz" | "dv3"). 처음 켤 때 그림을 만든다
// o.onFocus({ key, step } | null): 부분을 눌러 계산 화면을 열거나 닫을 때 (explorer.js가 상세 칸을 띄움)
// o.instant: 처음 화면을 정할 때처럼 움직임 없이. 아니면 보이는 구조가 바뀔 때 옛 그림이 새 그림으로 스르르 바뀜 (morph)
export function showQFlow(on, o = {}) {
  host ??= document.getElementById("qflow");
  if (!host) return;
  Object.assign(opts, o);
  if (R) paintNets();
  if (R?.focus && (!on || opts.mode !== R.mode)) unfocus();   // 구조를 바꾸면 계산 화면을 닫고 그림을 편다
  host.hidden = !on;
  if (on && !R) build();
  if (!R) return;
  if (o.now?.obs) R.wx = o.now;
  const from = on && R.visible && !o.instant && !still() && opts.mode !== R.mode ? snap() : (stopMorph(), null);
  R.visible = on;
  if (on) setMode(opts.mode);
  if (from) morph(from);
  R.linkKey = "";
  if (on) requestAnimationFrame(() => { layoutLinks(); if (from) morphLinks(from); });   // 칸 배치가 바뀐 뒤에 잰다
  else { R.link.style.display = "none"; hideTip(); releaseGame(); }
}

// ---------- 눌러서 계산 보기 ----------
// 부분을 누르면: 가운데 그림이 찌그러지고(qf-focus), 그 계산과 이어진 부분만 또렷하게, 게임과 오가는 띠는 숨김
function focusOn(key, step, part) {
  stopMorph();
  R.focus = { key, step, part };
  weightLines(null);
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
  const k = R.focus.key, ks = `${k}:${R.focus.step}`, L = LIT_M[R.mode] || {}, on = new Set(L[ks] || L[k] || LIT[ks] || LIT[k] || []);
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

// ---------- 단계별 튜토리얼 (tutorial.js) ----------
// 부분 묶음(data-tut: title · band · card · vec · feat · state · table · q · act · out)을 하나씩 보이고 지난 묶음은 흐리게.
//   st = null: 튜토리얼 끝 (모두 보통). st.show: 보일 묶음. 지금 설명하는 것 말고는 흐리게 하는 일은 tutLight.
//   st.order: 이번에 새로 나타나는 묶음을 이 순서대로 (한 덩어리 안에서 위 → 아래 흐름이 읽히게). 연결은 흐르는 쪽으로 자라 나옴 (tutDraw)
export function tutQFlow(st) {
  if (!R) return;
  R.tut = !!st;
  R.tutOut = !!st?.show.includes("out");
  if (!st) R.demo = R.demoAll = null;
  R.link.classList.toggle("qf-demo", !!st);   // 시범은 값이 끊김 없이 바뀌므로 움직임을 덧붙이지 않음
  paintPorts();
  host.classList.toggle("qf-tut", !!st);
  if (st) stopMorph(); else stopGrow();
  if (st && R.focus) unfocus();
  hideTip();
  if (st && R.mode === "dv3") drawScreen();   // x_t: 게임이 멈춰 있으므로 이 단계의 게임 화면을 다시 읽음 (소개 단계의 빈 화면이 남지 않게)
  const all = [...R.svg.querySelectorAll("[data-tut]"), ...R.link.querySelectorAll("[data-tut]")];
  for (const e of all) { e.style.transitionDelay = ""; e._grow = 0; }
  // 숨김을 풀기 전에: 크기를 재면(getBBox) 그때까지 바뀐 것이 화면에 반영되므로, 늦게 나타날 것의 delay를 먼저 정한다
  if (st?.order && !still()) tutDraw(all.filter((e) => e.classList.contains("tut-hide") && st.show.includes(e.dataset.tut) && inMode(e)), st.order);
  for (const e of all) e.classList.toggle("tut-hide", !!st && !st.show.includes(e.dataset.tut));
}
// 지금 설명하는 묶음(keys)만 또렷하고 나머지 묶음은 흐리게 (null = 모두 또렷). "at" = a_t 세 칸과 이름만, "port0 · 1 · 2" = 게임 입력 세 칸 (묶음 "ports") 가운데 하나
const lights = (e, keys) => keys.includes(e.dataset.tut) || (keys.includes("at") && e.dataset.tut === "act" && e.matches('.qf-cells, [data-part="act"]')) || (!!e.dataset.port && keys.includes(`port${e.dataset.port}`)) || (e === R.kb && keys.some((k) => k.startsWith("port")));
export function tutLight(keys) {
  if (!R) return;
  for (const e of [...R.svg.querySelectorAll("[data-tut]"), ...R.link.querySelectorAll("[data-tut]")]) e.classList.toggle("tut-fade", !!keys && !lights(e, keys));
}
// 행동 하나의 키 묶음에 값 v를 (null = 이름만): 부호에 맞는 키가 값의 크기만큼 깊이 눌리고 그 행동의 색으로 진해진다. 방향은 어느 키가 눌렸는지로 보임
//   (사용자 2027-01-02 "그 키를 누르는 느낌으로". 전에는 가운데 0에서 좌우로 차는 막대)
function setPort(k, v, show = signed) {
  const p = R.ports[k], on = v != null;
  p.val.textContent = on ? `\u2002${show(v)}` : "";
  p.g.classList.toggle("live", on);
  for (const key of p.keys) {
    const s = press(k, key.sign, v);
    glow(key.top, k, s, () => {
      key.top.style.transform = `translateY(${(PORT.down * (R.ku ?? 1) * s).toFixed(2)}px)`;
      key.face.setAttribute("fill", flat(A_COL[k], TONE.hi * s));
      key.face.setAttribute("stroke", mix(KEY_EDGE, A_COL[k], Math.min(1, 2 * s)));
      key.base.setAttribute("fill", mix(KEY_SIDE, A_COL[k].map((c) => c * 0.7), s));
    });
  }
}
const KEY_EDGE = [201, 206, 216], KEY_SIDE = [185, 191, 203];   // 눌리지 않은 키의 테두리 · 옆면
const mix = (a, b, t) => rgb(a.map((v, j) => Math.round(v + (b[j] - v) * t)));
// 키에 보일 값: 튜토리얼의 시범 (demo 하나 · demoAll 셋) > 이번 스텝의 행동 (튜토리얼에서는 게임으로 가는 띠가 나온 뒤부터) > 이름만
function paintPorts() {
  const { demo: d, demoAll: D } = R, a = R.tut && !R.tutOut ? null : R.act;
  R.ports.forEach((_, k) => (D ? setPort(k, D[k], keyText) : d ? setPort(k, k === d[0] ? d[1] : null) : setPort(k, a ? a[k] : null)));
}
// 행동 시범 (sim/demo_scenes.js SWEEP)의 지금 값을 게임 입력 칸에. i = null이면 시범 끝
const keyText = (v) => signed(v, Math.abs(v - Math.round(v)) < 0.05 ? 0 : 1);
export function tutPort(i, v) {
  if (!R) return;
  R.demo = i == null ? null : [i, v];
  paintPorts();
}
// 예시 게임: 이번 스텝의 행동 값을 세 칸 모두에 (null = 끝)
export function tutPorts(a) {
  if (!R) return;
  R.demoAll = a;
  R.demo = null;
  paintPorts();
}
// Q-table이 배우는 동안의 모습 (sim/agents.js history): q = 72 × 18, NaN = 아직 만나지 않은 상태 (빈 칸). null = 다 배운 표
export function tutLearn(q) {
  const T = opts.agents?.ql?.net;
  if (!R || !T) return;
  const data = q ?? T.shown.data;
  R.tab.forEach((e, j) => { const v = data[(j % QL.n) * TAB.rows + Math.floor(j / QL.n)]; setFill(e, Number.isNaN(v) ? BLANK : sgn(v)); });
}
// 지금 그림에 보이는 값 (튜토리얼의 식 아래 "지금" 줄): 감각 o_t, 학습한 모델이 고른 것 (Q 18개 · 번호 k …), seen = 학습할 때 만난 상태인지
export const tutNow = () => (R?.obs ? { obs: Array.from(R.obs), agent: R.ag ?? null, seen: R.ag?.xi == null || !!opts.agents?.ql?.net.visits[R.ag.xi] } : null);
// 튜토리얼에서 부분을 누른 것처럼 계산 화면을 연다 (튜토리얼 중에는 표시한 부분만 누를 수 있음). 닫기는 다음 tutQFlow · blurQFlow
export function tutFocus(key, step, part) {
  if (!R) return;
  focusOn(key, step, part);
}
// 누를 수 있는 부분 표시 (사용자 2026-12-24: Transformer Explainer처럼 튜토리얼 때 노란색으로): 글자 뒤 형광펜 바탕.
//   형광펜은 옅은 레몬색 (CO₂의 진한 노랑과 구분), 튜토리얼 동안만. 돋보기 그림은 뺌 (사용자 2027-01-01 "+돋보기 없애줘"). explorer.js도 이 함수를 씀
//   t = 글자(그 뒤에 바탕) 또는 묶음 g(맨 앞 자식으로 바탕: 묶음과 함께 숨고 흐려짐). pad = 바탕 여백
export function tutMark(t, pad = 4) {
  const bb = t.getBBox(), g = t.tagName === "g";
  if (!bb.width) return [];
  const r = el("rect", { class: "tut-mark", x: f1(bb.x - pad), y: f1(bb.y - pad / 2 - 0.5), width: f1(bb.width + 2 * pad), height: f1(bb.height + pad + 1), rx: 3 });
  (g ? t : t.parentNode).insertBefore(r, g ? t.firstChild : t);
  return [r];
}
// 이 흐름 그림에서 표시할 부분 (설명 풍선의 "Click →" 줄과 같은 것): card = 카드 제목, vec · feat · state · table = 왼쪽 줄 이름,
//   q = Q 값 줄 (이름이 없어 칸 줄 자체), act = "action" 줄 이름. 표시한 묶음(같은 data-tut)은 튜토리얼 중에도 누를 수 있다.
//   any = 모두 누를 수 있음 (모두 보이는 단계)
// 연결 (띠)도 누를 수 있으므로 노랗게 (사용자 2026-12-27 "여기도 튜토리얼에서 노란색으로 칠해야지 다른 모델들도 똑같이"): 띠와 같은 모양을 뒤에 깔고 가장자리로 조금 내밂 (칸의 노란 테두리처럼).
//   회색 · 보라 · 청록 띠는 노란 바탕이 비치고, 색에 뜻이 있는 띠 (감각 색 · 행동 색: RIM)는 제 색 그대로 두고 테두리만 (안쪽은 흰색).
//   불투명한 회색 띠 (Q-table 아래의 넓은 띠 · input으로 퍼지는 곳)는 그 바로 위에 깖. 띠가 자라 나오는 단계에서는 다 자란 뒤에 물듦 (e._grow: tutDraw)
const RIM = new Set(["fb", "cv", "ea", "da", "ah"]);
function bandMark(e) {
  const part = e.dataset.part.split(" ")[0], solid = e === R.spread ? e : part === "tab" ? e.firstChild : null;
  const src = solid ? [solid] : e.tagName === "path" ? [e] : [...e.querySelectorAll("path:not(.qf-stub)")];
  const g = el("g", { class: "tut-under", "data-part": e.dataset.part });
  if (e._grow > 0) g.style.animationDelay = `${(e._grow / 1000).toFixed(2)}s`;
  for (const cls of RIM.has(part) ? ["tut-paint", "tut-inner"] : ["tut-paint"]) for (const p of src) {
    const q = el("path", { class: `${cls} ${p.getAttribute("class") ?? ""}`.trim(), d: dOf(p) }, g);
    if (p.style.d) q.style.d = p.style.d;
    (p._under ??= []).push(q);
  }
  const box = e.closest(".qf-only-wm, .qf-only-ql, .qf-only-dqn, .qf-only-q");
  if (solid) solid.after(g);
  else if (box.matches(".qf-only-wm")) R.wfr.at(-1).after(g);   // 두 틀 바로 앞, 모든 띠 뒤
  else box.prepend(g);
  return { remove: () => { g.remove(); for (const p of src) p._under = null; } };
}
let hintEls = [];
export function tutHint(keys, any = false) {
  for (const e of hintEls) e.remove();
  hintEls = [];
  if (!R) return;
  const ks = keys ? [keys].flat() : [];
  R.tutAny = any;
  host.classList.toggle("tut-any", any);
  for (const e of R.svg.querySelectorAll("[data-tut]")) e.classList.toggle("tut-can", ks.includes(e.dataset.tut));
  const A = tutParts(), Q = !framed();
  for (const k of ks) {
    const [t, pad] = k === "card" ? [R.mode === "dv3" ? R.cardTitleX : R.cardTitle] : Q && k === "act" ? [R.actLab] : Q && k === "q" ? [R.tutA.q[0], 6]
      : [(R.tutLab?.[R.mode]?.[k] || [])[0]?.querySelector("text")];
    if (t) hintEls.push(...tutMark(t, pad));
    // 그림의 그 부분도 누를 수 있으므로 노란 테두리 (사용자 2026-12-26: "오른쪽 모델 부분도 클릭할수 있잖아"):
    //   칸 줄 · 특징 칩 · Q-table · 카드 · 행동 칸 뒤에 노란 바탕(여백만 보여 테두리처럼), "ε-greedy" 글자는 형광펜
    for (const p of A[k] || []) if (p !== t) hintEls.push(...tutMark(p, p.tagName === "text" ? 4 : 5));
    for (const e of R.svg.querySelectorAll(`[data-tut="${k}"][data-fl]`)) {
      if (inMode(e) && !e.contains(R.fibers[0]) && clickOf(e.dataset.part?.split(" ")[0])) hintEls.push(bandMark(e));   // 36가닥은 그 뒤의 퍼지는 띠가 대신
    }
  }
}
// 묶음(key 하나 또는 여럿)의 설명 풍선이 가리킬 화면 사각형 (보이지 않아도 자리는 잼) + 화면 밖이면 끌어올 요소.
//   lab = 왼쪽 줄 이름표(input · features · state · Q-table)까지 포함
// 구조마다 묶음 → 그림 요소. DQN: 가운데 세 묶음은 층 그림. 두 틀 구조: 위쪽(band · card · vec)만 같고 나머지는 R.tutAW[구조]
function tutParts() {
  if (R.mode === "dqn") return { ...R.tutA, ...R.tutAD };
  if (framed()) return { band: R.tutA.band, card: R.tutA.card, ...(R.mode === "dv3" ? {} : { vec: R.tutA.vec }), ...R.tutAW[R.mode] };
  return R.tutA;
}
export function tutRect(keys, lab = false) {
  if (!R) return null;
  const A = tutParts(), L = R.tutLab?.[R.mode] || {};
  const els = [keys].flat().flatMap((k) => [...(A[k] || []), ...(lab ? L[k] || [] : [])]);
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (const e of els) {
    const q = e.getBoundingClientRect();
    if (!q.width && !q.height) continue;
    l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
  }
  return r > l ? { rect: new DOMRect(l, t, r - l, b - t), el: els[0] } : null;
}
// 지금 설명하는 묶음(들)이 차지하는 화면 사각형: 칸 · 이름 · 연결까지 모두 (설명 풍선을 그 바깥에 놓음)
export function tutSpot(keys) {
  if (!R) return null;
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (const e of [...R.svg.querySelectorAll("[data-tut]"), ...R.link.querySelectorAll("[data-tut]")]) {
    if (!lights(e, keys) || !inMode(e)) continue;
    const q = e.getBoundingClientRect();
    if (!q.width && !q.height) continue;
    l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
  }
  return r > l ? new DOMRect(l, t, r - l, b - t) : null;
}
// 게임 → Sensory input 띠가 게임 쪽에서부터 천천히 차오름 (사용자 2027-01-01 "띠가 튜토리얼때 나타날때 천천히 자연스럽게"):
//   한 번의 부드러운 움직임으로 게임 화면 위 → 기둥을 따라 위로 → 얇은 띠를 따라 왼쪽으로 → 카드를 감싼 두꺼운 부분은 위에서 아래로 (사용자 2027-01-02 "모델 쪽으로 오면 저 두꺼운 부분은 위에서 아래로 색칠되도록"). 모서리 · 두 층이 이어지는 곳에서도 멈추지 않는다.
//   앞쪽 끝은 soft(px)만큼 서서히 옅어짐. f = 지금까지 나아간 거리 (px): 네 조각의 가림막이 모두 같은 f로 움직임
const GROW = { ms: 2200, soft: 60, next: 0.84 };   // ms: 3000은 느림 (사용자 2027-01-02 "약간만 빠르게"). next: 이만큼 지나면 그다음 것 (카드 …)이 나타나기 시작
let grow = null;
function stopGrow() {
  if (!grow) return;
  const g = grow;
  grow = null;
  cancelAnimationFrame(g.raf);
  clearTimeout(g.timer);
  for (const e of [R.band, R.enc]) e.removeAttribute("mask");
  g.done();
}
export function tutGrowBand() {
  if (!R) return Promise.resolve();
  stopGrow();
  if (still()) return Promise.resolve();
  R.linkKey = "";
  layoutLinks();
  const B = R.link.style.display !== "none" ? R.bandBox : null, k = R.svg.getScreenCTM()?.a || 1, { col, lane, tail, box } = R.grow, S = GROW.soft, ex = ENC.x + ENC.w;
  const up = B ? B.top - B.bB : 0, across = B ? B.xl - B.x0 : 0, along = (VBW - ex) * k, fill = (ENC.h - THIN / 2) * k;   // 기둥 · 얇은 띠 (화면 쪽) · 얇은 띠 (그림 쪽) · 상자
  const total = up + across + along + fill + S;
  if (B) {
    put(col.r, { x: B.xl, y: B.bT - 2, width: B.xr - B.xl + 2, height: B.top - B.bT + 4 });
    put(lane.r, { x: B.x0 - 2, y: B.bT - 2, width: B.xl - B.x0 + 2.5, height: B.bB - B.bT + B.fi + 4 });
  }
  const at = (f) => {
    if (B) {
      const y = B.top - f, x = B.xl - (f - up);
      put(col.g, { x1: 0, x2: 0, y1: y + S, y2: y });
      put(lane.g, { y1: 0, y2: 0, x1: x + S, x2: x });
    }
    const x = VBW - (f - up - across) / k, r = (f - up - across - along) / k, s = S / k;
    put(tail.g, { y1: 0, y2: 0, x1: x + s, x2: x });
    const y = ENC.y + THIN / 2 + r;   // 띠의 앞쪽 끝이 닿을 때 띠 두께의 가운데: 왼쪽으로 오던 끝과 아래로 내려가는 끝의 진하기가 맞물림
    put(box.g, { x1: 0, x2: 0, y1: y - s, y2: y });
  };
  at(0);
  R.band.setAttribute("mask", "url(#qf-grow-l)");
  R.enc.setAttribute("mask", "url(#qf-grow-s)");
  return new Promise((done) => {
    const g = grow = { done }, t0 = performance.now();
    const tick = (now) => {
      if (grow !== g) return;
      const t = Math.min(1, Math.max(0, (now - t0) / GROW.ms));
      at((total * (1 - Math.cos(Math.PI * t))) / 2);
      if (t >= GROW.next) done();
      if (t < 1) g.raf = requestAnimationFrame(tick); else stopGrow();
    };
    g.raf = requestAnimationFrame(tick);
    g.timer = setTimeout(() => { if (grow === g) stopGrow(); }, GROW.ms + 500);   // 화면이 가려져 프레임이 오지 않아도 끝나게
  });
}

// ========== 움직임 (사용자 2026-12-27 "다른 모델로 바꿀때 모델이 스르르 바꾸는 애니메이션이랑 튜토리얼에서 … 연결 선들이 스르르 생기는 느낌으로") ==========
// 연결(띠)에는 흐르는 쪽 data-fl이 있다: d 아래로 · r 오른쪽으로 · l 왼쪽으로 · lane a_{t−1} 길(꺾인 길을 따라) · rib 게임으로 가는 띠.
//   draw가 출발점에서 그 쪽으로 그려 나간다 (곧은 띠 = 잘라 보이는 창 clip-path를 넓힘, 길 = 굵은 선을 점선 밀기로 그려 나감).
//   data-or: 한 묶음(data-tut) 안에서 나타나는 차례 (없으면 띠 0 → 칸 · 이름 1)
const EASE = "cubic-bezier(.45, 0, .2, 1)";
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const flowTo = (e, fl, or) => { e.dataset.fl = fl; if (or != null) e.dataset.or = or; return e; };
const CLIP = { d: "inset(0 0 100% 0)", r: "inset(0 100% 0 0)", l: "inset(0 0 0 100%)" };
// 길 하나의 가림막: 움직임이 끝나거나 멈추면 뗌
function laneMask(L, a) {
  const tk = (L.tk = {}), off = () => { if (L.tk === tk) L.path.removeAttribute("mask"); };
  L.path.setAttribute("mask", `url(#${L.id})`);
  a.finished.then(off, off);
  return a;
}
function draw(e, delay, duration, easing = EASE) {
  const fl = e.dataset.fl, o = { delay, duration, easing, fill: "backwards" };
  const dash = (p, q) => { const n = p.getTotalLength(), a = `${n} ${n}`; return p.animate([{ strokeDasharray: a, strokeDashoffset: `${n}` }, { strokeDasharray: a, strokeDashoffset: "0" }], { ...o, ...q }); };
  if (fl === "rib") return R.ribs.flatMap((p, i) => {   // 줄기가 거의 다 자라면 두 키로 가는 가지가 이어서
    const t = R.forks[i].length ? 0.8 : 1;
    return [dash(p, { duration: duration * t }), ...R.forks[i].map((b) => dash(b.e, { delay: delay + duration * 0.76, duration: duration * 0.24, easing: "ease-out" }))];
  });
  if (fl === "lane") return [...[...e.querySelectorAll(".qf-stub")].map((p) => p.animate([{ opacity: 0 }, { offset: 1 }], { delay, duration: 200, fill: "backwards" })),   // 좁은 화면의 a_t 옆 조각도 길과 함께
    ...R.lanes.filter((L) => L.path.parentNode === e).map((L) => laneMask(L, dash(L.line)))];
  return [e.animate([{ clipPath: CLIP[fl] }, { clipPath: "inset(0 0 0 0)" }], o)];
}
// 거꾸로: ms 동안 끝에서 출발점으로 거둬들이고, hold까지 사라진 채로
function undraw(e, ms, hold) {
  const back = (p, full, none) => p.animate([{ ...full, easing: EASE }, { ...none, offset: ms / hold }, none], { duration: hold });
  if (e.dataset.fl !== "lane") return [back(e, { clipPath: "inset(0 0 0 0)" }, { clipPath: CLIP[e.dataset.fl] })];
  return [...[...e.querySelectorAll(".qf-stub")].map((p) => back(p, { opacity: 1 }, { opacity: 0 })),   // 좁은 화면의 a_t 옆 조각도
    ...R.lanes.filter((L) => L.path.parentNode === e).map((L) => {
      const n = L.line.getTotalLength(), d = (v) => ({ strokeDasharray: `${n} ${n}`, strokeDashoffset: `${v}` });
      return laneMask(L, back(L.line, d(0), d(n)));
    })];
}
// 이 부분(data-tut 요소)이 구조 m의 그림에 있는지 (style.css .qf-only-… · .qf-m · .qf-no-dv3와 같은 규칙)
function inMode(e, m = R.mode) {
  const g = e.closest(".qf-m"), o = e.closest(".qf-only-ql, .qf-only-dqn, .qf-only-q, .qf-only-wm")?.classList;
  if ((g && !g.dataset.ms.split(" ").includes(m)) || (m === "dv3" && e.closest(".qf-no-dv3"))) return false;
  return !o || (o.contains("qf-only-wm") ? framed(m) : o.contains("qf-only-q") ? !framed(m) : o.contains(`qf-only-${m}`));
}

// (1) 튜토리얼: 새로 나타나는 부분을 차례로. 연결이 먼저 출발점에서 자라 나가고, 닿을 때쯤 그 끝의 칸 · 이름이 나타남 (칸은 style.css의 opacity 전환을 늦춤)
const TD = { lap: 0.72, node: 180, lane: 1300, rib: 1000, max: 900 };   // 띠가 lap만큼 자라면 다음 차례 · 칸 다음 차례까지 (ms) · 길 · 게임 띠 · 곧은 띠의 가장 긴 시간
function tutDraw(news, order) {
  const or = (e) => +(e.dataset.or ?? (e.dataset.fl ? 0 : 1));
  let t = 0;
  for (const k of order) {
    if (k === "band") continue;   // 게임 → 카드 띠는 tutGrowBand가
    const es = news.filter((e) => e.dataset.tut === k);
    for (const n of [...new Set(es.map(or))].sort((a, b) => a - b)) {
      let step = TD.node;
      for (const e of es) {
        if (or(e) !== n) continue;
        e.style.transitionDelay = `${(t / 1000).toFixed(2)}s`;
        const fl = e.dataset.fl;
        if (!fl) continue;
        const b = e.getBBox(), ms = TD[fl] ?? Math.min(TD.max, 380 + 5 * (fl === "d" ? b.height : b.width));   // 긴 띠는 조금 더 오래
        draw(e, t, ms);
        e._grow = t + ms * 0.8;   // 노란 바탕은 거의 다 자란 뒤에 (bandMark)
        step = Math.max(step, ms * TD.lap);
      }
      t += step;
    }
  }
}

// (2) 구조 바꾸기: 두 구조에 같이 있는 것 (같은 뜻: ALIAS · data-part)은 옛 자리에서 새 자리로 미끄러짐 — 칸 · 이름은 옮겨 가고, 띠는 모양(d)이 바뀜.
//   한쪽에만 있는 것은 옛것이 흐려져 사라진 뒤 (style.css .qf-morph), 새것이 위 → 아래로 물결처럼 (띠는 그려져 나오고 칸은 나타남)
const MO = { glide: 750, start: 220, late: 480, v: 0.62, fade: 320, lane: 700 };   // ms (late = 칸들이 옮겨 갈 때: 거의 제자리에 온 뒤 새 연결이 나타남), v = 물결의 빠르기 (viewBox 단위/ms)
// (3) Q-learning · DQN → 두 틀 구조: 한 모델이 둘로 쪼개짐 (사용자 2026-12-27 "쪼개지는 애니메이션으로 … 상상하는 부분과 행동하는 부분이 나눠지는 느낌으로"). split
//   옛 그림 전체를 한 덩어리로 감쌈 → 값을 계산하는 위와 행동을 고르는 아래 사이가 왼쪽에서 오른쪽으로 잘림 (그 사이 띠도 끊어짐) → 두 조각이 벌어지며
//   위 = 월드모델 틀 (상상), 아래 = 뇌 · Actor · Critic 틀 (행동)로 바뀜 → 두 틀 속이 함께 채워짐 → 마지막에 두 모델을 잇는 두 연결 (ô_t 또는 [h_t; z_t], a_{t−1})
//   ms: whole 덩어리가 나타남 · cut 잘리기 시작 · go 벌어지기 시작 · dur 벌어져 제자리까지 · up / lo 위 / 아래 틀 속의 물결 · link 두 모델을 잇는 띠 · lane a_{t−1} 길
//   y: top 덩어리 윗변 (Q의 input 줄 바로 아래), at 자르는 높이 (Q-table과 action 줄 사이), gap 가장 벌어졌을 때 두 조각의 안쪽 변, mid 그때 (dur의 비율)
const SP = { whole: 280, cut: 240, go: 480, dur: 760, up: 960, lo: 1040, link: 1380, lane: 1420, top: 234, at: 543, gap: [492, 578], mid: 0.42, fill: "#fafbfc", edge: "#b9c0cb" };
// 두 조각의 [윗변, 아랫변]: 한 덩어리일 때 → 가장 벌어졌을 때 → 틀 자리
const PIECE = { up: [[SP.top, SP.at], [WMF.y, SP.gap[0]], [WMF.y, WMF.y + WMF.h]], lo: [[SP.at, BRF.y + BRF.h], [SP.gap[1], BRF.y + BRF.h], [BRF.y, BRF.y + BRF.h]] };
const PULL = "cubic-bezier(.2, .7, .3, 1)", PUSH = "cubic-bezier(.7, 0, .8, .3)";   // 떼어지기 (처음에 확) · 붙기 (끝에 착)
const canSplit = CSS.supports("y", "1px") && CSS.supports("height", "1px");
const segY = ([y0, y1]) => ({ y: `${y0}px`, height: `${y1 - y0}px` });
// 조각이 [a0, a1]에서 [y0, y1]로 갈 때 그 속의 그림이 함께 가는 변환
const ride = ([y0, y1], [a0, a1]) => { const k = (y1 - y0) / (a1 - a0); return { transform: `translate(0px, ${(y0 - k * a0).toFixed(2)}px) scale(1, ${k.toFixed(4)})` }; };
// 글자는 찌그러지지 않게 자리만 (yc = 글자의 세로 가운데)
const rideWord = ([y0, y1], [a0, a1], yc) => ({ transform: `translate(0px, ${(y0 + ((yc - a0) * (y1 - y0)) / (a1 - a0) - yc).toFixed(2)}px) scale(1, 1)` });
const show1 = (e, delay, duration) => e.animate([{ opacity: 1 }, { opacity: 1 }], { delay, duration });
const hide0 = (e, duration) => e.animate([{ opacity: 0 }, { opacity: 0 }], { duration });
// 옛 · 새 그림에서 위 조각에 드는 무리 (Q-learning은 상태 열 테두리도)
const qTop = (m) => (m === "ql" && R.xi >= 0 ? [R.old[m], R.hl] : [R.old[m]]);
const qLink = (m) => [...R.old[m].querySelectorAll('[data-tut="q"][data-fl]')];   // 위 · 아래 조각을 잇는 띠 (Q-table · Q head → Q 값)
function split(M, from) {
  const end = SP.go + SP.dur, hold = { duration: end + 40 }, [whole, line, hi, lo] = R.sp, NEU = { fill: SP.fill, stroke: SP.edge }, T = { delay: SP.go, duration: SP.dur };
  M.push(whole.animate([{ opacity: 0 }, { opacity: 1, offset: SP.whole / SP.go }, { opacity: 1 }], { duration: SP.go }));
  M.push(line.animate([{ opacity: 1, clipPath: CLIP.r }, { opacity: 1, clipPath: "inset(0 0 0 0)" }], { delay: SP.cut, duration: SP.go - SP.cut, easing: "ease-in" }));
  // 두 조각: 잘린 자리 → 벌어짐 → 틀 자리. 색은 회색 → 그 틀의 색
  for (const [r, P, c] of [[hi, PIECE.up, PURC], [lo, PIECE.lo, TEALC]]) {
    const F = { fill: c.f, stroke: c.line };
    M.push(r.animate([{ ...segY(P[0]), ...NEU, easing: PULL }, { ...segY(P[1]), ...F, offset: SP.mid, easing: EASE }, { ...segY(P[2]), ...F }], T), show1(r, SP.go, SP.dur + 40));
  }
  for (const g of R.wfr) M.push(hide0(g, end));   // 진짜 틀은 조각이 제자리에 온 뒤
  // 옛 그림: 위는 위 조각을 따라 함께 움직이며, 아래 (action 줄)는 제자리에서 흐려짐. 둘을 잇던 띠는 잘릴 때 먼저 사라짐
  const gone = [{ opacity: 1 }, { opacity: 1, offset: (SP.go + 120) / hold.duration }, { opacity: 0, offset: (SP.go + 520) / hold.duration }, { opacity: 0 }], [a, b, c] = PIECE.up;
  for (const e of [...qTop(from.mode), R.old.q]) M.push(e.animate(gone, hold));
  for (const e of qTop(from.mode)) M.push(e.animate([{ ...ride(a, a), easing: PULL }, { ...ride(b, a), offset: SP.mid, easing: EASE }, ride(c, a)], { ...T, composite: "add" }));   // add: 상태 열 테두리는 제 자리 이동(가로)에 더해서
  for (const e of qLink(from.mode)) M.push(e.animate([{ opacity: 1 }, { opacity: 0 }], { delay: SP.cut, duration: SP.go - SP.cut, fill: "both" }));
}
// (4) 두 틀 구조 → Q-learning · DQN: 두 모델이 하나로 합쳐짐 (사용자 2026-12-27 "반대는 합쳐지는 느낌으로"). split을 거꾸로
//   두 모델을 잇던 두 연결을 거둬들임 → 두 틀이 속과 함께 마주 다가와 맞붙어 한 덩어리 (회색)가 됨 → 이음매가 양끝에서 가운데로 아물며 Q-table · Q head → Q 값 띠가 이어짐 → 덩어리가 옅어지고 새 그림만 남음
//   ms: link 연결이 거둬짐 · go 다가오기 시작 · dur 맞붙을 때까지 · in 새 그림이 비치기 시작 · heal 이음매가 아묾 · out 덩어리가 사라짐
const JO = { link: 320, go: 260, dur: 780, in: 620, heal: 260, out: 300 };
JO.join = JO.go + JO.dur;
JO.end = JO.join + JO.heal + JO.out;
function merge(M, gone, kept) {
  const [whole, line, hi, lo] = R.sp, NEU = { fill: SP.fill, stroke: SP.edge }, T = { delay: JO.go, duration: JO.dur, fill: "both" }, mid = 1 - SP.mid;
  for (const [r, P, c] of [[hi, PIECE.up, PURC], [lo, PIECE.lo, TEALC]]) {
    const F = { fill: c.f, stroke: c.line };
    M.push(r.animate([{ ...segY(P[2]), ...F, easing: EASE }, { ...segY(P[1]), ...F, offset: mid, easing: PUSH }, { ...segY(P[0]), ...NEU }], T), show1(r, 0, JO.join));
  }
  for (const g of R.wfr) M.push(hide0(g, JO.end));   // 진짜 틀 대신 조각이
  // 옛 그림: 두 모델을 잇던 연결이 먼저, 나머지는 제 조각을 따라가며 흐려짐 (kept = 새 그림의 같은 것으로 이미 옮겨 가는 것)
  M.push(R.old.wm.animate([{ opacity: 1 }, { opacity: 1, offset: (JO.go + 60) / JO.end }, { opacity: 0, offset: (JO.go + 440) / JO.end }, { opacity: 0 }], { duration: JO.end }));
  for (const e of gone) {
    const p = e.dataset.part;
    if (!p || kept.has(e) || !R.old.wm.contains(e)) continue;
    if (e.dataset.fl === "lane" || p === "ds" || p === "hs") { M.push(...undraw(e, JO.link, JO.end)); continue; }
    if (p === "act") { M.push(e.animate([{ opacity: 1 }, { opacity: 0, offset: 200 / JO.end }, { opacity: 0 }], { duration: JO.end })); continue; }   // a_t 이름: 칸이 내려오기 전에 (겹치지 않게)
    const B = e.getBBox(), P = B.y >= BRF.y ? PIECE.lo : PIECE.up, to = (q) => (e.hasAttribute("font-style") ? rideWord(q, P[2], B.y + B.height / 2) : ride(q, P[2]));
    M.push(e.animate([{ ...to(P[2]), easing: EASE }, { ...to(P[1]), offset: mid, easing: PUSH }, to(P[0])], T));
  }
  // 새 그림: 위 조각을 따라 제자리로 오며 비침
  const [a, b, c] = PIECE.up;
  for (const e of qTop(R.mode)) {
    M.push(e.animate([{ opacity: 0 }, { opacity: 1 }], { delay: JO.in, duration: JO.join - JO.in, fill: "backwards" }));
    M.push(e.animate([{ ...ride(c, a), easing: EASE }, { ...ride(b, a), offset: mid, easing: PUSH }, ride(a, a)], { delay: JO.go, duration: JO.dur, fill: "backwards", composite: "add" }));
  }
  // 맞붙은 뒤: 이음매가 아물고, 끊겼던 띠가 이어지고, 덩어리가 옅어짐
  M.push(whole.animate([{ opacity: 1 }, { opacity: 1, offset: JO.heal / (JO.heal + JO.out) }, { opacity: 0 }], { delay: JO.join, duration: JO.heal + JO.out }));
  M.push(line.animate([{ opacity: 1, clipPath: "inset(0 0 0 0)" }, { opacity: 1, clipPath: "inset(0 50% 0 50%)" }], { delay: JO.join, duration: JO.heal, easing: "ease-in-out" }));
  for (const e of qLink(R.mode)) M.push(...draw(e, JO.join, JO.heal + 60));
}
// 이름은 달라도 같은 것: a_t로 갈라지는 세 띠 · a_t 칸 · 가치 v̂_t (월드모델의 머리 ↔ DreamerV3의 Critic)
const ALIAS = { "b:ea": "b:fan", "b:da": "b:fan", "v:ea": "v:a_t", "v:act": "v:a_t", "c:ret": "c:value", "c:kv": "c:value" };
const keyOf = (e) => { const p = e.dataset.part, k = `${e.dataset.fl ? "b" : e.hasAttribute("font-style") ? "c" : "v"}:${p}`; return p ? ALIAS[k] ?? k : null; };
const atoms = (m) => [...R.svg.querySelectorAll("[data-tut]")].filter((e) => inMode(e, m));
const dOf = (p) => p.getAttribute("d");
const canD = CSS.supports("d", 'path("M0,0")');   // 띠의 모양 바꾸기 (안 되는 브라우저: 새 띠가 그려져 나옴)
function morphD(p, d0, d1, o) {
  const sk = (d) => d.replace(/[^A-Za-z]/g, "");
  return canD && d0 && d1 && sk(d0) === sk(d1) ? p.animate([{ d: `path("${d0}")` }, { d: `path("${d1}")` }], o) : null;
}
// 바꾸기 전의 모습
function snap() {
  stopMorph();
  R.svg.classList.add("qf-morph");
  R.svg.classList.toggle("qf-fresh", !framed());   // 두 틀 그림이 새로 나타날 때: 그 안의 다른 구조 부분은 바로 숨김
  return { mode: R.mode, inY: R.inY, spread: dOf(R.spread), fibers: R.fibers.map(dOf), ribs: R.ribs.map(dOf), ttl: R.ttl.map((t) => t.textContent) };
}
function stopMorph() {
  const M = R?.morph;
  if (!M) return;
  R.morph = null;
  for (const a of M) a.cancel();
  R.svg.classList.remove("qf-morph", "qf-fresh");
}
function morph(from) {
  const sp = canSplit && !framed(from.mode) && framed(), jo = canSplit && framed(from.mode) && !framed();   // 한 모델 → 두 모델: 쪼개짐 (split) · 두 모델 → 한 모델: 합쳐짐 (merge)
  const M = (R.morph = []), G = (M.G = sp || jo ? { delay: (sp ? SP : JO).go, duration: (sp ? SP : JO).dur, easing: EASE, fill: "backwards" } : { duration: MO.glide, easing: EASE });
  const old = atoms(from.mode), now = atoms(R.mode), was = new Set(old), is = new Set(now);
  const gone = old.filter((e) => !is.has(e)), byKey = new Map(gone.map((e) => [keyOf(e), e])), rest = [];
  byKey.delete(null);
  const fade = (e, delay = 0, duration = MO.fade) => M.push(e.animate([{ opacity: 0 }, { opacity: 1 }], { delay, duration, easing: "ease", fill: "backwards" }));
  const hide = (e) => M.push(e.animate([{ opacity: 0 }, { opacity: 0 }], { duration: sp ? SP.go + SP.dur + 40 : jo ? JO.end : 400 }));   // 옛 자리에 잔상이 남지 않게 (무리째 흐려지는 동안)
  const tf = (x, y, sx, sy) => ({ transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})` });
  // 같은 것끼리: o(옛) → e(새)
  const glide = (o, e) => {
    if (e.dataset.fl) {
      const ps = (g) => (g.tagName === "path" ? [g] : [...g.querySelectorAll("path:not(.qf-stub)")]), a = ps(o), b = ps(e);
      const an = a.length === b.length ? b.map((p, i) => morphD(p, dOf(a[i]), dOf(p), G)) : [null];
      if (an.includes(null)) { for (const x of an) x?.cancel(); return false; }
      M.push(...an);
      hide(o);
      return true;
    }
    const A = o.getBBox(), B = e.getBBox(), word = e.hasAttribute("font-style");
    if (!A.width || !B.width) return false;
    if (word) M.push(e.animate([tf(A.x + A.width - B.x - B.width, A.y - B.y, 1, 1), tf(0, 0, 1, 1)], G));   // 이름은 오른쪽 맞춤
    else M.push(e.animate([tf(A.x - (A.width / B.width) * B.x, A.y - (A.height / B.height) * B.y, A.width / B.width, A.height / B.height), tf(0, 0, 1, 1)], G));
    if (word && o.textContent === e.textContent) { hide(o); return true; }
    fade(e, sp ? SP.go : 0);   // 속이 다르면 함께 옮겨 가며 겹쳐 바뀜
    M.push(o.animate([tf(0, 0, 1, 1), word ? tf(B.x + B.width - A.x - A.width, B.y - A.y, 1, 1)
      : tf(B.x - (B.width / A.width) * A.x, B.y - (B.height / A.height) * A.y, B.width / A.width, B.height / A.height)], G));
    return true;
  };
  const kept = new Set();   // 새 그림의 같은 것으로 옮겨 가는 옛것
  for (const e of now) if (!was.has(e)) { const o = byKey.get(keyOf(e)); if (o && glide(o, e)) kept.add(o); else rest.push([e, e.getBBox()]); }
  // 새것: 물결. 틀보다 위 (카드 · input 줄)는 바로, 그 아래는 그 물결대로. h_t ↔ z_{t−1} (같은 자리, SLOT)은 기다리지 않고 겹쳐 바뀜
  const SLOT = ["gru", "zp"], swap = (e) => SLOT.includes(e.dataset.part) && gone.some((o) => SLOT.includes(o.dataset.part) && o.dataset.part !== e.dataset.part && Math.abs(o.getBBox().y - e.getBBox().y) < 2);
  const low = rest.filter(([e, b]) => e.dataset.part && e.dataset.fl !== "lane" && b.y >= WMF.y).map(([, b]) => b.y), y0 = Math.min(...low);
  if (sp) split(M, from);
  if (jo) merge(M, gone, kept);
  const start = framed(from.mode) && framed() ? MO.late : MO.start, T = (y) => sp ? (y >= BRF.y ? SP.lo + Math.max(0, y - BR.sy) / MO.v : SP.up + Math.max(0, y - IN.cyW - IN.ch) / MO.v) : (y < WMF.y ? 80 + Math.max(0, y - CARD.y - CARD.h) / MO.v : start + Math.max(0, y - y0) / MO.v);
  for (const [e, b] of rest) {
    const fl = e.dataset.fl;
    if (jo) {   // 합쳐질 때: 가운데 그림은 무리째 (merge), 제목 · 왼쪽 이름 · action 줄 · (DreamerV3에서 오면) input 줄만 여기서
      const p = e.dataset.part;
      if (!p) fade(e, 220);   // 옛 제목이 사라진 뒤
      else if (p === "card" && fl) M.push(...draw(e, 80, 300, "linear"));
      else if (p === "in" || p === "card") fade(e, 300);
      else if (!e.closest(".qf-stage")) fade(e, JO.in + 160);
      else if (R.old.q.contains(e)) fade(e, JO.in, JO.join - JO.in);
      continue;
    }
    if (R.wfr.includes(e)) { if (!sp) fade(e, 60); }   // 두 틀 (쪼개질 때는 split이)
    else if (!e.dataset.part) fade(e, e.dataset.tut === "title" ? 220 : sp ? SP.go + 260 : 60);   // 제목 (옛 제목이 사라진 뒤) · 틀 이름
    else if (e.dataset.part === "card") fl ? M.push(...draw(e, T(b.y), Math.max(260, b.height / MO.v), "linear")) : fade(e, 60);   // 구조가 바뀌며 달라지는 input 이름 · 가닥
    else if (fl === "lane") M.push(...draw(e, sp ? SP.lane : MO.glide, MO.lane));   // a_t가 제자리에 온 뒤
    else if (sp && (e.dataset.part === "ds" || e.dataset.part === "hs")) M.push(...draw(e, SP.link, 520));   // 갈라진 두 모델을 다시 잇는 띠
    else if (fl === "d") M.push(...draw(e, T(b.y), Math.max(260, b.height / MO.v), "linear"));   // 물결과 같은 빠르기
    else if (fl) M.push(...draw(e, T(b.y), 420));
    else fade(e, swap(e) ? 0 : T(b.y));
  }
  if (R.mode === "ql" && !jo) fade(R.hl, T(VEC.y));
  if (framed(from.mode) && framed()) R.ttl.forEach((t, i) => { if (t.textContent !== from.ttl[i]) fade(t, 0, 400); });
  // input 줄: 두 틀 구조는 조금 위 (placeIn)
  if (from.inY !== R.inY) {
    const up = (y) => tf(0, y, 1, 1);
    M.push(R.cells[0].parentNode.animate([up(from.inY - R.inY), up(0)], G), R.inLab.animate([up(from.inY - IN.cy), up(R.inY - IN.cy)], G));
    for (const [p, d] of [[R.spread, from.spread], ...R.fibers.map((p, i) => [p, from.fibers[i]])]) { const a = morphD(p, d, dOf(p), G); if (a) M.push(a); }
  }
  Promise.allSettled(M.map((a) => a.finished)).then(() => { if (R.morph === M) stopMorph(); });
}
// 게임으로 가는 띠 (.qf-link 층): a_t와 함께 미끄러짐 (layoutLinks가 새 경로를 정한 뒤)
function morphLinks(from) {
  if (!R.morph) return;
  R.ribs.forEach((p, i) => { if (dOf(p) !== from.ribs[i]) { const a = morphD(p, from.ribs[i], dOf(p), R.morph.G); if (a) R.morph.push(a); } });
}

// ---------- 그리기 ----------
function build() {
  host.innerHTML = "";
  const svg = el("svg", { viewBox: `0 0 ${VBW} ${VBH}`, preserveAspectRatio: "xMidYMin meet", role: "img", "aria-label": ARIA.ql }, host);
  // 게임과 오가는 띠를 그리는 층: 화면 전체에 겹친 투명한 svg (좌표 = 화면 px)
  const link = el("svg", { class: "qf-link", "aria-hidden": "true" });
  document.body.appendChild(link);
  R = { svg, link, cells: [], fibers: [], chips: [], conv: [], band: null, ribs: [], ports: [], bars: [], ticks: [],
        lanes: [], tab: [], l1: [], l2: [], qc: [], visible: true, xi: -1, obs: null, linkKey: "", mode: "ql" };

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
  Object.assign(R, { vx0, vx1, tabBot, qx0, qTot, qy, cellX, cellG, ax, aY, chipX });

  // ----- 띠의 그림 쪽 부분 (한 도형): 그림 오른쪽 끝에서 얇은 띠 → 카드를 감싼 상자 (띠 윗변 = 상자 윗변, 띠 아랫변은 상자 오른쪽에 둥글게 이음)
  //       → 상자 양옆이 내려와 input 벡터 양끝으로 퍼짐 (벡터화). 그림 오른쪽 끝부터 게임 화면까지는 .qf-link 층이 이어 그림 -----
  //   퍼지는 곳(상자 아랫변 eB ~ 칸 윗변)은 아래 가닥과 같은 높이 구간 · 같은 곡선(band: 위 · 아래 끝이 수직)이라
  //   가닥이 늘 회색 안에 들고, 맨 바깥 가닥의 바깥 변은 회색의 끝과 input 벡터 양끝에서 만난다
  const eB = ENC.y + ENC.h, eM = (eB + IN.cy) / 2;
  {
    //   상자(위 두 모서리 둥긂) + 오른쪽으로 나가는 얇은 띠(qf-tail)를 따로 그린다: 계산 화면을 열면 띠만 사라지고 상자는 찌그러진 채 남음.
    //   얇은 띠는 상자의 오른쪽 위 둥근 모서리를 덮고 상자 안으로 2만큼 겹쳐서 둘이 합친 모양 = 한 도형 (이음매 없음).
    //   상자와 그 아래 input 벡터로 퍼지는 곳도 따로 (튜토리얼: 상자는 띠와 함께, 퍼지는 곳은 벡터화 단계에 나타남). 0.5만큼 겹쳐 이음매 없음
    //   R.enc = 상자 + 얇은 띠: 자라 나오는 동안 가림막을 한 번만 씌워, 둘이 겹친 곳이 진해 보이지 않게 (tutGrowBand)
    const x0 = ENC.x, x1 = ENC.x + ENC.w, yT = ENC.y, yb = ENC.y + THIN, r = ENC.r, f = 8;
    R.enc = el("g", {}, svg);
    R.box = el("path", { d: `M${x0},${yT + r} A${r} ${r} 0 0 1 ${x0 + r},${yT} H${x1 - r} A${r} ${r} 0 0 1 ${x1},${yT + r} V${eB + 0.5} H${x0} Z`,
      fill: BAND, "data-part": "card", "data-tut": "band" }, R.enc);
    R.spread = el("path", { class: "qf-no-dv3", d: `M${x1},${eB} C${x1},${eM} ${inR},${eM} ${inR},${IN.cy} H${inL} C${inL},${eM} ${x0},${eM} ${x0},${eB} Z`,
      fill: BAND, "data-part": "card", "data-tut": "vec", "data-fl": "d" }, svg);
    R.tail = el("path", { class: "qf-tail", d: `M${x1 - r},${yT} H${VBW} V${yb} H${x1 + f} Q${x1},${yb} ${x1},${yb + f} H${x1 - 2} V${yT + r} H${x1 - r} Z`,
      fill: BAND, "data-tut": "band" }, R.enc);
  }

  // ----- 카드 → input: 카드 아랫변에서 36가닥이 가늘게(FIB.w0) 곧장 내려와, 상자 아랫변부터 펼쳐지며 점점 굵어져
  //   input 칸 하나의 너비(cw)로 칸 윗변에 꼭 맞게 내려앉음 (진하기 = 그 값). 이웃 가닥과는 겹치지 않음 -----
  const gF = el("g", { class: "qf-no-dv3", "data-part": "card", "data-tut": "vec", "data-fl": "d" }, svg), fy0 = CARD.y + CARD.h, hw = FIB.w0 / 2;
  for (let i = 0; i < 36; i++) {
    const x0 = CARD.x + 10 + ((i + 0.5) * (CARD.w - 20)) / 36, xl = cellX[i], xr = xl + IN.cw;
    const d = `M${f1(x0 - hw)},${fy0} V${eB} C${f1(x0 - hw)},${eM} ${f1(xl)},${eM} ${f1(xl)},${IN.cy}`
      + ` H${f1(xr)} C${f1(xr)},${eM} ${f1(x0 + hw)},${eM} ${f1(x0 + hw)},${eB} Z`;
    R.fibers.push(el("path", { d, fill: rgb(GROUPS[cellG[i]].c), "fill-opacity": 0.2 }, gF));
  }

  // ----- input 칸 36개 (값 = 감각 색 농도) -----
  const gIn = el("g", { class: "qf-cells qf-no-dv3", "data-part": "in", "data-tut": "vec" }, svg);
  for (let i = 0; i < 36; i++) R.cells.push(el("rect", { x: cellX[i], y: IN.cy, width: IN.cw, height: IN.ch, rx: 1.5, fill: shade(GROUPS[cellG[i]].c, 0), "data-i": i }, gIn));
  tipOn(gIn, (t) => {
    const i = t.dataset?.i;
    if (i == null) return null;
    const v = R.obs ? R.obs[+i] : null;
    return tipHTML(`${opts.obsName(+i)}`, "", v == null ? "o<sub>t</sub>" : `o<sub>t</sub>[${+i}] = ${v.toFixed(3)}`);
  });

  // ----- Sensory input 카드 (띠의 두꺼운 곳 안). 뇌 칸의 Sensory input과 같은 모양: L 막대는 가운데에서 왼쪽으로, R 막대는 오른쪽으로 참 -----
  const cg = el("g", { class: "qf-card", "data-part": "card", "data-tut": "card" }, svg);
  el("rect", { x: CARD.x, y: CARD.y, width: CARD.w, height: CARD.h, rx: 9, fill: "#fff", stroke: EDGE, "stroke-width": 1 }, cg);
  const cs = el("g", { class: "qf-no-dv3" }, cg), cx = el("g", { class: "qf-m", "data-ms": "dv3" }, cg);   // 카드 속: 감각 막대 / DreamerV3의 화면 그림
  R.cardTitle = text(cs, CARD.x + 12, CARD.y + 20, "Sensory input o_t", { size: 12.5, w: 650, fill: NEU_T });
  const Lx = CARD.x + CARD.Lx, Rx = Lx + CARD.bw + CARD.gLR;
  text(cs, Lx + CARD.bw / 2, CARD.y + 38, "L", { size: 9.5, w: 600, fill: SUB, a: "middle" });
  text(cs, Rx + CARD.bw / 2, CARD.y + 38, "R", { size: 9.5, w: 600, fill: SUB, a: "middle" });
  ROWS.forEach((row, r) => {
    const y = CARD.y + CARD.rowY[r];
    text(cs, CARD.x + 12, y + 9, row.name, { size: 10.5, fill: INK });
    if (row.idx) {
      for (const [k, bx] of [[0, Lx], [1, Rx]]) {
        el("rect", { x: bx, y, width: CARD.bw, height: CARD.rh, rx: CARD.rh / 2, fill: "#e7e9ee" }, cs);
        // 값 막대: L은 오른쪽 끝(가운데)에서 왼쪽으로, R은 왼쪽 끝(가운데)에서 오른쪽으로 자람
        R.bars.push({ e: el("rect", { y, height: CARD.rh, rx: CARD.rh / 2, fill: rgb(row.c), width: 0, x: k ? bx : bx + CARD.bw }, cs), i: row.idx[k], x0: bx, right: !k });
      }
    } else {
      const tw = CARD.bw / 16;
      for (let k = 0; k < 32; k++) {
        const bx = (k < 16 ? Lx : Rx) + (k % 16) * tw;
        R.ticks.push(el("rect", { x: f1(bx + 0.4), y, width: f1(tw - 0.8), height: CARD.rh, rx: 0.8, fill: shade(PAL.pred, 0) }, cs));
      }
    }
  });
  //   DreamerV3: 감각 36개가 아니라 게임 화면을 64 × 64 그림으로 봄 (updateWM drawScreen이 지금 게임 화면을 줄여 그림)
  {
    const s = CARD.h - 14, x = CARD.x + CARD.w - s - 8, y = CARD.y + 7;
    R.cardTitleX = text(cx, CARD.x + 12, CARD.y + 20, "Screen x_t", { size: 12.5, w: 650, fill: NEU_T });
    text(cx, CARD.x + 12, CARD.y + 43, "64 × 64 pixels,", { size: 10.5, fill: SUB });
    text(cx, CARD.x + 12, CARD.y + 58, "3 colors each", { size: 10.5, fill: SUB });
    const fo = el("foreignObject", { x, y, width: s, height: s, "pointer-events": "none" }, cx);
    R.xc = Object.assign(document.createElement("canvas"), { width: 64, height: 64 });
    R.xc.style.cssText = "display:block;width:100%;height:100%;image-rendering:pixelated;border-radius:3px";
    fo.appendChild(R.xc);
  }
  tipOn(cg, () => (R.mode === "dv3" ? tipHTML("Screen x<sub>t</sub>", "64 × 64 × 3", "DreamerV3 sees the game as a picture: this is the game screen now, shrunk to 64 × 64 pixels")
    : tipHTML("Sensory input o<sub>t</sub>", "36", "what the fly senses this step: food odor L/R, CO₂ L/R, left and right eye 16 cells each")));

  // ===== 구조마다 다른 가운데 부분 (input 아래 ~ action 위). Q-learning(gQL)과 DQN(gDQN)을 같은 자리에 겹쳐 그리고
  //       R.mode에 따라 하나만 보인다. 게임 ↔ 카드 ↔ input, action ↔ 게임은 두 구조가 같이 쓴다 (DQN = Q-learning을 고친 것) =====
  const gQL = el("g", { class: "qf-only-ql" }, svg), gDQN = el("g", { class: "qf-only-dqn" }, svg);
  // 제목 · 왼쪽 단계 이름은 가운데 그림(qf-stage)과 따로 둔다 (계산 화면을 열어도 찌그러지지 않게). 맨 끝에 svg에 붙임
  const tAll = el("g", {}), tQL = el("g", { class: "qf-only-ql" }), tDQN = el("g", { class: "qf-only-dqn" });
  const tQ = el("g", { class: "qf-only-q" }), tWM = el("g", { class: "qf-only-wm" });   // Q-learning · DQN 둘 다 / fly-worldmodel만
  text(tQL, 24, 30, "Q-learning", { size: 16, w: 650, fill: NEU_T }).dataset.tut = "title";
  text(tDQN, 24, 30, "DQN", { size: 16, w: 650, fill: NEU_T }).dataset.tut = "title";
  text(tDQN, 24, 48, "Q-table → Q-network", { size: 11, fill: SUB }).dataset.tut = "title";

  // ----- [Q-learning] input → 특징 띠: 먹이 냄새 → d_t, l_t · CO₂ → c_t · 두 눈 → p_t -----
  const gB = el("g", { "data-part": "fb", "data-tut": "feat", "data-fl": "d" }, gQL), pb = IN.cy + IN.ch;   // input 칸 아랫변에서 나감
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
  const chipG = [];
  FEAT.forEach((f, j) => {
    const g = el("g", { class: "qf-chip", "data-part": "chip", "data-tut": "feat" }, gQL);
    chipG.push(g);
    el("rect", { x: chipX[j], y: CHIP.y, width: CHIP.w, height: CHIP.h, rx: CHIP.r, fill: shade(cols[j], 0.1), stroke: rgb(cols[j], 0.55), "stroke-width": 1 }, g);
    const t = text(g, chipX[j] + CHIP.w / 2, CHIP.y + 18.5, f.sym, { size: 12, fill: SUB, a: "middle" });
    const v = el("tspan", { dx: 6, "font-weight": 650, fill: INK }, t);
    v.textContent = "–";
    R.chips.push(v);
    tipOn(g, () => tipHTML(`${sub(f.sym)} · ${f.name}`, "", f.rule));
  });

  // 특징 → ξ_t 칸: 네 띠가 고른 상태 칸 하나로 모인다 (상태가 바뀌면 미끄러져 옮겨 감)
  const gConv = el("g", { "data-part": "cv", "data-tut": "state", "data-fl": "d" }, gQL);
  for (let j = 0; j < 4; j++) R.conv.push(el("path", { class: "qf-band", fill: rgb(cols[j], 0.24) }, gConv));

  // Q-table → action: 옅은 꽃병 모양(표 전체) 위에 ξ_t 열에서 나온 진한 띠. 둘 다 Q 18칸 줄의 너비로 칸 윗변에 꼭 맞게 닿는다.
  // 진한 띠는 늘 옅은 꽃병 안에 든다 (위는 안쪽, 아래는 같은 자리이고 곡선 모양이 같음)
  const gTB = el("g", { "data-part": "tab", "data-tut": "q", "data-fl": "d" }, gQL);
  el("path", { d: band(vx0, vx1, tabBot, qx0, qx0 + qTot, qy), fill: "#eef0f3" }, gTB);
  R.colBand = el("path", { class: "qf-band", fill: rgb([91, 100, 114], 0.2) }, gTB);

  // ξ_t: 72칸 원-핫 (실제 값: 고른 칸 = 1, 나머지 = 0)
  const gVec = el("g", { class: "qf-cells", "data-part": "xi", "data-tut": "state" }, gQL);
  for (let i = 0; i < QL.n; i++) el("rect", { x: vx0 + i * VEC.cw, y: VEC.y, width: VEC.cw - 0.6, height: VEC.h, fill: shade(PAL.real, 0), "data-xi": i }, gVec);
  tipOn(gVec, (t) => {
    const i = t.dataset?.xi;
    if (i == null) return null;
    return tipHTML(`state ξ = ${i}`, "", `${stateText(decode(+i))}${+i === R.xi ? " · <b>now</b>" : ""}`);
  });

  // Q-table: 가로 = 상태 ξ (72, 위 원-핫 칸과 같은 줄), 세로 = 행동 k (18). 학습한 값 (paintNets). 학습 때 한 번도 안 가 본 상태의 열은 빈 칸
  const gTab = el("g", { class: "qf-cells", "data-part": "tab", "data-tut": "table" }, gQL);
  for (let k = 0; k < TAB.rows; k++) for (let i = 0; i < QL.n; i++) {
    R.tab.push(el("rect", { x: vx0 + i * VEC.cw, y: TAB.y + k * VEC.cw, width: VEC.cw - 0.6, height: VEC.cw - 0.6, fill: BLANK, "data-xi": i, "data-k": k }, gTab));
  }
  tipOn(gTab, (t) => {
    const i = t.dataset?.xi, k = t.dataset?.k;
    if (i == null || k == null) return null;
    const T = opts.agents?.ql?.net, seen = T?.visits[i];
    return tipHTML(`Q[${i}, ${k}]${seen ? ` = ${f2(T.table.data[i * TAB.rows + +k])}` : ""}`, "", `state ξ = ${i}: ${stateText(decode(+i))}<br>action k = ${k}: ${opts.actName(+k)}`
      + (T ? `<br>${seen ? `this state came up ${seen.toLocaleString("en")} times in training` : "never visited in training, so nothing was learned"}` : ""));
  });

  // 영역 테두리 (Q-learning만: 고른 상태의 원-핫 칸(검정)과 그 아래 Q-table 열). 열 하나 크기로 그리고 무리 이동(transform)으로 ξ_t 열에 옮긴다.
  // DQN에서는 숨긴다 (placeHL)
  R.hl = el("g", { class: "qf-hl", "pointer-events": "none" });
  el("rect", { x: -1, y: f1(VEC.y - 3), width: f1(VEC.cw + 1.4), height: f1(tabBot - VEC.y + 6), rx: 2,
    fill: "rgba(27,30,38,.05)", stroke: INK, "stroke-width": 1.2, "data-part": "tab", "data-tut": "table" }, R.hl);
  el("rect", { class: "qf-hl-cell", x: 0, y: VEC.y, width: VEC.cw - 0.6, height: VEC.h, fill: INK, "data-part": "xi", "data-tut": "state" }, R.hl);

  // ----- [DQN] Q-learning의 세 단계를 같은 자리에서 학습하는 층으로 바꾼다 (baselines/dqn.py QNetwork) -----
  //   특징 d, l, c, p (손으로 정한 규칙)  → layer 1 x^Q_1 (256, ReLU): 36개 입력이 모두 모든 칸으로 (W^Q_1, 256 × 36)
  //   원-핫 상태 ξ_t (72)               → layer 2 φ_t (256, ReLU) (W^Q_2, 256 × 256)
  //   Q-table (72 × 18)에서 ξ_t 열 하나 읽기 → Q head W^Q_3 (18 × 256): φ_t로 모든 열을 가중해 더함 → Q(o_t, ·)
  //   층 값 x^Q_1 · φ_t는 매 스텝 (updateAgent), 가중치 W^Q_3은 처음 한 번 (paintNets)
  {
    const DN = 256, dw = (vx1 - vx0) / DN, L1y = CHIP.y + (CHIP.h - VEC.h) / 2, NEUB = rgb([91, 100, 114], 0.07);
    // 튜토리얼 묶음(data-tut)은 Q-learning에서 같은 자리의 묶음과 같은 키: layer 1 = feat, φ_t = state, Q head = table, W^Q_3 띠 = q
    const gW = el("g", {}, gDQN);
    el("path", { d: band(cellX[0], cellX[35] + IN.cw, pb, vx0, vx1, L1y), fill: NEUB, "data-part": "w1", "data-tut": "feat", "data-fl": "d" }, gW);                // W^Q_1: 36 → 256
    el("path", { d: band(vx0, vx1, L1y + VEC.h, vx0, vx1, VEC.y), fill: NEUB, "data-part": "w2", "data-tut": "state", "data-fl": "d" }, gW);                         // W^Q_2: 256 → 256
    el("path", { d: band(vx0, vx1, tabBot, qx0, qx0 + qTot, qy), fill: rgb([91, 100, 114], 0.2), "data-part": "w3", "data-tut": "q", "data-fl": "d" }, gW);  // W^Q_3 φ_t: 모든 열 → Q 18칸
    R.wl = { k: null, g: el("g", { class: "qf-wl", "pointer-events": "none" }, gW), x: (i) => vx0 + (i + 0.5) * dw, y0: tabBot, y1: qy };   // Q 칸에 마우스를 올렸을 때의 가중치 선 (weightLines)
    // 층 값 · 가중치: 흰 바탕 + 테두리 위에 256칸 (사이의 띠와 구분되게). arr = 칸을 담을 곳 (층 값). 없으면 가중치 (칸은 paintNets가 색마다 도형 하나로)
    const TUT = { l1: "feat", l2: "state", head: "table" };
    R.tutAD = {};
    const layer = (y, h, part, name, dim, note, arr) => {
      const g = el("g", { "data-part": part, "data-tut": TUT[part] }, gDQN);
      R.tutAD[TUT[part]] = [g];
      el("rect", { x: vx0 - 2, y: y - 2, width: vx1 - vx0 + 4, height: h + 4, rx: 2.5, fill: "#fff", stroke: EDGE, "stroke-width": 1 }, g);
      const gc = el("g", { class: "qf-cells" }, g);
      el("rect", { class: "qf-hit", x: vx0, y, width: vx1 - vx0, height: h, fill: "transparent" }, gc);
      if (!arr) { R.w3 = { g: gc, x: vx0, y, dw }; tipOn(g, tipHTML(name, dim, note)); return; }
      for (let i = 0; i < DN; i++) arr.push(el("rect", { x: (vx0 + i * dw).toFixed(2), y, width: (dw - 0.45).toFixed(2), height: h, fill: shade(PAL.real, 0), "data-i": i }, gc));
      const key = part === "l1" ? "x1" : "phi";
      tipOn(g, (t) => { const i = t.dataset?.i, v = R.ag?.[key]?.[i]; return tipHTML(name, dim, `${v == null ? "" : `unit ${+i + 1}: ${f2(v)}<br>`}${note}`); });
    };
    const S = (m, k) => `${m}<sup>Q</sup><sub>${k}</sub>`;
    layer(L1y, VEC.h, "l1", `${S("x", 1)} = ReLU(${S("W", 1)} o<sub>t</sub> + ${S("b", 1)})`, "256",
      `layer 1: every unit mixes all 36 inputs (${S("W", 1)}: 256 × 36), learned features in place of the hand-made d, l, c, p`, R.l1);
    layer(VEC.y, VEC.h, "l2", `φ<sub>t</sub> = ReLU(${S("W", 2)} ${S("x", 1)} + ${S("b", 2)})`, "256",
      `layer 2: the network's own description of the situation, in place of the one-hot state ξ<sub>t</sub> (${S("W", 2)}: 256 × 256)`, R.l2);
    // 가중치 선이 보이는 동안 그 줄(k)만 또렷하게: 위아래 다른 줄을 덮는 옅은 흰색
    const veil = (g) => [0, 1].map(() => el("rect", { x: vx0, y: TAB.y, width: vx1 - vx0, height: 0, fill: "#fff" }, g));
    layer(TAB.y, TAB.rows * VEC.cw, "head", `Q head ${S("W", 3)}`, "18 × 256",
      `Q(o<sub>t</sub>, ·) = ${S("W", 3)} φ<sub>t</sub> + ${S("b", 3)}: every column is weighted by φ<sub>t</sub> and added up (the Q-table read only the one column ξ<sub>t</sub>). The cells are the learned weights (darker = larger, light = negative)`);
    R.wl.veil = el("g", { class: "qf-wl", "pointer-events": "none" }, R.w3.g.parentNode);
    R.wl.rows = veil(R.wl.veil);
  }
  svg.appendChild(R.hl);   // 영역 테두리는 두 구조의 가운데 부분 위에
  placeHL();

  // action 줄 (바탕 도형 없이 칸만): Q(ξ_t, ·) 18칸 → ε-greedy → a_t (전진 · 회전 · 점프 세로 3칸, 여기서 게임으로 띠가 나감)
  //   Q 줄 → ε-greedy: Q 칸 높이로 Q 줄 오른쪽 끝에서 나와 가늘어지며 ε-greedy로 (18개 값이 모두 들어감)
  //   ε-greedy → a_t: 가는 세 띠가 펼쳐지며 굵어져 a_t 칸 하나하나의 높이로 칸 왼쪽 변에 꼭 맞게 (색 = 그 행동의 색)
  //   이 줄 전체(Q 값 · ε-greedy · a_t)는 Q-learning · DQN만 (fly-worldmodel에서는 행동이 뇌 틀에서 나옴)
  const gQA = el("g", { class: "qf-only-q" }, svg);
  {
    const gE = el("g", {}, gQA), hw = ACT.w0 / 2, gx1 = epsX + ACT.eps;
    el("path", { d: hband(qx0 + qTot, qy, qy + ACT.qw, epsX, acy - hw, acy + hw), fill: rgb([91, 100, 114], 0.2), "data-part": "qe", "data-tut": "act", "data-fl": "r" }, gE);
    R.fanQ = actFan(el("g", { "data-part": "ea", "data-tut": "act", "data-fl": "r", "data-or": 2 }, gE), gx1, acy, ax, aY, (c) => rgb(c, TONE.none));
  }
  const gQ = el("g", { class: "qf-cells", "data-part": "q", "data-tut": "q" }, gQA);
  el("rect", { class: "qf-hit", x: qx0, y: qy, width: qTot, height: ACT.qw, fill: "transparent" }, gQ);   // 칸 사이 틈에서 풍선 · 가중치 선이 깜빡이지 않게
  for (let k = 0; k < 18; k++) R.qc.push(el("rect", { x: qx0 + k * ACT.qp, y: qy, width: ACT.qw, height: ACT.qw, rx: 1.5, fill: BLANK, stroke: EDGE, "stroke-width": 0.6, "data-k": k }, gQ));
  // 이번 스텝에 고른 행동 k_t의 칸 (검은 테두리, ξ_t 열의 테두리와 같은 뜻: 지금 고른 것)
  R.kBox = el("rect", { x: qx0 - 1, y: qy - 1, width: ACT.qw + 2, height: ACT.qw + 2, rx: 2, fill: "none", stroke: INK, "stroke-width": 1.4, opacity: 0, "pointer-events": "none" }, gQ);
  const qArg = () => (R.mode === "dqn" ? "o<sub>t</sub>" : "ξ<sub>t</sub>");
  gQ.addEventListener("mouseleave", () => weightLines(null));
  tipOn(gQ, (t) => {
    const k = t.dataset?.k;
    if (k == null) return null;
    weightLines(+k);
    const a = R.ag, now = !a || +k !== a.k ? "" : a.random ? " · <b>picked at random (ε) this step</b>" : " · <b>picked: the largest Q</b>";
    return tipHTML(`Q(${qArg()}, ${k})${a ? ` = ${f2(a.q[k])}` : ""}`, "", `${opts.actName(+k)}${now}<br>= ${R.mode === "dqn" ? `row ${k} of W<sup>Q</sup><sub>3</sub> φ<sub>t</sub> + b<sup>Q</sup><sub>3</sub>${R.wl.k == null ? "" : " (darker line = larger)"}` : `Q[ξ<sub>t</sub>, ${k}], the column above`}`);
  }, () => {   // 위의 띠 · 가중치 선을 가리지 않게 칸 아래에
    const c = R.qc[0].getBoundingClientRect();
    return { y: c.bottom, top: c.top, x: R.w3.g.getBoundingClientRect().right };
  });
  const te = text(gQA, epsX + ACT.eps / 2, ACT.y + ACT.h / 2 + 4, "ε-greedy", { size: 11, fill: SUB, a: "middle" });
  te.dataset.part = "qe";
  te.dataset.tut = "act";
  tipOn(te, () => tipHTML("ε-greedy", "", `with probability 1 − ε the k with the largest Q(${qArg()}, k), otherwise a random k (ε = 0.05 here, as at the end of training); a<sub>t</sub> = A[k<sub>t</sub>] (18 actions = forward {0, +0.5, +1} × turn {−1 left, 0, +1 right} × jump {−1 no, +1 yes})`));
  const gA = el("g", { class: "qf-cells", "data-part": "ea", "data-tut": "act", "data-or": 3 }, gQA);
  R.qa = actCells(gA, ax, aY);
  tipOn(gA, (t) => {
    const i = t.dataset?.a;
    return i == null ? null : actTip(+i, R.ag?.act?.[i]);
  });

  // 왼쪽 단계 이름 (a 이름 · b 크기 · c DQN에서 무엇을 바꿨는지). 두 구조가 같이 쓰는 이름은 tAll, 다른 것은 tQL · tDQN.
  // 이름도 누를 수 있다 (그 줄의 계산). part = 그 줄의 부분 (계산 화면에서 그 줄이 흐려지고 또렷해지는 것도 그림과 같이)
  //   tut: 튜토리얼에서 함께 나타나는 묶음 (data-tut)
  const label = (y, part, a, b, p = tAll, c, tut) => {
    const g = el("g", { "data-part": part, "font-style": "italic" }, p);   // 이름 · 크기 · 설명 모두 이탤릭 (사용자: 통일)
    if (tut) g.dataset.tut = tut;
    // 줄 이름표: Driver.js 방식에서 밝힐 곳에 포함 (tutRect lab). 구조마다 따로 (두 구조가 같이 쓰는 이름은 둘 다에)
    const ms = p === tQL ? ["ql"] : p === tDQN ? ["dqn"] : p === tQ ? ["ql", "dqn"] : p === tAll ? ["ql", "dqn", "wm", "noh", "noz"] : ["dv3"];
    if (tut && tut !== "act") for (const m of ms) (((R.tutLab ??= {})[m] ??= {})[tut] ??= []).push(g);
    const n = a ? text(g, LX, y, a, { size: 12.5, w: 600, fill: NEU_T, a: "end" }) : null;
    if (n && tut === "act") R.actLab = n;   // "action" 이름 (튜토리얼 노란 표시 tutHint)
    const t = b != null ? text(g, LX, y + 15, b, { size: 11, fill: SUB, a: "end" }) : null;
    if (c) text(g, LX, y + 29, c, { size: 10, fill: "#8d94a3", a: "end" });
    return t;
  };
  R.inLab = label(IN.cy + 8, "in", "input", "o_t · 36", tAll, null, "vec").parentNode;   // 구조에 따라 위아래로 (placeIn)
  R.inLab.setAttribute("class", "qf-no-dv3");
  label(CARD.y + CARD.h / 2 - 4, "card", "input", "x_t · 64 × 64 × 3", el("g", { class: "qf-m", "data-ms": "dv3" }, tWM), null, "card");
  label(ACT.y + 26, "q qe ea", "action", null, tQ, null, "act");
  label(CHIP.y + 12, "chip fb", "features", "d, l, c, p", tQL, null, "feat");
  R.xiLab = label(VEC.y + 11, "xi cv", "state", "ξ_t = –", tQL, null, "state");
  label(TAB.y + 60, "tab", "Q-table", `${QL.n} × 18`, tQL, null, "table");
  label(ACT.y + 26, "q qe ea", null, "Q(ξ_t, ·) → a_t", tQL, null, "act");
  label(CHIP.y + 12, "l1 w1", "layer 1", "x^Q_1 · 256, ReLU", tDQN, "replaces d, l, c, p", "feat");
  label(VEC.y + 11, "l2 w2", "layer 2", "φ_t · 256, ReLU", tDQN, "replaces ξ_t", "state");
  label(TAB.y + 60, "head w3", "Q head", "W^Q_3 · 18 × 256", tDQN, "replaces Q-table", "table");
  label(ACT.y + 26, "q qe ea", null, "Q(o_t, ·) → a_t", tDQN, null, "act");

  // ===== [두 틀 구조: fly-worldmodel · without h · without z · DreamerV3] (buildWM). 제목만 찌그러지지 않는 쪽에 =====
  R.ttl = [text(tWM, 24, 30, "", { size: 16, w: 650, fill: NEU_T }), text(tWM, 24, 48, "", { size: 11, fill: SUB })];   // 글은 setMode가 (NAMES)
  for (const e of R.ttl) e.dataset.tut = "title";
  const gWM = el("g", { class: "qf-only-wm" }, svg);
  buildWM(gWM);
  //   두 틀의 이름은 왼쪽 단계 이름 자리에 (찌그러지지 않음), 틀 색으로, 틀의 세로 가운데. 설명 없이 이름만 (사용자 2026-12-27 "밑 문구는 없애고 칸 중앙에")
  for (const [b, c, tut] of [[WMF, PURC, "wmf"], [BRF, TEALC, "brf"]]) {
    const g = el("g", { "font-style": "italic", "data-tut": tut }, tWM), n = text(g, LX, b.y + b.h / 2 + 4.5, b === WMF ? "World model" : "", { size: 12.5, w: 650, fill: c.t, a: "end" });
    if (b === BRF) R.ttl.push(n);
  }

  // ----- 가운데 그림을 한 무리(qf-stage)로: 계산 화면을 열면 이 무리만 왼쪽 끝(φ_t · Q head 테두리 왼쪽)을 축으로 가로로 찌그러진다.
  //   제목 · 단계 이름은 그 위에 따로 (찌그러지지 않음) -----
  R.stage = el("g", { class: "qf-stage" });
  while (svg.firstChild) R.stage.appendChild(svg.firstChild);
  svg.append(R.stage, tAll, tQL, tDQN, tQ, tWM);
  // 쪼개지는 움직임 (split)의 덩어리 · 자르는 줄 · 위아래 조각: 맨 뒤에 (평소에는 보이지 않음)
  R.old = { ql: gQL, dqn: gDQN, q: gQA, wm: gWM };
  {
    const g = el("g", { "pointer-events": "none" }), box = (y, h) => el("rect", { x: WMF.x, y, width: WMF.w, height: h, rx: 12, fill: SP.fill, stroke: SP.edge, "stroke-width": 1, opacity: 0 }, g);
    const whole = box(SP.top, BRF.y + BRF.h - SP.top), line = el("rect", { x: WMF.x - 8, y: SP.at - 1, width: WMF.w + 16, height: 2, fill: "#7d8594", opacity: 0, "pointer-events": "none" }, g);
    R.sp = [whole, line, box(SP.top, SP.at - SP.top), box(SP.at, BRF.y + BRF.h - SP.at)];
    R.stage.prepend(g);
    R.stage.append(line);   // 자르는 줄 · 이음매는 맨 앞에
  }
  R.sqx = vx0 - 5; R.sqr = vx1 + 5;   // 찌그러지는 축 · 그림 오른쪽 끝 (영역 테두리 DQN 자리의 양끝)
  R.stage.style.transformOrigin = `${f1(R.sqx)}px 0px`;
  R.stage.style.transform = "scaleX(1)";
  paintNets();
  // 누르기: 부분 → 그 계산, 빈 곳 → 계산 화면 닫기 (계산 화면이 열려 있을 때)
  host.addEventListener("click", (e) => {
    const part = e.target.closest?.("[data-part]")?.dataset.part.split(" ")[0], f = part && clickOf(part);
    // 튜토리얼 동안은 노랗게 표시한 부분(tut-can)만 (모두 보이는 단계는 전부)
    if (f) { if (!R.tut || R.tutAny || e.target.closest?.(".tut-can")) focusOn(f[0], f[1], part); }
    else if (R.focus) unfocus();
  });

  // ----- 게임과 오가는 띠 (.qf-link 층). 경로는 layoutLinks가 화면 위치를 재서 정한다 -----
  //   게임 → 카드: 게임 화면 위쪽 가운데에서 곧은 두꺼운 기둥이 올라와, 위 모서리에서 왼쪽으로 꺾여 얇은 띠가 되고
  //   그림 오른쪽 끝에서 그림 쪽 얇은 띠와 이어진다 (윗변이 한 줄)
  R.band = el("path", { fill: BAND, "data-tut": "band" }, link);
  //   a_t → 게임: 세 띠가 오른쪽으로 가다 위로 꺾여 게임 화면 아래의 세 입력(전진 · 회전 · 점프)으로 들어감
  //   전진 · 회전은 끝에서 두 키로 갈라짐 (R.forks: 눌리는 키 쪽 가지만 켜짐). 키보드 판 위 · 키 아래에 그림
  R.kb = el("rect", { class: "qf-kb", rx: 9, height: PORT.h, "data-tut": "ports" }, link);
  const gR = el("g", { "data-tut": "out", "data-fl": "rib" }, link);
  for (let i = 0; i < 3; i++) R.ribs.push(el("path", { class: "qf-glow", fill: "none", stroke: flat(A_COL[i], TONE.none) }, gR));
  R.forks = KEYS.map((ks, i) => {
    const g = el("g", {}, gR);
    return ks.length < 2 ? [] : ks.map(([, sign]) => ({ sign, e: el("path", { class: "qf-glow", fill: "none", stroke: flat(A_COL[i], TONE.none) }, g) }));
  });
  const portG = [];
  for (let i = 0; i < 3; i++) {
    const g = el("g", { class: "qf-port", "data-tut": "ports", "data-port": i }, link);   // 튜토리얼: 게임 설명 때 먼저 나타남 (세 띠 "out"은 나중에)
    portG.push(g);
    const hit = el("rect", { fill: "transparent" }, g);   // 키 사이 · 글자 둘레도 한 묶음으로
    const t = el("text", { class: "qf-pt", "text-anchor": "middle", "font-size": 12, "font-weight": 600 }, g);
    el("tspan", {}, t).textContent = A_NAME[i];
    const val = el("tspan", { class: "qf-pval", "font-weight": 700 }, t);
    //   키 하나 = 옆면(base) + 눌리면 내려가는 윗면(top: face + 글자)
    const keys = KEYS[i].map(([name, sign]) => {
      const kg = el("g", { class: "qf-key" }, g), base = el("rect", { rx: 5, fill: rgb(KEY_SIDE) }, kg), top = el("g", { class: "qf-glow" }, kg), face = el("rect", { rx: 5, fill: "#fff", stroke: rgb(KEY_EDGE), "stroke-width": 1 }, top);
      const mark = name === "space" ? el("text", { "text-anchor": "middle", "font-size": 11.5, "font-weight": 600 }, top) : el("path", { d: "M0,5.5V-5M-4.4,-0.8L0,-5.2L4.4,-0.8" }, top);
      if (name === "space") mark.textContent = "Space";
      return { name, sign, base, top, face, mark };
    });
    tipOn(g, () => actTip(i, (framed() ? R.wv : R.ag)?.act?.[i], `${A_NAME[i]} · game input`));
    R.ports.push({ g, hit, t, val, keys });
  }

  // 튜토리얼: 설명 풍선이 가리킬 부분 (tutRect)과, 게임 → 카드 띠가 게임 쪽에서부터 자라 나오게 하는 가림막 (tutGrowBand).
  R.tutA = { band: [R.band], card: [cg], vec: [gIn], feat: chipG, state: [gVec], table: [gTab], q: [gQ], act: [te, gA], out: portG, ports: portG };
  {
    const parts = (parent, id, kinds) => {   // 가림막 하나 = 번지는 끝(gradient)을 가진 사각형 몇 개
      const d = el("defs", {}, parent), fills = kinds.map((k, i) => {
        const g = el(k, { id: `${id}-${i}`, gradientUnits: "userSpaceOnUse" }, d);
        return { g, a: el("stop", { offset: 0, "stop-color": "#fff", "stop-opacity": 1 }, g), b: el("stop", { offset: 1, "stop-color": "#fff", "stop-opacity": 0 }, g) };
      }), m = el("mask", { id }, d);
      return fills.map((f, i) => ({ ...f, r: el("rect", { fill: `url(#${id}-${i})` }, m) }));
    };
    const [col, lane] = parts(link, "qf-grow-l", ["linearGradient", "linearGradient"]), [tail, box] = parts(svg, "qf-grow-s", ["linearGradient", "linearGradient"]);
    const ex = ENC.x + ENC.w;
    put(tail.r, { x: ex - 0.5, y: ENC.y - 2, width: VBW - ex + 2, height: THIN + 2 });
    put(box.r, { x: ENC.x - 2, y: ENC.y - 2, width: ENC.w + 2, height: ENC.h + 5 });
    el("rect", { fill: box.r.getAttribute("fill"), x: ex - 0.5, y: ENC.y + THIN, width: 10, height: 12 }, box.r.parentNode);   // 얇은 띠 아랫변이 두꺼운 부분으로 꺾이는 둥근 모서리: 두꺼운 부분과 함께
    R.grow = { col, lane, tail, box };
  }
  // a_{t−1} 길의 가림막 (draw "lane"). qf-stage 밖에: 그 안의 선은 non-scaling-stroke라 점선 길이가 맞지 않음
  R.lanes.forEach((L, i) => {
    L.id = `qf-lane${i}`;
    L.line = el("path", { d: L.d, fill: "none", stroke: "#fff", "stroke-width": f1(WA.rw + 2 * WA.r + 2) },
      el("mask", { id: L.id, maskUnits: "userSpaceOnUse", x: 0, y: 0, width: VBW, height: VBH }, el("defs", {}, svg)));
  });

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
  R.svg.classList.toggle("qf-nolink", !show);   // 게임으로 가는 띠가 없을 때 (좁은 화면): a_{t−1} 길을 a_t 칸까지 이어 그림 (.qf-stub)
  if (!show) { if (R.visible) releaseGame(); return; }
  const P = (x, y) => new DOMPoint(x, y).matrixTransform(m), s = m.a, wm = framed();
  // a_t 세 칸 (게임으로 띠가 나가는 곳): Q-learning · DQN은 action 줄, fly-worldmodel은 뇌 틀 오른쪽 (스케치)
  const aX = wm ? WA.x + WA.w : R.ax + ACT.aw, aY = wm ? WA.y : R.aY, aH = ACT.ah;
  const end = P(VBW, ENC.y), bT = end.y, bB = bT + THIN * s, aTop = P(0, aY(0)).y;
  // 1) 게임 화면 자리: 위 = 얇은 띠 아랫변 + 기둥 높이, 아래 + 세 입력 ≤ a_t 위 − 26px. 너비는 칸 안쪽 너비를 넘지 않게
  const panel = g.parentElement, cs = getComputedStyle(panel);
  const wMax = panel.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const base = g.getBoundingClientRect().top - (parseFloat(g.style.marginTop) || 0);
  const top = bB + COL.h * s;
  const u = kbScale(s), size = Math.floor(Math.max(160, Math.min(wMax, aTop - 26 - (PORT.h + PORT.below) * u - top)));
  const mt = `${Math.max(0, Math.round(top - base))}px`, wd = `${size}px`;
  if (g.style.marginTop !== mt) g.style.marginTop = mt;
  if (g.style.width !== wd) g.style.width = wd;
  const gr = g.getBoundingClientRect();
  const key = [gr.left, gr.top, gr.width, m.a, m.e, m.f].map((v) => Math.round(v)).join(",") + R.mode;
  if (key === R.linkKey) return;
  R.linkKey = key;
  // 2a) 게임 → 띠 (한 도형): 그림 오른쪽 끝에서 얇은 띠가 오른쪽으로 가다, 위 모서리에서 아래로 꺾여 곧은 두꺼운 기둥이 되어
  //     게임 화면 위쪽 가운데(너비의 COL.l ~ COL.r)에 붙는다 (경로는 그림 쪽에서 게임 쪽으로 적었지만 같은 띠)
  const x0 = end.x - 1, xr = gr.left + COL.r * gr.width, xl = Math.max(x0 + 2 * COL.fi, gr.left + COL.l * gr.width), rc = COL.rc, fi = COL.fi;
  R.band.setAttribute("d", `M${f1(x0)},${f1(bT)} H${f1(xr - rc)} Q${f1(xr)},${f1(bT)} ${f1(xr)},${f1(bT + rc)} V${f1(gr.top)} H${f1(xl)}`
    + ` V${f1(bB + fi)} Q${f1(xl)},${f1(bB)} ${f1(xl - fi)},${f1(bB)} H${f1(x0)} Z`);
  R.bandBox = { x0, xl, xr, bT, bB, top: gr.top, fi };   // 튜토리얼에서 자라 나올 때 (tutGrowBand)
  // 2b) a_t → 게임 화면 아래의 키보드: 오른쪽으로 가다 위로 꺾여 키 아래로 들어감 (위 칸 = 왼쪽 묶음 = 안쪽 고리). 두 키 묶음은 끝에서 좌우로 갈라짐
  //     판 너비 = 게임 화면 (작으면 글자가 들어갈 PORT.min까지, 게임 칸 안에서)
  const pr = panel.getBoundingClientRect(), pl = pr.left + parseFloat(cs.paddingLeft), kbw = Math.min(wMax, Math.max(gr.width, PORT.min * u));
  const kx = Math.max(pl, Math.min(pl + wMax - kbw, gr.left + (gr.width - kbw) / 2)), py = gr.bottom + PORT.below * u, pad = PORT.pad * u, kh = PORT.kh * u, fh = (PORT.kh - PORT.side) * u, rw = Math.max(5, aH * s * ACT.rib);
  const kw = (kbw - 2 * pad) * PORT.kw, y1 = py + PORT.ky * u, kb = y1 + kh;
  R.ku = u;
  R.kb.setAttribute("x", f1(kx)); R.kb.setAttribute("y", f1(py)); R.kb.setAttribute("width", f1(kbw)); R.kb.setAttribute("height", f1(PORT.h * u)); R.kb.setAttribute("rx", f1(9 * u));
  for (let i = 0, x = kx + pad; i < 3; i++) {
    const p = R.ports[i], two = p.keys.length > 1, w = two ? 2 * kw + PORT.in * u : kx + kbw - pad - x, cx = x + w / 2, a = P(aX, aY(i) + aH * 0.5);
    const fy = two ? kb + Math.min(PORT.fork * u, 0.58 * (a.y - kb)) : kb;
    R.ribs[i].setAttribute("d", corner(a.x, a.y, cx, a.y, cx, fy));
    R.ribs[i].setAttribute("stroke-width", f1(rw));
    p.hit.setAttribute("x", f1(x)); p.hit.setAttribute("y", f1(py)); p.hit.setAttribute("width", f1(w)); p.hit.setAttribute("height", f1(PORT.h * u));
    p.t.setAttribute("x", f1(cx)); p.t.setAttribute("y", f1(py + PORT.lab * u)); p.t.setAttribute("font-size", f1(12 * u));
    p.keys.forEach((k, j) => {
      const q = two ? kw : w, x1 = x + j * (kw + PORT.in * u), m1 = x1 + q / 2;
      for (const [e, y, h] of [[k.base, kb - fh, fh], [k.face, y1, fh]]) { e.setAttribute("x", f1(x1)); e.setAttribute("y", f1(y)); e.setAttribute("width", f1(q)); e.setAttribute("height", f1(h)); e.setAttribute("rx", f1(5 * u)); }
      if (k.name === "space") { k.mark.setAttribute("x", f1(m1)); k.mark.setAttribute("y", f1(y1 + fh / 2 + 4 * u)); k.mark.setAttribute("font-size", f1(11.5 * u)); }
      else k.mark.setAttribute("transform", `translate(${f1(m1)},${f1(y1 + fh / 2)}) rotate(${ARROW[k.name]}) scale(${u.toFixed(2)})`);
      const f = R.forks[i][j]?.e;
      if (f) { const d = fy - kb; f.setAttribute("d", `M${f1(cx)},${f1(fy + 1)} V${f1(fy)} C${f1(cx)},${f1(kb + 0.35 * d)} ${f1(m1)},${f1(fy - 0.3 * d)} ${f1(m1)},${f1(kb - 1)}`); f.setAttribute("stroke-width", f1(rw)); }
    });
    x += w + PORT.out * u;
  }
}

// 게임 한 스텝마다: 관측 → 카드 막대 · 가닥 진하기 · input 칸 · 특징 · 상태 칸 · Q-table 열
//   x: 두 틀 구조는 explorer.js source() — { wm: { e, h, z, prior, recon, reward, value }, rates, act },
//      without z · without h는 of: "noz" · "noh" (값을 계산한 모델)도 있음,
//      Q-learning · DQN은 그 모델의 이번 스텝 (sim/agents.js choose: q, k, random, x1, phi … + act = 게임에 들어간 행동), 없으면 null
export function updateQFlow(obs, x) {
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
  if (framed()) { updateWM(x); return; }
  updateAgent(x);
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

// ========== 두 틀 구조 그리기: fly-worldmodel (사용자 스케치 그대로) · without h · without z · DreamerV3 ==========
// (배치는 위 WG · WMF · BRF · RW · HD · BR · WA · NZ · D3)
// 보라 틀 = 월드모델, 청록 틀 = 초파리 뇌 (위 → 아래: 감각 → 중간 → 하행). 두 모델이 닿는 곳은 두 군데뿐:
//   ô_t 줄 → 뇌 감각 줄 (상상할 때 뇌가 받는 감각), 뇌의 a_t → GRU (a_{t−1}). 연결 위에는 글자를 쓰지 않음
//   (encoder · decoder · ô_t · a_{t−1} … 사용자 2026-12-27 "연결 중간중간있는 encoder같은 문구는 전부 없앴으면"). 무엇이 지나가는지는 풍선 도움말 · 계산 화면 · 튜토리얼이 알려 줌.
// 뇌 벡터의 칸은 뉴런 몇 개의 평균 발화율 (무리는 explorer.js가 opts.groups로 줌, makeBins)
// 네 구조는 같은 틀 · 같은 자리를 쓰고 다른 부분만 바뀐다 (사용자 2026-12-26 "다른 모델들도 지금 느낌으로"): 같은 부분은 한 번만 그려 구조를 바꿔도 그대로 있고,
//   다른 부분은 무리(.qf-m, data-ms = 보이는 구조들)로 겹쳐 그려 setMode가 바꿔 보인다.
//   without h: GRU 자리에 지난 스텝의 z_{t−1} (기억이 없으니 넘어오는 것은 [z_{t−1}; a_{t−1}]뿐). 그것이 h_t 대신 Posterior · Prior로 들어감
//   without z: z_t · ẑ_t가 없음. 가운데 한 줄로 e_t → h_t(+ a_{t−1}) → Heads
//   DreamerV3: 화면 그림 x_t → CNN → e_t, 큰 GRU, 아래 틀은 뇌 대신 Critic · Actor ([h_t; z_t]를 이어 붙여 받음)
// 뒤의 셋은 학습한 모델이 없어 그 모델이 만들 값은 빈 칸이고, 실제로 있는 입력 (o_t, e_t, z_{t−1}, 화면) · 뇌만 값이 있다 (updateWM)
function buildWM(gW) {
  R.wfr = [];   // 두 틀 (split)
  const F = R.wf = { e: [], h: [], zp: [], z: [], p: [], eC: [], hC: [], o: [], rvT: [], sens: [], mid: [], dn: [], a: [] };
  const TA = R.tutAW = {}, TL = (R.tutLab ??= {});
  for (const m of FRAMED) { TA[m] = {}; TL[m] ??= {}; }
  // 이 뒤로 그리는 것이 보이는 구조들 (인자 없음 = 넷 다)
  let ms = FRAMED, gP = gW;
  const under = (...m) => { ms = m.length ? m : FRAMED; gP = m.length ? el("g", { class: "qf-m", "data-ms": m.join(" ") }, gW) : gW; };
  const regA = (tut, g) => { for (const m of ms) (TA[m][tut] ??= []).push(g); };   // 튜토리얼이 가리킬 부분 · 이름표 (구조마다)
  const regL = (tut, g) => { for (const m of ms) (TL[m][tut] ??= []).push(g); };
  const pb = IN.cyW + IN.ch, inL = R.cellX[0], inR = R.cellX[35] + IN.cw;   // input 칸 아랫변 · 양끝 (이 구조들에서는 납작한 자리)
  const { c0, e0, c1, e1 } = WG, aV = RW.a, bV = RW.b, aB = aV + RW.vh, bB = bV + RW.vh, hB = HD.y + HD.h;
  const pur = (a) => rgb(PURC.c, a), teal = (a) => rgb(TEALC.c, a);
  const grp = (part, tut, cls) => {
    const g = el("g", { "data-part": part, "data-tut": tut }, gP);
    if (cls) g.setAttribute("class", cls);
    regA(tut, g);
    return g;
  };
  // 줄 이름 (칸 바로 왼쪽, 오른쪽 맞춤, 칸 세로 가운데): 이름(굵게) + 아래 기호(회색), 이탤릭. 누르면 그 줄의 계산
  const cap = (xc, y, h, a, b, part, tut) => {
    const g = el("g", { "data-part": part, "data-tut": tut, "font-style": "italic" }, gP);
    const x = xc - WG.lab, yc = y + h / 2;
    text(g, x, b ? yc - 1.5 : yc + 3.5, a, { size: 10, w: 600, fill: NEU_T, a: "end" });
    if (b) text(g, x, yc + 9.5, b, { size: 9.5, fill: SUB, a: "end" });
    regL(tut, g);
    return g;
  };
  const val = (v, d = 3) => (v == null || Number.isNaN(v) ? "" : ` = ${v < 0 ? "−" : ""}${Math.abs(v).toFixed(d)}`);
  const live = () => R.mode === "wm" || R.wx?.of === R.mode;                          // 학습한 모델의 값이 있는 구조 (fly-worldmodel · without z · without h)
  const un = () => (live() ? "" : "<br>blank: this model is not trained");             // 구조만 있는 모델의 빈 칸
  const bor = () => (live() ? "" : " (value from fly-worldmodel)");           // 구조만 있는 모델에서 빌려 온 값
  // 칸 사이 틈을 눌러도 그 부분이 열리게 뒤에 보이지 않는 판 (틈에서 틀을 누르면 계산 화면이 닫혀 버림)
  const hit = (g, x, y, w, h) => el("rect", { x, y, width: w, height: h, fill: "transparent", class: "qf-hit" }, g);

  // ----- 두 틀 (누르면 아무 계산도 열지 않음 → 빈 곳처럼 계산 화면을 닫음). 이름은 build()가 왼쪽 단계 이름 자리에 -----
  for (const [b, c, tut] of [[WMF, PURC, "wmf"], [BRF, TEALC, "brf"]]) {
    const g = el("g", { "data-tut": tut }, gP);
    el("rect", { x: b.x, y: b.y, width: b.w, height: b.h, rx: 12, fill: c.f, stroke: c.line, "stroke-width": 1 }, g);
    R.wfr.push(g);
    regA(tut, g);
  }

  // ----- 월드모델 띠 (보라를 옅게, 칸보다 먼저). 모두 칸의 양끝에서 나와 칸의 양끝으로 -----
  const bnd = (d, part, tut, a = 0.12) => el("path", { d, fill: pur(a), "data-part": part, "data-tut": tut, "data-fl": "d" }, gP);
  //   이어 붙인 입력 [왼쪽; 오른쪽] → 벡터: 두 띠가 벡터 윗변을 절반씩 차지하며 나란히 내려앉음
  //   (사용자 2026-12-26 "concatenate라는게 와닿도록 … 절반씩 들어가는 느낌으로"). 식의 순서는 [h_t; e_t]이지만
  //   그림에서는 띠가 엇갈리지 않게 가까운 쪽 절반으로: e_t(바로 위) → 왼쪽 절반, h_t(오른쪽 위) → 오른쪽 절반.
  //   두 띠는 벡터보다 조금 위(yj)에서 서로 맞붙고, 거기서부터 붙은 채 곧게 내려가 벡터로 들어감
  //   (사용자 2026-12-26 "벡터로 들어가기 전에 두 라인이 서로 붙어서 들어갔으면")
  const zm = (c0 + e0) / 2;
  const joinBand = (a0, a1, b0, b1, yA = aB, yB = bV) => { const yj = yB - 11, m = (yA + yj) / 2;
    return `M${a0},${yA} L${a1},${yA} C${a1},${m} ${b1},${m} ${b1},${yj} L${b1},${yB} L${b0},${yB} L${b0},${yj} C${b0},${m} ${a0},${m} ${a0},${yA} Z`; };
  const drop = (x0, x1, y0, y1) => `M${x0},${y0} H${x1} V${y1} H${x0} Z`;                  // 곧게 아래로
  //   값 하나로 나오는 머리 (r̂_t · v̂_t · ĉ_t, Critic의 v̂_t): 띠가 한 점으로 뾰족하게 모여 이름을 가리킴. 칸 없이 [이름 · 값]만
  //   (사용자 2026-12-27 "선이 좁아지면서 합쳐저서 뾰족하게 나온다음 저 글자를 가르키는 걸로"). 끝으로 갈수록 진하게: 가늘어져도 보이고, 벡터 전체가 값 하나로 모이는 느낌
  const fadeIn = (c, x1, y1, x2, y2, a) => {
    const id = `qf-tip${(R.tipN = (R.tipN || 0) + 1)}`, g = el("linearGradient", { id, gradientUnits: "userSpaceOnUse", x1, y1, x2, y2 }, el("defs", {}, gP));
    for (const [o, q] of [[0, a], [0.55, a * 1.3], [0.8, 0.3], [1, 0.6]]) el("stop", { offset: o, "stop-color": rgb(c), "stop-opacity": q }, g);
    return `url(#${id})`;
  };
  const spike = (x0, x1, y0, xc, yt, part) => {
    const m = (y0 + yt) / 2, fill = fadeIn(PURC.c, 0, y0, 0, yt, 0.1);
    el("path", { d: `M${x0},${y0} H${x1} C${x1},${m} ${xc},${m} ${xc},${yt} C${xc},${m} ${x0},${m} ${x0},${y0} Z`, fill, "data-part": part, "data-tut": "heads", "data-fl": "d" }, gP);
  };
  //   input → e_t [x0, x1] (encoder 깔때기), z_t(없으면 h_t) [x0, x1] → Heads: r̂ · v̂ (왼쪽 열 아래 한 점으로) · ô_t 줄 (decoder, 오른쪽 열 아래로)
  const encHeads = (x0, x1) => {
    bnd(band(inL, inR, pb, x0, x1, aV), "oe", "enc");
    spike(x0, x1, bB, HD.r[0], HD.tip, "zr");
    spike(x0, x1, bB, HD.r[1], HD.tip, "zv");
    bnd(band(x0, x1, bB, c1, e1, HD.y), "zd", "heads", 0.1);
  };
  under("wm", "noh");
  encHeads(c0, e0);
  bnd(joinBand(c0, e0, c0, zm), "ez", "post");
  bnd(joinBand(c1, e1, zm, e0), "hz", "post");                                            // h_t (without h: [z_{t−1}; a_{t−1}]) → 사후
  bnd(drop(c1, e1, aB, bV), "hp", "prior");                                               //                                   → 사전 (곧게 아래로)

  under("noz");
  encHeads(NZ.x0, NZ.x1);
  bnd(drop(NZ.x0, NZ.x1, aB, bV), "eh", "gru");                                                 // e_t → h_t (곧게 아래로)

  under("dv3");
  const dA = D3.a + 2 * RW.vh + 1, dB = D3.b + RW.vh, dH = D3.tip + 2, [t0, t1, t2] = D3.tr;   // GRU · e_t 아랫변, z_t 아랫변, r̂ · ĉ 칸 아랫변, 이어 붙인 줄기 [z | h]
  bnd(band(ENC.x, ENC.x + ENC.w, ENC.y + ENC.h, c0, e0, dA - RW.vh), "oe", "enc");         // 화면 그림 카드 → e_t (CNN)
  bnd(joinBand(c0, e0, c0, zm, dA, D3.b), "ez", "post");
  bnd(joinBand(c1, e1, zm, e0, dA, D3.b), "hz", "post");
  bnd(drop(c1, e1, dA, D3.b), "hp", "prior");
  spike(c0, e0, dB, D3.r[0], D3.tip, "zr");
  spike(c0, e0, dB, D3.r[1], D3.tip, "zc");
  bnd(band(c0, e0, dB, D3.sx, D3.sx + D3.s, dH - D3.s), "zd", "heads", 0.1);
  //   [h_t; z_t] → Critic · Actor: z_t(사후 아래)와 h_t(GRU 아래, 두 열 사이로)가 맞붙어 한 줄기로 내려가 두 신경망의 첫 층으로 갈라짐.
  //   한 도형으로 (모두 같은 방향으로 돌아 겹친 곳도 진해지지 않음)
  {
    const mz = (dB + D3.ty) / 2, yh = D3.b - 8, mh = (dA + yh) / 2, yf = D3.fy;
    bnd(`M${c0},${dB} L${e0},${dB} C${e0},${mz} ${t1},${mz} ${t1},${D3.ty} V${yf} H${t0} V${D3.ty} C${t0},${mz} ${c0},${mz} ${c0},${dB} Z`
      + ` M${c1},${dA} L${e1},${dA} C${e1},${mh} ${t2},${mh} ${t2},${yh} V${yf} H${t1} V${yh} C${t1},${mh} ${c1},${mh} ${c1},${dA} Z`
      + ` ${band(t0, t2, yf, c0, e0, BR.sy)} ${band(t0, t2, yf, c1, e1, BR.sy)}`, "hs", "link", 0.16);
    tipOn(gP.lastChild, tipHTML("[h<sub>t</sub>; z<sub>t</sub>] · world model → Actor · Critic", "2,048 + 512",
      "the model state: memory h<sub>t</sub> and discrete state z<sub>t</sub> joined end to end. The Critic and the Actor each read all of it"));
  }

  // ----- 두 모델이 닿는 곳 1: ô_t 칸 → 뇌 감각 칸 (틀 경계를 넘어 감각 줄 너비로 퍼짐). 보라 (월드모델이 만든 것) -----
  under("wm", "noh", "noz");
  const gDS = el("g", { "data-part": "ds", "data-tut": "ahat", "data-fl": "d" }, gP);
  el("path", { d: band(c1, e1, hB, c0, e1, BR.sy), fill: pur(0.16) }, gDS);
  tipOn(gDS, tipHTML("ô<sub>t</sub> · world model → brain", "36",
    "the world model's rebuilt senses ô<sub>t</sub> flow into the brain's sensory neurons: while imagining, the brain senses the world model's prediction instead of the game"));

  // ----- 뇌 띠 (청록을 옅게, 위 → 아래, 칸 양끝에 맞게) -----
  const tb = (d, part, tut) => el("path", { d, fill: teal(0.13), "data-part": part, "data-tut": tut, "data-fl": "d" }, gP);
  tb(drop(c0, e1, BR.sy + BR.h, BR.my), "sm", "mid");                                     // 감각 → 중간
  tb(drop(c0, e1, BR.my + BR.mh, BR.dy), "md", "dn");                                     // 중간 → 하행
  // ----- DreamerV3 아래 틀의 띠: Critic · Actor 층 사이, Critic 마지막 층 → v̂_t (왼쪽으로, Actor → a_t와 마주 보게) -----
  under("dv3");
  const LY = [BR.sy, (BR.sy + BR.dy) / 2, BR.dy];
  for (const [x, p, tut] of [[c0, "k", "crit"], [c1, "p", "pi"]]) for (let k = 1; k < 3; k++) flowTo(tb(drop(x, x + e0 - c0, LY[k - 1] + BR.h, LY[k]), `${p}${k}${k + 1}`, tut), "d", 2 * k);   // 차례: 1층 1 → 띠 2 → 2층 3 → 띠 4 → 3층 5 → v̂ 띠 6 → v̂ 7
  {
    const y = BR.dy + BR.h / 2, m = (c0 + D3.vx) / 2;                                     // 마지막 층 왼쪽 끝 → 한 점
    tb(`M${c0},${BR.dy} C${m},${BR.dy} ${m},${y} ${D3.vx},${y} C${m},${y} ${m},${BR.dy + BR.h} ${c0},${BR.dy + BR.h} Z`, "kv", "crit");
    flowTo(gP.lastChild, "l", 6).setAttribute("fill", fadeIn(TEALC.c, c0, 0, D3.vx, 0, 0.13));
  }

  //   하행(DreamerV3: Actor 마지막 층) → a_t: Q-learning의 ε-greedy → a_t와 같은 그림 (actFan)
  under();
  R.fanW = actFan(el("g", { "data-part": "da", "data-tut": "act", "data-fl": "r" }, gP), WA.x0, WA.yc, WA.x, WA.y, (c) => flat(c));

  // ----- 두 모델이 닿는 곳 2: a_{t−1} = 게임으로 가는 띠에서 위로 갈라져 → 오른쪽 길로 올라가 → 가늘게 좁아지며 벡터 오른쪽 변 x1 (세로 가운데 yc)로. 좁아지는 모양은 actFan과 같음 -----
  //   게임으로 가는 띠(.qf-link 층)가 없을 때 (계산 화면 · 좁은 화면)만 a_t 칸까지 잇는 조각(.qf-stub)을 보임: 그 띠처럼 반투명 (다른 길과 엇갈리는 곳이 진해져 이어진 것과 구분됨)
  const aw = WA.rw, ah = aw / 2, r1 = WA.r, r2 = WA.r + aw;
  const aPrev = (x1, yc, tip) => {
    const gAP = el("g", { "data-part": "ah", "data-tut": "aprev", "data-fl": "lane" }, gP), xf = x1 + 2, xc = xf + ACT.gap2, xh = (xf + xc) / 2, hw = ACT.w0 / 2;   // [xf, xc]: 좁아지는 구간
    const xa = WA.x + WA.w, yt = (i) => WA.y(i) + WA.h / 2 - ah;                            // yt: 게임으로 가는 띠의 윗변
    WA.lane.forEach((x, i) => {
      const T = yc + (i - 1) * WA.p, c = yc + (i - 1) * (ACT.w0 + 1), xm = f1(x - ah - r1), y2 = (v) => v.toFixed(2);   // T · c: 나란히 갈 때 · 벡터 끝에서의 띠 가운데, xm: 두 모서리 원의 중심 x
      const lane = el("path", { class: "qf-glow", d: `M${xm},${y2(yt(i))} A${r1},${r1} 0 0 0 ${x - ah},${yt(i) - r1} V${T + ah + r1} A${r1},${r1} 0 0 0 ${xm},${T + ah}`
        + ` H${xc} C${xh},${y2(T + ah)} ${xh},${y2(c + hw)} ${xf},${y2(c + hw)} V${y2(c - hw)} C${xh},${y2(c - hw)} ${xh},${y2(T - ah)} ${xc},${y2(T - ah)}`
        + ` H${xm} A${r2},${r2} 0 0 1 ${x + ah},${T - ah + r2} V${y2(yt(i))} Z`, fill: flat(A_COL[i]) }, gAP);
      R.lanes.push({ path: lane, i, d: `M${x},${y2(yt(i) + 1)} V${T + ah + r1} A${ah + r1},${ah + r1} 0 0 0 ${xm},${T} H${xc} C${xh},${T} ${xh},${y2(c)} ${xf},${y2(c)}` });   // 띠의 가운데 줄 (아래 → 위 → 벡터)
    });
    WA.lane.forEach((x, i) => { R.lanes.at(i - 3).stub = el("path", { class: "qf-stub", d: `M${xa},${yt(i)} H${x + ah} A${aw},${aw} 0 0 1 ${x - ah},${yt(i) + aw} H${xa} Z`, fill: rgb(A_COL[i], TONE.none) }, gAP); });
    tipOn(gAP, tip);
    regA("lane", gAP);   // 튜토리얼 풍선이 설 자리 (길의 오른쪽)
  };
  const apTip = (who, how) => tipHTML(`a<sub>t−1</sub> · ${who} → world model`, "3", `the action ${who === "brain" ? "the fly brain" : "the Actor"} chose a step ago (forward, turn, jump) ${how}`);
  under("wm", "noh");
  aPrev(e1, (aV + aB) / 2, () => (R.mode === "noh"
    ? apTip("brain", "is joined to the last state z<sub>t−1</sub>; [z<sub>t−1</sub>; a<sub>t−1</sub>] goes into the Posterior and the Prior, where the memory h<sub>t</sub> would have gone")
    : apTip("brain", "goes into the world model's memory h<sub>t</sub>; the world model never picks actions, it only watches them")));
  under("noz");
  aPrev(NZ.x1, (bV + bB) / 2, apTip("brain", "goes into the memory h<sub>t</sub> together with e<sub>t</sub>: the GRU reads [e<sub>t</sub>; a<sub>t−1</sub>]"));
  under("dv3");
  aPrev(e1, (D3.a + dA) / 2, apTip("Actor", "goes into the memory h<sub>t</sub> together with z<sub>t−1</sub>"));

  // ----- 월드모델 칸 -----
  //   e_t · h_t · z_t · ẑ_t: 256칸 한 줄 벡터 (사용자 2026-12-26 "그냥 벡터로"), 각 열의 칸 자리 [c, e] 전체.
  //   모양은 DQN의 layer 1 · 2와 같게 ("앞 이것처럼 일관성 있게"): 흰 바탕 + 회색 테두리 (안쪽 여백 2, rx 2.5), 높이 RW.vh,
  //   칸 너비 : 틈 = DQN 칸과 같은 비율. z_t · ẑ_t는 16 묶음 × 16 범주를 이어 놓은 것
  const dqW = (QL.n * VEC.cw) / 256;
  //   arr = 칸 요소를 담을 곳 (값이 바뀌는 벡터) · null = 늘 빈 칸 (학습하지 않은 모델: 칸들을 도형 하나로), rows = 256칸씩 몇 줄 (왼쪽 → 오른쪽, 위 → 아래 순서)
  const vec256 = (x0, y0, part, tut, arr, tip, x1 = x0 + e0 - c0, rows = 1) => {
    const g = grp(part, tut), h = rows * (RW.vh + 1) - 1, vw = x1 - x0, vc = vw / 256, vcw = vc * (dqW - 0.45) / dqW;
    el("rect", { x: x0 - 2, y: y0 - 2, width: vw + 4, height: h + 4, rx: 2.5, fill: "#fff", stroke: EDGE, "stroke-width": 1 }, g);
    if (!arr) {
      let d = "";
      for (let i = 0; i < 256 * rows; i++) d += `M${(x0 + (i % 256) * vc).toFixed(2)} ${y0 + Math.floor(i / 256) * (RW.vh + 1)}h${vcw.toFixed(2)}v${RW.vh}h${(-vcw).toFixed(2)}z`;
      el("path", { d, fill: BLANK, "pointer-events": "none" }, g);
      tipOn(g, tip);
      return;
    }
    const gc = el("g", { class: "qf-cells" }, g);
    hit(gc, x0, y0, vw, h);
    for (let i = 0; i < 256 * rows; i++) arr.push(el("rect", { x: (x0 + (i % 256) * vc).toFixed(2), y: y0 + Math.floor(i / 256) * (RW.vh + 1), width: vcw.toFixed(2), height: RW.vh, fill: BLANK, "data-i": i }, gc));
    tipOn(g, (t) => { const i = t.dataset?.i; return i == null ? null : tip(+i); });
  };
  const zn = (i) => `group ${Math.floor(i / 16) + 1}, class ${(i % 16) + 1}`, NT = "<br>blank: this model is not trained";
  const eTip = (i) => tipHTML(`e<sub>t</sub>[${i}]${val(R.wv?.wm?.e?.[i])}`, "", `encoder output: a summary of o<sub>t</sub>${bor()}`);
  under("wm", "noh");
  vec256(c0, aV, "enc", "enc", F.e, eTip);
  vec256(c0, bV, "post", "post", F.z, (i) => tipHTML(`z<sub>t</sub> · ${zn(i)}`, "", (R.mode === "noh" ? "posterior q(z<sub>t</sub> | z<sub>t−1</sub>, a<sub>t−1</sub>, e<sub>t</sub>)" : "posterior q(z<sub>t</sub> | h<sub>t</sub>, e<sub>t</sub>)")
    + `${val(R.wv?.wm?.post?.[i], 2)}${R.wv?.wm?.z?.[i] > 0.5 ? " · <b>picked</b>" : ""}${un()}`));
  vec256(c1, bV, "prior", "prior", F.p, (i) => tipHTML(`ẑ<sub>t</sub> · ${zn(i)}`, "", (R.mode === "noh" ? "prior p(ẑ<sub>t</sub> | z<sub>t−1</sub>, a<sub>t−1</sub>)" : "prior p(ẑ<sub>t</sub> | h<sub>t</sub>)")
    + `${val(R.wv?.wm?.prior?.[i], 2)}: the guess without seeing o<sub>t</sub>, used while imagining${un()}`));
  under("wm");
  vec256(c1, aV, "gru", "gru", F.h, (i) => tipHTML(`h<sub>t</sub>[${i}]${val(R.wv?.wm?.h?.[i])}`, "", "memory: the GRU updates it from h<sub>t−1</sub>, z<sub>t−1</sub> and a<sub>t−1</sub>"));
  under("noh");
  vec256(c1, aV, "zp", "zprev", F.zp, (i) => tipHTML(`z<sub>t−1</sub> · ${zn(i)}`, "", `${R.wv?.wm?.zPrev?.[i] > 0.5 ? "<b>picked</b> a step ago" : "not picked"}${bor()}<br>with no memory h<sub>t</sub>, only the last state and action [z<sub>t−1</sub>; a<sub>t−1</sub>] carry over from step to step`));
  under("noz");
  vec256(NZ.x0, aV, "enc", "enc", F.eC, eTip);
  vec256(NZ.x0, bV, "gru", "gru", F.hC, (i) => tipHTML(`h<sub>t</sub>[${i}]${val(R.wv?.wm?.h?.[i])}`, "", `memory: the GRU updates it from h<sub>t−1</sub>, e<sub>t</sub> and a<sub>t−1</sub>. With no z<sub>t</sub>, the observation enters here${un()}`));
  under("dv3");
  vec256(c0, dA - RW.vh, "enc", "enc", null, tipHTML("e<sub>t</sub>", "1,024", `CNN output: four convolution layers shrink the 64 × 64 picture to 4 × 4 × 64${NT}`));
  vec256(c1, D3.a, "gru", "gru", null, tipHTML("h<sub>t</sub>", "2,048", `memory: a GRU in 8 blocks updates it from h<sub>t−1</sub>, z<sub>t−1</sub> and a<sub>t−1</sub>. The largest vector here, so it gets two rows${NT}`), e1, 2);
  vec256(c0, D3.b, "post", "post", null, tipHTML("z<sub>t</sub>", "32 × 16", `posterior q(z<sub>t</sub> | h<sub>t</sub>, e<sub>t</sub>): 32 groups, each picks one of 16 classes${NT}`));
  vec256(c1, D3.b, "prior", "prior", null, tipHTML("ẑ<sub>t</sub>", "32 × 16", `prior p(ẑ<sub>t</sub> | h<sub>t</sub>): the guess without seeing x<sub>t</sub>, used while imagining${NT}`));

  //   ô_t 36칸 (오른쪽 열 칸 자리, 감각 색)
  under("wm", "noh", "noz");
  const HS = () => (R.mode === "noh" ? "z<sub>t</sub>" : R.mode === "noz" ? "h<sub>t</sub>" : "h<sub>t</sub> and z<sub>t</sub>");   // 머리들이 읽는 것
  const gO = grp("dec", "heads", "qf-cells"), op = (e1 - c1 + 0.6) / 36;
  hit(gO, c1, HD.y, e1 - c1, HD.h);
  for (let i = 0; i < 36; i++) F.o.push(el("rect", { x: (c1 + i * op).toFixed(2), y: HD.y, width: (op - 0.6).toFixed(2), height: HD.h, rx: 1, fill: shade(GROUPS[R.cellG[i]].c, 0), "data-i": i }, gO));
  tipOn(gO, (t) => {
    const i = t.dataset?.i;
    return i == null ? null : tipHTML(`ô<sub>t</sub>[${i}]${val(R.wv?.wm?.recon?.[+i])}`, "", `the decoder's guess of ${opts.obsName(+i)}${R.obs ? ` (real ${R.obs[+i].toFixed(3)})` : ""}${un()}`);
  });
  //   값 하나 (r̂_t · v̂_t · ĉ_t): 띠 끝 점 (x, y) 바로 아래 이름, 그 아래 값. 뒤의 보이지 않는 판 = 누르는 자리 · 튜토리얼 노란 표시의 크기
  const scalar = (x, y, part, tut, sym, tip, hasVal = false) => {
    const g = grp(part, tut), h = hasVal ? 32 : 18;
    g.setAttribute("font-style", "italic");
    el("rect", { x: x - 16, y: y + 2, width: 32, height: h, fill: "transparent" }, g);
    text(g, x, y + 15, sym, { size: 11, w: 600, fill: NEU_T, a: "middle" });
    tipOn(g, tip);
    return hasVal ? text(g, x, y + 30.5, "", { size: 10, fill: SUB, a: "middle" }) : null;
  };
  const RV = [["rew", "r̂_t", "reward", "reward head: predicted reward for this step"], ["ret", "v̂_t", "value", "value head: predicted sum of future rewards"]];
  const rvTip = (sym, k, what) => () => tipHTML(`${sub(sym)}${val(R.wv?.wm?.[k], 3)}`, "", `${what}, from ${HS()}${un()}`);
  under("wm", "noh", "noz");
  RV.forEach(([part, sym, k, what], j) => F.rvT.push(scalar(HD.r[j], HD.tip, part, "heads", sym, rvTip(sym, k, what), SHOW_RV)));
  //   DreamerV3의 머리: r̂_t · ĉ_t (계속될 확률) · x̂_t (다시 그린 화면, 빈 그림). 가치 v̂_t는 아래 틀의 Critic이 맡음
  under("dv3");
  scalar(D3.r[0], D3.tip, "rew","heads", "r̂_t", tipHTML("r̂<sub>t</sub>", "", `reward head: predicted reward for this step, from h<sub>t</sub> and z<sub>t</sub>${NT}`));
  scalar(D3.r[1], D3.tip, "con","heads", "ĉ_t", tipHTML("ĉ<sub>t</sub>", "", `continue head: probability that the episode goes on, from h<sub>t</sub> and z<sub>t</sub>${NT}`));
  {
    const g = grp("dec", "heads"), y = dH - D3.s, n = 12, p = (D3.s - 2) / n;
    el("rect", { x: D3.sx, y, width: D3.s, height: D3.s, rx: 2, fill: "#fff", stroke: EDGE, "stroke-width": 1 }, g);
    let d = "";
    for (let i = 0; i < n * n; i++) d += `M${(D3.sx + 1 + (i % n) * p).toFixed(2)} ${(y + 1 + Math.floor(i / n) * p).toFixed(2)}h${(p - 0.5).toFixed(2)}v${(p - 0.5).toFixed(2)}h${(0.5 - p).toFixed(2)}z`;
    el("path", { d, fill: BLANK, "pointer-events": "none" }, g);
    tipOn(g, tipHTML("x̂<sub>t</sub>", "64 × 64 × 3", `decoder (CNN): the game screen drawn again from h<sub>t</sub> and z<sub>t</sub>${NT}`));
    const lg = el("g", { "data-part": "dec", "data-tut": "heads", "font-style": "italic" }, gP);
    text(lg, D3.sx + D3.s / 2, dH + 13, "x̂_t", { size: 10.5, w: 600, fill: NEU_T, a: "middle" });
    regL("heads", lg);
  }

  // ----- 뇌 세 벡터 [c0, e1]: 월드모델 벡터와 같은 모양. 감각은 감각 색, 중간 · 하행은 회색 (진할수록 많이 발화) -----
  under("wm", "noh", "noz");
  const binTip = (kind, name, count) => (i) => {
    const b = R.bins?.[kind]?.[i];
    return b ? tipHTML(`${name}${b.name ? ` · ${b.name}` : ""}`, "", `${b.ids.length} of the ${count} neurons<br>mean firing rate${val(b.v, 2)}`) : null;
  };
  vec256(c0, BR.sy, "sens", "sens", F.sens, binTip("sens", "Sensory", "580"), e1);
  vec256(c0, BR.my, "mid", "mid", F.mid, binTip("mid", "Middle", "13,144"), e1, BR.mr);
  vec256(c0, BR.dy, "dn", "dn", F.dn, binTip("dn", "Descending", "1,276"), e1);
  // ----- DreamerV3 아래 틀: Critic (왼쪽) · Actor (오른쪽), 은닉층 3개씩 (256) -----
  under("dv3");
  for (const [x, p, tut, name, m] of [[c0, "k", "crit", "Critic", "v"], [c1, "p", "pi", "Actor", "π"]]) {
    LY.forEach((y, k) => vec256(x, y, `${p}${k + 1}`, tut, null, tipHTML(`${name} · layer ${k + 1}`, "256",
      `x<sup>${m}</sup><sub>${k + 1}</sub>, computed from ${k ? `x<sup>${m}</sup><sub>${k}</sub>` : "[h<sub>t</sub>; z<sub>t</sub>]"}${NT}`)));
    TA.dv3[tut].forEach((g, k) => (g.dataset.or = 2 * k + 1));
  }
  scalar(D3.vx - 13, BR.dy + BR.h / 2 - 11.5, "kv","crit", "v̂_t", tipHTML("v̂<sub>t</sub>", "", `Critic: predicted sum of future rewards from this state. It guides the Actor's learning${NT}`));
  TA.dv3.crit.at(-1).dataset.or = 7;

  // ----- a_t 세 칸 (네 구조가 같이 씀) -----
  under();
  const gAt = grp("act", "act", "qf-cells");
  F.a.push(...actCells(gAt, WA.x, WA.y));
  tipOn(gAt, (t) => {
    const i = t.dataset?.a;
    // 뇌의 행동은 −1 ~ +1 연속값 (sim/arena.js step), 값의 뜻은 Q의 이산 행동과 같음 (actions.js)
    return i == null ? null : actTip(+i, R.wv?.act?.[+i], undefined, R.mode === "dv3" ? `<br>sampled from the Actor's output${NT}` : "<br>any value from −1 to +1, read out from the descending neurons");
  });

  // ----- 줄 이름: 칸 바로 왼쪽 (사용자 2026-12-26 "옆으로", 256 · 16 × 16 같은 크기는 뺌. 크기는 풍선 · 계산 화면에).
  //   월드모델 벡터는 기호만 (사용자 2026-12-27 "posterior, prior, gru일단 없애고 z, h 이렇게 이름만 남겨"): GRU · Posterior · Prior라는 말은 계산 화면 · 튜토리얼에 -----
  under("wm", "noh", "noz");
  cap(c1, HD.y, HD.h, "ô_t", null, "dec", "heads");
  under("wm", "noh");
  cap(c0, aV, RW.vh, "e_t", null, "enc", "enc");
  cap(c0, bV, RW.vh, "z_t", null, "post", "post");
  cap(c1, bV, RW.vh, "ẑ_t", null, "prior", "prior");
  under("wm");
  cap(c1, aV, RW.vh, "h_t", null, "gru", "gru");
  under("noh");
  cap(c1, aV, RW.vh, "z_{t−1}", null, "zp", "zprev");
  under("noz");
  cap(NZ.x0, aV, RW.vh, "e_t", null, "enc", "enc");
  cap(NZ.x0, bV, RW.vh, "h_t", null, "gru", "gru");
  under("wm", "noh", "noz");
  cap(c0, BR.sy, BR.h, "Sensory", null, "sens", "sens");
  cap(c0, BR.my, BR.mh, "Middle", null, "mid", "mid");
  cap(c0, BR.dy, BR.h, "Descending", null, "dn", "dn");
  under("dv3");
  cap(c0, dA - RW.vh, RW.vh, "e_t", null, "enc", "enc");
  cap(c1, D3.a, dA - D3.a, "h_t", null, "gru", "gru");
  cap(c0, D3.b, RW.vh, "z_t", null, "post", "post");
  cap(c1, D3.b, RW.vh, "ẑ_t", null, "prior", "prior");
  cap(c0, LY[1], BR.h, "Critic", null, "k2", "crit").dataset.or = 3;       // 세 층 가운데 줄 옆
  cap(c1, LY[1], BR.h, "Actor", null, "p2", "pi").dataset.or = 3;
  under();
  const ga = el("g", { "data-part": "act", "data-tut": "act", "font-style": "italic" }, gP);
  text(ga, WA.x + WA.w / 2, WA.y(0) - 6, "a_t", { size: 10.5, w: 600, fill: NEU_T, a: "middle" });
  regL("act", ga);
}
// ---------- Q-learning · DQN의 학습한 값 ----------
const f2 = (v) => `${v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}`;
// 처음 한 번: Q-table 칸 · W^Q_3 칸. 색 눈금은 계산 화면 · 월드모델 벡터와 같음 (sgn: 음수 밝음 · 0 중간 · 양수 진함)
//   W^Q_3 (18 × 256 = 4,608칸)은 색을 24단계로 나눠 색마다 도형 하나로
function paintNets() {
  const T = opts.agents?.ql?.net, D = opts.agents?.dqn?.net;
  if (T && !R.tabDone) {
    R.tabDone = true;
    R.tab.forEach((e, j) => { const k = Math.floor(j / QL.n), i = j % QL.n; if (T.visits[i]) setFill(e, sgn(T.table.data[i * TAB.rows + k])); });
  }
  if (D && R.w3 && !R.w3.done) {
    const { g, x, y, dw } = R.w3, W = D.W.W3, N = 24, d = new Array(N).fill("");
    R.w3.done = true;
    for (let k = 0; k < W.rows; k++) for (let i = 0; i < W.cols; i++) {
      const b = Math.min(N - 1, Math.floor(((fScale(W.data[k * W.cols + i]) + 1) / 2) * N));
      d[b] += `M${(x + i * dw).toFixed(2)} ${(y + k * VEC.cw).toFixed(2)}h${(dw - 0.45).toFixed(2)}v${VEC.cw - 0.6}h${(0.45 - dw).toFixed(2)}z`;
    }
    d.forEach((p, b) => { if (p) el("path", { d: p, fill: shade(PAL.real, 0.5 + 0.46 * ((2 * (b + 0.5)) / N - 1), LIGHT), "pointer-events": "none" }, g); });
  }
}
// DQN: Q 칸 k에 마우스를 올리면 W^Q_3의 256개 열에서 그 칸으로 선이 모인다 (사용자 2026-12-29 "각 table선별로 연결된 가중치만큼 진한 회색 선으로", CNN Explainer처럼).
//   선 i의 진하기 = 가중치 W^Q_3[k, i] (줄 k의 칸과 같은 뜻: 양수 진함 · 음수 흼 · 0에 가까우면 안 보임). 띠와 같은 S자로 표 아랫변 → 칸 윗변, 칸 너비에 고르게 닿음.
//   k = null: 스르르 사라짐 (선은 다음에 다시 그릴 때까지 남겨 둠)
const WL = { max: 0.32, pow: 1.5, n: 12 };   // max: 가장 진해지는 |가중치| (가중치의 99% < 0.25) · pow: 약한 가중치를 더 옅게 · n: 진하기 단계 수
function weightLines(k) {
  const L = R.wl, W = R.mode === "dqn" && opts.agents?.dqn?.net.W.W3;
  if (!W) k = null;
  if (k === L.k) return;
  L.k = k;
  for (const g of [L.g, L.veil]) g.classList.toggle("on", k != null);
  if (k == null) return;
  L.p ??= Array.from({ length: 2 * WL.n }, (_, j) => el("path", { fill: "none", stroke: j % 2 ? INK : "#fff", "stroke-opacity": (((j >> 1) + 0.5) / WL.n) ** WL.pow, "stroke-width": 1.1 }, L.g));   // 약한 선 → 강한 선 순서로 위에
  const d = L.p.map(() => ""), m = f1((L.y0 + L.y1) / 2), xq = R.qx0 + k * ACT.qp;
  for (let i = 0; i < W.cols; i++) {
    const v = W.data[k * W.cols + i], b = Math.min(WL.n - 1, Math.floor((Math.abs(v) / WL.max) * WL.n)), a = L.x(i).toFixed(2), e = (xq + ((i + 0.5) / W.cols) * ACT.qw).toFixed(2);
    d[2 * b + (v > 0 ? 1 : 0)] += `M${a},${L.y0}C${a},${m} ${e},${m} ${e},${L.y1}`;
  }
  L.p.forEach((p, j) => p.setAttribute("d", d[j]));
  const y = TAB.y + k * VEC.cw;
  L.rows[0].setAttribute("height", f1(y - TAB.y));
  L.rows[1].setAttribute("y", f1(y + VEC.cw - 0.3));
  L.rows[1].setAttribute("height", f1((TAB.rows - 1 - k) * VEC.cw));
}
// 매 스텝: Q 18칸 · 고른 행동 · a_t, DQN은 두 층의 값도
//   Q 칸의 색: 그 스텝의 18개 가운데 가장 작은 값(밝음) ~ 가장 큰 값(진함). 한 상태 안에서는 Q가 서로 비슷해서
//   (차이의 중앙값: Q-table 1.8, DQN 0.3) 표와 같은 눈금으로는 모두 한 색이 되고, 어느 행동이 가장 큰지 안 보임
function updateAgent(a) {
  R.ag = a;
  const lo = a ? Math.min(...a.q) : 0, span = a ? Math.max(...a.q) - lo || 1 : 1;
  const col = !a ? () => BLANK : a.xi != null && !opts.agents.ql.net.visits[a.xi] ? () => BLANK : (v) => shade(PAL.real, 0.04 + 0.92 * ((v - lo) / span), LIGHT);
  R.qc.forEach((e, k) => setFill(e, col(a?.q[k])));
  R.kBox.setAttribute("opacity", a ? 1 : 0);
  if (a) R.kBox.setAttribute("x", f1(R.qx0 + a.k * ACT.qp - 1));
  paintAct(a?.act);
  if (a?.x1) for (const [cells, v] of [[R.l1, a.x1], [R.l2, a.phi]]) cells.forEach((e, i) => setFill(e, unitC(fScale(v[i]))));   // ReLU라 0 이상: 0 = 옅음
}
// 뇌 벡터의 칸 = 이웃한 뉴런 몇 개 (explorer.js opts.groups: sens 6묶음 { name, color, idx }, mid 분류별 { name, idx }, dn [{ idx }])
//   감각: 묶음마다 뉴런 수에 비례해 칸을 나눔 (한 칸에 두 감각이 섞이지 않게). 중간: 분류 순서로 이어 붙여 고르게. 하행: 고르게
function makeBins() {
  const gr = opts.groups, n = BR.n;
  if (!gr?.sens || !gr.mid || !gr.dn) return null;
  const cut = (ids, m, k) => ids.slice(Math.floor((k * ids.length) / m), Math.floor(((k + 1) * ids.length) / m));
  const total = gr.sens.reduce((s, g) => s + g.idx.length, 0), sens = [];
  let seen = 0;
  for (const g of gr.sens) {
    seen += g.idx.length;
    const m = Math.round((n * seen) / total) - sens.length;
    for (let k = 0; k < m; k++) sens.push({ ids: cut(g.idx, m, k), c: g.color, name: g.name, v: 0 });
  }
  const ids = gr.mid.flatMap((m) => m.idx), names = gr.mid.flatMap((m) => m.idx.map(() => m.name));
  const nm = n * BR.mr, mid = Array.from({ length: nm }, (_, k) => ({ ids: cut(ids, nm, k), name: names[Math.floor(((k + 0.5) * ids.length) / nm)], v: 0 }));
  const dn = Array.from({ length: n }, (_, k) => ({ ids: cut(gr.dn.flatMap((d) => d.idx), n, k), v: 0 }));
  return { sens, mid, dn };
}
// 한 스텝: 칸 색만 바꾼다 (같은 색이면 건너뜀)
const setFill = (e, c) => { if (e._f !== c) { e._f = c; e.setAttribute("fill", c); } };
// 구조마다 실제로 있는 값만 칠하고 나머지는 빈 칸. fly-worldmodel · without z · without h (x.of = "noz" · "noh", 2026-12-30 학습)는 모두 그 모델의 값.
//   그 둘의 가중치 파일이 없으면 받을 입력 (e_t, z_{t−1}: 계산 화면과 같이 fly-worldmodel에서 빌림)만 값이 있다. DreamerV3는 화면 그림 x_t만. R.wv = 지금 보이는 값 (풍선 도움말도 이것을 읽음)
function updateWM(x) {
  const F = R.wf, m = R.mode;
  if (!F || !x) return;
  R.wx = x;
  if (m === "dv3") drawScreen();
  const w = x.wm || {}, brain = m !== "dv3";
  // x.of가 다른 구조면 구조를 막 바꾼 순간의 앞 구조 값 (곧 새 값이 옴)
  const v = x.of ? (x.of === m ? w : {}) : m === "wm" ? w : m === "noh" ? { e: w.e, zPrev: x.zPrev } : m === "noz" ? { e: w.e } : {};
  R.wv = { wm: v, act: brain ? x.act : null };
  const cl = (q) => Math.min(1, Math.max(0, q || 0));
  const fill = (cells, a, col) => { for (let i = 0; i < cells.length; i++) setFill(cells[i], a ? col(a[i], i) : BLANK); };
  if (brain) fill(m === "noz" ? F.eC : F.e, v.e, sgn);
  if (m === "wm" || m === "noh") {
    fill(F.z, v.z, unitC);
    fill(F.p, v.prior, unitC);
    if (m === "wm") fill(F.h, v.h, sgn);
    else fill(F.zp, v.zPrev, unitC);
  }
  if (m === "noz") fill(F.hC, v.h, sgn);
  if (brain) {
    fill(F.o, v.recon ?? new Array(36).fill(0), (q, i) => shade(GROUPS[R.cellG[i]].c, cl(q)));
    [v.reward, v.value].forEach((q, j) => {
      const s = q == null ? "" : `${q < 0 ? "−" : "+"}${Math.abs(q).toFixed(2)}`;
      if (F.rvT[j] && F.rvT[j].textContent !== s) F.rvT[j].textContent = s;
    });
    R.bins ??= makeBins();
    const r = x.rates;
    if (r && R.bins) {
      const mean = (b) => { let s = 0; for (const id of b.ids) s += r[id]; return (b.v = b.ids.length ? s / (255 * b.ids.length) : 0); };
      // 중간 · 하행은 평균 발화율이 0.1 안팎으로 낮아 그대로면 거의 흰색: 제곱근으로 펴서 칠함 (값은 풍선 도움말에)
      R.bins.sens.forEach((b, k) => setFill(F.sens[k], shade(b.c, mean(b))));
      R.bins.mid.forEach((b, k) => setFill(F.mid[k], unitC(Math.sqrt(mean(b)))));
      R.bins.dn.forEach((b, k) => setFill(F.dn[k], unitC(Math.sqrt(mean(b)))));
    }
  }
  paintAct(R.wv.act, brain ? x.aIn : null);
}
// DreamerV3의 입력 x_t: 지금 게임 화면(#game)을 64 × 64로 줄인 그림 (카드 안)
function drawScreen() {
  const g = document.getElementById("game"), c = R.xc?.getContext("2d", { willReadFrequently: true });
  if (!g || !c || !(g.width || g.naturalWidth)) return;
  c.imageSmoothingQuality = "high";
  c.drawImage(g, 0, 0, 64, 64);
}
