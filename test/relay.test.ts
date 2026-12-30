import assert from "node:assert/strict";
import test from "node:test";
import { drawRelay } from "../client/relay-scene.ts";
import { mixRelay } from "../client/sound.ts";
import { Feet } from "../client/steps.ts";
import {
  called,
  callAt,
  counted,
  heatAt,
  lanes,
  makeRelay,
  ran,
  result,
  sample,
  type Relay,
  type Step,
} from "../src/relay.ts";
import { cut, toTopic } from "../src/genrank.ts";
import { rankings, results, TABLE } from "./sample.ts";

const topic = toTopic(rankings("a", "2026-12-27"), cut(results(Object.keys(TABLE), TABLE)));

/** 손에 쥔 폰: 무게 9.8 에 걸음마다 짧게 솟는 충격과 잔떨림, 앞뒤 팔 흔들림 */
function phone(beats: { t: number; hit: number }[], secs: number, hz = 60, seed = 1) {
  const out: [number, number, number, number][] = [];
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5;
  for (let i = 0; i < secs * hz; i++) {
    const t = i / hz;
    let v = 9.8 + 0.5 * Math.sin(t * 7) + rnd() * 0.8;
    for (const b of beats)
      v += b.hit * Math.exp(-(((t - b.t) / 0.045) ** 2)) - b.hit * 0.45 * Math.exp(-(((t - b.t - 0.13) / 0.06) ** 2));
    out.push([t, v * 0.2, v * 0.95, v * 0.24]);
  }
  return out;
}
const walk = (n: number, gap: number, hit: number) => Array.from({ length: n }, (_, i) => ({ t: 1 + i * gap, hit }));
function count(data: [number, number, number, number][], feet = new Feet(), learn = false) {
  return data.flatMap((d) => feet.feel(...d, learn) ?? []);
}

test("걸음을 하나도 더하거나 빠뜨리지 않고 센다", () => {
  for (const hz of [50, 60, 100])
    for (const gap of [0.28, 0.36, 0.5])
      for (const hit of [4, 7, 11])
        assert.equal(count(phone(walk(40, gap, hit), 24, hz)).length, 40, `${hz}Hz ${gap}초 ${hit}`);
});
test("가만히 들고 있거나 천천히 기울이면 세지 않는다", () => {
  assert.equal(count(phone([], 20)).length, 0);
  const tilt = Array.from({ length: 1200 }, (_, i): [number, number, number, number] => {
    const a = i / 200;
    return [i / 60, 9.8 * Math.sin(a), 9.8 * Math.cos(a), 0];
  });
  assert.equal(count(tilt).length, 0);
});
test("평소보다 훨씬 센 걸음만 쿵이다", () => {
  const feet = new Feet();
  count(phone(walk(5, 0.45, 7), 5), feet, true);
  const beats = walk(20, 0.4, 7).map((b, i) => (i === 7 || i === 15 ? { ...b, hit: 26 } : b)),
    got = count(
      phone(beats, 12).map(([t, ...r]) => [t + 10, ...r]),
      feet,
    );
  assert.equal(got.length, 20);
  assert.deepEqual(
    got.flatMap((b, i) => (b.thud ? [i] : [])),
    [7, 15],
  );
});

