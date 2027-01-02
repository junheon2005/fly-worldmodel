// 단계별 튜토리얼 (교수님 피드백 2026-12-08: 게임 튜토리얼처럼 한 장씩 보이며 설명).
// 사용자 2026-12-24: "처음에 아무것도 없다가 화살표 누르면 게임화면 → 파리 · 먹이 · 냄새 → sensory input으로 선 → 모델 구조가 하나씩",
//   이어서 "튜토리얼을 모델별로 전부 세부적으로, 어떤걸 클릭하면 어떤게 뜨는지 각 모델별로 여러 단계로".
// 그래서 구조(맨 위 화살표)마다 따로 투어가 있다 (TOURS). 위 머리줄의 Tutorial 단추 = 지금 구조의 투어.
//   Q-learning · DQN (qflow.js 흐름 그림): 부분 묶음(data-tut)을 하나씩 나타내고, 지난 묶음은 흐리게 (사용자 2026-12-23 "흐리게").
//     부분마다 "클릭 → 무엇이 뜨는지" 줄. 끝에서 한 부분을 실제로 눌러(tutFocus) 계산 화면이 뜨는 모습을 보임
//     이제 여섯 구조 모두 이 방식 (사용자 2026-12-26)
//   칸 그림 방식 (explorer.js, 지금은 쓰지 않음): 칸을 하나씩 나타내며 그 칸을 골라(tutSelect), 오른쪽 상세 칸에
//     그 칸을 눌렀을 때 뜨는 계산 화면이 바로 보이게. 식을 누르면 펼쳐지는 행렬 화면도 한 단계에서 실제로 펼침 (tutCalc)
//   게임 조각 (경기장 · 초파리 · 먹이 · 냄새 · CO₂ · 포식자, sim/arena_render.js LAYERS)은 첫 투어(Q-learning)에서 하나씩, 나머지는 한 장으로
//   마지막 단계의 단추로 다음 구조의 투어로 이어짐 (Q-learning → DQN → without z → without h → fly-worldmodel → DreamerV3: 머리줄 순서, 사용자 2026-12-27)
// 글은 단계마다 한두 문장: 무엇인지 + 무슨 일을 하는지만 (Q-learning의 모델 단계는 예외: QL_MODEL). 그림에 보이는 것 · 앞에서 한 말 · 자잘한 수치는 쓰지 않음 (사용자 2027-01-02 "간단하게 … 필요한것은 다 담되 지금너무 장황한거같으니까 줄여줘")
// 글은 한국어 (사용자 2027-01-01 "튜토리얼 한국말로 바꿔줘"). 그림 · 계산 화면에 적힌 이름은 영어 그대로 써서 화면과 맞춰 볼 수 있게. 수학 기호는 mathHTML이 이탤릭으로
// 튜토리얼 동안 진짜 게임은 늘 멈춰 있다 (사용자 2027-01-01 "튜토리얼 진행중에는 일단 게임이 무조건 정지하는 상태가 되도록"): startTutorial · endTutorial
// 그 위에서 설명을 움직임으로 보인다 (사용자 2027-01-02 "튜토리얼에서 모든걸 다 애니메이션으로 보여줬으면 좋겠어 … 전부"):
//   게임 단계 = 되풀이되는 시범 (arena.scene, sim/demo_scenes.js), Q-table 단계 = 표가 채워지는 모습. 모델 단계에서는 게임이 멈춰 있음 (EXAMPLE_GAME = false: 예시 게임 sim/local_session.js demoClip은 꺼 둠)
// 설명 풍선은 직접 만든 것(.tut-pop, 기본) 또는 Driver.js (app.html?tour=driver, 비교용). 두 방식이 같은 단계 · 같은 stage()를 쓴다
import { tutQFlow, tutRect, tutSpot, tutLight, tutGrowBand, tutFocus, blurQFlow, tutHint, tutPort, tutPorts, tutLearn, tutNow, qlState } from "./qflow.js";
import { mathHTML } from "./mathtext.js";
import { signed } from "./actions.js";
import { tutWM, tutSelect, tutCalc, tutRectWM, tutHintWM } from "./explorer.js";
import { setArenaLayers, arenaClip } from "./sim/arena_render.js";
import { still } from "./sim/demo_scenes.js";
import { actionOf } from "./sim/agents.js";

const $ = (id) => document.getElementById(id);
const OFF = { fly: false, food: false, odor: false, co2: false, predator: false, hud: false, scene: null, first: 0 };
const ON = { fly: true, food: true, odor: true, co2: true, predator: true, hud: true, scene: null, first: 0 };
const GAME = { ...ON, hud: false };
const NAME = { ql: "Q-learning", dqn: "DQN", noh: "Without h", noz: "Without z", full: "fly-worldmodel", dv3: "DreamerV3" };
const NEXT = { ql: "dqn", dqn: "noz", noz: "noh", noh: "full", full: "dv3" };
// 노란 글자 = 그림 · 계산 칸에서 노랗게 표시된, 누를 수 있는 것 (tutHint · style.css body.tut-on 규칙)
const Y = (s) => `<mark class="tut-y">${s}</mark>`;
const NAV = `<p><kbd>←</kbd> <kbd>→</kbd> 키로도 넘길 수 있고, ${Y("노란색")}은 눌러 볼 수 있습니다.</p>`;
const NAV_KEYS = "<p><kbd>←</kbd> <kbd>→</kbd> 키로도 넘길 수 있습니다.</p>";   // 누를 곳이 없는 투어 (Q-learning)
// 누르면 뜨는 것: 풍선 아래 회색 줄 (사용자: "어떤걸 클릭하면 어떤게 뜨는지")
//   from: 한 단계에서 누르는 곳마다 다른 것이 뜰 때, 어디를 누르는지
const click = (what, note, from) => `<p class="tut-click"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5l8.2 4.9-3.6.9 2 3.6-1.5.8-2-3.6L4.4 11.6z"/></svg>`
  + `<span>${from ? `${from} ` : ""}클릭 → <b>${what}</b>${note ? `: ${note}` : ""}</span></p>`;
// 행동 값의 뜻 (actions.js와 같은 뜻). [[값, 움직임], …]
//   셋째 값 = 움직이는 동안 이 줄이 "지금"인 때의 이름 (cue): 그때만 또렷해짐. opts = 한 줄 안에서 고르는 값들
const vals = (rows) => `<dl class="tut-vals">${rows.map(([v, t, c]) => { const q = c ? ` data-cue="${c}"` : ""; return `<dt${q}>${v}</dt><dd${q}>${t}</dd>`; }).join("")}</dl>`;
const opts = (k, names) => names.map((n, i) => `<span data-cue="${k}${i}">${n}</span>`).join(", ");
// 행동 값의 눈금 (사용자 2027-01-02 "특정 값만 보여주면 이산적이라고 오해 … 연속적인 느낌으로"): −1 ~ +1 위를 점이 끊김 없이 오가고, 위 줄에 지금 값과 그 값으로 한 스텝에 하는 일
//   marks: [자리 (값), 적을 수, 뜻]. from = 채워지는 시작 (null = 채우지 않음), zone = 이 값보다 크면 일어남 (점프)
const dial = (k, marks, { from = 0, zone = null } = {}) => { const x = (v) => `${(v + 1) * 50}%`;
  return `<div class="tut-dial" data-k="${k}"${from == null ? "" : " data-fill"}><div class="tut-val"><b>0.00</b><span></span></div>`
    + `<div class="tut-track">${zone == null ? "" : `<i class="zone" style="left:${x(zone)}"></i>`}<i class="fill"></i><i class="dot"></i></div>`
    + `<div class="tut-marks">${marks.map(([v, n, t]) => `<span style="left:${x(v)}"${Math.abs(v) === 1 ? ` class="${v < 0 ? "l" : "r"}"` : ""}><b>${n}</b>${t}</span>`).join("")}</div></div>`; };
// 그 값으로 한 스텝에 하는 일 (크기는 sim/arena.js: 전진 2 mm · 뒤로는 그 0.4배, 회전 18°)
const DOES = [
  (v) => (Math.abs(v) < 0.005 ? "멈춤" : `한 스텝에 ${v > 0 ? "앞으로" : "뒤로"} ${(Math.abs(v) * (v > 0 ? 2 : 0.8)).toFixed(1)} mm`),
  (v) => (Math.abs(v) < 0.005 ? "그대로" : `한 스텝에 ${v < 0 ? "왼쪽" : "오른쪽"}으로 ${Math.round(Math.abs(v) * 18)}°`),
  (v, rest) => (rest ? "점프한 뒤 쉬는 중" : v > 0.5 ? "점프" : "안 함"),
];
// 식 (사용자 2027-01-02 "모델 설명을 더 자세하게 … 수식도 살짝씩"): KaTeX로 그림 (drawTex). now = 식 아래에 지금 게임의 진짜 값을 넣은 것
const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const tx = (s) => `<span data-tex="${esc(s)}"></span>`;
const eq = (s, now) => `<div class="tut-eq">${tx(`\\displaystyle ${s}`)}${now ? `<div class="tut-now">지금 ${now}</div>` : ""}</div>`;
const T_ = (s) => `${s}<sub>t</sub>`, TM = (s) => `${s}<sub>t−1</sub>`;

