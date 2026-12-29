/**
 * 기록 창고(Cloudflare KV)와 새 에디션 받기.
 *
 * 무료 서버는 한 번에 10ms 만 셈할 수 있어서, 크론이 2분마다 깨어나 한 걸음씩만 한다.
 *   1. 새 에디션이 나왔나 본다 (GET /runs)
 *   2. 낡은 종목 하나를 골라 순위와 질문 목록을 받는다
 *   3. 질문 셋씩 결과를 받아 필요한 숫자만 남긴다
 *   4. 다 모이면 종목 하나를 통째로 갈아 끼운다
 * 그래서 화면은 언제나 "지난 에디션 그대로" 아니면 "새 에디션 전부"이고, 반쯤 섞인 기록은 나오지 않는다.
 */
import {
  activeSlugs,
  ApiError,
  ASKS,
  connect,
  cut,
  finishedWeek,
  RUNNERS,
  toTopic,
  type Cut,
  type Get,
  type Questions,
  type Rankings,
  type Results,
  type Runs,
} from "./genrank.ts";
import { facts, makeMatch, solos, type Fact, type Topic } from "./plan.ts";
import { TOPICS } from "./topics.ts";

export type Store = Pick<KVNamespace, "get" | "put">;

/** 목록에 쓰는 종목 한 줄 */
export type Card = {
  key: string;
  name: string;
  title: string;
  week: string;
  prevWeek: string | null;
  ais: number;
  asks: number;
  asked: number;
  fact: Fact & { ask?: string };
  /** 기본 선수 넷. at = 결승선에 온 거리(0~1) */
  run: { slug: string; name: string; rank: number; at: number }[];
  runners: { slug: string; name: string; full: string; rank: number }[];
  /** 질문 하나로도 달릴 수 있는 질문들. 예전에 적은 줄에는 없다 */
  shorts?: { slug: string; text: string; fact: string; score: number }[];
  /** 발표된 1위가 한 번도 안 불린 질문 */
  zero: { name: string; slug: string; ask: string; asked: number } | null;
  /** 모든 이름을 통틀어 제일 많이 불렸는데 1위는 아닌 이름 */
  most: { name: string; slug: string; calls: number; first: string; firstCalls: number } | null;
};
export type Index = { cards: Card[] };
export type State = {
  /** 측정이 끝난 가장 최근 에디션 */ week: string | null;
  checked: number;
  /** 이때까지 쉰다 */ pause: number;
  /** 새 에디션이 아직 없거나 받지 못한 종목은 이때 뒤에 다시 */ later: Record<string, number>;
  job: { key: string; rank: Rankings; todo: string[]; cuts: Cut[] } | null;
  note: string;
};

const MIN = 60_000,
  HOUR = 60 * MIN,
  DAY = 24 * HOUR;
/** 한 번에 묻는 질문 수 */
const BITE = 3;
/** 오늘 남은 횟수가 이 아래면 내일까지 쉰다 */
const RESERVE = 15;
/** GenRank.com 의 한 주는 일요일 0시(한국 시각)에 시작한다 */
export const weekStart = (week: string) => Date.parse(`${week}T00:00:00+09:00`);
const EMPTY: State = { week: null, checked: 0, pause: 0, later: {}, job: null, note: "" };

export const readTopic = (kv: Store, key: string) => kv.get<Topic>(`t:${key}`, "json");
export const readIndex = async (kv: Store): Promise<Index> => (await kv.get<Index>("index", "json")) ?? { cards: [] };
export const readState = async (kv: Store): Promise<State> => ({ ...EMPTY, ...(await kv.get<State>("state", "json")) });

export function toCard(t: Topic): Card | null {
  const m = makeMatch(t);
  if (!m) return null;
  const all = facts(m),
    first = m.run[m.champion]!,
    zero = first.rank === 1 ? all.find((f) => f.kind === "zero" && f.score >= 480) : undefined,
    ask = (slug?: string) => t.asks.find((q) => q.slug === slug)?.text,
    last = m.at.at(-1)!;
  const text = ask(all[0]!.slug),
    loud = t.loud[0],
    one = t.runners.findIndex((r) => r.rank === 1),
    oneCalls = t.asks.reduce((a, q) => a + (q.calls[one] ?? []).reduce((x, y) => x + y, 0), 0);
  return {
    key: t.key,
    name: t.name,
    title: t.title,
    week: t.week,
    prevWeek: t.prevWeek,
    ais: t.ais.length,
    asks: m.legs.length,
    asked: m.asked,
    fact: { ...all[0]!, ...(text ? { ask: text } : {}) },
    run: m.run.map((r, i) => ({ slug: r.slug, name: r.name, rank: r.rank, at: Math.round(last[i]! * 1000) / 1000 })),
    runners: t.runners.map(({ slug, name, full, rank }) => ({ slug, name, full, rank })),
    shorts: solos(t).map((q) => {
      const f = facts(makeMatch(t, undefined, q.slug)!)[0]!;
      return { slug: q.slug, text: q.text, fact: f.text, score: f.score };
    }),
    zero: zero
      ? {
          name: first.name,
          slug: zero.slug!,
          ask: ask(zero.slug)!,
          asked: t.asks.find((q) => q.slug === zero.slug)!.asked,
        }
      : null,
    most:
      loud && one >= 0 && loud.slug !== t.runners[one]!.slug && loud.calls > oneCalls
        ? { ...loud, first: t.runners[one]!.name, firstCalls: oneCalls }
        : null,
  };
}

