// 단계별 튜토리얼 (교수님 피드백 2026-12-08: 게임 튜토리얼처럼 한 장씩 보이며 설명).
// 사용자 2026-12-24: "처음에 아무것도 없다가 화살표 누르면 게임화면 → 파리 · 먹이 · 냄새 → sensory input으로 선 → 모델 구조가 하나씩",
//   이어서 "튜토리얼을 모델별로 전부 세부적으로, 어떤걸 클릭하면 어떤게 뜨는지 각 모델별로 여러 단계로".
// 그래서 구조(맨 위 화살표)마다 따로 투어가 있다 (TOURS). 위 머리줄의 Tutorial 단추 = 지금 구조의 투어.
//   Q-learning · DQN (qflow.js 흐름 그림): 부분 묶음(data-tut)을 하나씩 나타내고, 지난 묶음은 흐리게 (사용자 2026-12-23 "흐리게").
//     부분마다 "Click → 무엇이 뜨는지" 줄. 끝에서 한 부분을 실제로 눌러(tutFocus) 계산 화면이 뜨는 모습을 보임
//     이제 여섯 구조 모두 이 방식 (사용자 2026-12-26)
//   칸 그림 방식 (explorer.js, 지금은 쓰지 않음): 칸을 하나씩 나타내며 그 칸을 골라(tutSelect), 오른쪽 상세 칸에
//     그 칸을 눌렀을 때 뜨는 계산 화면이 바로 보이게. 식을 누르면 펼쳐지는 행렬 화면도 한 단계에서 실제로 펼침 (tutCalc)
//   게임 조각 (경기장 · 초파리 · 먹이 · 냄새 · CO₂ · 포식자, sim/arena_render.js LAYERS)은 첫 투어(Q-learning)에서 하나씩, 나머지는 한 장으로
//   마지막 단계의 단추로 다음 구조의 투어로 이어짐 (Q-learning → DQN → without z → without h → fly-worldmodel → DreamerV3: 머리줄 순서, 사용자 2026-12-27)
// 설명 풍선은 직접 만든 것(.tut-pop, 기본) 또는 Driver.js (app.html?tour=driver, 비교용). 두 방식이 같은 단계 · 같은 stage()를 쓴다
import { tutQFlow, tutRect, tutSpot, tutLight, tutGrowBand, tutFocus, blurQFlow, tutHint } from "./qflow.js";
import { tutWM, tutSelect, tutCalc, tutRectWM, tutHintWM } from "./explorer.js";
import { setArenaLayers } from "./sim/arena_render.js";

const $ = (id) => document.getElementById(id);
const OFF = { fly: false, food: false, odor: false, co2: false, predator: false, hud: false, mark: null };
const ON = { fly: true, food: true, odor: true, co2: true, predator: true, hud: true, mark: null };
const GAME = { ...ON, hud: false };
const NAME = { ql: "Q-learning", dqn: "DQN", noh: "Without h", noz: "Without z", full: "fly-worldmodel", dv3: "DreamerV3" };
const NEXT = { ql: "dqn", dqn: "noz", noz: "noh", noh: "full", full: "dv3" };
// 노란 글자 = 그림 · 계산 칸에서 노랗게 표시된, 누를 수 있는 것 (tutHint · style.css body.tut-on 규칙)
const Y = (s) => `<mark class="tut-y">${s}</mark>`;
const NAV = `<p>Use the arrows below, or the ← → keys. Anything marked in ${Y("yellow")} can be clicked, even during the tour.</p>`;
// 누르면 뜨는 것: 풍선 아래 회색 줄 (사용자: "어떤걸 클릭하면 어떤게 뜨는지")
//   from: 한 단계에서 누르는 곳마다 다른 것이 뜰 때, 어디를 누르는지
const click = (what, note, from) => `<p class="tut-click"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5l8.2 4.9-3.6.9 2 3.6-1.5.8-2-3.6L4.4 11.6z"/></svg>`
  + `<span>Click${from ? ` ${from}` : ""} → <b>${what}</b>${note ? `: ${note}` : ""}</span></p>`;
const T_ = (s) => `${s}<sub>t</sub>`, TM = (s) => `${s}<sub>t−1</sub>`;

