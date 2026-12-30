import assert from "node:assert/strict";
import test from "node:test";
import { cut, toTopic } from "../src/genrank.ts";
import { racePage } from "../src/race-page.ts";
import { toCard } from "../src/store.ts";
import { truth } from "../src/truth.ts";
import type { Topic } from "../src/plan.ts";
import { rankings, results, TABLE } from "./sample.ts";

const base = toTopic(rankings("a", "2026-12-27"), cut(results(Object.keys(TABLE), TABLE)));
/** 질문마다 [1위, 2위, 3위]가 불린 횟수만 바꾼 종목 */
const made = (...table: number[][]): Topic => {
  const asks = table.map((row, k) => ({
      ...base.asks[k]!,
      asked: 24,
      kin: [],
      calls: base.runners.map((_, i) => base.ais.map((_, a) => (a ? 0 : (row[i] ?? 0)))),
      top: base.runners
        .map((r, i) => ({ name: r.name, slug: r.slug, calls: row[i] ?? 0 }))
        .filter((x) => x.calls)
        .sort((x, y) => y.calls - x.calls)
        .slice(0, 3),
    })),
    loud = base.runners
      .map((r, i) => ({ name: r.name, slug: r.slug, calls: table.reduce((a, row) => a + (row[i] ?? 0), 0) }))
      .sort((x, y) => y.calls - x.calls)
      .slice(0, 3);
  return { ...base, asks, loud };
};
const [first, second] = base.runners;

test("더해서 제일 많이 불린 이름이 1위가 아니면 그것이 답이고, 근거를 더하면 총합과 같다", () => {
  const x = truth(made([3, 20, 9], [18, 10, 1], [5, 9, 7]))!;
  assert.equal(x.kind, "sum");
  assert.equal(x.a.slug, second!.slug);
  assert.equal(x.king.slug, first!.slug);
  assert.deepEqual(x.total, { a: 39, b: 26 });
  assert.equal(
    x.rows.reduce((n, r) => n + r.a, 0),
    39,
  );
  assert.equal(x.key.a - x.key.b, 17);
  assert.match(x.say, /39번.*26번/);
});

test("1위가 총합도 앞서면 1위가 밀린 질문 하나를 낸다. 공동 1등인 질문은 답이 하나가 아니라서 내지 않는다", () => {
  const x = truth(made([24, 2, 1], [6, 17, 3], [15, 20, 20]))!;
  assert.equal(x.kind, "one");
  assert.deepEqual([x.key.a, x.key.b], [17, 6]);
  assert.equal(x.rows.length, 1);
});

test("고를 이름 셋은 서로 다르고 정답과 1위가 들어 있으며, 정답보다 많이 불린 이름은 없다", () => {
  for (const t of [
    made([3, 20, 9], [18, 10, 1]),
    made([24, 2, 1], [6, 17, 3]),
    made([24, 9, 5], [20, 8, 6], [22, 7, 7]),
  ]) {
    const x = truth(t)!;
    assert.equal(new Set(x.picks.map((p) => p.slug)).size, 3);
    assert.ok([x.a, x.king].every((n) => x.picks.some((p) => p.slug === n.slug)));
    const sum = (slug: string) =>
      x.kind === "one"
        ? (t.asks.find((q) => q.slug === x.key.slug)!.top.find((p) => p.slug === slug)?.calls ?? 0)
        : (t.loud.find((p) => p.slug === slug)?.calls ?? 0);
    assert.ok(x.picks.every((p) => p.slug === x.a.slug || sum(p.slug) < sum(x.a.slug)));
  }
});

test("화면의 문제에는 답이 새지 않고, 답과 근거와 원본 링크는 접힌 곳에 있다", () => {
  const t = made([3, 20, 9], [18, 10, 1], [5, 9, 7]),
    html = racePage({ topic: t, index: { cards: [toCard(t)!] }, origin: "https://x.test", now: 0, front: true })!,
    [quiz, rest] = html.slice(html.indexOf('<section class="hero')).split('<section class="proof">') as [
      string,
      string,
    ];
  assert.equal(quiz.match(/data-guess=/g)!.length, 3);
  assert.ok(!quiz.includes("39번") && !quiz.includes("data-answer"));
  assert.ok(rest.includes(`data-answer="${second!.slug}"`));
  assert.ok(rest.includes("/q/") && rest.includes("/e/"));
});