// ---------- 단계 ----------
// at = 풍선이 가리킬 곳 (null = 왼쪽 칸 가운데, "#…" · ".…" = 그 요소, 나머지 = 그림 묶음 키. 여럿이면 합친 사각형)
//   Q-learning · DQN 키: title ports band card vec feat state table q act out (qflow.js data-tut). ports = 게임 아래 action 키, port0 · 1 · 2 = 그 하나
//   월드모델 키: game enc gru z heads sens mid dn crit pi, wmp · brp = 오른쪽 위 · 아래 상세 칸 (explorer.js tutRectWM)
// side = 먼저 해 볼 쪽 ("over" = 가리킬 곳 한가운데), arena = 게임 화면에 그릴 것 (없으면 모두),
// add = 이 단계에 나타나는 묶음 · 칸 (적힌 순서대로 조금씩 늦게), focus = 또렷하게 할 묶음 (없으면 add),
// grow = 게임 → 카드 띠가 게임 쪽에서 자라 나옴, all = 모두 보이고 또렷,
// sel = 월드모델 칸 고르기 (["wm", 키] 또는 그 목록), calc = 그 상세 칸의 행렬 화면 펼치기, demo = Q 그림의 부분 누르기 [키, 단계, 부분],
// next = 마지막 단계에서 이어 볼 구조, spot · dside = Driver.js 방식에서 밝힐 곳 · 풍선 쪽 (없으면 at · side),
// see = 또렷하게 할 곳 (light 참고): 사각형마다 묶음 키 목록, 하나 또는 둘. 첫 번째 옆에 풍선. 없으면 focus · add와 at이 차지하는 곳 하나,
// hint = 누를 수 있는 곳 노란 표시 (사용자 2026-12-24 "클릭되는 파트를 튜토리얼때 노란색으로", Transformer Explainer처럼):
//   "클릭 →" 줄이 말하는 부분. Q 그림 키 card vec feat state table q act (qflow.js tutHint: 왼쪽 줄 이름 + 그림의 그 부분 테두리),
//   월드모델은 칸 이름 · "tex" (explorer.js tutHintWM).
//   표시한 부분은 튜토리얼 중에도 눌러 볼 수 있다 (Q 그림은 표시한 묶음만, 모두 보이는 단계는 전부)
// 보상의 크기(+10 · −10 …)는 글에 쓰지 않음 (사용자 2026-12-30 "reward값 몇 빠지는지 이 내용도 빼줘"). 먹이 · CO₂ · 포식자 단계의 그림에서 숫자로 떠오름 (arena_render.js foodDemo …, 사용자 2027-01-01)
// 움직임: arena.scene = 게임 단계의 장면. 모델 단계 (arena 없음) · clip: true는 예시 게임이 돎 (sps = 1초에 보이는 스텝, from = 되풀이할 구간 "spider" | "random",
//   hold(f) = 이 스텝에서 잠깐 머무는 ms, live(f) = 풍선의 표에서 지금인 것들의 이름), learn = Q-table이 0에서 채워지는 모습, sweep = 맨 위 모델 칸을 차례로 훑음
// 게임 단계의 focus: [] = 그림 쪽은 모두 흐리게 (앞에서 나온 action 키도), 게임 화면만 또렷
const GAME_INTRO = [
  { at: "#game", side: "left", arena: { ...OFF, scene: "time" }, title: "환경",
    body: "<p>위에서 본 둥근 경기장입니다. 에이전트가 행동할 때마다 시간 t가 한 스텝씩 흐릅니다.</p>" },
  { at: "#game", side: "left", arena: { ...OFF, fly: true, scene: "fly" }, title: "에이전트: 초파리",
    body: "<p>게임의 주인공입니다. 스텝마다 걷기, 돌기, 점프를 정합니다.</p>" },
  // 행동 키와 그 키에 따른 움직임 (사용자 2027-01-01 "밑에 action 키를 게임 튜토리얼 설명할때 놓고 그 키에 의한 파리의 이동을 설명해줘"). 장면 = sim/demo_scenes.js
  { at: "#game", side: "left", add: ["ports"], focus: ["port0"], arena: { ...OFF, fly: true, scene: "forward" }, title: "Action 키 1: forward",
    body: "<p>행동이 정해지면 게임 아래의 키가 눌립니다. <b>forward</b>는 앞뒤로 걷는 빠르기이고, −1부터 +1 사이의 어떤 값이든 됩니다. 값이 클수록 깊이 눌립니다.</p>"
      + dial(0, [[-1, "−1", "↓ 뒤로"], [0, "0", "멈춤"], [1, "+1", "↑ 앞으로"]]) },
  { at: "#game", side: "left", focus: ["port1"], arena: { ...OFF, fly: true, scene: "turn" }, title: "Action 키 2: turn",
    body: "<p>초파리가 보는 방향을 기준으로 몸을 돌립니다. 0에서 멀수록 많이 돕니다.</p>"
      + dial(1, [[-1, "−1", "← 왼쪽"], [0, "0", "그대로"], [1, "+1", "→ 오른쪽"]]) },
  { at: "#game", side: "left", focus: ["port2"], arena: { ...OFF, fly: true, scene: "jump" }, title: "Action 키 3: jump",
    body: "<p>값이 0.5를 넘으면 앞으로 25 mm를 한 번에 뜁니다. 한 번 뛰면 10스텝이 지나야 다시 뛸 수 있습니다.</p>"
      + dial(2, [[-1, "−1", "안 함"], [0.5, "0.5", ""], [1, "+1", "점프"]], { from: null, zone: 0.5 }) },
  { at: "#game", side: "left", focus: [], arena: { ...OFF, fly: true, food: true, scene: "food" }, title: "먹이",
    body: "<p>사과를 먹으면 보상을 받습니다. 보상을 많이 모으는 것이 목표입니다.</p>" },
  { at: "#game", side: "left", focus: [], arena: { ...OFF, fly: true, food: true, odor: true, scene: "odor" }, title: "먹이 냄새",
    body: "<p>초파리는 냄새로 먹이를 찾습니다. 먹이에 가까울수록 진하고, 양쪽 더듬이의 차이로 방향을 압니다.</p>" },
  { at: "#game", side: "left", focus: [], arena: { ...GAME, predator: false, scene: "co2" }, title: "CO₂ 구름",
    body: "<p>피해야 하는 구름입니다. 안에 있으면 보상이 깎이고, 가운데일수록 많이 깎입니다.</p>" },
  // 포식자 (사용자 2026-12-27 "튜토리얼에 predator설명이랑 …"). 난이도 칸의 설명은 뺌 (아래 LEVEL_STEP)
  { at: "#game", side: "left", focus: [], arena: { ...GAME, scene: "predator" }, title: "포식자",
    body: "<p>거미에게 잡히면 보상이 깎이고 판이 끝납니다. 가까이 왔을 때 점프하면 달아나고 보상을 받습니다.</p>" },
];
// 포식자 메뉴를 설명하는 단계: 뺌 (사용자 2027-01-02 "이거에 대해 설명하는건 없애자"). 다시 쓰려면 GAME_INTRO의 끝에 넣으면 됨
const LEVEL_STEP = { at: "#level", side: "bottom", focus: [], arena: { ...OFF, fly: true, predator: true, scene: "level" }, pick: "level", title: "포식자 고르기",
    body: `<p>이 ${Y("메뉴")}에서 고릅니다. 바꾸면 새 판이 시작됩니다.</p>`
      + vals([["No", "포식자 없음", "lv0"], ["Slow", "초파리보다 느림", "lv1"], ["Full", "초파리보다 빨라 점프해야 피함", "lv2"]]) };
const SAME_GAME = { at: "#game", side: "left", add: ["ports"], arena: GAME, clip: true, title: "게임은 같습니다",
  body: "<p>게임과 action 키는 그대로이고, 왼쪽의 모델만 바뀝니다.</p>" };

// 마지막 단계: 다음 모델로 넘어가기 · 끝내기만 (사용자 2026-12-30: 정리하는 글 "That's …"은 뺌)
const END = (at, next) => ({ at, side: "over", all: true, next, title: next ? `다음 모델: ${NAME[next]}` : "튜토리얼 끝", body: "" });

