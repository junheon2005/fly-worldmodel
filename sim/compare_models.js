// 비교용 월드모델을 매 스텝 실행한다 (사용자 2026-12-30 "화면에 올려주고": 학습한 without z · without h).
// fly-worldmodel(ONNX)과 달리 가중치로 직접 계산한다 (wm_explain.js). 그래서 그림의 값과 계산 화면의 값이 같다.
// 가중치: worldmodel/export_weights.py --ckpt checkpoints/noz/agent.pt (noh/agent.pt) → data/noz_weights · noh_weights (.bin · .json)
//
// 게임을 하는 것은 파리 뇌이고, 이 모델들은 같은 관측 · 행동을 보기만 한다.
import { WMExplain } from "./wm_explain.js";

const NONE = new Float32Array(0);      // 없는 것 (without z의 z, without h의 h)

// without z: h_t = GRU(h_{t−1}, [e_t; a_{t−1}]), 머리들은 h_t만 읽음 (worldmodel/rssm.py RSSMNoZ.obs_step)
class NoZ {
  constructor(x) {
    this.x = x;
    this.reset();
  }
  // 새 에피소드: h와 직전 행동을 0으로
  reset() {
    this.h = new Float32Array(this.x.W["gru.r_hh"].cols);
    this.a = [0, 0, 0];
  }
  setAction(a) { this.a = Array.from(a); }
  observe(obs) {
    const { x, h: hPrev, a: aIn } = this;
    const e = x.encoder(obs)[2].pre, h = x.sequence(hPrev, e, aIn).h;
    this.h = h;
    return { e, h, hPrev, aIn, recon: x.decoder(h, NONE).recon, reward: x.reward(h, NONE).value, value: x.ret(h, NONE).value };
  }
}

// without h: 넘어오는 것은 [z_{t−1}; a_{t−1}]뿐. 사전 p(ẑ_t | z_{t−1}, a_{t−1}), 사후 q(z_t | z_{t−1}, a_{t−1}, e_t), 머리들은 z_t만 읽음 (RSSMNoH.obs_step)
class NoH {
  constructor(x) {
    this.x = x;
    this.reset();
  }
  reset() {
    this.z = new Float32Array(this.x.G * this.x.C);
    this.a = [0, 0, 0];
  }
  setAction(a) { this.a = Array.from(a); }
  observe(obs) {
    const { x, z: zPrev, a: aIn } = this;
    const za = new Float32Array(zPrev.length + aIn.length);
    za.set(zPrev); za.set(aIn, zPrev.length);
    const e = x.encoder(obs)[2].pre, prior = x.prior(za).probs, post = x.posterior(za, e).probs, z = this.pick(post);
    this.z = z;
    return { e, z, zPrev, aIn, prior, post, recon: x.decoder(NONE, z).recon, reward: x.reward(NONE, z).value, value: x.ret(NONE, z).value };
  }
  // 그룹마다 확률대로 하나 뽑기 (fly-worldmodel의 pickZ와 같음)
  pick(p) {
    const { G, C } = this.x, z = new Float32Array(p.length);
    for (let g = 0; g < G; g++) {
      let u = Math.random(), k = 0;
      for (; k < C - 1; k++) { u -= p[g * C + k]; if (u <= 0) break; }
      z[g * C + k] = 1;
    }
    return z;
  }
}

// { noz, noh }: 파일이 없는 것은 빠진다 (그 구조는 전처럼 빈 칸으로 구조만 보여 줌)
export async function loadCompare(base = "data/") {
  const [noz, noh] = await Promise.all(["noz", "noh"].map((k) => WMExplain.load(base, k)));
  return { ...(noz && { noz: new NoZ(noz) }), ...(noh && { noh: new NoH(noh) }) };
}