// ---------- 단계 ----------
// at = 풍선이 가리킬 곳 (null = 왼쪽 칸 가운데, "#…" · ".…" = 그 요소, 나머지 = 그림 묶음 키. 여럿이면 합친 사각형)
//   Q-learning · DQN 키: title band card vec feat state table q act out (qflow.js data-tut)
//   월드모델 키: game enc gru z heads sens mid dn crit pi, wmp · brp = 오른쪽 위 · 아래 상세 칸 (explorer.js tutRectWM)
// side = 먼저 해 볼 쪽 ("over" = 가리킬 곳 한가운데), arena = 게임 화면에 그릴 것 (없으면 모두),
// add = 이 단계에 나타나는 묶음 · 칸 (적힌 순서대로 조금씩 늦게), focus = 또렷하게 할 묶음 (없으면 add),
// grow = 게임 → 카드 띠가 게임 쪽에서 자라 나옴, play = 앞으로 넘어올 때 게임 재생, all = 모두 보이고 또렷,
// sel = 월드모델 칸 고르기 (["wm", 키] 또는 그 목록), calc = 그 상세 칸의 행렬 화면 펼치기, demo = Q 그림의 부분 누르기 [키, 단계, 부분],
// next = 마지막 단계에서 이어 볼 구조, spot · dside = Driver.js 방식에서 밝힐 곳 · 풍선 쪽 (없으면 at · side),
// see = 또렷하게 할 곳 (light 참고): 사각형마다 묶음 키 목록, 하나 또는 둘. 첫 번째 옆에 풍선. 없으면 focus · add와 at이 차지하는 곳 하나,
// hint = 누를 수 있는 곳 노란 표시 (사용자 2026-12-24 "클릭되는 파트를 튜토리얼때 노란색으로", Transformer Explainer처럼):
//   "Click →" 줄이 말하는 부분. Q 그림 키 card vec feat state table q act (qflow.js tutHint: 왼쪽 줄 이름 + 그림의 그 부분 테두리),
//   월드모델은 칸 이름 · "tex" (explorer.js tutHintWM).
//   표시한 부분은 튜토리얼 중에도 눌러 볼 수 있다 (Q 그림은 표시한 묶음만, 모두 보이는 단계는 전부)
const GAME_INTRO = [
  { at: "#game", side: "left", arena: OFF, title: "The environment",
    body: "<p>A round arena, seen from above. Time moves in steps t = 0, 1, 2, …: at every step the agent senses, acts, and the world moves on.</p>" },
  { at: "#game", side: "left", arena: { ...OFF, fly: true, mark: "fly" }, title: "The agent: a fruit fly",
    body: "<p>The fly is the learner. At every step it chooses how fast to walk forward, whether to turn left or right, and whether to jump.</p>" },
  { at: "#game", side: "left", arena: { ...OFF, fly: true, food: true, mark: "food" }, title: "Food: reward +10",
    body: "<p>Reaching the green apple earns a reward of +10, and a new one appears somewhere else. The agent's goal is to collect as much reward as it can.</p>" },
  { at: "#game", side: "left", arena: { ...OFF, fly: true, food: true, odor: true, mark: "odor" }, title: "Food odor",
    body: "<p>The fly cannot see the food; it smells it. The odor, drawn in green, is strongest at the food and fades with distance. With one antenna on each side, the fly can tell whether the smell is stronger on the left or on the right.</p>" },
  { at: "#game", side: "left", arena: { ...GAME, predator: false, mark: "co2" }, title: "CO₂ cloud: small penalty",
    body: "<p>The yellow cloud is CO₂, something to avoid: every step inside it costs a small penalty. The fly smells CO₂ the same way, left and right.</p>" },
  // 포식자와 그 난이도 칸 (사용자 2026-12-27 "튜토리얼에 predator설명이랑 full predator설정하는 칸 설명 같이 넣어주고"). 숫자는 sim/arena.js
  { at: "#game", side: "left", arena: { ...GAME, mark: "predator" }, title: "Predator: penalty −10",
    body: "<p>The red spider is the predator. It appears some distance away and comes straight at the fly, which sees it as something growing in its eyes.</p>"
      + "<p>Being caught costs −10 and ends the round. Jumping away when it is close earns +2.</p>"
      + "<p>The game is paused here; this spider is an example that shows how it comes closer.</p>" },
  { at: "#level", side: "bottom", arena: GAME, pick: "level", title: "Choosing the predator",
    body: `<p>This ${Y("menu")} sets the predator:</p><ul><li><b>No predator</b>: only food, odor and CO₂.</li>`
      + "<li><b>Slow predator</b>: slower than the fly walks, so it can walk away.</li><li><b>Full predator</b>: faster than the fly and comes more often, so the fly has to jump.</li></ul>"
      + "<p>Changing it starts a new round.</p>" },
];
const SAME_GAME = { at: "#game", side: "left", arena: GAME, title: "The same game",
  body: "<p>Every model plays the same game: the fly, the food (reward +10), its odor, and the CO₂ cloud (a small penalty). With a predator chosen in the menu at the top, being caught costs −10. Only the model on the left changes.</p>" };

// ----- Q-learning (1989) -----
const QL = [
  { at: null, arena: OFF, noGame: true, title: "Q-learning (1989), piece by piece",
    body: "<p>This tour builds the Q-learning picture one part at a time: first the game, then every part of the model, from what the fly senses to the action it takes.</p><p>The model is already trained, and it plays the game on the right by itself.</p>" + NAV },
  ...GAME_INTRO,
  { at: "card", spot: ["#game", "band", "card"], side: "bottom", add: ["title", "band", "card"], hint: "card", grow: true, play: true, title: "Sensory input",
    body: "<p>Every step, what the fly senses travels from the game to the model: food odor and CO₂, each left and right, and 16 cells per eye that light up when something looms toward it (the predator).</p><p>The game is running now, so you can watch the bars move.</p>"
      + click("Sensory input → o<sub>t</sub>", "how the four senses are joined into one vector") },
  { at: "vec", spot: ["card", "vec"], side: "bottom", add: ["vec"], hint: "vec", title: `Vector ${T_("o")}: 36 numbers`,
    body: `<p>The readings are laid side by side as one vector ${T_("o")} of 36 numbers between 0 and 1; a darker cell is a larger value. Hover a cell to see which sense it is.</p>`
      + click("Sensory input → o<sub>t</sub>", "the same view as the card") },
  { at: "feat", add: ["feat"], hint: "feat", title: "Features d, l, c, p",
    body: "<p>A table can only hold a few situations, so hand-made rules squeeze the 36 numbers into four features: which side the food is on (d), whether its smell is strong (l), which side the CO₂ is on (c), and which eye sees something looming (p).</p>"
      + click("State · Features", "each rule applied to the current senses") },
  { at: "state", add: ["state"], hint: "state", title: `State ${T_("ξ")}: one of 72`,
    body: `<p>Together the four features pick one of 3 × 2 × 3 × 4 = 72 states. The black cell is the current state ${T_("ξ")}; it jumps as the fly moves.</p>`
      + click("State · State index", `how d, l, c, p become the number ${T_("ξ")}`) },
  { at: "table", add: ["table"], hint: "table", title: "Q-table: 72 × 18",
    body: "<p>One column per state, one row per action (18 combinations of forward, turn and jump). Each cell holds how much reward that action is expected to bring in that state. Darker is higher, and the outlined column is the current state.</p><p>The values were learned beforehand, over 111,000 game steps, and stay fixed here. An empty column is a state that never came up.</p>"
      + click("Q-table", "reading out the current state's values") },
  { at: "q", add: ["q"], hint: "q", title: "Q values",
    body: `<p>The current state's column is read out as 18 numbers Q(${T_("ξ")}, ·), one per action. Here darker means larger among these 18, and the outlined cell is the action chosen at this step.</p>`
      + click("Q-table", "reading out this column", "the band") + click("Action selection", "how one action is picked from these 18", "the cells") },
  { at: "act", dside: "left", side: "top", add: ["act"], hint: "act", title: `ε-greedy → ${T_("a")}`,
    body: `<p>Most of the time the fly takes the action with the largest Q value; with a small probability ε it tries a random one instead, so it keeps exploring. The chosen action ${T_("a")} is three numbers: forward, turn, jump.</p>`
      + click("Action selection (ε-greedy)", "the rule, and the 18 actions it chooses from") },
  { at: "out", see: [["at", "out"], ["#game", "ports"]], spot: ["#game", "act", "out"], side: "left", add: ["out"], title: "Back into the game",
    body: `<p>${T_("a")} goes back to the game as forward, turn and jump. The fly moves, the senses change, and the loop starts again.</p>` },
  { at: ".explorer .half.wm", side: "right", all: true, demo: ["qdisc", 0, "chip"], hint: "feat", title: "Clicking a part",
    body: "<p>Clicking any part squeezes the picture to the left and opens its computation next to it. Here it is the State: the feature rules applied to the current senses.</p>"
      + `<p>Inside it, the ${Y("chips")} at the top and the ${Y("‹ ›")} arrows step through the computation; ✕ or Esc closes it.</p>` },
  { at: "#arch", side: "bottom", all: true, title: "Other models",
    body: "<p>The arrows at the top switch the model, from simpler to more complete. Q-learning (1989) keeps a table, DQN (2013) replaces it with a neural network, and the world models after it, up to DreamerV3 (2023), also learn to predict what happens next.</p>"
      + "<p>The game stays the same; only the model changes. Each model has its own tour.</p>" },
  { at: "table", side: "over", all: true, next: "dqn", title: "That's the whole loop",
    body: "<p>Hover any part for a short note, or click it for its computation. The Tutorial button at the top plays this tour again.</p><p>Next, DQN keeps this loop but swaps the hand-made rules and the table for a neural network.</p>" },
];