// ----- Q-learning (1989) -----
//   모델 그림을 눌러도 계산 칸이 뜨지 않으므로 (qflow.js QL_PANEL) 모델 단계에는 노란 표시 · "클릭 →" 줄 · "눌러서 계산 보기" 단계가 없다 (사용자 2027-01-02 "모델은 이제 클릭해도 안뜨니까 모델에서는 노란색 그냥 없애자").
//   포식자 메뉴 단계도 빠져서 (LEVEL_STEP) 이 투어에는 노란색이 없음
//   게임 단계는 짧게, 모델 단계(QL_MODEL)는 왜 그런지와 식까지 자세히 (사용자 2027-01-02 "그렇게 줄이고 모델이나 엡실론 그리디 이런거에 대해 설명하는거를 좀 늘려보자 일단 q learning 만", 이어서 "모델 설명을 없앴으니까 튜토리얼에서 모델 설명을 더 자세하게 … 수식도 살짝씩")
//   ε: 학습 때 1 → 0.05 (baselines/train.py), 지금 게임도 0.05 (sim/agents.js EPS)
const PANEL = `<p>그림의 부분을 누르면 이렇게 계산 과정이 열립니다.</p><p>${Y("단계 칸")}이나 ${Y("‹ ›")}로 넘기고, ✕나 <kbd>Esc</kbd>로 닫습니다.</p>`;
const TO_GAME = `<p>${T_("a")}가 action 키로 들어가 초파리가 움직입니다. 그러면 감각이 바뀌고, 같은 과정이 되풀이됩니다.</p>`;
// ε-greedy 단계: 무작위로 고른 스텝에서는 잠깐 머물러, 어느 쪽으로 골랐는지 표에 보임
const PICK = { sps: 3, from: "random", hold: (f) => (f.agent?.random ? 1300 : 0), live: (f) => [f.agent?.random ? "random" : "greedy"] };
// 모델 단계 (Transformer Explainer의 튜토리얼처럼: 핵심 질문 → 번호 붙인 세 부분 → 한 부분씩, 중요한 말은 굵게, 식은 조금씩. 사용자 2027-01-02 "저거 참고해서")
//   계산 칸을 없앤 대신 여기서 계산을 설명한다: 식은 그 칸에 있던 것과 같고 (explorer.js qlLayer), 식 아래 "지금" 줄은 멈춰 있는 게임의 진짜 값
//   body가 함수면 f = tutNow() (값이 아직 없으면 null)를 받아 글을 만든다
const FN = { d: ["왼쪽", "앞", "오른쪽"], l: ["약함", "강함"], c: ["없음", "왼쪽", "오른쪽"], p: ["없음", "왼쪽", "오른쪽", "양쪽"] };
const FC = { d: "food", l: "food", c: "co2", p: "pred" };   // 그림의 띠 · 칩과 같은 색
const feat = (k) => `<span style="color:var(--${FC[k]})">${T_(k)}</span>`;
const act3 = (a) => Array.from(a, (v) => signed(v, Number.isInteger(v) ? 0 : 1));
// 소수 셋째 자리까지. 반올림하면 기준값과 같아 보일 때만 더 자세히 (+0.0203 → 왼쪽)
const near = (v, at, show = (x, d) => x.toFixed(d)) => { let d = 3; while (d < 6 && +Math.abs(v).toFixed(d) === at) d++; return show(v, d); };
// 특징 하나의 규칙: 재는 값 (식) · 기준 · 지금
const rule = (k, s, how, f, val) => `<dt>${feat(k)}</dt><dd>${tx(s)}<br>${how}${f ? `<div class="tut-now">지금 ${val} → <b>${FN[k][qlState(f.obs)[k]]}</b></div>` : ""}</dd>`;
const QL_MODEL = [
  { at: null, title: "Q-learning은 어떻게 행동을 고를까?",
    body: "<p>초파리는 한 스텝마다 이 질문에 답합니다.</p>"
      + "<p class=\"tut-ask\">“지금 상황에서 어떤 행동을 해야 앞으로 보상을 가장 많이 받을까?”</p>"
      + "<p>답을 찾는 과정은 세 부분입니다.</p>"
      + "<ol class=\"tut-parts\"><li><b>상태</b>: 감각을 72가지 상황 중 하나로 정리합니다.</li>"
      + "<li><b>Q-table</b>: 그 상황에서 행동마다 점수가 몇 점인지 표에서 찾습니다.</li>"
      + "<li><b>ε-greedy</b>: 점수가 가장 높은 행동을 고르고, 가끔은 다른 행동도 해 봅니다.</li></ol>" },
  { at: "card", spot: ["#game", "band", "card"], side: "bottom", add: ["title", "band", "card"], grow: true, from: "spider", title: "Sensory input: 감각",
    body: "<p>초파리가 느낀 것이 모델로 들어옵니다. 값은 모두 0과 1 사이입니다.</p>"
      + vals([["먹이 냄새", "왼쪽, 오른쪽 더듬이에서 하나씩"], ["CO₂", "왼쪽, 오른쪽 더듬이에서 하나씩"], ["눈", "눈마다 16칸. 다가오는 것이 보이는 칸이 켜짐"]])
      + "<p>왼쪽과 오른쪽을 따로 재기 때문에, 둘을 비교하면 <b>방향</b>을 알 수 있습니다.</p>" },
  { at: "vec", spot: ["card", "vec"], side: "bottom", add: ["vec"], title: `벡터 ${T_("o")}`,
    body: "<p>감각을 한 줄로 이어 붙인 숫자 36개입니다. 모델은 게임 화면이 아니라 이 숫자만 봅니다.</p>"
      + eq(String.raw`o_t=[\,\underbrace{\text{food}}_{2},\ \underbrace{\text{CO}_2}_{2},\ \underbrace{\text{eye}_L}_{16},\ \underbrace{\text{eye}_R}_{16}\,]`)
      + "<p>칸이 진할수록 큰 값입니다. 왼쪽부터 먹이 냄새, CO₂, 왼눈, 오른눈 순서입니다.</p>" },
  { at: "feat", add: ["feat"], sps: 4, live: (f) => { const q = qlState(f.obs); return ["d", "l", "c", "p"].map((k) => k + q[k]); }, title: "특징: 네 가지만 남기기",
    body: "<p>Q-learning은 상황마다 점수를 적어 두는 <b>표</b>를 씁니다. 그런데 숫자 36개를 그대로 쓰면 상황이 끝없이 많아서 표에 다 적을 수 없습니다.</p>"
      + "<p>그래서 사람이 정한 규칙으로 중요한 <b>특징</b> 네 가지만 남깁니다. 진한 글자가 지금 값입니다.</p>"
      + vals([[feat("d"), `먹이 방향: ${opts("d", FN.d)}`], [feat("l"), `먹이 냄새: ${opts("l", FN.l)}`], [feat("c"), `CO₂: ${opts("c", FN.c)}`], [feat("p"), `다가오는 것: ${opts("p", FN.p)}`]]) },
  { at: "feat", focus: ["feat"], title: "특징을 정하는 규칙",
    body: (f) => { const o = f?.obs, n = (at, ...v) => near(Math.max(...v), at);
      return "<p>감각 값을 정해 둔 기준과 비교합니다.</p><dl class=\"tut-vals tut-rules\">"
        + rule("d", String.raw`\text{food}_L-\text{food}_R`, "0.02보다 크면 왼쪽, −0.02보다 작으면 오른쪽, 그 사이면 앞", f, o && near(o[0] - o[1], 0.02, signed))
        + rule("l", String.raw`\max(\text{food}_L,\,\text{food}_R)`, "0.3보다 크면 강함", f, o && n(0.3, o[0], o[1]))
        + rule("c", String.raw`\max(\text{CO}_{2,L},\,\text{CO}_{2,R})`, "0.2보다 작으면 없음, 아니면 더 진한 쪽", f, o && n(0.2, o[2], o[3]))
        + rule("p", String.raw`\max(\text{eye}_L),\ \max(\text{eye}_R)`, "0.05보다 크면 그 눈 쪽, 둘 다 크면 양쪽", f, o && `${n(0.05, ...o.slice(4, 20))}, ${n(0.05, ...o.slice(20, 36))}`) + "</dl>"; } },
  { at: "state", add: ["state"], title: `상태 ${T_("ξ")}`,
    body: (f) => { const q = f && qlState(f.obs);
      return "<p>네 특징을 묶은 것이 <b>상태</b>입니다. 나올 수 있는 조합은 <span class=\"tut-nb\">3 × 2 × 3 × 4 = 72가지</span>입니다.</p>"
        + "<p>특징마다 선택지에 0부터 번호를 붙이면 (왼쪽 0, 앞 1, 오른쪽 2) 상태도 0부터 71까지의 번호 하나가 됩니다.</p>"
        + eq(String.raw`\xi_t=\big((2\,d_t+l_t)\cdot 3+c_t\big)\cdot 4+p_t`, q && `((2 × ${q.d} + ${q.l}) × 3 + ${q.c}) × 4 + ${q.p} = <b>${q.xi}</b>`)
        + "<p>검은 칸이 지금 상태입니다. 감각이 조금 달라도 네 특징이 같으면 같은 상태로 봅니다.</p>"; } },
  { at: "table", add: ["table"], title: "Q-table: 점수를 적은 표",
    body: "<p>Q-learning이 배운 것은 모두 이 표에 있습니다. 열은 상태 72가지, 행은 행동 18가지 (번호 k)입니다.</p>"
      + `<p>칸에 든 값이 <b>Q값</b>입니다. 상태 ${T_("ξ")}에서 행동 k를 하고 그 뒤로도 좋은 행동을 이어 갈 때, <b>앞으로 받을 보상의 합</b>을 예측한 점수입니다.</p>`
      + eq(String.raw`Q(\xi_t,k)\approx r_t+\gamma\,r_{t+1}+\gamma^2\,r_{t+2}+\cdots`)
      + `<p>${T_("r")}는 이번에 받을 보상이고, γ = 0.99는 먼 미래의 보상일수록 조금씩 작게 세는 비율입니다. 미래까지 세기 때문에 먹이에 가까워지는 행동도 높은 점수를 받습니다.</p>`
      + "<p>칸이 진할수록 점수가 높습니다. 테두리 친 열이 지금 상태이고, 빈 열은 학습할 때 만나지 않은 상태입니다.</p>" },
  { at: "table", focus: ["table"], learn: true, title: "Q값을 배우는 방법",
    body: "<p>표는 모두 0에서 시작했습니다. 행동을 한 번 할 때마다 실제로 받은 보상으로 <b>점수를 새로 계산</b>하고, 예측했던 점수와 차이 나는 만큼 그 칸을 조금 고칩니다.</p>"
      + eq(String.raw`\begin{aligned}&Q(\xi_t,k_t)\leftarrow Q(\xi_t,k_t)\\[-1pt]&\ \ +\alpha\,\big(\underbrace{r_t+\gamma\max_{k}Q(\xi_{t+1},k)}_{\text{새로 계산한 점수}}-\underbrace{Q(\xi_t,k_t)}_{\text{예측했던 점수}}\big)\end{aligned}`)
      + vals([[T_("r"), "방금 받은 보상"], ["max Q", "다음 상태에서 가장 높은 점수"], ["α = 0.1", "한 번에 차이의 10%만 고침"]])
      + "<p>이것을 되풀이하면 표가 이렇게 채워집니다.</p><p class=\"tut-learn\" hidden></p>" },
  { at: "q", add: ["q"], sps: 3, title: "Q값: 지금 상태의 점수 18개",
    body: (f) => { const a = f?.agent, b = a && a.q.indexOf(Math.max(...a.q));
      return `<p>표에서 지금 상태 ${T_("ξ")}의 열만 꺼낸 것이 Q(${T_("ξ")}, ·)입니다. 행동마다 점수가 하나씩 있습니다.</p>`
        + "<p>표는 칸 수가 정해져 있어서, 연속한 행동 값 중 몇 개만 골라 조합합니다. <span class=\"tut-nb\">3 × 3 × 2 = 18개</span>입니다.</p>"
        + vals([["forward", "0, +0.5, +1"], ["turn", "−1, 0, +1"], ["jump", "−1, +1"]])
        + (a ? `<p>${f.seen ? `지금 가장 높은 점수는 <b>${signed(a.q[b])}</b>이고, 그 행동은 forward ${act3(actionOf(b))[0]}, turn ${act3(actionOf(b))[1]}, jump ${act3(actionOf(b))[2]}입니다.` : "지금 상태는 학습할 때 만나지 않아서 점수가 없습니다."}</p>` : "")
        + "<p>칸이 진할수록 점수가 높고, 테두리 친 칸이 이번에 고른 행동입니다.</p>"; } },
  { at: "act", dside: "left", side: "right", add: ["act"], ...PICK, title: "ε-greedy: 행동 고르기",
    body: (f) => `<p>점수 18개를 보고 행동 번호 ${T_("k")} 하나를 고르는 규칙입니다.</p>`
      + eq(String.raw`k_t=\begin{cases}\arg\max_k Q(\xi_t,k)&\text{확률 }1-\varepsilon\\ \text{아무 행동}&\text{확률 }\varepsilon\end{cases}`, f?.agent && (f.agent.random ? "아무 행동이나 골랐습니다" : "점수가 가장 높은 행동을 골랐습니다"))
      + "<p><b>arg max</b>는 점수가 가장 높은 행동의 번호를 찾는다는 뜻입니다. ε = 0.05라서 100번 중 95번은 이렇게 고르고, 5번은 아무 행동이나 고릅니다.</p>"
      + "<p>가끔 아무 행동이나 하는 이유는, 늘 가장 좋아 보이는 행동만 하면 더 좋은 행동을 발견할 수 없기 때문입니다. 학습할 때는 모두 무작위(ε = 1)로 시작해 0.05까지 줄였습니다.</p>" },
  { at: "out", see: [["at", "out"], ["#game", "ports"]], spot: ["#game", "act", "out"], side: "left", add: ["out"], focus: ["out", "ports"], title: `행동 ${T_("a")}: 다시 게임으로`,
    body: (f) => `<p>고른 번호 ${T_("k")}를 행동 값 세 개로 바꾼 것이 ${T_("a")}입니다. <i>A</i>는 행동 18개를 적어 둔 목록입니다.</p>`
      + eq(String.raw`a_t=A[k_t]=[\,\text{forward},\ \text{turn},\ \text{jump}\,]`, f?.agent && `A[${f.agent.k}] = [${act3(actionOf(f.agent.k)).join(", ")}]`)
      + TO_GAME },
].map((s) => ({ wide: true, ...s }));
const QL = [
  { at: null, arena: OFF, noGame: true, title: "Q-learning (1989)",
    body: "<p>어떤 상황에서 어떤 행동이 좋은지를 <b>표</b>에 적어 가며 배우는 방법입니다. 배운 뒤에는 표에서 지금 상황을 찾아 값이 큰 행동을 고릅니다.</p>"
      + "<p>먼저 게임을 보고, 모델을 한 부분씩 봅니다. 모델은 학습을 마쳤고, 게임은 튜토리얼 동안 멈춰 있습니다.</p>" + NAV_KEYS },
  ...GAME_INTRO,
  ...QL_MODEL,
  { at: "#arch", side: "bottom", all: true, sweep: true, title: "다른 모델",
    body: "<p>여기서 모델을 바꿉니다. DQN은 표 대신 신경망을 쓰고, 그 뒤의 월드모델은 다음에 일어날 일도 예측합니다.</p>" },
  END("table", "dqn"),
];

// ----- DQN (2013): 같은 자리의 세 단계만 바뀜 -----
const W3 = "W<sup>Q</sup><sub>3</sub>";
const SENSE = "<p>먹이 냄새, CO₂, 두 눈의 감각을 이은 숫자 36개입니다.</p>" + click("Sensory input");
const DQN = [
  { at: null, arena: OFF, noGame: true, title: "DQN (2013)",
    body: "<p>흐름은 Q-learning과 같고, 가운데의 특징과 표가 신경망으로 바뀝니다.</p>" + NAV },
  SAME_GAME,
  { at: ["card", "vec"], spot: ["#game", "band", "card", "vec"], side: "bottom", add: ["title", "band", "card", "vec"], hint: ["card", "vec"], grow: true, from: "spider", title: `Sensory input ${T_("o")}`, body: SENSE },
  { at: "feat", add: ["feat"], hint: "feat", title: "특징 대신 Layer 1",
    body: "<p>유닛 256개가 감각을 학습한 가중치로 섞습니다. 무엇에 주목할지 신경망이 스스로 정합니다.</p>" + click("Encoder · Layer 1") },
  { at: "state", add: ["state"], hint: "state", title: `상태 대신 ${T_("φ")}`,
    body: "<p>지금 상황을 나타내는 숫자 256개입니다. 비슷한 상황은 비슷한 값이 됩니다.</p>" + click("Encoder · Layer 2") },
  { at: "table", add: ["table"], hint: "table", title: "Q-table 대신 Q head",
    body: `<p>학습한 가중치 ${W3}입니다. ${T_("φ")}에 곱해 행동마다 값을 내고, 한 줄이 행동 하나입니다.</p>` + click("Q head") },
  { at: "q", add: ["q"], hint: "q", sps: 3, title: "Q값",
    body: "<p>행동 18개의 값입니다. 마우스를 올리면 이어진 가중치가 선으로 보이고, 선이 진할수록 큽니다.</p>"
      + click("Q head", "", "띠") + click("Action selection", "", "칸") },
  { at: "act", see: [["act"], ["#game", "out", "ports"]], spot: ["#game", "act", "out"], dside: "left", side: "top", add: ["act", "out"], hint: "act", ...PICK, title: `ε-greedy → ${T_("a")} → 게임`,
    body: `<p>고르는 방법은 Q-learning과 같습니다. 고른 행동 ${T_("a")}가 action 키로 들어갑니다.</p>` + click("Action selection (ε-greedy)") },
  { at: ".explorer .half.wm", side: "right", all: true, demo: ["qenc", 0, "l1"], hint: "feat", title: "눌러서 계산 보기", body: PANEL },
  END("table", "noz"),
];

