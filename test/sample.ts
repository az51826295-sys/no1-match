/** 시험용 기록. GenRank.com 의 실제 숫자가 아니라, API 답과 같은 모양으로 지어낸 것이다 */
import type { Questions, Rankings, Results, Runs } from "../src/genrank.ts";

export const AIS = [
  ["openai/gpt-x", "GPT X", 0.4],
  ["serpapi/naver-ai-overview", "Naver", 0.3],
  ["anthropic/claude-x", "Claude X", 0.2],
  ["x-ai/grok-x", "Grok", 0.1],
] as const;
export const NAMES = ["가온", "나래", "다솜", "라온", "마루", "바름", "사랑", "아라"];
const id = (i: number) => `id-${i}`,
  slug = (i: number) => `runner-${i}`;

export const runs = (...weeks: [string, "running" | "completed"][]): Runs => ({
  runs: weeks.map(([week_start, status]) => ({
    week_start,
    status,
    scope: "national",
    questions_completed: status === "completed" ? 10 : 0,
  })),
});
export const rankings = (key: string, week: string): Rankings => ({
  category: { key, name_ko: `시험 ${key}` },
  week_start: week,
  previous_week: "2026-12-20",
  rankings: NAMES.map((name, i) => ({
    id: id(i),
    slug: slug(i),
    name,
    rank: i + 1,
    previous_rank: i === 0 ? 3 : i === 7 ? null : i + 1,
  })),
});
export const questions = (n: number): Questions => ({
  total: n + 1,
  questions: [
    ...Array.from({ length: n }, (_, q) => ({
      slug: `ask-${q}`,
      text: `시험 질문 ${q}?`,
      status: "active" as const,
      region_id: null,
    })),
    { slug: "old", text: "그만 묻는 질문", status: "retired" as const, region_id: null },
  ],
});
/** table[질문][선수] = AI 하나가 네 번 물어 부른 횟수(0~4). AI 넷이 똑같이 답했다고 친다 */
export const results = (slugs: string[], table: Record<string, number[]>, week = "2026-12-27"): Results => ({
  missing: [],
  results: slugs.map((s) => ({
    question: { slug: s, text: `시험 질문 ${s.split("-")[1]}?` },
    week_start: week,
    models: AIS.map(([model_id, name, weight]) => ({ model_id, name, weight })),
    cells_4w: {
      from_week: "2026-12-06",
      to_week: week,
      cells: AIS.flatMap(([model_id]) =>
        table[s]!.map((mentions, i) => ({ model_id, trials: 4, mentions, entity_id: id(i) })),
      ),
    },
    entities: NAMES.map((name, i) => ({ id: id(i), slug: slug(i), name })),
  })),
});
export const TABLE: Record<string, number[]> = {
  "ask-0": [4, 1, 0, 0, 0, 0, 0, 0],
  "ask-1": [0, 4, 3, 2, 1, 1, 0, 0],
  "ask-2": [2, 2, 4, 0, 0, 0, 0, 0],
  "ask-3": [1, 3, 1, 4, 0, 0, 1, 0],
};
