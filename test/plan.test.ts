/** 경기의 앞섬과 뒤처짐이 정말 기록에서만 나오는지 본다 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { cut, toTopic } from "../src/genrank.ts";
import { arrange, facts, josa, lineup, makeMatch, postText, short, solos, times } from "../src/plan.ts";
import { AIS, NAMES, rankings, results, TABLE } from "./sample.ts";

const topic = () => toTopic(rankings("a", "2026-12-27"), cut(results(Object.keys(TABLE), TABLE)));
const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);

test("달린 거리는 질문마다 불린 횟수의 합과 같다", () => {
  const m = makeMatch(topic())!;
  assert.equal(m.run.length, 4);
  m.run.forEach((r, i) => {
    const n = NAMES.indexOf(r.name);
    assert.equal(m.total[i], sum(Object.values(TABLE).map((q) => q[n]! * AIS.length)));
    assert.equal(sum(m.legs.map((l) => l.calls[i]!)), m.total[i]);
  });
  assert.equal(m.asked, m.legs.length * 4 * AIS.length);
});
test("콩주머니마다 던진 AI가 있고, 개수가 기록과 맞는다", () => {
  const t = topic(),
    m = makeMatch(t)!;
  for (const l of m.legs)
    l.by.forEach((by, i) => {
      const cells = t.asks.find((q) => q.slug === l.slug)!.calls[t.runners.indexOf(m.run[i]!)]!;
      assert.equal(by.length, l.calls[i]);
      cells.forEach((n, a) => assert.equal(by.filter((x) => x === a).length, n));
    });
});
test("시상대 순위는 발표된 순위 그대로다", () => {
  const m = makeMatch(topic())!;
  assert.equal(m.run[m.champion]!.rank, Math.min(...m.run.map((r) => r.rank)));
  assert.ok(m.twist, "이 표에서는 나래가 더 많이 불렸지만 1위는 가온이다");
  assert.notEqual(m.mostCalled[0], m.champion);
});
test("레인은 가나다 차례라 출발선에서 1위가 드러나지 않는다", () => {
  const names = makeMatch(topic(), ["runner-3", "runner-0", "runner-2"])!.run.map((r) => r.name);
  assert.deepEqual(names, [...names].sort());
});
test("같은 기록이면 언제나 같은 경기가 나온다", () => assert.deepEqual(makeMatch(topic()), makeMatch(topic())));
test("질문 차례를 바꿔도 질문은 하나도 빠지거나 겹치지 않는다", () => {
  for (const n of [1, 2, 5, 8]) {
    const c = Array.from({ length: n }, (_, q) => [0, 1, 2, 3].map((i) => (q * 7 + i * 5) % 25));
    assert.deepEqual(
      [...arrange(c)].sort(),
      c.map((_, i) => i),
    );
  }
});
test("기록이 없으면 경기를 지어내지 않는다", () => {
  const t = topic();
  assert.equal(makeMatch({ ...t, asks: [] }), null);
  assert.equal(makeMatch(t, ["runner-7", "runner-6"])?.legs.length, 1, "둘 다 안 불린 질문은 뺀다");
});
test("사실 문장은 기록과 맞는다", () => {
  const m = makeMatch(topic())!,
    f = facts(m);
  assert.ok(f.length > 2);
  const zero = f.find((x) => x.kind === "zero");
  assert.ok(zero, "넓은 질문에서 1위가 한 번도 안 불렸다");
  assert.equal(zero.slug, "ask-1");
  assert.match(zero.text, /1위 가온은 .*16번 중 한 번도/);
  const crown = f.find((x) => x.kind === "crown");
  assert.match(crown!.text, /지난주 3위였던 가온이 1위로/);
  assert.ok(f.every((x, i) => !i || f[i - 1]!.score >= x.score));
});
test("당연한 0번은 이야깃거리로 치지 않는다", () => {
  const t = toTopic(
    rankings("a", "2026-12-27"),
    cut(results(["ask-0", "ask-1"], { "ask-0": [4, 1, 1, 1, 1, 0, 0, 0], "ask-1": [0, 4, 3, 0, 0, 0, 0, 0] })),
  );
  assert.ok(!facts(makeMatch(t)!).some((f) => f.kind === "zero"));
});
test("올릴 글에는 종목·순위·에디션·출처가 같이 있고, 제목은 1위를 미리 말하지 않는다", () => {
  const m = makeMatch(topic())!,
    w = postText(m, "https://example.test", 3);
  assert.ok(w.title.length <= 100);
  assert.match(w.title, /3화/);
  assert.doesNotMatch(w.title, /1위 가온/);
  for (const s of [
    "시험 a",
    "2026년 12월 27일 에디션",
    "1위 가온",
    "출처: GenRank.com",
    "품질이나 판매 순위가 아닙니다",
  ])
    assert.ok(w.desc.includes(s), s);
  assert.ok(w.desc.length < 5000);
});
test("영상은 질문이 몇 개든 35초를 넘지 않는다", () => {
  for (let n = 1; n <= 8; n++) assert.ok(times(n).total <= 35, `${n}: ${times(n).total}`);
});
test("이름 다듬기와 조사", () => {
  assert.equal(short("오징어 게임 (2021년 드라마)", 10), "오징어 게임");
  assert.equal(josa("랙돌", "은", "는"), "랙돌은");
  assert.equal(josa("비숑 프리제", "이", "가"), "비숑 프리제가");
  assert.equal(josa("CU", "와", "과"), "CU과".replace("과", "과"));
  assert.equal(josa("EV3", "이", "가"), "EV3이");
  assert.equal(lineup(topic()).length, 4);
});
test("질문 하나로 달리면 그 질문의 기록만 쓴다", () => {
  const t = topic(),
    list = solos(t);
  assert.deepEqual(
    list.map((q) => q.slug),
    ["ask-1", "ask-2", "ask-3"],
    "부른 이름이 둘뿐인 질문은 경기가 되지 않는다",
  );
  for (const q of list) {
    const m = makeMatch(t, undefined, q.slug)!;
    assert.equal(m.legs.length, 1);
    assert.equal(m.asked, q.asked);
    m.run.forEach((r, i) => assert.equal(m.total[i], sum(q.calls[t.runners.findIndex((x) => x.slug === r.slug)]!)));
    assert.equal(m.time.total, times(1, true).total);
    const { title, desc } = postText(m, "https://example.test");
    assert.ok(title.includes(q.text) && title.includes(`${q.asked}번 물었다`));
    assert.ok(desc.includes(`/ko-kr/q/${q.slug}`) && desc.includes(`https://example.test/q/${q.slug}`));
    assert.ok(desc.includes("출처: GenRank.com"));
  }
  assert.equal(makeMatch(t, undefined, "없는-질문"), null);
});
test("똑같이 불린 이름은 하나만 앞섰다고 하지 않는다", () => {
  const n = AIS.length,
    t = toTopic(rankings("a", "2026-12-27"), cut(results(["ask-0"], { "ask-0": [1, 4, 4, 0, 0, 0, 0, 0] }))),
    m = makeMatch(t, undefined, "ask-0")!,
    all = facts(m);
  assert.equal(m.mostCalled.length, 2);
  assert.ok(all[0]!.text.includes("나래와 다솜") && all[0]!.text.includes(`${4 * n}번`));
  assert.ok(all.every((f) => !/앞섰다/.test(f.text)));
});
test("영어와 숫자 뒤의 조사는 읽는 소리를 따른다", () => {
  for (const [w, x] of [
    ["TVING", "TVING이"],
    ["KT", "KT가"],
    ["LG유플러스와 KT", "LG유플러스와 KT가"],
    ["Disney+", "Disney+가"],
    ["갤럭시 S26", "갤럭시 S26이"],
    ["ChatGPT", "ChatGPT가"],
  ] as const)
    assert.equal(josa(w, "이", "가"), x);
});