// ----- 월드모델 구조 (without h · without z · fly-worldmodel · DreamerV3) -----
//   칸 그림용 투어 (지금은 쓰지 않음, 글은 예전 영어 그대로)
function wmTour(a) {
  const dv = a === "dv3", noH = a === "noh", noZ = a === "noz", full = a === "full";
  const S = noH ? T_("z") : noZ ? T_("h") : `[${T_("h")}; ${T_("z")}]`;   // 머리들이 읽는 모델 상태
  const box = (k, p, extra) => ({ at: [k, p], side: "right", hint: extra.sel?.[1], ...extra });   // 노란 표시 = 고른 칸의 이름
  const INTRO = {
    noh: ["Without h, piece by piece", `<p>A world model learns how the game works, so it can predict what comes next. This one has no memory ${T_("h")}: only the uncertain state ${T_("z")} links one step to the next. It is trained on this game.</p><p>Under it, the fruit fly's connectome brain plays the game.</p>`],
    noz: ["Without z, piece by piece", `<p>This world model keeps the memory ${T_("h")} but has no uncertain state ${T_("z")}, so it cannot express what it is unsure about. It is trained on this game.</p><p>Under it, the fruit fly's connectome brain plays the game.</p>`],
    full: ["fly-worldmodel, piece by piece", `<p>This project's model: a world model with both ${T_("h")} and ${T_("z")}, trained on this game, and the fruit fly's connectome brain, which plays it. All values are computed live.</p>`],
    dv3: ["DreamerV3 (2023), piece by piece", "<p>The published DreamerV3: it sees the screen as pixels, has a much larger memory, and acts with a learned Actor and Critic instead of a fly brain. It is shown as structure only (not trained here).</p>"],
  }[a];
  const steps = [
    { at: null, arena: OFF, noGame: true, title: INTRO[0], body: INTRO[1] + NAV },
    SAME_GAME,
    { at: ["game"], side: "right", add: ["game"], play: true, title: "The game, on the left",
      body: "<p>This small box stands for the game. What the fly senses comes out of it, and the chosen action goes back into it. The game is running now.</p>" },
    box("enc", "wmp", { add: ["enc"], sel: ["wm", "enc"], title: dv ? "Encoder (CNN)" : "Encoder",
      body: (dv ? `<p>DreamerV3 does not get the 36 senses: it sees the game screen as a 64 × 64 picture ${T_("x")}. Four convolution layers shrink it into ${T_("e")} (1,024 numbers).</p>`
                : `<p>The world model's first layer compresses the 36 senses ${T_("o")} into ${T_("e")} (256 numbers).</p>`)
        + "<p>The tour selects each box as it appears, so the panel on the right shows what clicking that box opens. "
        + `In the panel, the ${Y("chips")} and ${Y("‹ ›")} arrows step through the computation, and the ${Y("formula")} opens it as a matrix view.</p>`
        + click(dv ? "Encoder (CNN)" : "Encoder", dv ? "Conv 1 → 4" : `Linear 1 → 2 → 3, ${T_("o")} → ${T_("e")}`) }),
    { at: ["wmp"], side: "right", calc: "wm", hint: "tex", title: dv ? "The full computation" : "The matrix view",
      body: (dv ? "<p>Clicking the formula opens the whole computation. For this structure-only model it lists the shape of every stage, from the 64 × 64 × 3 picture down to e<sub>t</sub>.</p>"
                : "<p>Clicking the formula opens the whole computation as grids of cells: weights, input and output, darker for larger values. Hover a cell to read its value.</p>")
        + `<p>Click the ${Y("formula")} again, or ✕, to go back.</p>` },
  ];
  if (!noH) steps.push(box("gru", "wmp", { add: ["gru"], sel: ["wm", "gru"], title: dv ? `${T_("h")}: block GRU` : `${T_("h")}: the memory`,
    body: dv ? `<p>DreamerV3's memory ${T_("h")} has 2,048 units split into 8 blocks. Each step it takes ${TM("h")}, ${TM("z")} and the last action ${TM("a")}.</p>`
                + click(`Sequence model ${T_("h")}`, `inputs, block hidden layer, gates, new ${T_("h")}`)
         : (noZ ? `<p>A GRU keeps a running memory ${T_("h")}. With no ${T_("z")}, the observation can only enter here: the GRU takes [${T_("e")}; ${TM("a")}] directly, and its gates decide how much of the old ${TM("h")} to keep.</p>`
                : `<p>A GRU keeps a running memory ${T_("h")}. Each step it takes the previous ${TM("z")} and action ${TM("a")}, and its gates decide how much of the old ${TM("h")} to keep and how much to overwrite.</p>`)
           + click(`${T_("h")} (GRU)`, `input g<sub>t</sub>, update gate Γ<sub>u</sub>, reset gate Γ<sub>r</sub>, candidate h̃<sub>t</sub>, new ${T_("h")}`) }));
  if (!noZ) {
    const groups = dv ? "32 groups, each picking one of 16 classes" : "16 groups, each picking one of 16 classes";
    steps.push(
      box("z", "wmp", { add: ["z"], sel: ["wm", "zpost"], title: `${T_("z")}: Posterior`,
        body: `<p>${T_("z")} is the uncertain part of the state: ${groups}. `
          + (noH ? `The Posterior q(${T_("z")} | ${TM("z")}, ${TM("a")}, ${T_("e")}) picks them from the previous ${T_("z")}, the last action, and what the fly senses; with no ${T_("h")}, ${T_("z")} carries everything from step to step.</p>`
                 : `The Posterior q(${T_("z")} | ${T_("h")}, ${T_("e")}) picks them from the memory and what ${dv ? "the screen shows" : "the fly senses"}.</p>`)
          + click("Posterior", `${dv ? "one layer" : "two layers"}, a softmax for each group, then a sample`) }),
      box("z", "wmp", { sel: ["wm", "zprior"], title: `${T_("z")}: Prior`,
        body: `<p>The Prior ${noH ? `p(ẑ<sub>t</sub> | ${TM("z")}, ${TM("a")})` : `p(ẑ<sub>t</sub> | ${T_("h")})`} guesses ${T_("z")} without looking at the game. This is what lets the model imagine ahead: it can run on its own guesses.</p>`
          + click("Prior", `${dv ? "three layers" : "two layers"}, then a softmax for each group`) }));
  }
  if (dv) steps.push(
    box("heads", "wmp", { add: ["heads"], sel: ["wm", "rew"], title: "Heads: Reward",
      body: `<p>The heads read the model state ${S}. Reward predicts r̂<sub>t</sub>, this step's reward.</p>` + click("Reward head", "a hidden layer, then 255 bins") }),
    box("heads", "wmp", { sel: ["wm", "dec"], title: "Heads: Decoder",
      body: "<p>The Decoder redraws the game screen as x̂<sub>t</sub>, running the convolutions in reverse.</p>" + click("Decoder (CNN)", "a 4 × 4 map grown back into a 64 × 64 picture") }),
    box("heads", "wmp", { sel: ["wm", "con"], title: "Heads: Continue",
      body: "<p>Continue ĉ<sub>t</sub> is the probability that the episode goes on. (The value estimate lives in the Critic below.)</p>" + click("Continue head", "a hidden layer, then a sigmoid") }));
  else steps.push(
    box("heads", "wmp", { add: ["heads"], sel: ["wm", "rew"], title: "Heads: Reward",
      body: `<p>The heads read the model state ${S} and make predictions. Reward predicts r̂<sub>t</sub>, this step's reward.</p>`
        + click("Reward head", full ? "three layers; the number at the top right opens a graph of predicted and actual reward" : "three layers") }),
    box("heads", "wmp", { sel: ["wm", "dec"], title: "Heads: Decoder",
      body: `<p>The Decoder rebuilds the 36 senses as ô<sub>t</sub>. When the model imagines, the brain receives ô<sub>t</sub> in place of the real ${T_("o")}.</p>` + click("Decoder", "three layers, ending in ô<sub>t</sub>") }),
    box("heads", "wmp", { sel: ["wm", "ret"], title: "Heads: Value",
      body: "<p>Value v̂<sub>t</sub> estimates how much reward is still to come from this state.</p>" + click("Value head", "three layers") }));
  if (dv) steps.push(
    box("crit", "brp", { add: ["crit"], sel: ["br", "crit"], title: "Critic",
      body: `<p>DreamerV3 has no fly brain; a learned Actor and Critic act instead. The Critic estimates the value v̂<sub>t</sub> of the state ${S}.</p>` + click("Critic", "three hidden layers, then 255 bins") }),
    box("pi", "brp", { add: ["pi"], sel: ["br", "pi"], title: `Actor → ${T_("a")}`,
      body: `<p>The Actor π(${T_("a")} | ${T_("h")}, ${T_("z")}) picks the action: forward, turn and jump. It learns inside the world model's imagination, guided by the Critic.</p>` + click("Actor", `three hidden layers, then a sample of ${T_("a")}`) }));
  else steps.push(
    box("sens", "brp", { add: ["sens"], sel: ["br", "sens"], title: "Fly brain: Sensory neurons",
      body: `<p>The lower part is the fruit fly's brain, wired as in the FlyWire connectome. 580 sensory neurons take in the senses: ${T_("o")} from the game, or ô<sub>t</sub> from the Decoder while imagining.</p>`
        + click("Sensory neurons", "adaptation, then the input weights") }),
    box("mid", "brp", { add: ["mid"], sel: ["br", "mid"], title: "Middle neurons",
      body: "<p>13,144 neurons, connected exactly as in the connectome. Activity spreads through them three times per game step.</p>" + click("Middle neurons", "input sum, membrane, rate, three rounds") }),
    box("dn", "brp", { add: ["dn"], sel: ["br", "dn"], title: `Descending neurons → ${T_("a")}`,
      body: `<p>1,276 descending neurons are read out as the action ${T_("a")}: forward, turn, jump. It goes to the game, and back into the world model as ${TM("a")} at the next step.</p>`
        + click("Descending neurons", "the readout, then tanh") }));
  const NEXT_TXT = {
    noz: `<p>Next, without h keeps ${T_("z")} and drops the memory ${T_("h")}.</p>`,
    noh: `<p>Next, fly-worldmodel has both ${T_("h")} and ${T_("z")}.</p>`,
    full: "<p>Next, DreamerV3, the published model this one follows.</p>",
    dv3: "<p>That was the last model. The arrows at the top go back to any of them.</p>",
  };
  //   풍선은 다른 칸 단계처럼 오른쪽 (게임 칸 위): 그림 · 상세 칸을 가리지 않게
  steps.push({ at: ".explorer .left", side: "right", all: true, sel: [["wm", "enc"], ["br", dv ? "pi" : "sens"]], next: NEXT[a], title: "That's the whole loop",
    body: "<p>Hover any arrow to see what it carries; click any box for its computation. The Tutorial button at the top plays this tour again.</p>" + NEXT_TXT[a] });
  return steps;
}
// ----- fly-worldmodel: Q-learning처럼 흐름 그림 하나 (qflow.js mode "wm", 사용자 스케치 2026-12-26: 월드모델 틀 위 · 뇌 틀 아래) -----
//   키: title band card vec wmf brf enc gru post prior heads ahat sens mid dn act out aprev (qflow.js buildWM data-tut).
//   wmTour의 칸 그림 투어는 칸 그림 코드와 함께 남겨 둠 (지금은 쓰지 않음)
const AH = "ô<sub>t</sub>", ZH = "ẑ<sub>t</sub>", RH = "r̂<sub>t</sub>", VH = "v̂<sub>t</sub>";
const HEADS = vals([[RH, "이번 보상"], [VH, "앞으로 받을 보상 (가치)"], [AH, "감각 36개"]]) + click("Decoder · Reward · Value");
const TWO = "<p><b>월드모델</b>은 다음에 일어날 일을 예측합니다. <b>초파리 뇌</b>는 실제 뇌의 연결 지도(커넥톰)로 만들었고, 게임을 합니다.</p>";
// 풍선은 새로 생기는 연결을 가리지 않는 쪽에: 두 벡터가 왼쪽 · 오른쪽에서 모이는 enc · post는 아래 (그때 아래는 비어 있음)
const FW = [
  { at: null, arena: OFF, noGame: true, title: "fly-worldmodel",
    body: "<p>이 프로젝트의 모델입니다.</p>" + TWO + NAV },
  SAME_GAME,
  { at: ["card", "vec"], spot: ["#game", "band", "card", "vec"], side: "bottom", add: ["title", "band", "card", "vec"], hint: ["card", "vec"], grow: true, from: "spider", title: `Sensory input ${T_("o")}`, body: SENSE },
  { at: ["wmf", "brf"], side: "over", add: ["wmf", "brf"], title: "서로 다른 두 모델",
    body: "<p>위는 월드모델, 아래는 초파리 뇌이고, 두 곳에서만 만납니다. 틀 안의 한 줄이 벡터 하나입니다.</p>" },
  { at: "enc", side: "bottom", add: ["enc"], hint: "enc", title: `Encoder → ${T_("e")}`,
    body: `<p>감각 ${T_("o")}를 숫자 256개 ${T_("e")}로 바꿉니다.</p>` + click("Encoder") },
  { at: "gru", add: ["gru"], hint: "gru", title: `${T_("h")}: 기억`,
    body: `<p>지금까지의 흐름을 담습니다. 스텝마다 직전 상태 ${TM("z")}과 직전 행동 ${TM("a")}을 받아 고쳐 씁니다.</p>` + click(`${T_("h")} (GRU)`) },
  { at: "post", side: "bottom", add: ["post"], hint: "post", title: `${T_("z")}: 확실하지 않은 상태`,
    body: `<p>${T_("e")}와 ${T_("h")}를 보고 16개 그룹이 16가지 중 하나씩 고릅니다. 검은 칸이 고른 것입니다.</p>` + click("Posterior") },
  { at: "prior", add: ["prior"], hint: "prior", title: `${ZH}: ${T_("z")}의 예측`,
    body: `<p>게임을 보지 않고 기억 ${T_("h")}만으로 ${T_("z")}를 예측합니다. 그래서 앞날을 상상할 수 있습니다.</p>` + click("Prior") },
  { at: "heads", add: ["heads"], hint: "heads", title: "월드모델의 예측",
    body: `<p>${T_("h")}와 ${T_("z")}로 세 가지를 예측합니다.</p>` + HEADS },
  { at: ["ahat", "sens"], add: ["ahat", "sens"], hint: ["ahat", "sens"], title: `만나는 곳 1: ${AH} → 뇌`,
    body: `<p>상상할 때 뇌는 게임 대신 월드모델이 예측한 ${AH}를 느낍니다. 실제로 플레이할 때는 ${T_("o")}를 받습니다.</p>` + click("Sensory neurons") },
  { at: "mid", add: ["mid"], hint: "mid", title: "Middle: 가운데 뉴런",
    body: "<p>FlyWire 커넥톰대로 이어진 뉴런 13,144개입니다. 스텝마다 활동이 세 번 퍼집니다.</p>" + click("Middle neurons") },
  { at: ["dn", "act"], add: ["dn", "act"], hint: ["dn", "act"], title: `Descending: 하행 뉴런 → ${T_("a")}`,
    body: `<p>하행 뉴런 1,276개의 활동에서 행동 ${T_("a")}를 읽어 냅니다. 행동은 월드모델이 아니라 뇌가 정합니다.</p>` + click("Descending neurons") },
  { at: ["act", "out"], see: [["at", "out"], ["#game", "ports"]], spot: ["#game", "act", "out"], side: "left", add: ["out"], focus: ["out", "ports"], title: "다시 게임으로", body: TO_GAME },
  { at: ["aprev", "lane"], see: [["aprev", "at"], ["gru"]], side: "right", add: ["aprev"], focus: ["aprev", "gru"], hint: ["aprev", "gru"], title: `만나는 곳 2: ${TM("a")} → 월드모델`,
    body: `<p>뇌의 행동이 다음 스텝에 기억 ${T_("h")}로 들어갑니다. 월드모델은 그 행동 뒤에 일어날 일을 배웁니다.</p>` + click(`${T_("h")} (GRU)`) },
  { at: ".explorer .half.wm", side: "right", all: true, demo: ["gru", 0, "gru"], hint: "gru", title: "눌러서 계산 보기", body: PANEL },
  END("wmf", "dv3"),
];

