// 학습한 Q-learning · DQN이 브라우저에서 게임을 한다 (사용자 2026-12-27 "학습된 qlearning, dqn 있지 그거 올려봐" → 파리 뇌 대신 직접 플레이).
// 값: baselines/train.py로 111,000스텝 학습한 것 가운데 50판 평가가 가장 좋은 시드 (baselines/export_web.py가 만든 data/ql.json · dqn.json · dqn.bin).
// 여기서는 더 배우지 않고 행동만 고른다. 행동 고르기는 학습 끝과 같은 ε-greedy (ε = 0.05)
import { qlState } from "../qflow.js";
import { DQNNet } from "./dqn.js";

export const EPS = 0.05;
// 이산 행동 k → [전진, 회전, 점프] (값의 뜻은 ../actions.js: 회전 −1 왼쪽 · +1 오른쪽, 점프 −1 안 함 · +1 점프)
export const actionOf = (k) => [[0, 0.5, 1][Math.floor(k / 6)], [-1, 0, 1][Math.floor(k / 2) % 3], k % 2 ? 1 : -1];
// 학습할 때의 번호 (baselines/dqn.py action_table)는 회전이 +왼쪽이라 k의 회전 자리가 반대 순서: 브라우저의 k ↔ 학습의 k (왼쪽 · 오른쪽만 맞바꿈)
const trainK = (k) => 6 * Math.floor(k / 6) + 2 * (2 - (Math.floor(k / 2) % 3)) + (k % 2);
const reorder = (rows) => rows.map((_, k) => rows[trainK(k)]);

// Q-table (72 × 18): 관측 → 상태 번호 ξ → 그 상태의 Q 18개
class QTable {
  constructor(d) {
    this.meta = d;
    this.visits = d.visits;
    const q = d.q.map(reorder);   // 상태마다 Q 18개를 브라우저의 행동 번호 순서로
    this.table = { rows: q.length, cols: q[0].length, data: Float32Array.from(q.flat()) };
    this.shown = { ...this.table, data: Float32Array.from(q.flatMap((r, i) => (d.visits[i] ? r : r.map(() => NaN)))) };   // 화면용: 학습 때 안 가 본 상태는 빈 칸
  }
  // 배우는 동안의 표 (baselines/export_ql_history.py, 튜토리얼 Q-table 단계): { steps: 장면마다 학습 스텝, at(i): 72 × 18 (NaN = 그때까지 만나지 않은 상태) }
  history(base = "data/") {
    return (this.past ??= Promise.all([fetch(base + "ql_history.json").then((r) => r.json()), fetch(base + "ql_history.bin").then((r) => r.arrayBuffer())]).then(([m, buf]) => {
      const raw = new Int16Array(buf), [, n, K] = m.shape;
      const at = (i) => Float32Array.from({ length: n * K }, (_, j) => { const v = raw[i * n * K + Math.floor(j / K) * K + trainK(j % K)]; return v === m.none ? NaN : v / m.scale; });
      return { steps: m.steps, at };
    }).catch((e) => (console.warn("Q-table history not available", e), null)));
  }
  forward(obs) {
    const xi = qlState(Array.from(obs)).xi, n = this.table.cols;
    return { xi, q: this.table.data.slice(xi * n, (xi + 1) * n) };
  }
}

// DQN 출력층 W^Q_3 (18 × 256) · b^Q_3의 줄도 브라우저의 행동 번호 순서로
function reorderDQN(net) {
  if (!net) return net;
  for (const key of ["W3", "b3"]) {
    const w = net.W[key], rows = Array.from({ length: w.rows }, (_, k) => w.data.slice(k * w.cols, (k + 1) * w.cols));
    reorder(rows).forEach((r, k) => w.data.set(r, k * w.cols));
  }
  return net;
}

// Q → 행동. best = Q가 가장 큰 행동 (같은 값이 여럿이면 그중 아무거나), k = 고른 행동, random = ε로 아무거나 고른 스텝인지
function choose(net, obs, eps, rnd) {
  const o = net.forward(obs), top = Math.max(...o.q), ties = [...o.q.keys()].filter((k) => o.q[k] === top);
  const best = ties[Math.floor(rnd() * ties.length)], random = rnd() < eps;
  const k = random ? Math.floor(rnd() * o.q.length) : best;
  return { ...o, best, k, random, action: actionOf(k) };
}

// { ql, dqn }: 파일이 없는 것은 빠진다 (그 구조는 전처럼 뇌가 게임을 하고 그림은 빈 칸)
export async function loadAgents(base = "data/") {
  const [q, dqn] = await Promise.all([
    fetch(base + "ql.json").then((r) => (r.ok ? r.json() : null)).then((d) => d && new QTable(d)).catch(() => null),
    DQNNet.load(base).then(reorderDQN),
  ]);
  const out = {};
  for (const [key, net] of [["ql", q], ["dqn", dqn]]) {
    if (net) out[key] = { key, net, choose: (obs, eps = EPS, rnd = Math.random) => ({ key, ...choose(net, obs, eps, rnd) }) };
  }
  return out;
}
