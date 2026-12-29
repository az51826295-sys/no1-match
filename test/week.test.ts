/** 일주일 편성표와 달력 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { rowsOf, sitemap, weekPage } from "../src/pages.ts";
import { cut, toTopic } from "../src/genrank.ts";
import type { Topic } from "../src/plan.ts";
import { toCard, type Card, type Index } from "../src/store.ts";
import { GROUPS, TOPICS, themePath } from "../src/topics.ts";
import { feed, schedule, themes } from "../src/week.ts";
import { rankings, results, TABLE } from "./sample.ts";

const DAY = 86_400_000,
  origin = "https://example.test",
  now = Date.parse("2026-12-30T01:00:00Z");
/** 종목마다 질문 이름만 다른 기록 서른 벌 */
const topics = (week: string): Topic[] =>
  TOPICS.map((key, i) => {
    const asks = Array.from({ length: 3 + (i % 4) }, (_, k) => `${key}-${k + 1}`),
      calls = Object.values(TABLE),
      table = Object.fromEntries(asks.map((slug, k) => [slug, calls[(i + k) % calls.length]!]));
    return toTopic(rankings(key, week), cut(results(asks, table, week)));
  });
const indexOf = (list: Topic[]): Index => ({ cards: list.map((t) => toCard(t)!) });
const first = topics("2026-12-27"),
  index = indexOf(first);

test("평일은 질문 하나, 주말은 종목 전체로 일곱 편", () => {
  const l = schedule(index);
  assert.equal(l.length, 7);
  assert.deepEqual(
    l.map((s) => s.slug !== null),
    [true, true, true, true, true, false, false],
  );
  assert.deepEqual([l[0]!.date, l[6]!.date], ["2026-12-28", "2027-01-03"]);
  assert.equal(new Set(l.slice(0, 5).map((s) => s.key)).size, 5, "평일은 서로 다른 종목");
  assert.deepEqual(schedule(index), l, "같은 기록이면 늘 같은 편성표");
});
test("채널 성격을 고르면 그 묶음 안에서만 고른다", () => {
  for (const g of GROUPS) {
    const l = schedule(index, g.name);
    assert.equal(l.length, 7, g.name);
    for (const s of l) assert.ok((g.keys as readonly string[]).includes(s.key), `${g.name}: ${s.key}`);
  }
  assert.equal(new Set(themes.map(themePath)).size, themes.length);
});
test("지난주에 나온 질문은 이번 주에 다시 나오지 않는다", () => {
  let last: string[] = [];
  for (let w = 0; w < 12; w++) {
    const week = new Date(Date.parse("2026-12-27") + w * 7 * DAY).toISOString().slice(0, 10),
      l = schedule({ cards: index.cards.map((c): Card => ({ ...c, week })) }).flatMap((s) => s.slug ?? []);
    assert.equal(l.length, 5);
    assert.ok(!l.some((x) => last.includes(x)), week);
    last = l;
  }
});
test("다른 편성은 겹치지 않는 다른 일곱 편", () => {
  const a = schedule(index).slice(0, 5),
    b = schedule(index, null, 1).slice(0, 5);
  assert.ok(!a.some((x) => b.some((y) => y.slug === x.slug)));
});
test("편성표 화면에 날짜·출처·올릴 글이 모두 있다", () => {
  const rows = rowsOf(schedule(index), new Map(first.map((t) => [t.key, t]))),
    h = weekPage({ rows, index, theme: null, turn: 0, origin, now });
  assert.equal(rows.length, 7);
  assert.equal(h.match(/data-slot=/g)!.length, 7);
  assert.equal(h.match(/data-take checked/g)!.length, 5, "오늘(수요일)부터 다섯 편이 골라져 있다");
  assert.ok(h.includes("2026년 12월 27일 에디션") && !h.includes("undefined") && !h.includes("NaN"));
  for (const r of rows)
    assert.ok(h.includes(r.slot.slug ? `/ko-kr/q/${r.slot.slug}` : `/ko-kr/c/${r.slot.key}`), r.slot.key);
  const late = weekPage({ rows, index, theme: null, turn: 0, origin, now: Date.parse("2027-01-08T01:00:00Z") });
  assert.equal(late.match(/data-take checked/g)!.length, 7, "날이 다 지났으면 모두 골라 둔다");
  assert.match(late, /새 에디션을 아직 받지 못했습니다/);
  assert.match(sitemap(origin, index), /<loc>https:\/\/example\.test\/week<\/loc>/);
});
test("달력은 날마다 한 일정, 한 줄은 75바이트까지, 한국 시각", () => {
  const rows = rowsOf(schedule(index), new Map(first.map((t) => [t.key, t]))),
    f = feed({ rows, theme: "먹을거리", hour: 19, origin, now });
  assert.equal(f.match(/BEGIN:VEVENT/g)!.length, 7);
  assert.match(f, /DTSTART:20261228T100000Z/);
  assert.match(feed({ rows, theme: null, hour: 7, origin, now }), /DTSTART:20261227T220000Z/);
  for (const line of f.split("\r\n")) assert.ok(new TextEncoder().encode(line).length <= 75, line);
  const whole = f.replace(/\r\n /g, "");
  assert.ok(whole.includes("출처: GenRank.com") && whole.includes("제목\\n"));
  assert.equal(new Set(f.match(/UID:[^\r]+/g)).size, 7);
  assert.ok(!/[^\\],/.test(whole.match(/SUMMARY:[^\r]+/g)!.join("\n")), "쉼표는 막아서 적는다");
});