// ----- without h · without z · DreamerV3: fly-worldmodel과 같은 흐름 그림 (사용자 2026-12-26 "다른 모델들도 지금 느낌으로") -----
//   같은 부분(감각 입력 · 두 틀 · 뇌 · 게임으로)의 단계는 FW의 것을 그대로 쓰고, 다른 부분만 새로 씀.
//   키가 다른 것: noh에는 gru 대신 zprev, noz에는 post · prior 없음, dv3에는 vec · ahat · sens · mid · dn 대신 link · crit · pi
const step = (k) => FW.find((s) => s.at && [s.at].flat()[0] === k);
const BRAIN = [step("ahat"), step("mid"), step("dn"), step("act")];
const NOH = [
  { at: null, arena: OFF, noGame: true, title: "Without h",
    body: `<p>월드모델에서 기억 ${T_("h")}를 뺀 모델입니다. 아래의 초파리 뇌는 같습니다.</p>` + NAV },
  SAME_GAME,
  step("card"),
  step("wmf"),
  step("enc"),
  { at: "zprev", add: ["zprev"], hint: "zprev", title: `${TM("z")}: 직전 상태`,
    body: `<p>기억이 없어서, 직전 상태 ${TM("z")}과 직전 행동 ${TM("a")}만 이어받습니다.</p>` + click("Prior") },
  { at: "post", side: "bottom", add: ["post"], hint: "post", title: `${T_("z")}: 확실하지 않은 상태`,
    body: `<p>${T_("e")}와 직전 상태 · 행동을 보고 16개 그룹이 16가지 중 하나씩 고릅니다. 검은 칸이 고른 것입니다.</p>` + click("Posterior") },
  { at: "prior", add: ["prior"], hint: "prior", title: `${ZH}: ${T_("z")}의 예측`,
    body: `<p>게임을 보지 않고 직전 상태와 행동만으로 ${T_("z")}를 예측합니다. 그래서 앞날을 상상할 수 있습니다.</p>` + click("Prior") },
  { at: "heads", add: ["heads"], hint: "heads", title: "월드모델의 예측",
    body: `<p>${T_("z")}만으로 세 가지를 예측합니다.</p>` + HEADS },
  ...BRAIN,
  { at: ["aprev", "lane"], see: [["aprev", "at"], ["zprev"]], side: "right", add: ["aprev"], focus: ["aprev", "zprev"], hint: ["aprev", "zprev"], title: `만나는 곳 2: ${TM("a")} → 월드모델`,
    body: `<p>뇌의 행동이 다음 스텝에 ${TM("z")}과 함께 들어갑니다. 월드모델은 그 행동 뒤에 일어날 일을 배웁니다.</p>` + click("Prior") },
  { at: ".explorer .half.wm", side: "right", all: true, demo: ["zpost", 0, "post"], hint: "post", title: "눌러서 계산 보기", body: PANEL },
  END("wmf", "full"),
];
const NOZ = [
  { at: null, arena: OFF, noGame: true, title: "Without z",
    body: TWO + `<p>여기서는 월드모델에서 확실하지 않은 상태 ${T_("z")}를 뺐습니다.</p>` + NAV },
  SAME_GAME,
  step("card"),
  step("wmf"),
  step("enc"),
  { at: "gru", add: ["gru"], hint: "gru", title: `${T_("h")}: 기억`,
    body: `<p>지금까지의 흐름을 담습니다. 스텝마다 감각 ${T_("e")}와 직전 행동 ${TM("a")}을 받아 고쳐 씁니다.</p>` + click(`${T_("h")} (GRU)`) },
  { at: "heads", add: ["heads"], hint: "heads", title: "월드모델의 예측",
    body: `<p>${T_("h")}만으로 세 가지를 예측합니다.</p>` + HEADS },
  ...BRAIN,
  step("aprev"),
  { at: ".explorer .half.wm", side: "right", all: true, demo: ["gru", 0, "gru"], hint: "gru", title: "눌러서 계산 보기", body: PANEL },
  END("wmf", "noh"),
];
const DV3 = [
  { at: null, arena: OFF, noGame: true, title: "DreamerV3 (2023)",
    body: "<p>감각 대신 게임 화면을 보는 더 큰 월드모델입니다. 뇌 대신 Actor와 Critic이 있습니다.</p>"
      + "<p>구조만 보여 주므로 칸이 비어 있고, 게임은 초파리 뇌가 합니다.</p>" + NAV },
  SAME_GAME,
  { at: "card", spot: ["#game", "band", "card"], side: "bottom", add: ["title", "band", "card"], hint: "card", grow: true, title: `Screen ${T_("x")}`,
    body: "<p>게임 화면을 64 × 64 픽셀로 줄인 그림입니다.</p>" + click("Encoder (CNN)") },
  { at: ["wmf", "brf"], side: "over", add: ["wmf", "brf"], title: "월드모델과 Actor · Critic",
    body: `<p>위는 월드모델, 아래는 Critic과 Actor입니다. 한 줄이 벡터 하나이고, 가장 큰 ${T_("h")}만 두 줄입니다.</p>` },
  { at: "enc", side: "bottom", add: ["enc"], hint: "enc", title: `Encoder (CNN) → ${T_("e")}`,
    body: `<p>합성곱 층 네 개가 화면을 숫자 1,024개 ${T_("e")}로 바꿉니다.</p>` + click("Encoder (CNN)") },
  { at: "gru", add: ["gru"], hint: "gru", title: `${T_("h")}: 기억`,
    body: `<p>지금까지의 흐름을 숫자 2,048개에 담습니다. 스텝마다 ${TM("z")}과 ${TM("a")}을 받아 고쳐 씁니다.</p>` + click(`${T_("h")} (block GRU)`) },
  { at: "post", side: "bottom", add: ["post"], hint: "post", title: `${T_("z")}: 확실하지 않은 상태`,
    body: `<p>${T_("e")}와 ${T_("h")}를 보고 32개 그룹이 16가지 중 하나씩 고릅니다.</p>` + click("Posterior") },
  { at: "prior", add: ["prior"], hint: "prior", title: `${ZH}: ${T_("z")}의 예측`,
    body: `<p>화면을 보지 않고 기억 ${T_("h")}만으로 ${T_("z")}를 예측합니다. Actor는 이렇게 상상한 스텝에서 배웁니다.</p>` + click("Prior") },
  { at: "heads", add: ["heads"], hint: "heads", title: "월드모델의 예측",
    body: `<p>${T_("h")}와 ${T_("z")}로 세 가지를 예측합니다.</p>` + vals([[RH, "이번 보상"], ["ĉ<sub>t</sub>", "판이 계속될 확률"], ["x̂<sub>t</sub>", "게임 화면"]]) + click("Reward · Continue · Decoder") },
  { at: ["link", "crit"], add: ["link", "crit"], hint: ["link", "crit"], title: "Critic",
    body: `<p>${T_("h")}와 ${T_("z")}를 이어 Critic과 Actor에 넣습니다. Critic은 앞으로 받을 보상 ${VH}를 예측합니다.</p>` + click("Critic") },
  { at: ["pi", "act"], add: ["pi", "act"], hint: ["pi", "act"], title: `Actor → ${T_("a")}`,
    body: `<p>행동 ${T_("a")}를 고릅니다. Critic이 높게 평가하는 행동을 고르도록 배웁니다.</p>` + click("Actor") },
  { at: ["act", "out"], see: [["at", "out"], ["#game", "ports"]], spot: ["#game", "act", "out"], side: "left", add: ["out"], focus: ["out", "ports"], title: "다시 게임으로",
    body: `<p>${T_("a")}가 action 키로 들어가 게임 화면이 바뀌고, 같은 과정이 되풀이됩니다.</p>` },
  { at: ["aprev", "lane"], see: [["aprev", "at"], ["gru"]], side: "right", add: ["aprev"], focus: ["aprev", "gru"], hint: ["aprev", "gru"], title: `${TM("a")} → 월드모델`,
    body: `<p>같은 행동이 다음 스텝에 기억 ${T_("h")}로 들어갑니다.</p>` + click(`${T_("h")} (block GRU)`) },
  { at: ".explorer .half.br", side: "right", all: true, demo: ["pi", 0, "p1"], hint: "pi", title: "눌러서 계산 보기", body: PANEL },
  END("wmf"),
];
const TOURS = { ql: QL, dqn: DQN, noh: NOH, noz: NOZ, full: FW, dv3: DV3 };

