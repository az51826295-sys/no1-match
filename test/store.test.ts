/** 새 에디션을 한 걸음씩 받아 오는 길. 진짜 API 는 부르지 않는다 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ApiError, connect, finishedWeek, type Get } from "../src/genrank.ts";
import { calendar, home, nextMonday, oops, runnerPage, sitemap, topicPage } from "../src/pages.ts";
import { readIndex, readState, readTopic, step, type Store } from "../src/store.ts";
import { TOPICS } from "../src/topics.ts";
import { questions, rankings, results, runs, TABLE } from "./sample.ts";

const MIN = 60_000,
  T0 = Date.parse("2026-12-28T00:00:00Z");
function memory(): Store & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    get: async (k: string) => JSON.parse(map.get(k) ?? "null"),
    put: async (k: string, v: string) => void map.set(k, v),
  } as never;
}
function api(week: string, left = 900): Get & { calls: string[] } {
  const calls: string[] = [];
  const get = async (path: string, q: Record<string, string> = {}) => {
    calls.push(path);
    const key = path.split("/")[2]!;
    const body =
      path === "/runs"
        ? runs([week, "completed"])
        : path.endsWith("/rankings")
          ? rankings(key, week)
          : path.endsWith("/questions")
            ? questions(4)
            : results(q.slugs!.split(","), TABLE, week);
    return { body, left };
  };
  return Object.assign(get, { calls }) as never;
}
async function run(kv: Store, get: Get, steps: number, from = T0) {
  const notes: string[] = [];
  for (let i = 0; i < steps; i++) notes.push(await step(kv, get, from + i * 2 * MIN));
  return notes;
}

test("아직 도는 주는 새 에디션으로 치지 않는다", () => {
  assert.equal(finishedWeek(runs(["2027-01-03", "running"], ["2026-12-27", "completed"])), "2026-12-27");
  assert.equal(finishedWeek({ runs: [] }), null);
});
test("빈 창고에서 시작해 종목 서른을 모두 채운다", async () => {
  const kv = memory(),
    get = api("2026-12-27"),
    notes = await run(kv, get, 1 + TOPICS.length * 4 + 3);
  assert.match(notes[0]!, /^새 에디션 2026-12-27/);
  assert.equal(notes.at(-1), "모두 최신");
  const index = await readIndex(kv);
  assert.deepEqual(
    index.cards.map((c) => c.key),
    [...TOPICS],
  );
  assert.ok(index.cards.every((c) => c.week === "2026-12-27" && c.run.length === 4));
});
test("한 걸음에 GenRank.com 을 두 번 넘게 부르지 않는다", async () => {
  const kv = memory(),
    get = api("2026-12-27");
  let seen = 0;
  for (let i = 0; i < 40; i++) {
    await step(kv, get, T0 + i * 2 * MIN);
    assert.ok(get.calls.length - seen <= 2);
    seen = get.calls.length;
  }
});
test("새 에디션이 나오면 종목째 갈아 끼우고, 그동안은 지난 기록이 온전히 남는다", async () => {
  const kv = memory();
  await run(kv, api("2026-12-27"), 130);
  const next = Date.parse("2027-01-03T14:00:00Z"),
    get = api("2027-01-03");
  await step(kv, get, next);
  let mixed = false;
  for (let i = 1; i < 130; i++) {
    await step(kv, get, next + i * 2 * MIN);
    const t = (await readTopic(kv, TOPICS[0]!))!;
    assert.ok(["2026-12-27", "2027-01-03"].includes(t.week));
    assert.equal(t.to, t.week, "순위와 횟수가 같은 주의 것이다");
    mixed ||= new Set((await readIndex(kv)).cards.map((c) => c.week)).size > 1;
  }
  assert.ok(mixed);
  assert.ok((await readIndex(kv)).cards.every((c) => c.week === "2027-01-03"));
});
test("다 받은 뒤에는 여섯 시간에 한 번만 물어본다", async () => {
  const kv = memory();
  await run(kv, api("2026-12-27"), 130);
  const get = api("2026-12-27");
  await run(kv, get, 30 * 12, T0 + 130 * 2 * MIN);
  assert.ok(get.calls.length <= 3, String(get.calls.length));
});
test("429 를 받으면 적힌 시간만큼 쉬고, 기록은 그대로 둔다", async () => {
  const kv = memory();
  await run(kv, api("2026-12-27"), 9);
  const before = kv.map.get("index");
  let n = 0;
  const busy: Get = async () => {
    n++;
    throw new ApiError(429, "RATE_LIMITED", 1200);
  };
  assert.match(await step(kv, busy, T0 + 60 * MIN), /429/);
  assert.equal(await step(kv, busy, T0 + 70 * MIN), "쉬는 중");
  assert.equal(n, 1);
  assert.equal(kv.map.get("index"), before);
  assert.ok((await readState(kv)).pause >= T0 + 80 * MIN);
});
test("남은 횟수가 바닥나기 전에 스스로 쉰다", async () => {
  const kv = memory();
  await step(kv, api("2026-12-27", 10), T0);
  assert.equal(await step(kv, api("2026-12-27", 10), T0 + 2 * MIN), "쉬는 중");
});
test("키는 머리글로만 나가고 오류 글에 새지 않는다", async () => {
  let url = "",
    auth = "";
  const get = connect("비밀-열쇠", (async (u: string, o: RequestInit) => {
    url = u;
    auth = (o.headers as Record<string, string>).authorization!;
    return new Response(JSON.stringify({ code: "BAD" }), { status: 401 });
  }) as never);
  await assert.rejects(get("/runs"), (e: Error) => !e.message.includes("비밀"));
  assert.ok(!url.includes("비밀") && auth.includes("비밀"));
});
test("화면마다 처음 HTML 에 내용·출처·근거 링크가 들어 있다", async () => {
  const kv = memory();
  await run(kv, api("2026-12-27"), 130);
  const index = await readIndex(kv),
    topic = (await readTopic(kv, TOPICS[0]!))!,
    base = { origin: "https://example.test", now: T0, index };
  for (const h of [
    home({ ...base, topic }),
    topicPage({ ...base, topic }),
    runnerPage({ ...base, topics: [topic], slug: "runner-1" }),
  ]) {
    assert.match(h, /<title>[^<]{8,}<\/title>/);
    assert.match(h, /name="description" content="[^"]{40,}"/);
    assert.ok(
      h.includes('rel="canonical"') &&
        h.includes("og:image") &&
        h.includes("2026년 12월 27일") &&
        h.includes("https://www.genrank.com/ko-kr/"),
    );
    assert.ok(!h.includes("undefined") && !h.includes("NaN") && !h.includes("noindex"));
  }
  const t = topicPage({ ...base, topic });
  for (const q of topic.asks) assert.ok(t.includes(`/q/${q.slug}`));
  for (const r of topic.runners) assert.ok(t.includes(`/e/${r.slug}`) && t.includes(`/r/${r.slug}`));
  assert.match(
    topicPage({ ...base, topic, now: Date.parse("2027-01-06T00:00:00Z") }),
    /새 에디션을 아직 받지 못했습니다/,
  );
  assert.match(sitemap("https://example.test", index), /<loc>https:\/\/example\.test\/t\/animals-dogs<\/loc>/);
  assert.ok(oops({ origin: "https://example.test", path: "/x", title: "a", text: "b", index }).includes("noindex"));
});
test("이상한 이름이 와도 화면이 깨지지 않는다", async () => {
  const kv = memory();
  await run(kv, api("2026-12-27"), 6);
  const t = (await readTopic(kv, TOPICS[0]!))!;
  t.runners[0]!.name = `<img src=x onerror=1>"'`;
  const h = topicPage({ topic: t, index: await readIndex(kv), origin: "https://example.test", now: T0 });
  assert.ok(!h.includes("<img src=x"));
});
test("달력은 다음 월요일 아침 9시(한국)", () => {
  assert.equal(new Date(nextMonday(T0)).toISOString(), "2027-01-04T00:00:00.000Z");
  assert.equal(new Date(nextMonday(Date.parse("2027-01-03T10:00:00Z"))).toISOString(), "2027-01-04T00:00:00.000Z");
  assert.match(calendar("https://example.test", T0), /RRULE:FREQ=WEEKLY;BYDAY=MO/);
});

test("받는 도중에 새 에디션이 나오면 순위와 횟수를 섞지 않고 다시 받는다", async () => {
  const kv = memory(),
    old = api("2026-12-27"),
    fresh = api("2027-01-03");
  await run(kv, old, 2);
  const notes = await run(kv, fresh, 4, T0 + 4 * MIN);
  assert.ok(
    notes.some((n) => /도중에 주가 바뀜/.test(n)),
    notes.join(" / "),
  );
  assert.equal(await readTopic(kv, TOPICS[0]!), null);
  await run(kv, fresh, 40, T0 + 20 * MIN);
  const t = (await readTopic(kv, TOPICS[0]!))!;
  assert.equal(t.week, "2027-01-03");
  assert.equal(t.to, "2027-01-03");
});
test("질문 목록이 없는 옛 줄은 창고 기록으로 다시 적고, 그때 GenRank.com 은 부르지 않는다", async () => {
  const kv = memory();
  await run(kv, api("2026-12-27"), 130);
  const index = await readIndex(kv),
    whole = structuredClone(index);
  for (const c of index.cards.slice(0, 3)) delete c.shorts;
  await kv.put("index", JSON.stringify(index));
  const get = api("2026-12-27"),
    notes = await run(kv, get, 5, T0 + 131 * 2 * MIN);
  assert.equal(notes.filter((n) => n.includes("다시 적음")).length, 3);
  assert.equal(get.calls.length, 0);
  assert.deepEqual(await readIndex(kv), whole);
});
