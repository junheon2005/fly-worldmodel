// 학습한 DQN (baselines/dqn.py QNetwork)을 브라우저에서 계산한다 (agents.js가 씀): o_t (36) → x^Q_1 (256, ReLU) → φ_t (256, ReLU) → Q(o_t, ·) (18)
// 가중치: baselines/export_web.py가 만든 web/data/dqn.json · dqn.bin (float32). 없으면 null (구조 그림은 빈 칸 그대로)
export class DQNNet {
  static async load(base = "data/") {
    try {
      const [meta, buf] = await Promise.all([
        fetch(base + "dqn.json").then((r) => (r.ok ? r.json() : null)),
        fetch(base + "dqn.bin").then((r) => (r.ok ? r.arrayBuffer() : null)),
      ]);
      return meta && buf ? new DQNNet(meta, buf) : null;
    } catch {
      return null;
    }
  }

  constructor(meta, buf) {
    this.meta = meta;
    this.W = {};
    for (const [k, a] of Object.entries(meta.arrays)) {
      const n = a.shape.reduce((x, y) => x * y, 1);
      this.W[k] = { data: new Float32Array(buf, a.offset, n), rows: a.shape[0], cols: a.shape[1] || 1 };
    }
  }

  // y = W x + b
  static affine(W, b, x) {
    const y = new Float32Array(W.rows);
    for (let r = 0; r < W.rows; r++) {
      let s = b.data[r];
      const o = r * W.cols;
      for (let c = 0; c < W.cols; c++) s += W.data[o + c] * x[c];
      y[r] = s;
    }
    return y;
  }

  // y1 · y2 = ReLU 앞의 값 (계산 화면용)
  forward(obs) {
    const W = this.W, relu = (y) => y.map((v) => Math.max(0, v));
    const y1 = DQNNet.affine(W.W1, W.b1, obs), x1 = relu(y1);
    const y2 = DQNNet.affine(W.W2, W.b2, x1), phi = relu(y2);
    return { y1, x1, y2, phi, q: DQNNet.affine(W.W3, W.b3, phi) };
  }
}
