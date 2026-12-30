/**
 * 거실 운동회의 규칙. 화면도 소리도 여기서 정한 시각만 보고 움직인다.
 *
 *   질문 하나가 한 판                          → 세 판을 뛴다
 *   그 질문에서 제일 많이 불린 이름이 그 판의 상대 → 불린 횟수가 그 판의 결승선
 *   AI가 답에서 이름을 한 번 부르면             → 그 선수가 한 걸음
 *   내가 한 번 디디면                           → 내 선수가 한 걸음
 *   쿵 하고 디디면                              → 넘어져서 1초 동안 못 센다
 *
 * 질문이 바뀌면 상대도 결승선도 바뀐다. 횟수는 GenRank.com 기록 그대로이고, 아이가 이기게 하려고 줄이지 않는다.
 * 상대는 늘 같은 박자로 딛는다. 그래서 많이 불린 판일수록 결승선이 멀고 오래 뛴다.
 */
import { lineup, makeMatch, short, type Leg, type Match, type Topic } from "./plan.ts";

/** t = 경기 시작부터의 초 */
export type Step = { t: number; thud?: boolean };
export type Family = { name: string; steps: Step[] };
/** 상대가 한 걸음에 쓰는 초. 느린 쪽이 처음 값이다 */
export const PACES = { easy: 0.5, fast: 0.36 } as const;
export type Pace = keyof typeof PACES;
/** 한 판. goal = 결승선까지의 걸음, foe = 상대들(똑같이 불렸으면 여럿), show = 레인에 서는 이름들 */
export type Heat = { from: number; to: number; goal: number; foe: number[]; show: number[] };
/** match = AI 가 부른 이름들의 경기(시각표는 이 놀이의 것으로 바꿔 둔다) */
export type Relay = { match: Match; heats: Heat[]; pace: Pace; me: Family; before: Family | null };
export const HEATS = 3,
  /** 이보다 적게 불린 질문은 뛰기에 너무 짧아서 되도록 고르지 않는다 */ SHORT = 6,
  DOWN = 1,
  /** 판과 판 사이: 앞의 HOLD 초는 결과, 나머지는 다음 질문 소개 */ REST = 3.2,
  HOLD = 1.2;

const top = (l: Leg) => Math.max(...l.calls);
/** 질문 고르기. 이름이 충분히 불린 질문 가운데 앞선 이름이 서로 다른 것부터 고르고, 잇달아 같은 상대가 나오지 않게 늘어놓는다 */
export function pick(all: readonly Leg[]): Leg[] {
  const long = all.filter((l) => top(l) >= SHORT),
    left = [...(long.length >= HEATS ? long : all)].sort((a, b) => top(b) - top(a)),
    out: Leg[] = [],
    met = new Set<number>();
  while (out.length < HEATS && left.length) {
    const i = Math.max(
        0,
        left.findIndex((l) => l.best.every((x) => !met.has(x))),
      ),
      [l] = left.splice(i, 1) as [Leg];
    l.best.forEach((x) => met.add(x));
    out.push(l);
  }
  const orders = (l: Leg[]): Leg[][] =>
      l.length < 2 ? [l] : l.flatMap((x, i) => orders(l.filter((_, j) => j !== i)).map((o) => [x, ...o])),
    same = (o: Leg[]) => o.filter((l, i) => i && l.best.join() === o[i - 1]!.best.join()).length,
    /* 상대가 바뀌는 차례가 먼저, 그다음은 결승선이 점점 멀어지는 차례 */
    cost = (o: Leg[]) => same(o) * 1000 + o.reduce((a, l, i) => a + (i ? Math.max(0, top(o[i - 1]!) - top(l)) : 0), 0);
  return orders(out).reduce((a, b) => (cost(b) < cost(a) ? b : a));
}

