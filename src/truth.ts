/**
 * 뛰어서 알아내는 사실 하나. 뛰기 전에는 문제로, 뛰고 나면 근거와 함께 보여 준다.
 * 순위표만 봐서는 안 보이고, 질문별 횟수를 더하거나 하나씩 떼어 1위 옆에 놓아야 나온다.
 *
 *   sum = 질문을 모두 더하면 제일 많이 불린 이름이 1위가 아니다
 *   one = 1위가 다른 이름에게 크게 밀리는 질문이 있다
 *   top = 둘 다 아니면, 이 기록에서 제일 센 이야깃거리를 그대로 쓴다
 */
import { facts, josa, makeMatch, short, type Ask, type Topic } from "./plan.ts";

/** slug 가 없으면 GenRank.com 에 자기 쪽이 없는 이름이다 */
export type Named = { name: string; slug: string };
/** 근거 한 줄: 질문 하나에서 정답(a)과 견줄 이름(b)이 불린 횟수 */
export type Row = { slug: string; text: string; asked: number; a: number; b: number };
export type Truth = {
  kind: "sum" | "one" | "top";
  /** 제일 많이 불린 이름 */ a: Named;
  /** 견줄 이름. top 이 아니면 발표된 1위다 */ b: Named;
  /** 발표된 1위 */ king: Named;
  /** 알아낸 사실 한 문장 */ say: string;
  /** 비슷한 이름(스탠다드 푸들)이 따로 불려 더하지 않은 종목 */ kin: boolean;
  /** 고를 이름들. 정답이 어디 있는지 티가 나지 않게 가나다순 */ picks: Named[];
  /** 문제 위에 붙는 말 */ hint: string;
  ask: string;
  rows: Row[];
  /** 차이가 제일 큰 질문 */ key: Row;
  total: { a: number; b: number } | null;
};
const add = (l: readonly number[]) => l.reduce((a, b) => a + b, 0);

export function truth(t: Topic): Truth | null {
  const one = t.runners.findIndex((r) => r.rank === 1),
    king = t.runners[one];
  if (!king) return null;
  const b: Named = { name: short(king.name, 14), slug: king.slug },
    at = (q: Ask, slug: string) => {
      const i = t.runners.findIndex((r) => r.slug === slug);
      return i >= 0 ? add(q.calls[i]!) : (q.top.find((x) => x.slug === slug)?.calls ?? null);
    },
    sums = t.runners.map((_, i) => add(t.asks.map((q) => add(q.calls[i]!)))),
    named = (x: Named): Named => ({ name: short(x.name, 14), slug: x.slug }),
    build = (x: Omit<Truth, "picks" | "key" | "king">, c: Named): Truth | null => {
      const picks = [x.a, x.b, named(c)];
      /* 줄인 이름이 겹치면 문제가 되지 않는다 */
      if (new Set(picks.map((p) => p.name)).size < 3) return null;
      picks.sort((p, q) => p.name.localeCompare(q.name, "ko"));
      return { ...x, king: b, picks, key: [...x.rows].sort((p, q) => q.a - q.b - (p.a - p.b))[0]! };
    };

  const loud = t.loud[0],
    kin = t.asks.some((q) => q.kin.includes(one)),
    i = t.runners.findIndex((r) => r.slug === loud?.slug);
  if (loud && i >= 0 && i !== one && loud.calls > sums[one]!) {
    const c = t.loud.find((x) => x.slug !== loud.slug && x.slug !== king.slug && x.calls < loud.calls);
    const rows = t.asks
      .map((q): Row => ({ slug: q.slug, text: q.text, asked: q.asked, a: at(q, loud.slug)!, b: at(q, king.slug)! }))
      .filter((r) => r.a + r.b > 0)
      .sort((x, y) => y.a - y.b - (x.a - x.b));
    const a = named(loud),
      total = { a: loud.calls, b: sums[one]! },
      made =
        c &&
        build(
          {
            kind: "sum",
            a,
            b,
            say: `제일 많이 불린 건 ${a.name} ${total.a}번. 그런데 발표된 1위는 ${total.b}번 불린 ${b.name}.`,
            kin,
            hint: `${t.title}, 질문 ${t.asks.length}개를 모두 더해서`,
            ask: "AI가 제일 많이 부른 이름은?",
            rows,
            total,
          },
          c,
        );
    if (made) return made;
  }

  /* 1위도 불리기는 한 질문에서 밀린 것이 더 뜻밖이다. 아예 다른 갈래를 물은 질문일 수 있으므로 0번은 뒤로 미룬다 */
  const wide = (q: Ask) => q.calls.filter((x) => add(x) > 0).length * 2 >= t.runners.length;
  const found = t.asks
    .flatMap((q) => {
      const [x, y] = q.top,
        own = add(q.calls[one]!);
      if (!x || x.slug === king.slug || x.calls === y?.calls || x.calls <= own || q.kin.includes(one)) return [];
      return [{ q, x, own, score: x.calls - own + (own ? 10 : 0) + (wide(q) ? 10 : 0) }];
    })
    .sort((x, y) => y.score - x.score);
  for (const { q, x, own } of found) {
    const c =
      q.top.find((z) => z.slug !== x.slug && z.slug !== king.slug) ??
      t.runners.find((r, k) => r.slug !== x.slug && k !== one && add(q.calls[k]!) < x.calls);
    if (!c) continue;
    const k = t.runners.findIndex((r) => r.slug === x.slug),
      a = named(x),
      made = build(
        {
          kind: "one",
          a,
          b,
          say: `1위는 ${b.name}. 그런데 이 질문에서는 ${josa(a.name, "이", "가")} ${x.calls}번, ${josa(b.name, "은", "는")} ${own}번.`,
          kin: false,
          hint: `“${q.text}”`,
          ask: "이 질문에 AI가 제일 많이 부른 이름은?",
          rows: [{ slug: q.slug, text: q.text, asked: q.asked, a: x.calls, b: own }],
          total: k >= 0 ? { a: sums[k]!, b: sums[one]! } : null,
        },
        c,
      );
    if (made) return made;
  }

  const m = makeMatch(t),
    less = t.runners.filter((_, k) => k !== one && sums[k]! < sums[one]!);
  if (!m || less.length < 2 || sums.some((n) => n > sums[one]!)) return null;
  const rival = less[0]!;
  return build(
    {
      kind: "top",
      a: b,
      b: named(rival),
      say: `${facts(m)[0]!.text}.`,
      kin,
      hint: `${t.title}, 질문 ${t.asks.length}개를 모두 더해서`,
      ask: "AI가 제일 많이 부른 이름은?",
      rows: t.asks.map((q) => ({
        slug: q.slug,
        text: q.text,
        asked: q.asked,
        a: add(q.calls[one]!),
        b: at(q, rival.slug)!,
      })),
      total: { a: sums[one]!, b: sums[t.runners.indexOf(rival)]! },
    },
    less[1]!,
  );
}