const me = (steps: Step[]) => ({ name: "나", steps });
/** k 판을 goal 걸음으로 이기거나 모자라게 뛴다 */
const beat = (r: Relay, k: number, miss = 0): Step[] => {
  const h = r.heats[k]!,
    n = h.goal - miss,
    gap = ((h.to - h.from) / h.goal) * 0.9;
  return Array.from({ length: n }, (_, i) => ({ t: h.from + 0.1 + i * gap }));
};
test("결승선은 그 질문에서 제일 많이 불린 횟수와 똑같다", () => {
  const r = makeRelay(topic, "easy", me([]))!;
  assert.ok(r.heats.length >= 1 && r.heats.length <= 3);
  r.heats.forEach((h, k) => {
    const l = r.match.legs[k]!,
      q = topic.asks.find((x) => x.slug === l.slug)!;
    assert.equal(h.goal, Math.max(...l.calls));
    assert.deepEqual(h.foe, l.best);
    h.show.forEach((i) => {
      const at = topic.runners.findIndex((x) => x.slug === r.match.run[i]!.slug);
      assert.equal(
        l.calls[i],
        q.calls[at]!.reduce((a, b) => a + b, 0),
      );
      assert.equal(called(r, i, k), l.calls[i]);
      for (let j = 0; j < l.calls[i]!; j++) {
        const t = callAt(r, i, k, j);
        assert.equal(called(r, i, k, t + 1e-3) - called(r, i, k, t - 1e-3), 1);
      }
    });
    if (k) assert.ok(h.from > r.heats[k - 1]!.to);
  });
});
test("빠르기를 바꿔도 결승선은 그대로고 시간만 바뀐다", () => {
  const a = makeRelay(topic, "easy", me([]))!,
    b = makeRelay(topic, "fast", me([]))!;
  assert.deepEqual(
    a.heats.map((h) => h.goal),
    b.heats.map((h) => h.goal),
  );
  assert.ok(a.match.time.tape > b.match.time.tape);
});
test("상대보다 먼저 닿으면 깃발, 한 걸음 모자라면 상대가 가져간다", () => {
  const r = makeRelay(topic, "easy", me([]))!,
    last = r.heats.length - 1;
  r.me.steps = r.heats.flatMap((_, k) => beat(r, k, k === last ? 1 : 0));
  const s = result(r);
  assert.deepEqual(
    s.wins,
    r.heats.map((_, k) => k !== last),
  );
  assert.deepEqual(s.near, { k: last, gap: 1 });
  assert.equal(s.all.at(-1)!.flags, last);
  for (const i of r.heats[last]!.foe) assert.equal(s.all[i]!.flags, 1);
  /* 결승선을 넘은 뒤와 쉬는 동안의 걸음은 더해지지 않는다 */
  const more = [...r.me.steps, { t: r.heats[0]!.to + 0.5 }, { t: r.heats[0]!.to - 0.01 }].sort((a, b) => a.t - b.t);
  assert.equal(ran(r, me(more), 0).good.length, r.heats[0]!.goal);
});
test("쿵 하면 그 걸음과 뒤따르는 1초가 빠진다", () => {
  const c = counted([{ t: 1 }, { t: 3.1 }, { t: 3.5, thud: true }, { t: 3.9 }, { t: 4.4 }, { t: 4.6 }, { t: 9 }], 3, 9);
  assert.deepEqual(c, { good: [3.1, 4.6], falls: [3.5] });
});
test("다음 사람이 뛰면 앞사람 기록이 한 레인을 차지하고, 상대는 늘 남는다", () => {
  const a = makeRelay(topic, "easy", me([]))!,
    old = beat(a, 0),
    r = makeRelay(topic, "easy", me([]), { name: "엄마", steps: old })!;
  assert.deepEqual(r.match.time, a.match.time);
  assert.deepEqual(
    r.match.legs.map((l) => l.slug),
    a.match.legs.map((l) => l.slug),
  );
  r.heats.forEach((h, k) => {
    const l = lanes(r, h.to);
    assert.equal(heatAt(r, h.to), k);
    assert.ok(l.length <= 4 && l.some((x) => x.foe));
    assert.deepEqual(
      l.slice(-2).map((x) => x.who),
      ["before", "me"],
    );
  });
  assert.equal(result(r).all.at(-2)!.flags, 1);
  assert.equal(result(r).won, 0);
});
test("시범은 판마다 뛰고 둘째 판에서 한 번 넘어진다", () => {
  const r = makeRelay(topic, "easy", me([]))!;
  r.me.steps = sample(r);
  assert.equal(result(r).falls, r.heats.length > 1 ? 1 : 0);
  assert.ok(result(r).won >= 1);
});
/** 그리기 명령을 받아 주기만 하는 종이. 어느 장면에서도 그리다 죽지 않는지 본다 */
const paper = () =>
  new Proxy({} as Record<string | symbol, unknown>, {
    get: (o, k) => (k in o ? o[k] : k === "measureText" ? (s: string) => ({ width: s.length * 40 }) : () => {}),
  }) as unknown as CanvasRenderingContext2D;
test("혼자 뛰든 이어 뛰든 처음부터 끝까지 그려진다", () => {
  const steps = Array.from({ length: 40 }, (_, i) => ({ t: 3.2 + i * 0.45, ...(i === 9 ? { thud: true } : {}) }));
  for (const before of [null, { name: "아이", steps }]) {
    const r = makeRelay(topic, "easy", me(steps), before)!;
    for (let t = 0; t <= r.match.time.total; t += 0.1) drawRelay(paper(), r, t, !before);
    assert.ok(mixRelay(r)[0].every(Number.isFinite));
  }
});