// ----- DQN (2013): 같은 자리의 세 단계만 바뀜 -----
const W3 = "W<sup>Q</sup><sub>3</sub>";
const DQN = [
  { at: null, arena: OFF, noGame: true, title: "DQN (2013), piece by piece",
    body: "<p>DQN keeps Q-learning's loop: senses in, one action out. What changes is the middle: the hand-made features and the table become a neural network that finds its own features.</p><p>This network is trained too, and it now plays the game on the right.</p>" + NAV },
  SAME_GAME,
  { at: ["card", "vec"], spot: ["#game", "band", "card", "vec"], side: "bottom", add: ["title", "band", "card", "vec"], hint: ["card", "vec"], grow: true, play: true, title: `Sensory input ${T_("o")}`,
    body: "<p>The same 36 numbers as in Q-learning: food odor and CO₂, each left and right, and 16 cells per eye.</p>"
      + click("Sensory input → o<sub>t</sub>", "how the four senses are joined into one vector") },
  { at: "feat", add: ["feat"], hint: "feat", title: "Layer 1 replaces the features",
    body: "<p>Instead of four hand-made rules, 256 units each mix all 36 inputs with learned weights, then ReLU keeps the positive part. The network decides for itself what is worth noticing. Each cell is one unit, darker when it is more active.</p>"
      + click("Encoder · Layer 1", "weights × o<sub>t</sub> + bias, then ReLU") },
  { at: "state", add: ["state"], hint: "state", title: `${T_("φ")} replaces the state`,
    body: `<p>A second layer of 256 units gives ${T_("φ")}, the network's own description of the situation. Q-learning had one of 72 boxes; ${T_("φ")} is 256 numbers, so similar situations get similar descriptions.</p>`
      + click("Encoder · Layer 2", `layer 1 → ${T_("φ")}`) },
  { at: "table", add: ["table"], hint: "table", title: "Q head replaces the Q-table",
    body: `<p>The table read one column, the current state's. The Q head ${W3} (18 × 256) instead weighs all of ${T_("φ")} and adds it up, one row per action.</p><p>The gray cells are the learned weights. They stay fixed while it plays.</p>`
      + click("Q head", `${W3} ${T_("φ")} + bias`) },
  { at: "q", add: ["q"], hint: "q", title: `Q values Q(${T_("o")}, ·)`,
    body: `<p>The result is again 18 numbers, one per action, now computed straight from the senses ${T_("o")}. Darker is larger among these 18, and the outlined cell is the action chosen at this step.</p><p>Hover a cell to see the 256 weights that feed it: the darker the line, the larger the weight.</p>`
      + click("Q head", `${W3} ${T_("φ")} + bias`, "the band") + click("Action selection", "how one action is picked from these 18", "the cells") },
  { at: "act", see: [["act"], ["#game", "out"]], spot: ["#game", "act", "out"], dside: "left", side: "top", add: ["act", "out"], hint: "act", title: `ε-greedy → ${T_("a")} → game`,
    body: `<p>Action selection is the same as in Q-learning: usually the largest Q, sometimes a random action. ${T_("a")} goes back to the game as forward, turn and jump.</p>`
      + click("Action selection (ε-greedy)", "the rule, and the 18 actions it chooses from") },
  { at: ".explorer .half.wm", side: "right", all: true, demo: ["qenc", 0, "l1"], hint: "feat", title: "Clicking a part",
    body: "<p>Clicking a part opens its computation next to the picture. Here it is layer 1: weight matrix × input + bias, then ReLU.</p>"
      + `<p>Inside it, the ${Y("chips")} at the top and the ${Y("‹ ›")} arrows step through the computation; ✕ or Esc closes it.</p>` },
  { at: "table", side: "over", all: true, next: "noz", title: "That's DQN",
    body: "<p>Same loop as Q-learning, with learned features instead of rules.</p><p>Learning features takes practice: after the same 111,000 game steps, this DQN eats about 0.3 apples per round, and the Q-table 2.5 (300 test rounds with Full predator).</p><p>Next come world models: they also learn to predict what happens next. The first one keeps a memory h<sub>t</sub> but has no uncertain state z<sub>t</sub>.</p>" },
];

