/**
 * GenRank.com API v2 (https://www.genrank.com/api/v2/docs.md). 서버에서만 부른다.
 * 쓰는 길은 넷:
 *   GET /runs                          새 에디션 측정이 끝났나
 *   GET /categories/{key}/rankings     발표된 순위와 지난주 순위
 *   GET /categories/{key}/questions    그 순위를 만든 질문들
 *   GET /questions/results?slugs=      질문마다 AI 별로 이름이 나온 횟수(최근 4주)
 */
import { ko, topicTitle } from "./names.ts";
import { plainName, type Ask, type Judge, type Runner, type Topic } from "./plan.ts";

export const SITE = "https://www.genrank.com/ko-kr";
export const RUNNERS = 8;
/** 한 종목에서 읽는 질문 수의 끝. 한꺼번에 물어도 질문 하나를 한 번으로 세기 때문에 둔다 */
export const ASKS = 12;

export type Runs = {
  runs: {
    week_start: string;
    scope: string;
    status: "running" | "completed" | "failed";
    questions_completed: number;
  }[];
};
export type Rankings = {
  category: { key: string; name_ko: string };
  week_start: string;
  previous_week: string | null;
  rankings: { id: string; slug: string; name: string; rank: number; previous_rank: number | null }[];
};
export type Questions = {
  questions: { slug: string; text: string; status: "active" | "retired"; region_id: string | null }[];
  total: number;
};
export type Results = {
  results: {
    question: { slug: string; text: string };
    week_start: string;
    models: { model_id: string; name: string; weight: number }[];
    cells_4w: {
      from_week: string;
      to_week: string;
      cells: { model_id: string; trials: number; mentions: number; entity_id: string }[];
    };
    entities: { id: string; slug: string; name: string }[];
  }[];
  missing: string[];
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly retryAfter: number,
  ) {
    super(`GenRank.com ${status} ${code}`);
  }
}
/** 답과 함께 오늘·이번 달에 남은 횟수도 돌려준다. 다 쓰기 전에 스스로 쉬려고 */
export type Answer<T> = { body: T; left: number };
export type Get = <T>(path: string, query?: Record<string, string>) => Promise<Answer<T>>;

/** 키는 이 함수 안에만 있다. 화면에도, 오류 글에도 싣지 않는다 */
export function connect(key: string, fetcher: typeof fetch = (u, o) => fetch(u, o)): Get {
  return async <T>(path: string, query: Record<string, string> = {}) => {
    const url = `https://www.genrank.com/api/v2${path}?${new URLSearchParams({ language: "ko", ...query })}`;
    const r = await fetcher(url, {
      headers: { authorization: `Bearer ${key}`, accept: "application/json" },
      signal: AbortSignal.timeout(20_000),
    });
    if (!r.ok) {
      const b = (await r.json().catch(() => null)) as { code?: string } | null;
      throw new ApiError(r.status, b?.code ?? "UNKNOWN", Number(r.headers.get("retry-after")) || 60);
    }
    const left = (h: string) => Number(r.headers.get(h) ?? NaN),
      day = left("x-quota-remaining"),
      month = left("x-quota-month-remaining");
    return {
      body: (await r.json()) as T,
      left: Math.min(Number.isNaN(day) ? Infinity : day, Number.isNaN(month) ? Infinity : month),
    };
  };
}

/** 화면에 쓰는 AI 이름. GenRank.com 한국어 화면과 같은 이름이고, 모르는 것은 API 가 준 이름을 그대로 쓴다 */
export function aiName(id: string, fallback: string): string {
  if (id.startsWith("openai/")) return "ChatGPT";
  if (id.startsWith("anthropic/")) return "Claude";
  if (id.startsWith("google/")) return "Gemini";
  const known: Record<string, string> = {
    "serpapi/naver-ai-overview": "네이버 AI 브리핑",
    "serpapi/naver-ai-mode": "네이버 AI탭",
    "serpapi/google-ai-overview": "구글 AI 개요",
  };
  return known[id] ?? fallback;
}

/** 전국 측정이 끝난 가장 최근 주. 아직 도는 주는 건너뛴다 */
export function finishedWeek(r: Runs): string | null {
  const weeks = [...new Set(r.runs.map((x) => x.week_start))].sort().reverse();
  return (
    weeks.find((w) => {
      const l = r.runs.filter((x) => x.week_start === w);
      return (
        l.some((x) => x.status === "completed" && x.questions_completed > 0) && !l.some((x) => x.status === "running")
      );
    }) ?? null
  );
}