// ---------- 상태 ----------
let active = false, arch = "ql", T = QL, idx = 0, token = 0, shown = new Set(), pop = null, btn = null;
const isQ = () => arch in TOURS;   // qflow.js 흐름 그림 구조 (지금은 모두. 칸 그림용 갈래 tutWM … 은 칸 그림 코드와 함께 남겨 둠)
const archOn = () => document.querySelector("#arch button.on")?.dataset.v ?? "ql";
// 풍선을 그리는 방식: 직접 만든 풍선 (기본) 또는 Driver.js (app.html?tour=driver, 사용자 2026-12-24 "driver.js 사용해서 만들어봐": 비교용)
const ENGINE = new URLSearchParams(location.search).get("tour") === "driver" ? "driver" : "custom";

// 이 단계까지 나타난 묶음
function flowState(i) {
  const show = new Set();
  for (const s of T.slice(0, i + 1)) for (const k of s.add ?? []) show.add(k);
  const s = T[i];
  return { show: [...show], order: s.add ?? [], all: !!s.all };
}

// 가리킬 곳의 화면 사각형: "#…" · ".…" 요소와 그림 묶음 키(지금 구조의 그림에서 잼)를 합침. lab = Q 그림의 왼쪽 줄 이름표까지
function anchor(at, lab = false) {
  if (at == null) return null;
  const keys = [at].flat(), sel = keys.filter((k) => k[0] === "#" || k[0] === "."), rest = keys.filter((k) => !sel.includes(k));
  const rs = [];
  for (const k of sel) { const e = document.querySelector(k); if (e) rs.push({ rect: e.getBoundingClientRect(), el: e }); }
  if (rest.length) { const v = isQ() ? tutRect(rest, lab) : tutRectWM(rest); if (v) rs.push(v); }
  if (!rs.length) return null;
  const l = Math.min(...rs.map((r) => r.rect.left)), t = Math.min(...rs.map((r) => r.rect.top));
  const w = Math.max(...rs.map((r) => r.rect.right)) - l, h = Math.max(...rs.map((r) => r.rect.bottom)) - t;
  return { rect: new DOMRect(l, t, w, h), el: rs[0].el };
}

// 게임 재생 · 멈춤 (재생기의 단추와 같은 길로). 멈춰 있는지 = 단추의 모양 (main.js setPaused)
function playGame(on) {
  const p = $("pause");
  if (p && !p.disabled && p.classList.contains("paused") === on) p.click();
}
// ---------- 예시 게임 (모델 단계) ----------
// 학습한 모델이 하는 짧은 판 (main.js hooks.clip)을 천천히 되풀이: 스텝마다 게임 화면과 그림을 함께 바꾸고, 스텝 사이는 게임 화면만 부드럽게 이어 그림.
//   단계를 넘겨도 이어서 돌고 (from이 있는 단계는 그 구간으로), 계산 화면이 열려 있으면 읽을 수 있게 더 천천히
const SPS = 6, SPS_PANEL = 1.5, VEIL = 0.35;   // 1초에 보이는 스텝 · 계산 화면이 열렸을 때 · 되풀이의 처음과 끝이 흐려지는 초
const LEARN = { wait: 700, ms: 6000, stay: 9000 };   // Q-table: 빈 표 → 채워짐 → 다 배운 표로 머묾 (ms)
let hooks = {};
const cl = { raf: 0, pos: 0, i: -1, t: 0, until: 0, key: null, at: 0, past: null, shot: -1, part: false, sweep: -1 };
// 사용자 2027-01-02 "튜토리얼뜰때 정지 상태여야지": 모델 단계에서는 게임이 돌지 않음 (예시 게임은 꺼 둠, 코드는 남김). 움직이는 것은 게임 단계의 짧은 시범과 Q-table이 채워지는 모습뿐
const EXAMPLE_GAME = false;
const plays = (s) => !s.noGame && !still() && (EXAMPLE_GAME ? !s.arena || !!s.clip : !!(s.learn || s.sweep));
function startClip(s) {
  cl.at = performance.now();   // 이 단계가 시작된 때 (learn · sweep)
  cl.key = null;
  if (s.learn) hooks.history?.()?.then((h) => { cl.past = h; });
  if (!cl.raf) { cl.t = cl.at; cl.i = -1; cl.raf = requestAnimationFrame(tick); }
}
function stopClip() {
  if (!cl.raf) return;
  cancelAnimationFrame(cl.raf);
  Object.assign(cl, { raf: 0, i: -1, until: 0 });
  learn(null); sweep(null);
  tutPorts(null);
  arenaClip.stop();
  hooks.frame?.(null);
}
// 이 단계가 되풀이할 구간 [처음, 끝). 아직 다 계산되지 않았으면 있는 데까지
function span(s, fr) {
  const find = (ok) => fr.findIndex(({ f, view }) => ok(f, view));
  if (s.from === "spider") {
    const a = find((f, v) => v.predator), b = find((f) => f.events.includes("escaped"));
    if (a >= 0) return [Math.max(0, a - 8), b > a ? Math.min(fr.length, b + 9) : fr.length];
  }
  if (s.from === "random") { const a = find((f) => f.agent?.random); if (a >= 0) return [Math.max(0, a - 5), fr.length]; }
  return [0, fr.length];
}
function tick(now) {
  cl.raf = requestAnimationFrame(tick);
  const s = T[idx], c = EXAMPLE_GAME ? hooks.clip?.() : null, fr = c?.frames, dt = Math.min(0.25, (now - cl.t) / 1000);
  cl.t = now;
  learn(s, now); sweep(s, now);
  if (!fr?.length) return;   // EXAMPLE_GAME이 꺼져 있으면 여기까지
  const [a, b] = span(s, fr), rate = panelOpen() ? SPS_PANEL : s.sps ?? SPS;
  if (now >= cl.until) cl.pos += dt * rate;
  const more = !c.done && b === fr.length;   // 뒤가 아직 계산되는 중: 마지막 스텝에서 기다림
  if (cl.pos < a || (cl.pos >= b && !more)) cl.pos = a;
  const i = Math.min(b - 1, Math.floor(cl.pos)), { f, view } = fr[i];
  if (i !== cl.i) {
    cl.i = i;
    arenaClip.step(view, f.events, i + 1 < b ? fr[i + 1].view : null);
    hooks.frame?.(f);
    tutPorts(f.action);
    cl.until = now + (s.hold?.(f) ?? 0);
  }
  if (s.live && cl.key !== i) { cl.key = i; cue(s.live(f)); }
  const u = Math.min(1, cl.pos - i), from = (cl.pos - a) / rate, to = more ? 1 : (b - cl.pos) / rate;
  arenaClip.tween(u, 1 - Math.min(1, from / VEIL, to / VEIL));
}
// Q-table이 0에서 채워지는 모습 (진짜 학습 기록: baselines/export_ql_history.py)
function learn(s, now) {
  const p = document.querySelector(".tut-pop .tut-learn"), h = cl.past;
  if (!s?.learn || !h) {
    if (cl.part) { cl.part = false; tutLearn(null); }   // 덜 배운 표로 남지 않게
    return;
  }
  const n = h.steps.length, t = (now - cl.at) % (LEARN.wait + LEARN.ms + LEARN.stay), k = Math.min(n - 1, Math.max(0, Math.floor(((t - LEARN.wait) / LEARN.ms) * (n - 1))));
  if (k === cl.shot) return;
  cl.shot = k;
  cl.part = k < n - 1;
  tutLearn(cl.part ? h.at(k) : null);
  if (p) { p.hidden = false; p.textContent = `학습 ${h.steps[k].toLocaleString("en")} / ${h.steps[n - 1].toLocaleString("en")}스텝`; }
}
// 맨 위 모델 칸을 왼쪽부터 하나씩 훑음
function sweep(s, now) {
  const k = s?.sweep ? Math.floor((now - cl.at) / 650) % 8 : -1;
  if (k === cl.sweep) return;
  cl.sweep = k;
  document.querySelectorAll("#arch button").forEach((b, i) => b.classList.toggle("tut-sweep", i === k));
}
// 풍선의 표에서 지금인 것만 또렷하게 (나머지는 회색)
function cue(names) {
  const b = document.querySelector(".tut-pop .tut-b");
  if (!b) return;
  b.classList.toggle("tut-live", !!names);
  for (const e of b.querySelectorAll("[data-cue]")) e.classList.toggle("now", !!names?.includes(e.dataset.cue));
}
// 게임 단계의 장면이 바뀔 때 (sim/arena_render.js onCue): 게임 아래 입력 칸 + 풍선의 표
function onCue(c) {
  if (cl.raf) return;
  sceneNow = c;
  tutPort(c?.key?.[0] ?? null, c?.key?.[1]);
  showCue();
}
let sceneNow = null;   // 풍선의 글이 바뀐 뒤에 다시 칠하기 위해 (render)
function showCue() {
  cue(sceneNow?.cue ? [sceneNow.cue] : null);
  const [k, v] = sceneNow?.key ?? [], e = k == null ? null : document.querySelector(`.tut-pop .tut-dial[data-k="${k}"]`);
  if (!e) return;
  const x = (v + 1) * 50, f = e.querySelector(".fill");
  e.querySelector(".tut-val b").textContent = signed(v);
  e.querySelector(".tut-val span").textContent = DOES[k](v, sceneNow.cue === "rest");
  e.querySelector(".dot").style.left = `${x}%`;
  f.style.left = `${Math.min(50, x)}%`;
  f.style.width = e.hasAttribute("data-fill") ? `${Math.abs(x - 50)}%` : "0";
}