export function makeRelay(topic: Topic, pace: Pace, me: Family, before: Family | null = null): Relay | null {
  const whole = makeMatch(
    topic,
    lineup(topic, 3).map((r) => r.slug),
    null,
    99,
  );
  if (!whole) return null;
  const legs = pick(whole.legs),
    total = whole.run.map((_, i) => legs.reduce((a, l) => a + l.calls[i]!, 0)),
    most = Math.max(...total),
    mostCalled = total.flatMap((n, i) => (n === most ? [i] : [])),
    start = 4.4;
  let at = start;
  const heats = legs.map((l): Heat => {
    const goal = top(l),
      from = at,
      to = from + goal * PACES[pace],
      order = whole.run.map((_, i) => i).sort((a, b) => l.calls[b]! - l.calls[a]! || a - b);
    at = to + REST;
    /* 앞사람이 있으면 그 판에서 제일 적게 불린 이름이 자리를 비켜 준다. 상대는 늘 남는다 */
    return { from, to, goal, foe: l.best, show: order.slice(0, before ? 2 : 3).sort((a, b) => a - b) };
  });
  const tape = heats.at(-1)!.to;
  return {
    match: {
      ...whole,
      legs,
      total,
      mostCalled,
      asked: legs.reduce((a, l) => a + l.asked, 0),
      skipped: whole.legs.length + whole.skipped - legs.length,
      twist: !mostCalled.includes(whole.champion),
      time: {
        start,
        leg: (tape - start) / legs.length,
        tape,
        review: tape + 2.6,
        podium: tape + 3.7,
        end: tape + 7,
        total: tape + 9.4,
      },
    },
    heats,
    pace,
    me,
    before,
  };
}