// ----- 월드모델 구조 (without h · without z · fly-worldmodel · DreamerV3) -----
function wmTour(a) {
  const dv = a === "dv3", noH = a === "noh", noZ = a === "noz", full = a === "full";
  const S = noH ? T_("z") : noZ ? T_("h") : `[${T_("h")}; ${T_("z")}]`;   // 머리들이 읽는 모델 상태
  const box = (k, p, extra) => ({ at: [k, p], side: "right", hint: extra.sel?.[1], ...extra });   // 노란 표시 = 고른 칸의 이름
  const INTRO = {
    noh: ["Without h, piece by piece", `<p>A world model learns how the game works, so it can predict what comes next. This one has no memory ${T_("h")}: only the uncertain state ${T_("z")} links one step to the next. It is shown as structure only (not trained).</p><p>Under it, the fruit fly's connectome brain plays the game.</p>`],
    noz: ["Without z, piece by piece", `<p>This world model keeps the memory ${T_("h")} but has no uncertain state ${T_("z")}, so it cannot express what it is unsure about. It is shown as structure only (not trained).</p><p>Under it, the fruit fly's connectome brain plays the game.</p>`],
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
const AH = "ô<sub>t</sub>";
// 풍선은 새로 생기는 연결을 가리지 않는 쪽에: 두 벡터가 왼쪽 · 오른쪽에서 모이는 enc · post는 아래 (그때 아래는 비어 있음)
const FW = [
  { at: null, arena: OFF, noGame: true, title: "fly-worldmodel, piece by piece",
    body: "<p>This project's model is really two separate models in one picture. The <b>world model</b> (purple, top) learns how the game works, so it can predict what comes next. The fruit fly's <b>connectome brain</b> (green, below) plays the game. Both are computed live.</p>"
      + "<p>The tour builds the picture one part at a time, then shows the only two places where the two models touch.</p>" + NAV },
  SAME_GAME,
  { at: ["card", "vec"], spot: ["#game", "band", "card", "vec"], side: "bottom", add: ["title", "band", "card", "vec"], hint: ["card", "vec"], grow: true, play: true, title: `Sensory input ${T_("o")}`,
    body: "<p>The same 36 numbers as in Q-learning and DQN: food odor and CO₂, each left and right, and 16 cells per eye. The game is running now, so you can watch them change.</p>"
      + click("Sensory input → o<sub>t</sub>", "how the four senses are joined into one vector") },
  { at: ["wmf", "brf"], side: "over", add: ["wmf", "brf"], title: "Two models, one above the other",
    body: "<p>The purple box is the world model; the green box below it is the fly brain. They share no parts and no weights: each has its own layers.</p>"
      + "<p>Each row inside is a vector, named at its left. In the world model a cell is one number; in the brain it is the mean firing rate of a few neurons.</p>" },
  { at: "enc", side: "bottom", add: ["enc"], hint: "enc", title: `Encoder → ${T_("e")}`,
    body: `<p>The encoder squeezes the 36 senses ${T_("o")} into ${T_("e")}, a vector of 256 numbers (the one it funnels into). Darker gray is further from zero.</p>`
      + click("Encoder", `Linear 1 → 2 → 3, ${T_("o")} → ${T_("e")}`) },
  { at: "gru", add: ["gru"], hint: "gru", title: `${T_("h")}: the memory`,
    body: `<p>A GRU keeps a running memory ${T_("h")} (256 numbers). Each step it takes the previous ${TM("z")} and the last action ${TM("a")}, and its gates decide how much of the old ${TM("h")} to keep.</p>`
      + click(`${T_("h")} (GRU)`, `input g<sub>t</sub>, update gate Γ<sub>u</sub>, reset gate Γ<sub>r</sub>, candidate h̃<sub>t</sub>, new ${T_("h")}`) },
  { at: "post", side: "bottom", add: ["post"], hint: "post", title: `${T_("z")}: Posterior`,
    body: `<p>${T_("z")} is the uncertain part of the state: 16 groups of 16 classes laid end to end in one vector, and each group picks one class, so 16 black cells. The Posterior q(${T_("z")} | ${T_("h")}, ${T_("e")}) reads ${T_("e")} from above, and ${T_("h")} joins from the right.</p>`
      + click("Posterior", "two layers, a softmax for each group, then a sample") },
  { at: "prior", add: ["prior"], hint: "prior", title: "ẑ<sub>t</sub>: Prior",
    body: `<p>Right under ${T_("h")}, the Prior p(ẑ<sub>t</sub> | ${T_("h")}) guesses the same 16 groups from the memory alone, without looking at the game. Darker cells are likelier classes. This guess is what lets the model imagine ahead.</p>`
      + click("Prior", "two layers, then a softmax for each group") },
  { at: "heads", add: ["heads"], hint: "heads", title: "Heads: what the model predicts",
    body: `<p>Three heads read the model state (${T_("h")} and ${T_("z")}): the reward r̂<sub>t</sub> and the value v̂<sub>t</sub> (reward still to come) at the bottom left, and the Decoder, which rebuilds the 36 senses as ${AH}.</p>`
      + click("Decoder · Reward · Value", "three layers each") },
  { at: ["ahat", "sens"], add: ["ahat", "sens"], hint: ["ahat", "sens"], title: `Link 1: ${AH}, world model → brain`,
    body: `<p>The first place the two models touch. ${AH} flows down into the brain's 580 sensory neurons: this is how the brain plays inside the world model's imagination, sensing its prediction instead of the game. (In real play the same neurons read the real ${T_("o")} from the game.)</p>`
      + "<p>Each cell is the mean firing rate of two or three neurons, in the color of the sense they read.</p>"
      + click("Sensory neurons", "adaptation, then the input weights") },
  { at: "mid", add: ["mid"], hint: "mid", title: "Middle neurons",
    body: "<p>13,144 neurons, connected exactly as in the FlyWire connectome. Activity spreads through them three times per game step. Each cell averages about 26 neurons, grouped by cell class.</p>"
      + click("Middle neurons", "input sum, membrane, rate, three rounds") },
  { at: ["dn", "act"], add: ["dn", "act"], hint: ["dn", "act"], title: `Descending neurons → ${T_("a")}`,
    body: `<p>1,276 descending neurons are read out as the action ${T_("a")}: forward, turn and jump. The brain, not the world model, decides what the fly does.</p>`
      + click("Descending neurons", "the readout, then tanh") },
  { at: ["act", "out"], see: [["at", "out"], ["#game", "ports"]], spot: ["#game", "act", "out"], side: "left", add: ["out"], title: "Back into the game",
    body: `<p>${T_("a")} goes to the game as forward, turn and jump. The fly moves, the senses change, and the loop starts again.</p>` },
  { at: ["aprev", "lane"], see: [["aprev", "at"], ["gru"]], side: "right", add: ["aprev"], focus: ["aprev", "gru"], hint: ["aprev", "gru"], title: `Link 2: ${TM("a")}, brain → world model`,
    body: `<p>The second place. The same action also climbs back up to the GRU: at the next step it enters the memory ${T_("h")} as ${TM("a")}. The world model never picks actions; it only watches them, and so learns what each action does.</p>`
      + click(`${T_("h")} (GRU)`, `where ${TM("a")} enters`) },
  { at: ".explorer .half.wm", side: "right", all: true, demo: ["gru", 0, "gru"], hint: "gru", title: "Clicking a part",
    body: `<p>Clicking any part squeezes the picture to the left and opens its computation next to it. Here it is the memory ${T_("h")}; brain parts open the brain's computation in the same place.</p>`
      + `<p>Inside it, the ${Y("chips")} at the top and the ${Y("‹ ›")} arrows step through the computation; ✕ or Esc closes it.</p>` },
  { at: "wmf", side: "over", all: true, next: "dv3", title: "That's the whole loop",
    body: "<p>Hover any cell for its value, or click any part for its computation. The Tutorial button at the top plays this tour again.</p><p>Next, DreamerV3, the published model this one follows.</p>" },
];

// ----- without h · without z · DreamerV3: fly-worldmodel과 같은 흐름 그림 (사용자 2026-12-26 "다른 모델들도 지금 느낌으로") -----
//   같은 부분(감각 입력 · 두 틀 · 뇌 · 게임으로)의 단계는 FW의 것을 그대로 쓰고, 다른 부분만 새로 씀.
//   키가 다른 것: noh에는 gru 대신 zprev, noz에는 post · prior 없음, dv3에는 vec · ahat · sens · mid · dn 대신 link · crit · pi
const step = (k) => FW.find((s) => s.at && [s.at].flat()[0] === k);
const BRAIN = [step("ahat"), step("mid"), step("dn"), step("act")];
const BLANK_NOTE = "<p>The brain runs live, but this world model is structure only: it is not trained here, so what it would compute stays blank.</p>";
const PANEL_NOTE = `<p>Inside it, the ${Y("chips")} at the top and the ${Y("‹ ›")} arrows step through the computation; ✕ or Esc closes it.</p>`;
const NOH = [
  { at: null, arena: OFF, noGame: true, title: "Without h, piece by piece",
    body: `<p>This world model keeps the uncertain state ${T_("z")} but has no memory ${T_("h")}: only the last state ${TM("z")} links one step to the next. Below it, the same connectome brain plays the game.</p>` + BLANK_NOTE + NAV },
  SAME_GAME,
  step("card"),
  step("wmf"),
  { at: "enc", side: "bottom", add: ["enc"], hint: "enc", title: `Encoder → ${T_("e")}`,
    body: `<p>The encoder squeezes the 36 senses ${T_("o")} into ${T_("e")}, a vector of 256 numbers. Darker gray is further from zero.</p><p>The values shown are borrowed from fly-worldmodel, which is trained.</p>`
      + click("Encoder", `Linear 1 → 2 → 3, ${T_("o")} → ${T_("e")}`) },
  { at: "zprev", add: ["zprev"], hint: "zprev", title: `${TM("z")}: the last state`,
    body: `<p>With no memory, only two things carry over from the step before: the last state ${TM("z")} and the last action ${TM("a")}. ${TM("z")} is 16 groups of 16 classes laid end to end, one class picked in each group, so 16 black cells (also borrowed).</p><p>In fly-worldmodel, the memory ${T_("h")} sits in this place.</p>`
      + click("Prior", `its input is [${TM("z")}; ${TM("a")}]`) },
  { at: "post", side: "bottom", add: ["post"], hint: "post", title: `${T_("z")}: Posterior`,
    body: `<p>The Posterior q(${T_("z")} | ${TM("z")}, ${TM("a")}, ${T_("e")}) picks the new state. It reads ${T_("e")} from above, and [${TM("z")}; ${TM("a")}] joins from the right, each filling half of the way in.</p>`
      + click("Posterior", "two layers, a softmax for each group, then a sample") },
  { at: "prior", add: ["prior"], hint: "prior", title: "ẑ<sub>t</sub>: Prior",
    body: `<p>The Prior p(ẑ<sub>t</sub> | ${TM("z")}, ${TM("a")}) guesses the same 16 groups without looking at the game. This guess is what lets a world model imagine ahead.</p>`
      + click("Prior", "two layers, then a softmax for each group") },
  { at: "heads", add: ["heads"], hint: "heads", title: "Heads: what the model predicts",
    body: `<p>Three heads read ${T_("z")} alone: the reward r̂<sub>t</sub>, the value v̂<sub>t</sub> (reward still to come), and the Decoder, which rebuilds the 36 senses as ${AH}.</p>`
      + click("Decoder · Reward · Value", "three layers each") },
  ...BRAIN,
  { at: ["aprev", "lane"], see: [["aprev", "at"], ["zprev"]], side: "right", add: ["aprev"], focus: ["aprev", "zprev"], hint: ["aprev", "zprev"], title: `Link 2: ${TM("a")}, brain → world model`,
    body: `<p>The second place the two models touch. At the next step the action is joined to the last state, and [${TM("z")}; ${TM("a")}] goes into both the Posterior and the Prior. The world model never picks actions; it only watches them.</p>`
      + click("Prior", `where ${TM("a")} enters`) },
  { at: ".explorer .half.wm", side: "right", all: true, demo: ["zpost", 0, "post"], hint: "post", title: "Clicking a part",
    body: "<p>Clicking any part squeezes the picture to the left and opens its computation next to it. Here it is the Posterior; brain parts open the brain's computation in the same place.</p>" + PANEL_NOTE },
  { at: "wmf", side: "over", all: true, next: "full", title: "What is missing: memory",
    body: `<p>Everything this model remembers has to fit through ${T_("z")}, one step at a time.</p><p>Next, fly-worldmodel has both ${T_("h")} and ${T_("z")}, and it is trained.</p>` },
];
const NOZ = [
  { at: null, arena: OFF, noGame: true, title: "Without z, piece by piece",
    body: `<p>A world model learns how the game works, so it can predict what comes next. This one keeps a memory ${T_("h")} but has no uncertain state ${T_("z")}. Below it, the fruit fly's connectome brain plays the game.</p>` + BLANK_NOTE + NAV },
  SAME_GAME,
  step("card"),
  step("wmf"),
  { at: "enc", side: "bottom", add: ["enc"], hint: "enc", title: `Encoder → ${T_("e")}`,
    body: `<p>The encoder squeezes the 36 senses ${T_("o")} into ${T_("e")}, a vector of 256 numbers. Darker gray is further from zero.</p><p>The values shown are borrowed from fly-worldmodel, which is trained.</p>`
      + click("Encoder", `Linear 1 → 2 → 3, ${T_("o")} → ${T_("e")}`) },
  { at: "gru", add: ["gru"], hint: "gru", title: `${T_("h")}: the memory`,
    body: `<p>With no ${T_("z")}, the observation can only enter here. The GRU takes ${T_("e")} straight from above and the last action ${TM("a")} from the right, and its gates decide how much of the old ${TM("h")} to keep.</p>`
      + click(`${T_("h")} (GRU)`, `input g<sub>t</sub>, update gate Γ<sub>u</sub>, reset gate Γ<sub>r</sub>, candidate h̃<sub>t</sub>, new ${T_("h")}`) },
  { at: "heads", add: ["heads"], hint: "heads", title: "Heads: what the model predicts",
    body: `<p>Three heads read ${T_("h")} alone: the reward r̂<sub>t</sub>, the value v̂<sub>t</sub> (reward still to come), and the Decoder, which rebuilds the 36 senses as ${AH}.</p>`
      + click("Decoder · Reward · Value", "three layers each") },
  ...BRAIN,
  { ...step("aprev"), body: `<p>The second place the two models touch. At the next step the action enters the memory ${T_("h")} as ${TM("a")}, together with ${T_("e")}. The world model never picks actions; it only watches them.</p>`
      + click(`${T_("h")} (GRU)`, `where ${TM("a")} enters`) },
  { at: ".explorer .half.wm", side: "right", all: true, demo: ["gru", 0, "gru"], hint: "gru", title: "Clicking a part",
    body: `<p>Clicking any part squeezes the picture to the left and opens its computation next to it. Here it is the memory ${T_("h")}; brain parts open the brain's computation in the same place.</p>` + PANEL_NOTE },
  { at: "wmf", side: "over", all: true, next: "noh", title: "What is missing: uncertainty",
    body: `<p>With no ${T_("z")}, the model has a single guess at every step and no way to say that it is unsure.</p><p>Next, without h does the opposite: it keeps ${T_("z")} and drops the memory ${T_("h")}.</p>` },
];
const HZ = `[${T_("h")}; ${T_("z")}]`;
const DV3 = [
  { at: null, arena: OFF, noGame: true, title: "DreamerV3 (2023), piece by piece",
    body: "<p>The published DreamerV3 has the same kind of world model as fly-worldmodel, only larger. Two things differ: it sees the screen as pixels, and it acts with a learned Actor and Critic instead of a fly brain.</p>"
      + "<p>It is structure only: not trained here, so its cells stay blank. The game on the right is still played by the fly brain.</p>" + NAV },
  SAME_GAME,
  { at: "card", spot: ["#game", "band", "card"], side: "bottom", add: ["title", "band", "card"], hint: "card", grow: true, play: true, title: `The screen ${T_("x")}`,
    body: `<p>DreamerV3 does not get the 36 senses. It sees the game as a picture ${T_("x")}: the screen shrunk to 64 × 64 pixels, 3 color values each. This small picture is live.</p>`
      + click("Encoder (CNN)", "what happens to the picture first") },
  { at: ["wmf", "brf"], side: "over", add: ["wmf", "brf"], title: "World model above, Actor · Critic below",
    body: "<p>The purple box is the world model, as before. The green box is no longer a brain: it holds two small neural networks, the Critic and the Actor.</p>"
      + `<p>Each row inside is a vector, named at its left. The largest one, the memory ${T_("h")}, gets two rows.</p>` },
  { at: "enc", side: "bottom", add: ["enc"], hint: "enc", title: `Encoder (CNN) → ${T_("e")}`,
    body: `<p>Four convolution layers shrink the 64 × 64 picture step by step to 4 × 4, which is then laid out as ${T_("e")}, a vector of 1,024 numbers.</p>` + click("Encoder (CNN)", "Conv 1 → 4") },
  { at: "gru", add: ["gru"], hint: "gru", title: `${T_("h")}: the memory`,
    body: `<p>A GRU of 2,048 units split into 8 blocks. Each step it takes ${TM("h")}, ${TM("z")} and the last action ${TM("a")}.</p>` + click(`${T_("h")} (block GRU)`, `inputs, block hidden layer, gates, new ${T_("h")}`) },
  { at: "post", side: "bottom", add: ["post"], hint: "post", title: `${T_("z")}: Posterior`,
    body: `<p>${T_("z")} is 32 groups of 16 classes, and each group picks one. The Posterior q(${T_("z")} | ${T_("h")}, ${T_("e")}) reads ${T_("e")} from above, and ${T_("h")} joins from the right.</p>` + click("Posterior", "one layer, a softmax for each group, then a sample") },
  { at: "prior", add: ["prior"], hint: "prior", title: "ẑ<sub>t</sub>: Prior",
    body: `<p>The Prior p(ẑ<sub>t</sub> | ${T_("h")}) guesses the same groups from the memory alone, without looking at the screen. DreamerV3 trains its Actor inside these imagined steps.</p>` + click("Prior", "two layers, then a softmax for each group") },
  { at: "heads", add: ["heads"], hint: "heads", title: "Heads: what the model predicts",
    body: `<p>Three heads read ${HZ}: the reward r̂<sub>t</sub>, the chance ĉ<sub>t</sub> that the episode continues, and the Decoder, which draws the screen again as x̂<sub>t</sub>.</p>` + click("Reward · Continue · Decoder", "each head's layers") },
  { at: ["link", "crit"], add: ["link", "crit"], hint: ["link", "crit"], title: `${HZ} → Critic`,
    body: `<p>The memory ${T_("h")} and the state ${T_("z")} are joined and flow down into both networks. On the left, the Critic turns them into v̂<sub>t</sub>, the reward still to come from this state. (In fly-worldmodel this is the Value head.)</p>` + click("Critic", "three hidden layers, then v̂<sub>t</sub>") },
  { at: ["pi", "act"], add: ["pi", "act"], hint: ["pi", "act"], title: `Actor → ${T_("a")}`,
    body: `<p>On the right, the Actor π(${T_("a")} | ${T_("h")}, ${T_("z")}) picks the action: forward, turn and jump. It takes the place of the fly brain, and it learns to choose what the Critic values.</p>` + click("Actor", `three hidden layers, then a sample of ${T_("a")}`) },
  { at: ["act", "out"], see: [["at", "out"], ["#game", "ports"]], spot: ["#game", "act", "out"], side: "left", add: ["out"], title: "Back into the game",
    body: `<p>${T_("a")} goes to the game as forward, turn and jump. The screen changes, and the loop starts again.</p>` },
  { at: ["aprev", "lane"], see: [["aprev", "at"], ["gru"]], side: "right", add: ["aprev"], focus: ["aprev", "gru"], hint: ["aprev", "gru"], title: `${TM("a")}: Actor → world model`,
    body: `<p>The same action climbs back up to the GRU: at the next step it enters the memory ${T_("h")} as ${TM("a")}, just as the fly brain's action does in fly-worldmodel.</p>` + click(`${T_("h")} (block GRU)`, `where ${TM("a")} enters`) },
  { at: ".explorer .half.br", side: "right", all: true, demo: ["pi", 0, "p1"], hint: "pi", title: "Clicking a part",
    body: "<p>Clicking any part squeezes the picture to the left and opens its computation next to it. Here it is the Actor's first layer.</p>" + PANEL_NOTE },
  { at: "wmf", side: "over", all: true, title: "That's the whole loop",
    body: "<p>Hover any part for a short note, or click it for its computation. That was the last model; the arrows at the top go back to any of them.</p>" },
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

// 단계 i의 게임 · 그림 조각을 맞춤 (풍선과 별개, 두 방식 공통). dim = 거짓이면 흐리게 하지 않음 (Driver.js: 바깥은 덮개가 흐리게 함)
function stage(i, back, dim = true) {
  idx = i;
  const s = T[idx], my = ++token, st = flowState(idx);
  document.body.classList.toggle("tut-nogame", !!s.noGame);
  setArenaLayers(s.arena ?? ON);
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
  if (s.play && !back) {   // 값이 바뀌는 것을 보이도록 게임 재생 (멈춰 있을 때만)
    const p = $("pause");
    if (p?.classList.contains("paused")) p.click();
  }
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
  endTutorial();
  document.querySelector(`#arch button[data-v="${a}"]`)?.click();
  setTimeout(() => { if (!active && archOn() === a) startTutorial(); }, split ? 2400 : 1600);   // qflow.js morph가 끝난 뒤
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
      popover: { title: s.title, description: s.body, side: s.dside ?? (s.side === "over" ? undefined : s.side), align: "center",
        ...(i === 0 ? { nextBtnText: "Start", showButtons: ["next", "close"] } : {}),
        ...(i === n - 1 && s.next ? { doneBtnText: `${NAME[s.next]} tour ›`, onNextClick: () => nextModel(s.next) } : {}) },
    })),
    animate: true, duration: 450, smoothScroll: true,
    overlayColor: "#eef0f3", overlayOpacity: 0.78, stagePadding: 10, stageRadius: 12,
    allowPageInteraction: true,    // 투어 중에도 그림에 마우스를 올려 설명을 보고, 위 화살표로 구조를 바꿀 수 있게
    allowKeyboardControl: false,   // ← → 는 아래 keydown이 맡음 (키보드 조종 중에는 넘기지 않음)
    showProgress: true, progressText: "{{current}} / {{total}}",
    prevBtnText: "Back", nextBtnText: "Next", doneBtnText: "Finish", closeBtnLabel: "Skip tour",
    popoverClass: "tut-drv",
    onHighlightStarted: (el, step, o) => { const i = o.index ?? o.state.activeIndex ?? 0; stage(i, i < idx, false); },
    onPopoverRender: (p, o) => {   // 직접 만든 풍선과 같은 진행 막대
      const i = o.index ?? o.state.activeIndex ?? 0, bar = document.createElement("div");
      bar.className = "tut-bar";
      bar.innerHTML = `<i style="width:${((i + 1) / n) * 100}%"></i>`;
      p.wrapper.prepend(bar);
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
  const ks = off ? null : open ? [] : [s.focus ?? s.add ?? [], s.see ?? s.at, s.grow ? "#game" : []].flat(2);   // 게임 → 카드 단계는 게임도 (값이 움직이는 것을 함께 봄)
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
  pop.setAttribute("aria-label", "Tutorial");
  pop.innerHTML = `<div class="tut-bar"><i></i></div><div class="tut-k"></div><h4></h4><div class="tut-b" aria-live="polite"></div>
    <div class="tut-nav"><button type="button" class="tut-skip">Skip tour</button><span class="sp"></span>
    <button type="button" class="tut-arrow tut-back" aria-label="Previous"><svg viewBox="0 0 16 16"><path d="M10 3.5 5.5 8l4.5 4.5"/></svg></button>
    <button type="button" class="tut-arrow tut-next" aria-label="Next"><svg viewBox="0 0 16 16"><path d="M6 3.5 10.5 8 6 12.5"/></svg><span></span></button></div>`;
  document.body.appendChild(pop);
  pop.querySelector(".tut-skip").addEventListener("click", endTutorial);
  pop.querySelector(".tut-back").addEventListener("click", () => go(idx - 1));
  pop.querySelector(".tut-next").addEventListener("click", () => {
    if (idx < T.length - 1) return go(idx + 1);
    const nx = T[idx].next;
    nx ? nextModel(nx) : endTutorial();
  });
}

function render() {
  const s = T[idx], n = T.length, last = idx === n - 1;
  pop.classList.remove("on");
  pop.querySelector(".tut-bar > i").style.width = `${((idx + 1) / n) * 100}%`;
  pop.querySelector(".tut-k").textContent = `${NAME[arch]} · ${idx + 1} / ${n}`;
  pop.querySelector("h4").innerHTML = s.title;
  pop.querySelector(".tut-b").innerHTML = s.body;
  pop.querySelector(".tut-back").disabled = idx === 0;
  // 마지막 단계: 다음 구조가 있으면 "Finish"(글자 단추) + "다음 구조 투어"(큰 단추), 없으면 "Finish"만
  const skip = pop.querySelector(".tut-skip");
  skip.hidden = last && !s.next;
  skip.textContent = last ? "Finish" : "Skip tour";
  const next = pop.querySelector(".tut-next"), lab = idx === 0 ? "Start" : last ? (s.next ? `${NAME[s.next]} tour` : "Finish") : "";
  next.querySelector("span").textContent = lab;
  next.classList.toggle("label", !!lab);
  next.setAttribute("aria-label", lab || "Next");
  requestAnimationFrame(() => { if (active) { place(true); pop.classList.add("on"); } });   // 그사이 투어를 껐으면 다시 띄우지 않음
}

// 풍선 자리: 가리킬 곳의 옆 (s.side를 먼저, 그다음 오른쪽 → 왼쪽 → 아래 → 위 중 화면 안에 드는 첫 쪽).
// 꼬리(::before)는 가리킬 곳의 가운데를 향함 (--a). 가리킬 곳이 없으면 왼쪽 칸 가운데, side "over"면 가리킬 곳 한가운데
function place(scroll = false) {
  if (!active || !pop) return;
  // Q 그림에서 노란 부분을 눌러 계산 화면이 열려 있으면 풍선은 그 칸 오른쪽(게임 칸 위)으로 비킴 ("Clicking a part" 단계와 같은 자리)
  const qOpen = panelOpen();
  //   "Clicking a part" 단계에서 그 칸을 닫으면 (Esc · ✕) 눌렀던 부분 옆에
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
export function startTutorial() {
  if (active) endTutorial();
  arch = archOn();
  T = TOURS[arch] ?? QL;
  active = true;
  shown = new Set();
  idx = 0;
  document.body.classList.add("tut-on");
  const p = $("pause");   // 빈 화면부터이므로 게임을 멈춤 (게임 · 띠 단계에서 다시 재생)
  if (p && !p.classList.contains("paused") && !p.disabled) p.click();
  if (ENGINE === "driver") { stage(0, false, false); startDriver(); } else startCustom();
}
function startCustom() {
  if (!pop) makePop();
  stage(0, false);
  render();
}

export function endTutorial() {
  if (!active) return;
  active = false;
  token++;
  if (drv) { const d = drv; drv = null; d.destroy(); }
  tutQFlow(null);
  tutHint(null);
  blurQFlow();                      // 마지막에 연 계산 화면 (Q 그림 "Clicking a part")
  tutWM(null);
  tutHintWM(null);
  tutCalc("wm", false);
  tutCalc("br", false);
  setArenaLayers(ON);
  $("level")?.classList.remove("tut-pick");
  document.body.classList.remove("tut-on", "tut-nogame");
  pop?.classList.remove("on");
  light(null, false);
}

// main.js가 처음에 부름: 머리줄 Legend 옆에 Tutorial 단추 (지금 구조의 투어). 기본 화면(Q-learning)이면 튜토리얼부터
export function setupTutorial() {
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
  // ← → 로 넘기기 (키보드로 초파리를 움직이는 동안은 화살표가 초파리용이라 넘기지 않음)
  addEventListener("keydown", (e) => {
    if (!active || e.target.closest?.("input, select, textarea, dialog")) return;
    if (e.key === "Escape") {   // 투어 중 연 Q 계산 칸이 있으면 먼저 그것만 닫음 (풍선 글 "✕ or Esc closes it"), 아니면 투어 끝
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
  if (archOn() === "ql") startTutorial();
}