// 튜토리얼이 끝나면 게임을 (다시) 재생할지: 시작할 때 하고 있었거나, 모델이 나오는 단계까지 왔을 때. 다음 모델의 튜토리얼로 이어지면 그대로 이어받음
let resume = false;
// 단계 i의 게임 · 그림 조각을 맞춤 (풍선과 별개, 두 방식 공통). dim = 거짓이면 흐리게 하지 않음 (Driver.js: 바깥은 덮개가 흐리게 함)
function stage(i, back, dim = true) {
  idx = i;
  const s = T[idx], my = ++token, st = flowState(idx);
  document.body.classList.toggle("tut-nogame", !!s.noGame);
  if (!plays(s)) stopClip();
  setArenaLayers(s.arena ?? ON);
  if (plays(s)) startClip(s);
  $("level")?.classList.toggle("tut-pick", s.pick === "level");   // 난이도 칸도 누를 수 있으므로 노랗게
  if (isQ()) {
    if (s.grow && !shown.has("band")) {   // 띠가 처음 나타날 때만 자라 나오고, 다 자란 뒤 나머지(카드 · input 벡터)가 나타남
      const g = tutGrowBand(), late = (s.add ?? []).filter((k) => k !== "band" && k !== "title");
      tutQFlow({ ...st, show: st.show.filter((k) => !late.includes(k)) });
      g.then(() => { if (my !== token || !active) return; tutQFlow({ ...st, order: late }); tutHint(s.hint, !!s.all); if (dim) place(); });
    } else tutQFlow(st);
    if (s.demo) tutFocus(...s.demo);      // 부분을 누른 것처럼 계산 화면을 엶 (다음 단계의 tutQFlow가 닫음)
    tutHint(s.hint, !!s.all);
    if (dim) light(s, panelOpen());
  } else {
    tutWM({ show: st.show, all: st.all });
    // 두 상세 칸 모두 이 단계까지 마지막으로 고른 칸으로 (뒤로 와도 앞으로 올 때와 같은 화면). 이 단계의 칸을 맨 나중에 (DreamerV3 길 표시)
    const sels = (x) => (x.sel ? (Array.isArray(x.sel[0]) ? x.sel : [x.sel]) : []), lastSel = {};
    for (const x of T.slice(0, idx)) for (const [w, k] of sels(x)) lastSel[w] = k;
    for (const [w] of sels(s)) delete lastSel[w];
    for (const [w, k] of [...Object.entries(lastSel), ...sels(s)]) tutSelect(w, k);
    tutCalc("wm", s.calc === "wm");
    tutCalc("br", s.calc === "br");
    tutHintWM(s.hint);                    // 칸을 고른 뒤에 (Posterior · Prior처럼 묶음 상자가 열려야 이름이 보임)
  }
  shown = new Set(st.show);
  if (s.grow) resume = true;   // 모델까지 본 뒤에 끝내면 게임이 시작됨 (endTutorial)
}

function go(i) {
  i = Math.max(0, Math.min(T.length - 1, i));
  if (ENGINE === "driver") { if (drv) i > idx ? drv.moveNext() : i < idx ? drv.movePrevious() : 0; return; }
  stage(i, i < idx);
  render();
}

// 다음 구조로 바꾸고 그 투어를 시작 (구조가 바뀌며 칸이 움직이는 동안 기다림)
function nextModel(a) {
  const split = ["ql", "dqn"].includes(arch) && !["ql", "dqn"].includes(a);   // 한 모델 → 두 모델로 쪼개지는 움직임은 더 김 (qflow.js SP)
  endTutorial(true);   // 구조가 바뀌는 동안에도 게임은 멈춘 채로
  document.querySelector(`#arch button[data-v="${a}"]`)?.click();
  document.body.classList.add("tut-wait");   // 그사이 재생기 단추는 숨긴 채로
  setTimeout(() => { document.body.classList.remove("tut-wait"); if (!active && archOn() === a) startTutorial(resume); else if (!active) playGame(resume); }, split ? 2400 : 1600);   // qflow.js morph가 끝난 뒤
}

// ---------- Driver.js 방식 (?tour=driver) ----------
// 같은 단계와 같은 조각 보이기(stage)를 쓰고, 풍선 · 가리킨 곳만 밝히는 덮개 · 단계 사이 이동 애니메이션은 Driver.js가 맡음.
// 덮개 = 배경색 (옅게 덮어 흐리게: "흐리게" 방식과 같은 느낌). 묶음 여럿을 한 번에 가리키려고 그 사각형에 투명한 대리 요소를 둠
const DRIVER = "https://cdn.jsdelivr.net/npm/driver.js@1.14.0/dist/";
let drv = null, proxy = null, drvLoad = null;
function loadDriver() {
  drvLoad ??= new Promise((ok, no) => {
    const css = Object.assign(document.createElement("link"), { rel: "stylesheet", href: `${DRIVER}driver.css` });
    const js = Object.assign(document.createElement("script"), { src: `${DRIVER}driver.js.iife.js`, onload: ok, onerror: no });
    document.head.append(css, js);
  });
  return drvLoad;
}
// 가리킬 곳: "#…" 하나면 그 요소, 나머지는 대리 요소 (문서 좌표에 둬서 스크롤과 함께 움직임), 없음 = 화면 가운데 풍선
function target(s) {
  const at = s.spot ?? s.at;
  if (at == null) return undefined;
  if (typeof at === "string" && at[0] === "#") return document.querySelector(at);
  const a = anchor(at, true);
  proxy ??= document.body.appendChild(Object.assign(document.createElement("div"), { className: "tut-proxy" }));
  if (a) Object.assign(proxy.style, { left: `${a.rect.left + scrollX}px`, top: `${a.rect.top + scrollY}px`, width: `${a.rect.width}px`, height: `${a.rect.height}px` });
  return proxy;
}
async function startDriver() {
  try { await loadDriver(); } catch { return startCustom(); }   // CDN을 못 받으면 직접 만든 풍선으로
  if (!active) return;
  const n = T.length;
  drv = window.driver.js.driver({
    steps: T.map((s, i) => ({
      element: s.all && s.at == null ? ".explorer" : () => target(s),
      popover: { title: mathHTML(s.title), description: bodyOf(s), side: s.dside ?? (s.side === "over" ? undefined : s.side), align: "center",
        ...(i === 0 ? { nextBtnText: "시작", showButtons: ["next", "close"] } : {}),
        ...(i === n - 1 && s.next ? { doneBtnText: "다음 튜토리얼 ›", onNextClick: () => nextModel(s.next) } : {}) },
    })),
    animate: true, duration: 450, smoothScroll: true,
    overlayColor: "#eef0f3", overlayOpacity: 0.78, stagePadding: 10, stageRadius: 12,
    allowPageInteraction: true,    // 투어 중에도 노란 부분을 누르고, 위 화살표로 구조를 바꿀 수 있게
    allowKeyboardControl: false,   // ← → 는 아래 keydown이 맡음 (키보드 조종 중에는 넘기지 않음)
    showProgress: true, progressText: "{{current}} / {{total}}",
    prevBtnText: "이전", nextBtnText: "다음", doneBtnText: "끝내기", closeBtnLabel: "건너뛰기",
    popoverClass: "tut-drv",
    onHighlightStarted: (el, step, o) => { const i = o.index ?? o.state.activeIndex ?? 0; stage(i, i < idx, false); },
    onPopoverRender: (p, o) => {   // 직접 만든 풍선과 같은 진행 막대
      const i = o.index ?? o.state.activeIndex ?? 0, bar = document.createElement("div");
      bar.className = "tut-bar";
      bar.innerHTML = `<i style="width:${((i + 1) / n) * 100}%"></i>`;
      p.wrapper.prepend(bar);
      drawTex(p.wrapper);
    },
    onDestroyed: () => { drv = null; endTutorial(); },
  });
  drv.drive(0);
}

// ---------- 설명하는 곳만 또렷하게 ----------
// 사용자 2026-12-27 "박스 이팩트까지는 필요없어 그냥 다른건 흐리고 강조하는 부분만 표시": 덮개 · 테두리 없이, 설명하지 않는 것은 모두 흐리게 (style.css .tut-fade).
//   그림의 묶음은 qflow.js tutLight, 머리줄 단추들과 게임 칸은 여기서
const CHROME = "header h1, #arch, #legend-btn, #tut-btn, #status, .player, #mode, #level, .explorer > .panel.game > .panel-head, #game";
const panelOpen = () => isQ() && !!document.querySelector(".explorer .left.qf-focus:not(.qf-out)");   // 노란 부분을 눌러(또는 demo로) 계산 화면이 열려 있음
function light(s, open) {
  // null = 모두 또렷 (처음 · 모두 보이는 마지막). 계산 화면이 열려 있으면 그림은 그 계산과 이어진 곳만 또렷 (qflow.js focusOn의 qf-dim)
  const off = !s || (!open && (s.at == null || s.demo || (s.all && s.side === "over")));
  const ks = off ? null : open ? [] : [s.focus ?? s.add ?? [], s.see ?? s.at, s.grow || s.pick ? "#game" : []].flat(2);   // 게임 → 카드 단계 · 포식자 고르기 단계는 게임도 (움직이는 것을 함께 봄)
  tutLight(open ? null : ks);
  for (const e of document.querySelectorAll(CHROME)) e.classList.toggle("tut-fade", !!ks && !ks.includes(`#${e.matches(".panel-head") ? "game" : e.id}`));
}
// 풍선이 비켜 갈 사각형: 설명하는 곳 전체 (노란 표시까지 pad)
function litRect(s, open) {
  const own = [s.focus ?? s.add ?? [], s.at].flat().filter((k) => !["title", "band", "lane"].includes(k)), pad = s.arena ? 0 : 6;
  const keys = open ? [".explorer .half.qf-panel"] : s.see?.[0] ?? (s.all ? [s.at].flat() : own);
  const rs = keys.filter((k) => k[0] === "#" || k[0] === ".").map((k) => document.querySelector(k)?.getBoundingClientRect());
  const rest = keys.filter((k) => k[0] !== "#" && k[0] !== ".");
  if (rest.length) rs.push(tutSpot(rest));
  const on = rs.filter((r) => r && (r.width || r.height));
  if (!on.length) return null;
  const l = Math.min(...on.map((r) => r.left)) - pad, t = Math.min(...on.map((r) => r.top)) - pad;
  return new DOMRect(l, t, Math.max(...on.map((r) => r.right)) + pad - l, Math.max(...on.map((r) => r.bottom)) + pad - t);
}

// ---------- 설명 풍선 ----------
function makePop() {
  pop = document.createElement("div");
  pop.className = "tut-pop";
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", "튜토리얼");
  pop.lang = "ko";
  pop.innerHTML = `<div class="tut-bar"><i></i></div><div class="tut-k"></div><h4></h4><div class="tut-b" aria-live="polite"></div>
    <div class="tut-nav"><button type="button" class="tut-skip">건너뛰기</button><span class="sp"></span>
    <button type="button" class="tut-arrow tut-back" aria-label="이전"><svg viewBox="0 0 16 16"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg></button>
    <button type="button" class="tut-arrow tut-next" aria-label="다음"><svg viewBox="0 0 16 16"><path d="M6 3.5 10.5 8 6 12.5"/></svg><span></span></button></div>`;
  document.body.appendChild(pop);
  pop.querySelector(".tut-skip").addEventListener("click", () => endTutorial());
  pop.querySelector(".tut-back").addEventListener("click", () => go(idx - 1));
  pop.querySelector(".tut-next").addEventListener("click", () => {
    if (idx < T.length - 1) return go(idx + 1);
    const nx = T[idx].next;
    nx ? nextModel(nx) : endTutorial();
  });
}

