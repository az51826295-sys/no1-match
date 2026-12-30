/**
 * 거실 운동회의 규칙. 화면도 소리도 여기서 정한 시각만 보고 움직인다.
 *
 *   AI가 답에서 이름을 한 번 부르면   → 그 선수가 한 걸음
 *   내가 한 번 디디면                 → 내 선수가 한 걸음
 *   쿵 하고 디디면                    → 넘어져서 1초 동안 못 센다
 *
 * 상대의 걸음은 GenRank.com 기록의 횟수 그대로다. 아이가 이기게 하려고 줄이지 않고, 대신 답이 나오는 빠르기를 고르게 한다.
 * 종목마다 불린 횟수가 많이 달라서, 제일 많이 불린 선수의 발이 늘 같은 박자가 되도록 경기 시간을 정한다.
 */
import { lineup, makeMatch, short, type Match, type Topic } from "./plan.ts";

/** t = 경기 시작부터의 초 */
export type Step = { t: number; thud?: boolean };
export type Family = { name: string; steps: Step[] };
/** 제일 많이 불린 선수가 한 걸음에 쓰는 초. 느린 쪽이 처음 값이다 */
export const PACES = { easy: 0.5, fast: 0.36 } as const;
export type Pace = keyof typeof PACES;
/** match = AI 가 부른 이름들의 경기(시각표는 이 놀이의 것으로 바꿔 둔다) */
export type Relay = { match: Match; pace: Pace; me: Family; before: Family | null };
/** 질문은 셋에서 시작해, 선두가 ENOUGH 걸음이 될 때까지 여섯까지 늘린다 */
export const LEGS = 3,
  MOST = 6,
  ENOUGH = 48,
  DOWN = 1;

/** 제일 적게 불린 선수를 뺀다. 발표된 순위가 제일 높은 선수는 박에서 나오므로 남긴다. 선수를 번호로 가리키는 값도 함께 당긴다 */
function without(m: Match): Match {
  const drop = m.total.reduce((k, n, i) => (i !== m.champion && (k < 0 || n < m.total[k]!) ? i : k), -1),
    rest = <T>(l: readonly T[]) => l.filter((_, i) => i !== drop),
    pull = (l: readonly number[]) => l.filter((i) => i !== drop).map((i) => (i > drop ? i - 1 : i)),
    total = rest(m.total),
    most = Math.max(...total),
    mostCalled = total.flatMap((n, i) => (n === most ? [i] : [])),
    [champion] = pull([m.champion]) as [number];
  return {
    ...m,
    run: rest(m.run),
    total,
    at: m.at.map(rest),
    champion,
    mostCalled,
    twist: !mostCalled.includes(champion),
    legs: m.legs.map((l) => ({
      ...l,
      calls: rest(l.calls),
      by: rest(l.by),
      best: pull(l.best),
      zero: pull(l.zero),
      lead: pull([l.lead])[0] ?? -1,
    })),
  };
}

export function makeRelay(topic: Topic, pace: Pace, me: Family, before: Family | null = null): Relay | null {
  const field = lineup(topic, 3).map((r) => r.slug),
    lead = (x: Match) => Math.max(...x.total);
  let m = makeMatch(topic, field, null, LEGS);
  for (let n = LEGS + 1; m && n <= MOST && lead(m) < ENOUGH; n++) m = makeMatch(topic, field, null, n);
  if (!m) return null;
  /* 질문과 박자는 앞사람이 있든 없든 같아야 견줄 수 있다. 자리만 하나 비워 준다 */
  const secs = Math.min(36, Math.max(40, lead(m)) * PACES[pace]),
    leg = secs / m.legs.length,
    start = 3;
  if (before && m.run.length > 2) m = without(m);
  const tape = start + leg * m.legs.length;
  m.time = { start, leg, tape, review: tape + 3.2, podium: tape + 4.4, end: tape + 8, total: tape + 10 };
  return { match: m, pace, me, before };
}

/** i 번 선수가 k 번째 질문에서 j 번째로 불리는 때. 어느 답에서 불렸는지는 기록에 없으므로 구간 안에 고르게 놓는다 */
export const callAt = (m: Match, i: number, k: number, j: number) =>
  m.time.start + m.time.leg * (k + (j + 0.5) / m.legs[k]!.calls[i]!);
/** t 까지 불린 횟수. 소수점은 막 내딛는 중이라는 뜻이다 */
export function called(m: Match, i: number, t: number): number {
  const u = Math.min(m.legs.length, Math.max(0, (t - m.time.start) / m.time.leg)),
    k = Math.min(m.legs.length - 1, Math.floor(u));
  let n = 0;
  for (let q = 0; q < k; q++) n += m.legs[q]!.calls[i]!;
  const c = m.legs[k]!.calls[i]!;
  return n + Math.min(c, Math.max(0, Math.floor((u - k) * c + 0.5 + 1e-6)));
}
/** 센 걸음만 남긴다: 출발 전, 결승 뒤, 넘어져 있는 동안의 걸음은 빠진다. 쿵 한 걸음도 세지 않는다 */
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
export type Lane = { name: string; steps: number; who: "ai" | "before" | "me"; rank?: number };
/** t 까지의 자리. 위 레인부터 AI 가 부른 이름들, 앞사람, 나 */
export function lanes(r: Relay, t = Infinity): Lane[] {
  const { start, tape } = r.match.time,
    own = (f: Family) => counted(f.steps, start, tape).good.filter((x) => x <= t).length;
  return [
    ...r.match.run.map((x, i) => ({
      name: short(x.name, 9),
      steps: called(r.match, i, t),
      who: "ai" as const,
      rank: x.rank,
    })),
    ...(r.before ? [{ name: r.before.name, steps: own(r.before), who: "before" as const }] : []),
    { name: r.me.name, steps: own(r.me), who: "me" as const },
  ];
}
export type Result = {
  /** 끝나기 3초 전에는 뒤졌는데 끝에는 앞섰다 */ comeback: boolean;
  place: number;
  mine: number;
  falls: number;
  all: Lane[];
  loud: Lane;
  next: Lane | null;
};
/** place = 내 등수(같은 걸음은 같은 등수), loud = AI 가 제일 많이 부른 이름, next = 바로 앞 선수 */
export function result(r: Relay): Result {
  const all = lanes(r),
    me = all.at(-1)!,
    ahead = all.filter((x) => x.steps > me.steps).sort((a, b) => a.steps - b.steps),
    { start, tape } = r.match.time;
  const late = lanes(r, tape - 3);
  return {
    all,
    comeback:
      all.filter((x) => x.steps >= me.steps).length === 1 && Math.max(...late.map((x) => x.steps)) > late.at(-1)!.steps,
    mine: me.steps,
    place: ahead.length + 1,
    falls: counted(r.me.steps, start, tape).falls.length,
    loud: all.filter((x) => x.who === "ai").reduce((a, b) => (b.steps > a.steps ? b : a)),
    next: ahead[0] ?? null,
  };
}
/** 보여 주기용 걸음. 사람이 뛴 기록이 아니라서 화면에 "시범"이라고 적는다 */
export function sample(m: Match): Step[] {
  const { start, tape } = m.time,
    out: Step[] = [],
    slip = start + (tape - start) * 0.4;
  for (let t = start + 0.35, i = 0; t < tape; i++) {
    const thud = t >= slip && !out.some((s) => s.thud);
    out.push(thud ? { t, thud } : { t });
    t += thud ? DOWN + 0.2 : 0.4 + 0.05 * Math.sin(i * 1.7);
  }
  return out;
}
