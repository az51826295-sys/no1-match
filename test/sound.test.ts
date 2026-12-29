/** 소리가 찢어지지 않는지, 그림의 시각표와 맞는지 셈으로 본다 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { mix, RATE } from "../client/sound.ts";
import { cut, toTopic } from "../src/genrank.ts";
import { makeMatch } from "../src/plan.ts";
import { rankings, results, TABLE } from "./sample.ts";

const topic = () => toTopic(rankings("a", "2026-12-27"), cut(results(Object.keys(TABLE), TABLE)));
/** 표본 사이의 꼭대기: 이웃한 표본 여덟으로 한가운데 값을 되살려 본다(창을 씌운 sinc) */
const HALF = [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5].map(
  (x) => (Math.sin(Math.PI * x) / (Math.PI * x)) * Math.cos((Math.PI * x) / 8) ** 2,
);
function peaks(b: Float32Array) {
  let on = 0,
    between = 0;
  for (let i = 4; i < b.length - 4; i++) {
    on = Math.max(on, Math.abs(b[i]!));
    let y = 0;
    for (let k = 0; k < 8; k++) y += HALF[k]! * b[i - 3 + k]!;
    between = Math.max(between, Math.abs(y));
  }
  return { on, between };
}
const level = (b: Float32Array, from: number, to: number) => {
  let s = 0;
  for (let i = Math.round(from * RATE); i < Math.round(to * RATE); i++) s += b[i]! ** 2;
  return 20 * Math.log10(Math.sqrt(s / ((to - from) * RATE)));
};

test("영상 길이와 같고, 표본 사이에서도 0dB 를 넘지 않는다", () => {
  for (const solo of [null, "ask-3"]) {
    const m = makeMatch(topic(), undefined, solo)!,
      [L, R] = mix(m);
    assert.equal(L.length, Math.ceil(m.time.total * RATE));
    for (const b of [L, R]) {
      assert.ok(b.every(Number.isFinite));
      const { on, between } = peaks(b);
      assert.ok(on < 0.67 && on > 0.4, `표본 ${on.toFixed(3)}`);
      assert.ok(between < 0.79, `표본 사이 ${between.toFixed(3)}`);
    }
  }
});
test("달리는 동안 소리가 끊기지 않고, 음악을 꺼도 콩주머니 소리는 남는다", () => {
  const m = makeMatch(topic())!,
    [L] = mix(m),
    [q] = mix(m, false);
  for (let t = m.time.start; t + 1 < m.time.tape; t++) {
    assert.ok(level(L, t, t + 1) > -26, `${t}초 ${level(L, t, t + 1).toFixed(1)}dB`);
    assert.ok(level(q, t, t + 1) > -46, `음악 없이 ${t}초 ${level(q, t, t + 1).toFixed(1)}dB`);
  }
  assert.ok(level(L, m.time.total - 0.05, m.time.total) < -40, "끝은 조용히 닫힌다");
});