export async function putTopic(kv: Store, t: Topic): Promise<boolean> {
  const card = toCard(t);
  if (!card) return false;
  await kv.put(`t:${t.key}`, JSON.stringify(t));
  const index = await readIndex(kv),
    cards = new Map(index.cards.map((c) => [c.key, c]));
  cards.set(t.key, card);
  await kv.put("index", JSON.stringify({ cards: TOPICS.flatMap((k) => cards.get(k) ?? []) } satisfies Index));
  return true;
}

/** 다음에 볼 때까지 둘 틈. 새 에디션이 나올 때가 지났으면 자주, 아니면 드물게 */
const gap = (s: State, now: number) => (!s.week || now >= weekStart(s.week) + 7 * DAY ? HOUR : 6 * HOUR);

/** 크론 한 걸음. 무엇을 했는지 한 줄로 돌려준다 */
export async function step(kv: Store, get: Get, now = Date.now()): Promise<string> {
  const s = await readState(kv);
  if (now < s.pause) return "쉬는 중";
  const save = async (change: Partial<State>, note: string) => {
    await kv.put("state", JSON.stringify({ ...s, ...change, note }));
    return note;
  };
  const tired = (left: number): Partial<State> => (left < RESERVE ? { pause: now + 6 * HOUR } : {}),
    rest = (left: number) => (Number.isFinite(left) ? ` · 남은 횟수 ${left}` : "");
  try {
    if (!s.job && now - s.checked >= gap(s, now)) {
      const { body, left } = await get<Runs>("/runs"),
        week = finishedWeek(body);
      return save(
        { week: week ?? s.week, checked: now, ...tired(left) },
        (week && week !== s.week ? `새 에디션 ${week}` : "새 에디션 없음") + rest(left),
      );
    }
    if (s.job) {
      const { key, rank, todo, cuts } = s.job;
      if (todo.length) {
        const { body, left } = await get<Results>("/questions/results", { slugs: todo.slice(0, BITE).join(",") });
        return save(
          { job: { key, rank, todo: todo.slice(BITE), cuts: [...cuts, ...cut(body)] }, ...tired(left) },
          `${key} 질문 ${Math.min(BITE, todo.length)}개` + rest(left),
        );
      }
      /* 순위를 받은 뒤에 새 에디션이 나와 버렸으면, 섞지 않고 처음부터 다시 받는다 */
      const to = cuts
        .map((q) => q.to)
        .sort()
        .at(-1);
      if (to && to !== rank.week_start)
        return save({ job: null, checked: 0, later: { ...s.later, [key]: now + 10 * MIN } }, `${key} 도중에 주가 바뀜`);
      const ok = await putTopic(kv, toTopic(rank, cuts)),
        fresh = ok && rank.week_start >= (s.week ?? "");
      return save(
        { job: null, later: { ...s.later, [key]: fresh ? 0 : now + 6 * HOUR } },
        `${key} ${ok ? `${rank.week_start} 에디션으로 바꿈` : "기록이 모자라 그대로 둠"}`,
      );
    }
    if (!s.week) return "아직 에디션을 모름";
    const have = new Map((await readIndex(kv)).cards.map((c) => [c.key, c.week])),
      key = TOPICS.find((k) => (have.get(k) ?? "") < s.week! && (s.later[k] ?? 0) <= now);
    if (!key) {
      /* 목록 줄의 모양이 바뀌었으면, 이미 받아 둔 기록으로 하나씩 다시 적는다. GenRank.com 은 부르지 않는다 */
      const old = (await readIndex(kv)).cards.find((c) => !c.shorts),
        topic = old && (await readTopic(kv, old.key));
      return topic && (await putTopic(kv, topic)) ? `${topic.key} 줄 다시 적음` : "모두 최신";
    }
    const rank = await get<Rankings>(`/categories/${key}/rankings`, { limit: String(RUNNERS) }),
      asks = await get<Questions>(`/categories/${key}/questions`, { limit: "60" });
    return save(
      { job: { key, rank: rank.body, todo: activeSlugs(asks.body).slice(0, ASKS), cuts: [] }, ...tired(asks.left) },
      `${key} 시작` + rest(asks.left),
    );
  } catch (e) {
    /* 막히면 잠깐 쉬고 다시. 화면에는 지난 에디션이 그대로 남는다 */
    const wait = e instanceof ApiError && e.status === 429 ? Math.max(e.retryAfter * 1000, 5 * MIN) : 10 * MIN,
      gone = e instanceof ApiError && e.status === 404;
    return save(
      gone && s.job ? { job: null, later: { ...s.later, [s.job.key]: now + DAY } } : { pause: now + wait },
      e instanceof Error ? e.message.slice(0, 120) : "알 수 없는 오류",
    );
  }
}

export const refresh = (env: { DATA: KVNamespace; GENRANK_API_KEY?: string }) =>
  env.GENRANK_API_KEY ? step(env.DATA, connect(env.GENRANK_API_KEY)) : Promise.resolve("키가 없어 쉼");