const bodyOf = (s) => mathHTML(typeof s.body === "function" ? s.body(tutNow()) : s.body);
// 글 속의 식을 그림 (KaTeX를 못 받았으면 식 글자 그대로). 상자보다 넓으면 글자를 줄임
function drawTex(root) {
  for (const e of root.querySelectorAll("[data-tex]")) {
    if (!window.katex) { e.textContent = e.dataset.tex; continue; }
    window.katex.render(e.dataset.tex, e, { throwOnError: false });
    const box = e.closest(".tut-eq"), w = box && e.offsetWidth, max = box && box.clientWidth - 20;
    if (w > max) e.style.fontSize = `${Math.max(0.7, max / w)}em`;
  }
}
// 풍선의 글 + 지금 값 (게임이 멈춰 있으므로 한 번만). 그림의 값이 바뀌면 (포식자 메뉴 → 새 판) 다시
function fill() {
  const s = T[idx], b = pop.querySelector(".tut-b"), now = !EXAMPLE_GAME && s.live && tutNow();
  b.innerHTML = bodyOf(s);
  b.hidden = !s.body;
  drawTex(b);
  if (now) cue(s.live(now)); else if (plays(s)) cue(null); else showCue();
}

function render() {
  const s = T[idx], n = T.length, last = idx === n - 1;
  pop.classList.toggle("wide", !!s.wide);
  pop.classList.remove("on");
  pop.querySelector(".tut-bar > i").style.width = `${((idx + 1) / n) * 100}%`;
  pop.querySelector(".tut-k").innerHTML = mathHTML(`${NAME[arch]} · ${idx + 1} / ${n}`);
  pop.querySelector("h4").innerHTML = mathHTML(s.title);
  cl.key = null; cl.shot = -2;   // 새 글에 다시 칠함
  fill();
  pop.querySelector(".tut-back").disabled = idx === 0;
  // 마지막 단계: 다음 구조가 있으면 "끝내기"(글자 단추) + "다음 튜토리얼"(큰 단추, 모델 이름은 제목에), 없으면 "끝내기"만
  const skip = pop.querySelector(".tut-skip");
  skip.hidden = last && !s.next;
  skip.textContent = last ? "끝내기" : "건너뛰기";
  const next = pop.querySelector(".tut-next"), lab = idx === 0 ? "시작" : last ? (s.next ? "다음 튜토리얼" : "끝내기") : "";
  next.querySelector("span").textContent = lab;
  next.classList.toggle("label", !!lab);
  next.setAttribute("aria-label", lab || "다음");
  requestAnimationFrame(() => { if (active) { place(true); pop.classList.add("on"); } });   // 그사이 투어를 껐으면 다시 띄우지 않음
}

// 풍선 자리: 가리킬 곳의 옆 (s.side를 먼저, 그다음 오른쪽 → 왼쪽 → 아래 → 위 중 화면 안에 드는 첫 쪽).
// 꼬리(::before)는 가리킬 곳의 가운데를 향함 (--a). 가리킬 곳이 없으면 왼쪽 칸 가운데, side "over"면 가리킬 곳 한가운데
function place(scroll = false) {
  if (!active || !pop) return;
  // Q 그림에서 노란 부분을 눌러 계산 화면이 열려 있으면 풍선은 그 칸 오른쪽(게임 칸 위)으로 비킴 ("눌러서 계산 보기" 단계와 같은 자리)
  const qOpen = panelOpen();
  //   "눌러서 계산 보기" 단계에서 그 칸을 닫으면 (Esc · ✕) 눌렀던 부분 옆에
  const s = qOpen ? { ...T[idx], at: ".explorer .half.qf-panel", side: "right" } : isQ() && T[idx].demo ? { ...T[idx], at: T[idx].hint, side: "right" } : T[idx];
  const M = 10, G = 16, pw = pop.offsetWidth, ph = pop.offsetHeight, W = innerWidth, H = innerHeight;
  const a = anchor(s.at);
  if (isQ()) light(T[idx], qOpen);
  if (a && isQ() && s.side !== "over") a.rect = litRect(T[idx], qOpen) ?? a.rect;   // 풍선은 설명하는 곳 바깥에
  if (a && scroll) {   // 좁은 화면: 가리킬 곳이 반 넘게 화면 밖이면 가장 조금 움직여 끌어옴 (풍선은 스크롤하는 동안 따라감)
    const r = a.rect, seen = Math.max(0, Math.min(r.bottom, H) - Math.max(r.top, 0));
    if (seen < 0.6 * Math.min(r.height, H)) a.el.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  let x, y, side = "";
  if (!a) {
    const L = document.querySelector(".explorer .left")?.getBoundingClientRect() ?? new DOMRect(0, 0, W, H);
    x = L.left + (L.width - pw) / 2;
    y = L.top + Math.min(L.height, H - L.top) * 0.42 - ph / 2;
  } else if (s.side === "over") {   // 가리킬 곳 한가운데 위에 (꼬리 없음): 마지막 단계, 빈 Q-table 위
    const r = a.rect;
    x = r.left + (r.width - pw) / 2;
    y = r.top + (r.height - ph) / 2;
  } else {
    const r = a.rect, cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const at = {
      right: [r.right + G, cy - ph / 2], left: [r.left - G - pw, cy - ph / 2],
      bottom: [cx - pw / 2, r.bottom + G], top: [cx - pw / 2, r.top - G - ph],
    };
    const fits = (k) => (k === "right" || k === "left" ? at[k][0] >= M && at[k][0] + pw <= W - M : at[k][1] >= M && at[k][1] + ph <= H - M);
    const order = [s.side, "right", "left", "bottom", "top"].filter(Boolean);
    side = order.find(fits) ?? order[0];
    [x, y] = at[side];
    const ax = side === "left" || side === "right" ? cy - clamp(y, M, H - M - ph) : cx - clamp(x, M, W - M - pw);
    pop.style.setProperty("--a", `${clamp(ax, 16, (side === "left" || side === "right" ? ph : pw) - 16)}px`);
  }
  pop.dataset.side = side;
  pop.style.left = `${Math.round(clamp(x, M, W - M - pw))}px`;
  pop.style.top = `${Math.round(clamp(y, M, H - M - ph))}px`;
}

// ---------- 시작 · 끝 ----------
// 지금 구조(맨 위 화살표에서 켜진 것)의 투어를 처음부터
//   play: 끝나면 게임을 재생할지 (null = 지금 하고 있으면)
export function startTutorial(play = null) {
  if (active) endTutorial();
  const p = $("pause");
  resume = play ?? (!!p && !p.classList.contains("paused"));
  arch = archOn();
  T = TOURS[arch] ?? QL;
  active = true;
  shown = new Set();
  idx = 0;
  document.body.classList.add("tut-on");
  playGame(false);   // 튜토리얼 동안은 늘 멈춤
  hooks.tour?.(true);   // 그리고 늘 같은 자리에서 (sim/local_session.js STAGE)
  if (EXAMPLE_GAME) hooks.clip?.();   // 예시 게임을 미리 계산해 둠
  if (ENGINE === "driver") { stage(0, false, false); startDriver(); } else startCustom();
}
function startCustom() {
  if (!pop) makePop();
  stage(0, false);
  render();
}

//   stay = 참이면 멈춘 채로 둠 (바로 다음 모델의 튜토리얼로 이어질 때)
export function endTutorial(stay = false) {
  if (!active) return;
  active = false;
  hooks.tour?.(false);
  token++;
  if (drv) { const d = drv; drv = null; d.destroy(); }
  stopClip();
  tutQFlow(null);
  tutHint(null);
  blurQFlow();                      // 마지막에 연 계산 화면 (Q 그림 "눌러서 계산 보기")
  tutWM(null);
  tutHintWM(null);
  tutCalc("wm", false);
  tutCalc("br", false);
  setArenaLayers(ON);
  $("level")?.classList.remove("tut-pick");
  document.body.classList.remove("tut-on", "tut-nogame");
  pop?.classList.remove("on");
  light(null, false);
  if (stay !== true) playGame(resume);
}

// main.js가 처음에 부름: 머리줄 Legend 옆에 Tutorial 단추 (지금 구조의 투어). 기본 화면(Q-learning)이면 튜토리얼부터
export function setupTutorial(h = {}) {
  hooks = h;
  const legend = $("legend-btn");
  btn = document.createElement("button");
  btn.type = "button";
  btn.id = "tut-btn";
  btn.className = "legend-btn tut-head";
  btn.title = "Step-by-step tour of the model shown";
  btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M10 8.3v7.4l5.6-3.7z" fill="currentColor" stroke-width="1"/></svg>Tutorial`;
  btn.addEventListener("click", (e) => { e.stopPropagation(); btn.blur(); startTutorial(); });
  if (legend) legend.after(btn); else document.querySelector("header .hz-main")?.appendChild(btn);
  // 구조를 바꾸면 하던 투어는 끝냄 (새 구조의 투어는 Tutorial 단추 또는 마지막 단계의 다음 단추로)
  $("arch")?.addEventListener("click", (e) => { if (e.target.closest("button[data-v]")) endTutorial(); }, true);
  $("level")?.addEventListener("change", () => setTimeout(() => { if (active && pop && typeof T[idx].body === "function") { fill(); place(); } }, 400));   // 새 판의 값으로
  for (const f of ["KaTeX_Main", "italic 1em KaTeX_Math", "KaTeX_Size1", "KaTeX_Size2"]) document.fonts?.load(f.includes(" ") ? f : `1em ${f}`).catch(() => {});   // 식의 글꼴을 미리
  // ← → 로 넘기기 (키보드로 초파리를 움직이는 동안은 화살표가 초파리용이라 넘기지 않음)
  addEventListener("keydown", (e) => {
    if (!active || e.target.closest?.("input, select, textarea, dialog")) return;
    if (e.key === "Escape") {   // 투어 중 연 Q 계산 칸이 있으면 먼저 그것만 닫음 (풍선 글 "✕나 Esc로 닫습니다"), 아니면 투어 끝
      if (isQ() && document.querySelector(".explorer .left.qf-focus")) return blurQFlow();
      return endTutorial();
    }
    if ((e.key !== "ArrowRight" && e.key !== "ArrowLeft") || document.querySelector('#mode button.on')?.dataset.mode === "human") return;
    if (e.key === "ArrowRight" && idx < T.length - 1) go(idx + 1);
    else if (e.key === "ArrowLeft") go(idx - 1);
  });
  // 화면 · 칸 크기가 바뀌거나 스크롤하면 풍선 자리를 다시 (Driver.js: 대리 요소를 다시 재고 다시 그리게)
  const re = (e) => {
    if (ENGINE !== "driver") return place();
    if (drv && e?.type !== "scroll") { target(T[idx]); drv.refresh(); }
  };
  addEventListener("resize", re);
  document.addEventListener("scroll", re, true);
  const ro = new ResizeObserver(re);
  for (const e of [$("qflow"), $("game"), document.querySelector(".explorer .left")]) if (e) ro.observe(e);
  // 투어 중 노란 부분을 눌러 계산 화면이 열리고 닫힐 때 (왼쪽 칸 qf-focus): 풍선 자리를 다시 (칸이 움직인 뒤에 한 번 더)
  const left = document.querySelector(".explorer .left");
  if (left) new MutationObserver(() => { if (active && ENGINE !== "driver") { place(); setTimeout(() => place(), 420); } })
    .observe(left, { attributes: true, attributeFilter: ["class"] });
  //   그림이 다 찌그러지거나 다 펴진 뒤에도 한 번 더 (펴지는 도중에 잰 자리에 남지 않게)
  $("qflow")?.addEventListener("transitionend", (e) => { if (active && ENGINE !== "driver" && e.propertyName === "transform" && e.target.classList?.contains("qf-stage")) place(); });
  setArenaLayers({ onCue });
  // 포식자를 고르는 단계에서 메뉴를 바꾸면 그 난이도의 장면부터
  $("level")?.addEventListener("change", (e) => { if (active && T[idx].pick === "level") setArenaLayers({ first: +e.target.value }); });
  if (archOn() === "ql") startTutorial(false);   // 첫 화면은 멈춘 채로 시작 (main.js startLocal)
}
