// 학습한 Q-learning · DQN이 브라우저에서 게임을 한다 (사용자 2026-12-27 "학습된 qlearning, dqn 있지 그거 올려봐" → 파리 뇌 대신 직접 플레이).
// 값: baselines/train.py로 111,000스텝 학습한 것 가운데 50판 평가가 가장 좋은 시드 (baselines/export_web.py가 만든 data/ql.json · dqn.json · dqn.bin).
// 여기서는 더 배우지 않고 행동만 고른다. 행동 고르기는 학습 끝과 같은 ε-greedy (ε = 0.05)
import { qlState } from "../qflow.js";
import { DQNNet } from "./dqn.js";

export const EPS = 0.05;
// 이산 행동 k → [전진, 회전, 점프] (baselines/dqn.py action_table). 점프 "안 함"은 −1 (뇌 · 키보드와 같은 표기, 게임은 0.5보다 크면 점프)
const actionOf = (k) => [[0, 0.5, 1][Math.floor(k / 6)], [-1, 0, 1][Math.floor(k / 2) % 3], k % 2 ? 1 : -1];

// Q-table (72 × 18): 관측 → 상태 번호 ξ → 그 상태의 Q 18개
class QTable {
  constructor(d) {
    this.meta = d;
    this.visits = d.visits;
    this.table = { rows: d.q.length, cols: d.q[0].length, data: Float32Array.from(d.q.flat()) };
    this.shown = { ...this.table, data: Float32Array.from(d.q.flatMap((r, i) => (d.visits[i] ? r : r.map(() => NaN)))) };   // 화면용: 학습 때 안 가 본 상태는 빈 칸
  }
  forward(obs) {
    const xi = qlState(Array.from(obs)).xi, n = this.table.cols;
    return { xi, q: this.table.data.slice(xi * n, (xi + 1) * n) };
  }
}

// Q → 행동. best = Q가 가장 큰 행동 (같은 값이 여럿이면 그중 아무거나), k = 고른 행동, random = ε로 아무거나 고른 스텝인지
function choose(net, obs, eps) {
  const o = net.forward(obs), top = Math.max(...o.q), ties = [...o.q.keys()].filter((k) => o.q[k] === top);
  const best = ties[Math.floor(Math.random() * ties.length)], random = Math.random() < eps;
  const k = random ? Math.floor(Math.random() * o.q.length) : best;
  return { ...o, best, k, random, action: actionOf(k) };
}

// { ql, dqn }: 파일이 없는 것은 빠진다 (그 구조는 전처럼 뇌가 게임을 하고 그림은 빈 칸)
export async function loadAgents(base = "data/") {
  const [q, dqn] = await Promise.all([
    fetch(base + "ql.json").then((r) => (r.ok ? r.json() : null)).then((d) => d && new QTable(d)).catch(() => null),
    DQNNet.load(base),
  ]);
  const out = {};
  for (const [key, net] of [["ql", q], ["dqn", dqn]]) {
    if (net) out[key] = { key, net, choose: (obs, eps = EPS) => ({ key, ...choose(net, obs, eps) }) };
  }
  return out;
}
