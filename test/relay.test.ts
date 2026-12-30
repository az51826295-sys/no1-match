import assert from "node:assert/strict";
import test from "node:test";
import { drawRelay } from "../client/relay-scene.ts";
import { mixRelay } from "../client/sound.ts";
import { Feet } from "../client/steps.ts";
import { called, callAt, counted, lanes, makeRelay, result, sample, type Step } from "../src/relay.ts";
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
test("상대의 걸음은 기록의 횟수와 똑같다", () => {
  const r = makeRelay(topic, "easy", me([]))!,
    m = r.match;
  assert.equal(m.run.length, 3);
  assert.ok(m.legs.length <= 6);
  m.run.forEach((_, i) => {
    const all = m.legs.reduce((a, l) => a + l.calls[i]!, 0);
    assert.equal(called(m, i, m.time.tape), all);
    assert.equal(m.total[i], all);
    m.legs.forEach((l, k) => {
      for (let j = 0; j < l.calls[i]!; j++) {
        const t = callAt(m, i, k, j);
        assert.equal(called(m, i, t + 1e-3) - called(m, i, t - 1e-3), 1);
      }
    });
  });
});
test("빠르기를 바꿔도 횟수는 그대로고 시간만 바뀐다", () => {
  const a = makeRelay(topic, "easy", me([]))!.match,
    b = makeRelay(topic, "fast", me([]))!.match;
  assert.deepEqual(a.total, b.total);
  assert.ok(a.time.tape > b.time.tape);
});
test("쿵 하면 그 걸음과 뒤따르는 1초가 빠진다", () => {
  const c = counted([{ t: 1 }, { t: 3.1 }, { t: 3.5, thud: true }, { t: 3.9 }, { t: 4.4 }, { t: 4.6 }, { t: 9 }], 3, 9);
  assert.deepEqual(c, { good: [3.1, 4.6], falls: [3.5] });
});
test("다음 사람이 뛰면 앞사람 기록이 한 레인을 차지한다", () => {
  const t = 3.2,
    before = { name: "엄마", steps: [{ t }, { t: t + 0.5 }] },
    r = makeRelay(topic, "easy", me([{ t }]), before)!;
  assert.deepEqual(
    lanes(r).map((l) => l.who),
    ["ai", "ai", "before", "me"],
  );
  assert.equal(result(r).mine, 1);
  assert.equal(lanes(r)[2]!.steps, 2);
});
test("같은 걸음이면 같은 등수고, 시범은 끝까지 간다", () => {
  const r = makeRelay(topic, "easy", me([]))!,
    top = Math.max(...r.match.total),
    gap = (r.match.time.tape - 3.1) / top;
  r.me.steps = Array.from({ length: top }, (_, i) => ({ t: 3.05 + i * gap }));
  assert.equal(result(r).mine, top);
  assert.equal(result(r).place, 1);
  const s = sample(r.match);
  assert.equal(s.filter((x) => x.thud).length, 1);
  assert.ok(s.length > 20);
});
test("앞사람이 있어도 질문과 시간이 같아서 기록을 견줄 수 있다", () => {
  const a = makeRelay(topic, "easy", me([]))!.match,
    b = makeRelay(topic, "easy", me([]), { name: "엄마", steps: [] })!.match;
  assert.deepEqual(a.time, b.time);
  assert.deepEqual(
    a.legs.map((l) => l.slug),
    b.legs.map((l) => l.slug),
  );
  assert.equal(b.run.length, 2);
  b.run.forEach((r, i) => assert.equal(b.total[i], a.total[a.run.findIndex((x) => x.slug === r.slug)]));
});
test("디딘 뒤에 작게 한 번 더 흔들려도, 폰을 어떻게 쥐어도 한 걸음이다", () => {
  const feet = new Feet();
  count(phone(walk(5, 0.5, 9), 5), feet, true);
  const twice = walk(20, 0.5, 9).flatMap((b) => [b, { t: b.t + 0.23, hit: 2.6 }]),
    turn = phone(twice, 14).map(([t, x, y, z]): [number, number, number, number] => [t + 10, z, -x, y]);
  assert.equal(count(turn, feet).length, 20);
});
test("역전은 정말 뒤집었을 때만 말한다", () => {
  const r = makeRelay(topic, "easy", me([]))!,
    { start, tape } = r.match.time,
    top = Math.max(...r.match.total),
    even = (n: number, a: number, b: number) =>
      Array.from({ length: n }, (_, i) => ({ t: a + ((b - a) * (i + 0.5)) / n }));
  r.me.steps = even(top + 6, start, tape);
  assert.equal(result(r).comeback, false);
  r.me.steps = even(top + 1, tape - 2.9, tape);
  assert.equal(result(r).comeback, true);
  r.me.steps = even(3, start, tape);
  assert.equal(result(r).comeback, false);
});
test("충격이 길게 이어져도 내려오는 길에 한 번 더 세지 않는다", () => {
  for (const long of [0.13, 0.25, 0.34]) {
    const data = Array.from({ length: 900 }, (_, i): [number, number, number, number] => {
      const t = i / 50,
        k = (t - 1) % 0.62;
      return [t, 0, t > 1 && t < 1 + 20 * 0.62 && k < long ? 18 : 9.8, 1.5];
    });
    assert.equal(count(data).length, 20, `${long}초`);
  }
});
test("화면이 바빠 값이 몰려 와도 생긴 때로 세면 그대로다", () => {
  /* 0.4초마다 한꺼번에 처리됐다고 치고, 생긴 때와 처리한 때를 견준다 */
  const data = phone(walk(30, 0.4, 7), 15),
    late = data.map(([t, ...r]): [number, number, number, number] => [Math.ceil(t / 0.4) * 0.4, ...r]);
  assert.equal(count(data).length, 30);
  assert.notEqual(count(late).length, 30);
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
test("앞사람에게 레인을 비워 줘도 박에서 나오는 이름은 그대로다", () => {
  const a = makeRelay(topic, "easy", me([]))!.match,
    b = makeRelay(topic, "easy", me([]), { name: "엄마", steps: [] })!.match;
  assert.equal(b.run[b.champion]!.slug, a.run[a.champion]!.slug);
  assert.equal(b.total[b.mostCalled[0]!], Math.max(...b.total));
  assert.equal(b.run[b.champion]!.rank, topic.runners[0]!.rank);
});