/** t 가 몇 째 판인지. 쉬는 동안은 HOLD 까지 방금 끝난 판, 그 뒤로는 다음 판이다 */
export function heatAt(r: Relay, t: number): number {
  const k = r.heats.findIndex((h) => t < h.to + HOLD);
  return k < 0 ? r.heats.length - 1 : k;
}
/** i 번 이름이 k 번째 판에서 j 번째로 불리는 때. 어느 답에서 불렸는지는 기록에 없으므로 고르게 놓는다. 상대의 마지막 걸음이 곧 결승이다 */
export const callAt = (r: Relay, i: number, k: number, j: number) => {
  const h = r.heats[k]!;
  return h.from + ((h.to - h.from) * (j + 1)) / r.match.legs[k]!.calls[i]!;
};
/** k 번째 판에서 t 까지 불린 횟수 */
export function called(r: Relay, i: number, k: number, t = Infinity): number {
  const h = r.heats[k]!,
    c = r.match.legs[k]!.calls[i]!;
  if (t >= h.to) return c;
  return Math.min(c, Math.max(0, Math.floor(((t - h.from) / (h.to - h.from)) * c + 1e-6)));
}
/** 센 걸음만 남긴다: 출발 전, 끝난 뒤, 넘어져 있는 동안의 걸음은 빠진다. 쿵 한 걸음도 세지 않는다 */
export function counted(steps: readonly Step[], from: number, to: number): { good: number[]; falls: number[] } {
  const good: number[] = [],
    falls: number[] = [];
  let up = -Infinity;
  for (const s of steps) {
    if (s.t < from || s.t >= to || s.t < up) continue;
    if (s.thud) {
      falls.push(s.t);
      up = s.t + DOWN;
    } else good.push(s.t);
  }
  return { good, falls };
}
/** 사람이 k 번째 판에서 뛴 것. 결승선을 넘으면 그 판의 걸음은 더 세지 않는다. won = 상대보다 먼저 넘었나 */
export function ran(r: Relay, f: Family, k: number): { good: number[]; falls: number[]; won: number | null } {
  const h = r.heats[k]!,
    { good, falls } = counted(f.steps, h.from, h.to),
    won = good[h.goal - 1] ?? null;
  return { good: good.slice(0, h.goal), falls: falls.filter((x) => won === null || x < won), won };
}
export type Lane = {
  name: string;
  /** 이 판에서 디딘 걸음 */ steps: number;
  who: "ai" | "before" | "me";
  /** AI 가 부른 이름이면 몇 번째 선수인지 */ run: number;
  /** 이 판의 상대 */ foe: boolean;
};
/** t 의 자리. 위 레인부터 AI 가 부른 이름들, 앞사람, 나 */
export function lanes(r: Relay, t = Infinity): Lane[] {
  const k = heatAt(r, t),
    h = r.heats[k]!,
    own = (f: Family) => ran(r, f, k).good.filter((x) => x <= t).length;
  return [
    ...h.show.map((i) => ({
      name: short(r.match.run[i]!.name, 9),
      steps: called(r, i, k, t),
      who: "ai" as const,
      run: i,
      foe: h.foe.includes(i),
    })),
    ...(r.before ? [{ name: r.before.name, steps: own(r.before), who: "before" as const, run: -1, foe: false }] : []),
    { name: r.me.name, steps: own(r.me), who: "me" as const, run: -1, foe: false },
  ];
}
export type Mark = { name: string; who: Lane["who"]; run: number; flags: number; steps: number };
export type Result = {
  /** 판마다 이겼는지 */ wins: boolean[];
  won: number;
  mine: number;
  falls: number;
  /** 마지막 판까지 가서 이긴 쪽이 정해졌다 */ decider: boolean;
  all: Mark[];
  loud: Mark;
  /** 진 판 가운데 제일 아깝게 진 판 */ near: { k: number; gap: number } | null;
};
/** 상대는 내가 못 이긴 판의 깃발을 갖는다. 앞사람은 그때 이긴 판의 깃발을 그대로 갖는다 */
export function result(r: Relay): Result {
  const hs = r.heats.map((_, k) => k),
    mine = hs.map((k) => ran(r, r.me, k)),
    wins = mine.map((x) => x.won !== null),
    old = r.before ? hs.map((k) => ran(r, r.before!, k)) : [],
    sum = (l: { good: number[] }[]) => l.reduce((a, x) => a + x.good.length, 0),
    ai = r.match.run.map((x, i): Mark => ({
      name: short(x.name, 9),
      who: "ai",
      run: i,
      flags: hs.filter((k) => !wins[k] && r.heats[k]!.foe.includes(i)).length,
      steps: r.match.total[i]!,
    })),
    won = wins.filter(Boolean).length,
    lost = hs
      .filter((k) => !wins[k])
      .map((k) => ({ k, gap: r.heats[k]!.goal - mine[k]!.good.length }))
      .sort((a, b) => a.gap - b.gap),
    early = wins.slice(0, -1).filter(Boolean).length;
  return {
    wins,
    won,
    mine: sum(mine),
    falls: mine.reduce((a, x) => a + x.falls.length, 0),
    decider: hs.length === 3 && early === 1,
    all: [
      ...ai,
      ...(r.before
        ? [
            {
              name: r.before.name,
              who: "before" as const,
              run: -1,
              flags: old.filter((x) => x.won !== null).length,
              steps: sum(old),
            },
          ]
        : []),
      { name: r.me.name, who: "me", run: -1, flags: won, steps: sum(mine) },
    ],
    loud: ai.reduce((a, b) => (b.steps > a.steps ? b : a)),
    near: lost[0] ?? null,
  };
}
/** 보여 주기용 걸음. 사람이 뛴 기록이 아니라서 화면에 "시범"이라고 적는다. 둘째 판에서 한 번 넘어져서 진다 */
export function sample(r: Relay): Step[] {
  return r.heats.flatMap((h, k) => {
    const out: Step[] = [],
      gap = ((h.to - h.from) / h.goal) * 0.93;
    let slip = k === 1 ? Math.max(2, Math.floor(h.goal * 0.55)) : -1;
    for (let t = h.from + 0.2, i = 0; t < h.to; i++) {
      const thud = i === slip;
      if (thud) slip = -1;
      out.push(thud ? { t, thud } : { t });
      t += thud ? DOWN + 0.2 : gap * (1 + 0.06 * Math.sin(i * 1.7));
    }
    return out;
  });
}
