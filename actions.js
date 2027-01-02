// 행동 a_t = [전진, 회전, 점프]. 모든 구조 · 키보드 · 계산 화면이 같은 세 값 (−1 ~ +1)과 같은 뜻을 쓴다
// (사용자 2027-01-01 "값 통일이 필요하고 각 값이 무엇을 의미하는지 설명해줘 그리고 left가 -1이되고 right가 +1이 되는게"):
//   전진  −1 뒤로 (느림) · 0 멈춤 · +1 앞으로      회전  −1 왼쪽 · 0 곧게 · +1 오른쪽      점프  −1 안 함 · +1 점프 (0.5보다 크면 점프)
// 파이썬 (env/fly_arena.py · baselines/ · 학습한 가중치)은 회전이 +왼쪽 그대로다. 브라우저에서는 가중치를 읽을 때 한 번 부호를 뒤집는다
//   (sim/brain.js · wm_explain.js · agents.js · worldmodel.js의 flipTurn…). 그래서 화면에 보이는 가중치 · 값 · 행동이 모두 이 뜻과 맞는다
export const A_NAME = ["forward", "turn", "jump"];
// 값은 이어져 있다 (사용자 2027-01-02 "특정 값만 보여주면 이산적이라고 오해"). 몇 개만 골라 쓰는 것은 Q-learning · DQN의 행동 18개뿐
export const A_SCALE = ["any value from −1 (backward) through 0 (stop) to +1 (forward)", "any value from −1 (left) through 0 (straight) to +1 (right)", "any value from −1 to +1; above 0.5 the fly jumps"];

// 부호를 붙인 수: −0.50, 0, +1
export const signed = (v, d = 2) => { const s = Math.abs(v).toFixed(d); return +s === 0 ? s : (v < 0 ? "−" : "+") + s; };
// 이산 행동의 값: −1, 0, +0.5, +1
const short = (v) => (v === 0 ? "0" : (v < 0 ? "−" : "+") + Math.abs(v));
export const actionText = ([f, t, j]) => `forward ${short(f)}, turn ${short(t)}${t < 0 ? " (left)" : t > 0 ? " (right)" : ""}, jump ${short(j)}${j > 0.5 ? " (yes)" : " (no)"}`;
// 그 값으로 파리가 이번 스텝에 하는 일 (크기는 sim/arena.js step: 전진 2 mm · 뒤로는 그 0.4배, 회전 18°, 점프 25 mm)
export function actionWord(i, v) {
  const p = Math.round(Math.abs(v) * 100), d = Math.round(Math.abs(v) * 18);
  if (i === 0) return p < 3 ? "stands still" : v > 0 ? `walks forward at ${p}% speed` : "walks slowly backward";
  if (i === 1) return d < 1 ? "goes straight" : `turns ${v < 0 ? "left" : "right"} by ${d}°`;
  return v > 0.5 ? "jumps 25 mm ahead (if 10 steps have passed since the last jump)" : "does not jump";
}