export const activeSlugs = (q: Questions): string[] =>
  q.questions.filter((x) => x.status === "active" && !x.region_id).map((x) => x.slug);

/** 질문 하나의 답에서 우리가 쓰는 것만 남긴 조각: AI 마다 몇 번 물었고, 누구를 몇 번 불렀나 */
export type Cut = {
  slug: string;
  text: string;
  from: string;
  to: string;
  models: { id: string; name: string; weight: number; trials: number }[];
  named: { id: string; slug: string; name: string; calls: Record<string, number> }[];
};
export function cut(res: Results): Cut[] {
  return res.results.map((r) => {
    const { from_week: from, to_week: to, cells } = r.cells_4w,
      trials = new Map<string, number>(),
      calls = new Map<string, Record<string, number>>();
    for (const c of cells) {
      trials.set(c.model_id, Math.max(trials.get(c.model_id) ?? 0, c.trials));
      if (c.mentions > 0) {
        const o = calls.get(c.entity_id) ?? {};
        o[c.model_id] = (o[c.model_id] ?? 0) + c.mentions;
        calls.set(c.entity_id, o);
      }
    }
    return {
      slug: r.question.slug,
      text: r.question.text,
      from,
      to,
      models: r.models.map((m) => ({
        id: m.model_id,
        name: m.name,
        weight: m.weight,
        trials: trials.get(m.model_id) ?? 0,
      })),
      named: r.entities.flatMap((e) => {
        const c = calls.get(e.id);
        return c ? [{ id: e.id, slug: e.slug, name: e.name, calls: c }] : [];
      }),
    };
  });
}

/** 순위와 질문 조각들을 종목 하나로 합친다. 아직 한 번도 안 잰 질문은 뺀다 */
export function toTopic(rank: Rankings, cuts: readonly Cut[]): Topic {
  const done = cuts.filter((q) => q.models.some((m) => m.trials > 0)),
    seen = new Map<string, Judge & { weight: number }>(),
    sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
  for (const q of done)
    for (const m of q.models)
      if (m.trials > 0 && !seen.has(m.id)) seen.set(m.id, { id: m.id, name: aiName(m.id, m.name), weight: m.weight });
  const ais = [...seen.values()].sort((a, b) => b.weight - a.weight || (a.id < b.id ? -1 : 1));
  const runners = rank.rankings.slice(0, RUNNERS).map((r): Runner => ({
    id: r.id,
    slug: r.slug,
    name: ko(r.name),
    full: r.name,
    rank: r.rank,
    prev: r.previous_rank,
  }));
  const asks = done.map((q): Ask => {
    const top = q.named
      .map((e) => ({ name: ko(e.name), slug: e.slug, calls: sum(e.calls) }))
      .sort((a, b) => b.calls - a.calls || (a.name < b.name ? -1 : 1))
      .slice(0, 3);
    return {
      slug: q.slug,
      text: q.text,
      asked: q.models.reduce((a, m) => a + m.trials, 0),
      top,
      calls: runners.map((x) => {
        const e = q.named.find((e) => e.id === x.id);
        return ais.map((a) => e?.calls[a.id] ?? 0);
      }),
      kin: runners.flatMap((x, i) => {
        const p = plainName(x.full);
        return p &&
          q.named.some((e) => {
            const o = plainName(e.name);
            return e.id !== x.id && o && (o.includes(p) || p.includes(o));
          })
          ? [i]
          : [];
      }),
    };
  });
  const all = new Map<string, Topic["loud"][number]>();
  for (const q of done)
    for (const e of q.named) {
      const o = all.get(e.id) ?? { name: ko(e.name), slug: e.slug, calls: 0 };
      o.calls += sum(e.calls);
      all.set(e.id, o);
    }
  const loud = [...all.values()].sort((a, b) => b.calls - a.calls || (a.name < b.name ? -1 : 1)).slice(0, 3),
    w = done[0];
  return {
    key: rank.category.key,
    name: rank.category.name_ko,
    title: topicTitle(rank.category.key, rank.category.name_ko),
    week: rank.week_start,
    prevWeek: rank.previous_week,
    from: w?.from ?? rank.week_start,
    to: w?.to ?? rank.week_start,
    ais: ais.map(({ id, name }) => ({ id, name })),
    asks,
    runners,
    loud,
  };
}
