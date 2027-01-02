// 화면의 수학 기호는 모두 이탤릭 (사용자 2027-01-01 "화면에서 나타나는 모든 수학적 표기는 이태릭 체로 바꿔줘").
// 글 속에서 기호만 골라 기울인다: 첨자가 붙은 글자 (o_t, W^Q_3, ẑ_{t−1}), 그리스 글자 (ξ, ε …; 합 기호 Σ는 제외), 혼자 쓰인 변수 글자 (h, z, Q, k …), 함수 · 표 이름 Q( · A[.
// 낱말 (ReLU, softmax, food odor)과 숫자 · 괄호, 모델 이름의 Q (Q-learning, Q-table)는 그대로 둔다.
//   식 줄은 KaTeX가 이미 같은 규칙으로 그림. 쓰는 곳: 그림 글자 (qflow.js setSub · explorer.js setText), 계산 그림 (compute_view.js), 풍선 · 제목 · 범례 · 튜토리얼 (mathHTML)
const SOLO = "QWUBVhzkrdlcpxtymqvgue";
const SYM = String.raw`(?<![A-Za-z0-9'’]|[a-z]\.)(?:(?!Σ)[A-Za-zÀ-ɏͰ-Ͽḁ-ỿℓ]\p{M}*(?=[_^]|<su[bp]>)|[Ͱ-΢Τ-Ͽℓ]\p{M}*|[A-Z](?=[(\[])|[${SOLO}](?![\w\-–’'&;]|\.\w|\p{M}))`;
// 첨자 높이 (글자 크기에 대한 비율, 세 곳의 그림 글자가 같이 씀): 아래첨자는 조금만 내려 글자에서 떨어져 보이지 않게
export const SUB_DY = 0.24, SUP_DY = 0.42;
const RAW = new RegExp(String.raw`([_^])(?:\{([^}]*)\}|([^]))|(${SYM})`, "gu");
const HTML = new RegExp(String.raw`<(su[bp])>(.*?)</\1>|<[^>]*>|(${SYM})`, "gu");

// "W^{d}_1 x_t + b" → [{ t, mode: "base" | "sub" | "sup", it: 이탤릭인지 }]
export function pieces(s) {
  const out = [];
  let at = 0;
  const plain = (t) => t && out.push({ t, mode: "base", it: false });
  for (const m of String(s).matchAll(RAW)) {
    plain(s.slice(at, m.index));
    if (m[1]) out.push({ t: m[2] ?? m[3], mode: m[1] === "_" ? "sub" : "sup", it: true });
    else out.push({ t: m[4], mode: "base", it: true });
    at = m.index + m[0].length;
  }
  plain(String(s).slice(at));
  return out;
}
// 첨자가 이미 <sub> · <sup>인 HTML 글: 기호와 첨자를 <i>로 감쌈 (다른 태그와 그 속성은 건드리지 않음)
export const mathHTML = (h) => String(h).replace(HTML, (all, tag, inner, sym) => (tag ? `<${tag}><i>${inner}</i></${tag}>` : sym ? `<i>${sym}</i>` : all));
