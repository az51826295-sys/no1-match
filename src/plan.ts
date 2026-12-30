/**
 * 기록 → 경기. 화면에 보이는 모든 앞섬·뒤처짐·멈춤은 여기서 GenRank.com 의 횟수로만 정한다.
 * 무작위도, 재미를 위한 조작도 없다. 같은 기록이면 언제나 같은 경기가 나온다.
 *
 *   한 구간     = 사람들이 AI 에게 묻는 질문 하나
 *   달린 거리   = 그 질문들의 답에 이름이 나온 횟수(최근 4주)를 더한 것 — 이 서비스의 셈
 *   시상대 순위 = GenRank.com 이 발표한 순위 그대로
 */
/** name = 화면에 쓰는 이름, full = API 가 준 이름 그대로 */
export type Runner = { id: string; slug: string; name: string; full: string; rank: number; prev: number | null };
export type Judge = { id: string; name: string };
/** 질문 하나. calls[선수][AI] = 그 AI 의 답에 그 이름이 나온 횟수 */
export type Ask = {
  slug: string;
  text: string;
  asked: number;
  calls: number[][];
  /** 이 질문에서 제일 많이 불린 이름 셋. 선수가 아닐 수도 있다 */ top: { name: string; slug: string; calls: number }[];
  /** 비슷한 이름(푸들·스탠다드 푸들)이 따로 불려서 "안 불렸다"고 말하면 안 되는 선수 */ kin: number[];
};
/** name = GenRank.com 카테고리 이름, title = 영상 제목에 쓰는 짧은 이름 */
export type Topic = {
  key: string;
  name: string;
  title: string;
  week: string;
  prevWeek: string | null;
  from: string;
  to: string;
  ais: Judge[];
  asks: Ask[];
  runners: Runner[];
  /** 선수가 아닌 이름까지 통틀어, 모든 질문을 더해 제일 많이 불린 이름 셋 */ loud: {
    name: string;
    slug: string;
    calls: number;
  }[];
};

/** 한 구간(질문 하나)에서 벌어진 일 */
export type Leg = {
  slug: string;
  text: string;
  asked: number;
  calls: number[];
  /** by[선수][j] = j 번째 콩주머니를 던진 AI */ by: number[][];
  best: number[];
  zero: number[];
  lead: number;
  overtake: boolean;
  say: string;
};
export type Times = {
  start: number;
  leg: number;
  tape: number;
  review: number;
  podium: number;
  end: number;
  total: number;
};
export type Fact = {
  kind:
    | "zero"
    | "self"
    | "lone"
    | "twist"
    | "crown"
    | "flip"
    | "split"
    | "jump"
    | "tie"
    | "sweep"
    | "turns"
    | "full"
    | "only"
    | "lead"
    | "plain";
  score: number;
  text: string;
  /** 영상에 뜨는 짧은 말(18자 안팎) */ say: string;
  /** 근거가 되는 질문 */ slug?: string;
};
export type Match = {
  topic: Topic;
  /** 질문 하나로만 달리는 한 판이면 그 질문 */ solo: string | null;
  run: Runner[];
  total: number[];
  asked: number;
  legs: Leg[];
  time: Times;
  /** 구간이 끝날 때마다 각 선수가 온 거리(0~1) */ at: number[][];
  mostCalled: number[];
  champion: number;
  /** 가장 많이 불린 선수가 순위에서는 앞이 아니다 */ twist: boolean;
  /** 고른 선수가 아무도 안 불려서 뺀 질문 */ skipped: number;
  title: string;
  question: string;
};

const COUNT = ["", "하나", "둘", "셋", "넷", "다섯", "여섯", "일곱", "여덟", "아홉", "열"];
export const count = (n: number) => COUNT[n] ?? String(n);
const add = (l: readonly number[]) => l.reduce((a, b) => a + b, 0);
const LEGS = 8;
/** 질문이 몇 개든 영상은 30초를 넘지 않는다. 질문 하나만 달릴 때는 콩주머니가 보이게 천천히 던진다 */
export function times(legs: number, solo = false): Times {
  const leg = solo ? 5.2 : Math.min(3.1, Math.max(2.25, 17 / legs)),
    start = 2.4,
    tape = start + leg * legs;
  return { start, leg, tape, review: tape + 1.4, podium: tape + 2.8, end: tape + 6.8, total: tape + 9 };
}

/** 받침이 있으면 앞엣것. 숫자와 영어는 읽는 소리를 따른다 */
export function josa(word: string, a: string, b: string): string {
  const w = word
      .replace(/[\s)\]'"’”.…!?]+$/, "")
      .split(/\s+/)
      .at(-1)!,
    c = w.at(-1) ?? "",
    n = c.charCodeAt(0);
  if (n >= 0xac00 && n <= 0xd7a3) {
    const t = (n - 0xac00) % 28;
    return word + (t === 0 || (t === 8 && a === "으로") ? b : a);
  }
  if (/[0-9]/.test(c)) return word + ("013678".includes(c) ? a : b);
  if (c === "+") return word + b; /* 플러스 */
  if (/[a-z]/i.test(c))
    return (
      word +
      (/^[A-Z]{1,4}$/.test(w)
        ? /[LMNR]/.test(c)
          ? a
          : b
        : /(?:[lmnbkpt]|ng|ck)$/i.test(w) && !/(?:nt|pt|rt|st|ft|lk|rk|sk)$/i.test(w)
          ? a
          : b)
    );
  return `${word}${a}(${b})`;
}
const wide = (c: string) => (/[\u1100-\uffff]/.test(c) ? 1 : c === " " ? 0.32 : 0.58);
/** 화면에 쓰는 짧은 이름: 괄호 설명은 떼고, 한글 max 자 너비를 넘으면 줄인다. 원래 이름은 기록표에 그대로 적는다 */
export function short(name: string, max = 11): string {
  let s =
    name
      .replace(/^[《〈「]|[》〉」]$/g, "")
      .replace(/\s*[(（[].*$/, "")
      .trim() || name;
  const w = (x: string) => [...x].reduce((a, c) => a + wide(c), 0);
  if (w(s) <= max) return s;
  const head = s.split(/\s*[:：]\s*/)[0]!;
  if (head !== s && head.length >= 2 && !/^\d+$/.test(head)) {
    if (w(head) <= max) return head;
    s = head;
  }
  let out = "";
  for (const c of s) {
    if (w(out + c) > max - 0.6) break;
    out += c;
  }
  return out.trimEnd() + "…";
}
/** 2026-12-27 → 2026년 12월 27일 */
export const day = (d: string) => {
  const [y, m, x] = d.split("-");
  return `${y}년 ${Number(m)}월 ${Number(x)}일`;
};
export const plainName = (s: string) => s.toLowerCase().replace(/\(.*?\)|[^0-9a-z가-힣]/g, "");
export const byRank = (run: readonly Runner[]): Runner[] => [...run].sort((a, b) => a.rank - b.rank);

/** 한 이름이 다른 이름을 통째로 품고 있나(종가 / 종가 총각김치) */
const near = (x: Runner, y: Runner) => {
  const a = plainName(x.name),
    b = plainName(y.name);
  return a.includes(b) || b.includes(a);
};
/** 처음 나오는 선수 넷. 앞선 선수와 이름이 겹치면 다음 선수에게 자리를 넘긴다 */
export function lineup(t: Topic, n = 4): Runner[] {
  const out: Runner[] = [];
  /* 기록에 한 번도 안 나온 이름은 달릴 수가 없다 */
  for (const [i, r] of t.runners.entries())
    if (out.length < n && t.asks.some((q) => q.calls[i]!.some((x) => x > 0)) && !out.some((x) => near(x, r)))
      out.push(r);
  return out;
}
/** 질문 하나로도 경기가 되는 질문: 선수가 셋 넘게 불렸고, 그 질문에서 제일 많이 불린 이름이 선수 가운데 있다 */
export const solos = (t: Topic): Ask[] =>
  t.asks.filter((q) => {
    const c = q.calls.map(add),
      top = Math.max(0, ...c);
    return q.asked >= 12 && c.filter((x) => x > 0).length >= 3 && top >= (q.top[0]?.calls ?? 0) && top * 4 >= q.asked;
  });
/** 질문 하나로 달릴 때의 선수 넷: 그 질문에서 많이 불린 셋과, 발표된 순위가 제일 앞인 이름 */
function sprinters(t: Topic, q: Ask, n = 4): Runner[] {
  const out: Runner[] = [],
    calls = (r: Runner) => add(q.calls[t.runners.indexOf(r)]!),
    put = (r: Runner | undefined) => {
      if (r && out.length < n && !out.some((x) => near(x, r))) out.push(r);
    };
  const named = t.runners.filter((r) => calls(r) > 0).sort((a, b) => calls(b) - calls(a) || a.rank - b.rank),
    /* 1위가 안 불린 것이 이야깃거리가 되는 건 순위권 이름이 절반 넘게 나온 넓은 질문뿐이다("즉석밥"에 라면이 없는 것은 당연하다). 비슷한 이름이 따로 불렸을 때도 0번이라고 하지 않는다 */
    first = byRank(t.runners).find(
      (r) =>
        calls(r) > 0 || (r.rank === 1 && named.length * 2 >= t.runners.length && !q.kin.includes(t.runners.indexOf(r))),
    );
  for (const r of named) if (out.length < n - 1) put(r);
  put(first);
  named.forEach(put);
  return out;
}

/**
 * 질문 차례. 순위에는 아무 영향이 없고 영상의 재미만 가른다: 선두가 자주 바뀌고, 끝에 웃는 선수는 되도록 늦게 앞으로 나오게 둔다.
 * c[질문][선수] = 횟수. 질문을 고른 묶음(비트)과 그때의 선두만 기억하면 되므로 질문 여덟도 256칸으로 끝난다.
 */
export function arrange(c: readonly (readonly number[])[]): number[] {
  const n = c.length,
    w = c[0]?.length ?? 0;
  if (n < 2 || !w) return c.map((_, i) => i);
  const full = (1 << n) - 1,
    sum: number[][] = [new Array<number>(w).fill(0)];
  for (let set = 1; set <= full; set++) {
    const q = 31 - Math.clz32(set);
    sum.push(sum[set ^ (1 << q)]!.map((x, i) => x + c[q]![i]!));
  }
  const all = sum[full]!,
    top = Math.max(...all),
    loud = Math.max(1, ...c.flat()),
    far = sum.map((l) => Math.max(...l)),
    mine = sum.map((l) => Math.max(...l.filter((_, i) => all[i] === top)));
  const score = new Float64Array((full + 1) * w).fill(-Infinity),
    from = new Int32Array((full + 1) * w).fill(-1);
  /* 첫 질문: 많이 불리고 차이가 큰 것 */
  c.forEach((l, q) => {
    const hi = Math.max(...l);
    score[(1 << q) * w + l.indexOf(hi)] = hi ? (3 * (hi - Math.min(...l))) / hi + (9 * hi) / loud : -9;
  });
  for (let set = 1; set < full; set++)
    for (let lead = 0; lead < w; lead++) {
      const s = score[set * w + lead]!;
      if (s === -Infinity) continue;
      for (let q = 0; q < n; q++) {
        if (set & (1 << q)) continue;
        const next = set | (1 << q),
          now = sum[next]![lead] === far[next] ? lead : sum[next]!.indexOf(far[next]!);
        /* 마지막 질문에서 뒤집히면 제일 좋다. 그 전까지 벌어진 차이는 작을수록 좋다 */
        const v =
          s +
          (now === lead ? 0 : 10) +
          (next === full ? (mine[set]! < far[set]! ? 14 : 0) - (6 * (far[set]! - mine[set]!)) / Math.max(1, top) : 0);
        if (v > score[next * w + now]! + 1e-9) {
          score[next * w + now] = v;
          from[next * w + now] = set * w + lead;
        }
      }
    }
  let at = full * w;
  for (let lead = 1; lead < w; lead++) if (score[full * w + lead]! > score[at]! + 1e-9) at = full * w + lead;
  const out: number[] = [];
  for (let set = full; set;) {
    const prev = from[at]!,
      was = prev < 0 ? 0 : Math.floor(prev / w);
    out.unshift(31 - Math.clz32(set ^ was));
    at = prev;
    set = was;
  }
  return out;
}

/** solo 를 주면 그 질문 하나로만 달린다. most = 많아야 몇 질문 */
export function makeMatch(topic: Topic, picked?: readonly string[], solo?: string | null, most = LEGS): Match | null {
  const only = solo ? topic.asks.find((q) => q.slug === solo && q.asked > 0) : undefined;
  if (solo && !only) return null;
  const chosen = [...new Set(picked ?? [])]
    .map((id) => topic.runners.find((r) => r.id === id || r.slug === id))
    .filter((r): r is Runner => !!r)
    .slice(0, 4);
  /* 레인은 이름 차례(가나다)로 — 순위대로 세우면 출발선에서 1위가 들통난다 */
  const run = (chosen.length >= 2 ? chosen : only ? sprinters(topic, only) : lineup(topic))
      .slice()
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)),
    at = run.map((r) => topic.runners.indexOf(r));
  const asks = only ? [only] : topic.asks.filter((q) => q.asked > 0),
    rows = asks.map((q) => ({ q, by: at.map((i) => q.calls[i]!), calls: at.map((i) => add(q.calls[i]!)) })),
    live = rows.filter((r) => Math.max(...r.calls) > 0);
  if (run.length < 2 || !live.length) return null;
  /* 몇 개만 고를 때는 모두 똑같이 불린 질문보다 차이가 나는 질문을 먼저 둔다. 그래야 앞섬과 뒤처짐이 보인다 */
  const worth = (c: number[]) => (most < LEGS ? Math.max(...c) + 2 * (Math.max(...c) - Math.min(...c)) : add(c));
  const kept = live.length > most ? [...live].sort((a, b) => worth(b.calls) - worth(a.calls)).slice(0, most) : live,
    cum = run.map(() => 0),
    legs: Leg[] = [],
    raw: number[][] = [run.map(() => 0)];
  let lead = -1;
  for (const k of arrange(kept.map((r) => r.calls))) {
    const { q, by, calls } = kept[k]!,
      top = Math.max(...calls);
    calls.forEach((c, i) => {
      cum[i]! += c;
    });
    raw.push([...cum]);
    const far = Math.max(...cum),
      front = cum.flatMap((c, i) => (c === far ? [i] : [])),
      now = front.includes(lead) ? lead : front[0]!;
    /* 콩주머니마다 던진 AI 가 있다. 한 AI 가 몰아 던지지 않게 돌아가며 늘어놓는다 */
    const from = by.map((l) => {
      const o: number[] = [];
      for (let r = 0; r < Math.max(0, ...l); r++)
        l.forEach((x, a) => {
          if (x > r) o.push(a);
        });
      return o;
    });
    const leg: Leg = {
      slug: q.slug,
      text: q.text,
      asked: q.asked,
      calls,
      by: from,
      best: calls.flatMap((c, i) => (c === top ? [i] : [])),
      zero: calls.flatMap((c, i) => (c === 0 ? [i] : [])),
      lead: now,
      overtake: lead >= 0 && now !== lead,
      say: "",
    };
    leg.say = sayLeg(run, leg);
    legs.push(leg);
    lead = now;
  }
  const far = Math.max(1, ...cum),
    mostCalled = cum.flatMap((c, i) => (c === far ? [i] : [])),
    champion = run.reduce((k, r, i) => (r.rank < run[k]!.rank ? i : k), 0),
    a = run[champion]!,
    b = mostCalled.includes(champion) ? byRank(run)[1]! : run[mostCalled[0]!]!;
  return {
    topic,
    solo: only?.slug ?? null,
    run,
    total: cum,
    asked: add(legs.map((l) => l.asked)),
    legs,
    time: times(legs.length, !!only),
    at: raw.map((l) => l.map((c) => c / far)),
    mostCalled,
    champion,
    twist: !mostCalled.includes(champion),
    skipped: asks.length - kept.length,
    title: only ? `“${only.text}” 한 판` : `${topic.title} 1위 결정전`,
    /* 「너의 이름은.」처럼 마침표로 끝나는 이름은 물음표와 겹치지 않게 뗀다 */
    question: [a, b].map((r) => `${short(r.name, 11).replace(/[.]$/, "")}?`).join(" "),
  };
}

/** 구간마다 크게 뜨는 한 줄(16자 안팎) */
function sayLeg(run: Runner[], l: Leg): string {
  const n = (i: number) => short(run[i]!.name, 9),
    { calls, best, zero } = l;
  if (zero.length === run.length - 1) return `${n(best[0]!)}만 불렀다`;
  if (l.overtake) return `${n(l.lead)} 역전!`;
  if (zero.length === 1) return `${josa(n(zero[0]!), "은", "는")} 0번`;
  if (best.length === run.length) return `모두 똑같이 ${calls[0]}번`;
  if (best.length > 1) return `${n(best[0]!)}·${n(best[1]!)} 똑같이`;
  return `${n(best[0]!)} ${calls[best[0]!]}번`;
}

const SELF: readonly [string, RegExp][] = [
  ["openai/", /^chatgpt$/i],
  ["anthropic/", /^claude$/i],
  ["google/", /^(google )?gemini$/i],
  ["perplexity/", /^perplexity( ai)?$/i],
  ["x-ai/", /^grok$/i],
];
const quote = (s: string) => `“${s}”`;
/** 제일 많이 불린 이름. 똑같이 불린 이름이 더 있으면 같이 부른다. 영상 자막(brief)은 자리가 좁아 셋부터 "등 셋"으로 줄인다 */
const tops = (m: Match, brief = false): string => {
  const many = m.mostCalled.length,
    l = m.mostCalled.map((i) => short(m.run[i]!.name, !brief ? 11 : many > 1 ? 7 : 9));
  if (many === 2) return `${josa(l[0]!, "과", "와")} ${l[1]}`;
  return many === 1 || (many === 3 && !brief) ? l.join(", ") : `${l[0]} 등 ${count(many)}`;
};

/** 이 기록에서 이야깃거리가 되는 사실들. 센 것부터. 모두 횟수나 발표된 순위에서 바로 세어 나온 것만 적는다 */
export function facts(m: Match): Fact[] {
  if (m.solo) return soloFacts(m);
  const { topic: t, run, legs, champion: c, total } = m,
    out: Fact[] = [],
    n = (i: number, max = 11) => short(run[i]!.name, max),
    many = m.mostCalled[0]!,
    king = run[c]!,
    q = legs.length;
  const put = (kind: Fact["kind"], score: number, text: string, say: string, slug?: string) =>
    out.push({ kind, score, text, say, ...(slug ? { slug } : {}) });
  const kin = (l: Leg, i: number) => t.asks.find((a) => a.slug === l.slug)!.kin.includes(t.runners.indexOf(run[i]!));
  /* 순위는 맨 앞인데 어떤 질문에는 한 번도 안 나왔다. "SF 영화"에 대부가 없는 것은 당연하니, 순위권 이름이 절반 넘게 불린 넓은 질문만 이야깃거리로 친다 */
  const wide = (l: Leg) =>
    (t.asks.find((a) => a.slug === l.slug)!.calls.filter((x) => add(x) > 0).length * 2) / t.runners.length;
  for (const l of legs)
    if (
      l.zero.includes(c) &&
      l.asked >= 6 &&
      wide(l) >= 1 &&
      !kin(l, c) &&
      l.calls.filter((x) => x >= l.asked / 4).length >= 2
    )
      put(
        "zero",
        (wide(l) > 1 ? 480 : 370) + Math.max(...l.calls),
        `${king.rank}위 ${josa(n(c), "은", "는")} ${quote(l.text)}에 ${l.asked}번 중 한 번도 안 불렸다`,
        `${josa(n(c, 9), "은", "는")} 0번`,
        l.slug,
      );
  /* 심판이 선수로도 뛴다 */
  t.ais.forEach((ai, a) => {
    const i = run.findIndex((r) => SELF.some(([id, re]) => ai.id.startsWith(id) && re.test(r.name.trim())));
    if (i < 0) return;
    const got = run.map((r) => add(t.asks.map((x) => x.calls[t.runners.indexOf(r)]![a] ?? 0))),
      hi = Math.max(...got),
      w = josa(ai.name, "은", "는");
    if (!hi) return;
    if (got[i] === Math.min(...got) && got[i]! < hi)
      put("self", 560, `${w} 자기 이름을 제일 적게 불렀다`, `${w} 자기를 제일 적게 불렀다`);
    else if (got[i]! < hi)
      put(
        "self",
        550,
        `${w} 자기보다 ${josa(n(got.indexOf(hi)), "을", "를")} 더 많이 불렀다`,
        `${w} 자기보다 ${josa(n(got.indexOf(hi), 7), "을", "를")} 더`,
      );
  });
  const front = legs.filter((l) => l.best.includes(c)).length;
  if (q >= 4 && front <= 1)
    put(
      "lone",
      440 + q,
      front
        ? `${king.rank}위 ${josa(n(c), "이", "가")} 제일 많이 불린 질문은 ${count(q)} 가운데 하나뿐이다`
        : `${king.rank}위 ${josa(n(c), "은", "는")} 제일 많이 불린 질문이 하나도 없다`,
      front ? `${josa(n(c, 8), "이", "가")} 앞선 질문은 하나뿐` : `${josa(n(c, 8), "이", "가")} 앞선 질문은 없다`,
    );
  if (m.twist) {
    const all = t.loud[0]?.slug === run[many]!.slug ? "제일" : `${count(run.length)} 가운데 제일`;
    put(
      "twist",
      400 + Math.min(29, total[many]! - total[c]!),
      `${all} 많이 불린 건 ${tops(m)}(${total[many]}번), 그런데 ${king.rank}위는 ${n(c)}(${total[c]}번)`,
      `제일 많이 불린 건 ${tops(m, true)}`,
    );
  }
  if (king.rank === 1 && king.prev !== null && king.prev > 1)
    put(
      "crown",
      430,
      `지난주 ${king.prev}위였던 ${josa(n(c), "이", "가")} 1위로 올라왔다`,
      `지난주 ${king.prev}위에서 1위로`,
    );
  /* 순위가 아래인 선수가 1위를 제일 크게 앞지른 질문 */
  const flips = legs
    .flatMap((l) => l.calls.map((x, i) => ({ l, i, gap: x - l.calls[c]! })))
    .filter((x) => x.i !== c && x.gap >= x.l.asked / 3 && !kin(x.l, c))
    .sort((x, y) => y.gap - x.gap)[0];
  if (flips) {
    const { l, i, gap } = flips,
      a = run[i]!;
    put(
      "flip",
      345 + gap,
      `${quote(l.text)}에서는 ${a.rank}위 ${josa(n(i), "이", "가")} ${l.calls[i]}번, ${king.rank}위 ${josa(n(c), "은", "는")} ${l.calls[c]}번 불렸다`,
      `${n(i, 6)} ${l.calls[i]}번, ${n(c, 6)} ${l.calls[c]}번`,
      l.slug,
    );
  }
  const own = new Set(legs.filter((l) => l.best.length === 1).map((l) => l.best[0]));
  if (own.size >= 3)
    put(
      "split",
      300 + own.size * 10,
      `질문이 바뀔 때마다 앞선 선수가 달라 ${count(own.size)}이 나눠 가졌다`,
      `질문마다 다른 이름을 불렀다`,
    );
  const up = run
    .filter((r) => r.prev !== null && r.prev - r.rank >= 2 && r !== king)
    .sort((x, y) => y.prev! - y.rank - (x.prev! - x.rank))[0];
  if (up)
    put(
      "jump",
      210 + up.prev! - up.rank,
      `${josa(short(up.name), "이", "가")} 지난주 ${up.prev}위에서 ${up.rank}위로 뛰었다`,
      `${short(up.name, 7)}, ${up.prev}위에서 ${up.rank}위로`,
    );
  const [x, y] = byRank(run),
    gap = total[run.indexOf(x!)]! - total[run.indexOf(y!)]!,
    two = `${josa(short(x!.name), "과", "와")} ${short(y!.name)}`;
  if (gap === 0) put("tie", 270, `${josa(two, "이", "가")} 똑같이 ${total[c]}번 불렸다`, `똑같이 ${total[c]}번 불렸다`);
  else if (!m.twist && gap > 0 && gap <= 3)
    put("tie", 250 - gap, `${two}, 불린 횟수는 딱 ${gap}번 차이다`, `불린 횟수는 딱 ${gap}번 차이`);
  if (q >= 3 && front === q && legs.every((l) => l.best.length === 1))
    put(
      "sweep",
      200,
      `${josa(n(c), "이", "가")} 질문 ${count(q)}에서 모두 제일 많이 불렸다`,
      `질문 ${count(q)}을 모두 이겼다`,
    );
  const turns = legs.filter((l) => l.overtake).length;
  if (turns) put("turns", 120 + turns * 10, `질문이 바뀌면서 선두가 ${turns}번 뒤집혔다`, `선두가 ${turns}번 뒤집혔다`);
  put("plain", 10, `${josa(n(c), "이", "가")} ${total[c]}번 불려 앞섰다`, `모두 ${total[c]}번 불렸다`);
  return out.sort((p, r) => r.score - p.score);
}

/** 영상과 함께 올릴 글. 종목·순위·에디션 날짜를 늘 같이 적는다(GenRank.com 1위 표시 사용 규칙). 제목에서는 1위를 미리 말하지 않는다 */
/** 질문 하나짜리 경기의 이야깃거리. 제일 많이 불린 이름이 선수 가운데 있는 질문만 달리므로 "제일"이라고 말할 수 있다 */
function soloFacts(m: Match): Fact[] {
  const { topic: t, run, champion: c, total } = m,
    l = m.legs[0]!,
    out: Fact[] = [],
    n = (i: number, max = 11) => short(run[i]!.name, max),
    king = run[c]!,
    order = run.map((_, i) => i).sort((a, b) => total[b]! - total[a]! || run[a]!.rank - run[b]!.rank),
    [top, next] = [order[0]!, order[1]!],
    kin = t.asks.find((a) => a.slug === m.solo)!.kin.includes(t.runners.indexOf(king));
  const put = (kind: Fact["kind"], score: number, text: string, say: string) => out.push({ kind, score, text, say });
  if (!total[c] && !kin)
    put(
      "zero",
      480 + total[top]!,
      `${josa(n(top), "은", "는")} ${total[top]}번, 그런데 ${t.title} ${king.rank}위 ${josa(n(c), "은", "는")} ${l.asked}번 중 한 번도 안 불렸다`,
      `${king.rank}위 ${josa(n(c, 8), "은", "는")} 0번`,
    );
  else if (m.twist)
    put(
      "twist",
      /* 1위가 이 질문에 안 나와 2위나 3위가 대신 선 경기는 뒤집힘이 덜 놀랍다 */
      (king.rank === 1 ? 400 : 320) + total[top]! - total[c]!,
      `제일 많이 불린 건 ${tops(m)}(${total[top]}번), 그런데 ${t.title} ${king.rank}위는 ${n(c)}(${total[c]}번)`,
      `제일 많이 불린 건 ${tops(m, true)}`,
    );
  if (total[top] === l.asked)
    put(
      "full",
      370,
      `${josa(tops(m), "은", "는")} ${l.asked}번 물으면 ${l.asked}번 다 나왔다`,
      `${l.asked}번 물어 ${l.asked}번 다`,
    );
  /* 한 AI 만 거듭 부른 이름 */
  for (const i of order) {
    const who = new Set(l.by[i]!);
    if (who.size === 1 && total[i]! >= 2) {
      const ai = t.ais[l.by[i]![0]!]!.name;
      put("only", 330 + total[i]!, `${josa(n(i), "을", "를")} 부른 AI는 ${ai}뿐이다`, `${n(i, 8)}, ${ai}만 불렀다`);
      break;
    }
  }
  if (total[top] === total[next])
    put(
      "tie",
      320,
      `${josa(tops(m), "이", "가")} 똑같이 ${total[top]}번 불렸다`,
      `${m.mostCalled.length > 2 ? count(m.mostCalled.length) + "이 " : ""}똑같이 ${total[top]}번`,
    );
  else if (total[top]! - total[next]! >= l.asked / 4)
    put(
      "lead",
      250 + total[top]! - total[next]!,
      `${josa(n(top), "이", "가")} ${n(next)}보다 ${total[top]! - total[next]!}번 더 불렸다`,
      `${total[top]! - total[next]!}번 차이로 앞섰다`,
    );
  /* 똑같이 불렸으면 앞섰다고 하지 않는다. 위에서 동점 문장을 이미 넣었다 */
  if (total[top] !== total[next])
    put(
      "plain",
      10,
      `${josa(n(top), "이", "가")} ${l.asked}번 중 ${total[top]}번 불려 앞섰다`,
      `${l.asked}번 중 ${total[top]}번`,
    );
  return out.sort((p, r) => r.score - p.score);
}

export function postText(m: Match, origin: string, episode = 1): { title: string; desc: string } {
  if (m.solo) return soloText(m, origin, episode);
  const t = m.topic,
    name = t.title,
    tag = name.replace(/[^0-9a-z가-힣]/gi, ""),
    plain = (s: string) => s.replace(/[<>]/g, "");
  return {
    title: plain(
      `${name} 1위 결정전${episode > 1 ? ` ${episode}화` : ""}, ${m.question} AI ${count(t.ais.length)}에게 ${m.asked}번 물었다 #shorts`,
    ),
    desc: plain(
      [
        `${facts(m)[0]!.text}.`,
        "",
        `${t.name} GenRank.com 순위(${day(t.week)} 에디션)`,
        ...byRank(m.run).map((r) => `${r.rank}위 ${r.name}`),
        "",
        "질문마다 제일 많이 불린 선수",
        ...m.legs.map(
          (l) => `· ${l.text} → ${l.best.map((i) => short(m.run[i]!.name)).join(", ")} ${l.calls[l.best[0]!]}번`,
        ),
        "",
        "콩주머니 하나는 AI의 답 하나에 그 이름이 나왔다는 뜻입니다. 품질이나 판매 순위가 아닙니다.",
        `출처: GenRank.com https://www.genrank.com/ko-kr/c/${t.key}`,
        `만든 곳: ${origin}/t/${t.key}`,
        "",
        `#${tag} #GenRank`,
      ].join("\n"),
    ),
  };
}
/** 질문 뒤에 말을 이을 때: 물음표로 끝나면 그대로, 아니면 쉼표 */
export const asked = (s: string) => s.replace(/[.]$/, "") + (/[?!]$/.test(s) ? "" : ",");
function soloText(m: Match, origin: string, episode: number): { title: string; desc: string } {
  const t = m.topic,
    l = m.legs[0]!,
    plain = (s: string) => s.replace(/[<>]/g, ""),
    order = m.run.map((_, i) => i).sort((a, b) => m.total[b]! - m.total[a]! || m.run[a]!.rank - m.run[b]!.rank);
  return {
    title: plain(
      `${asked(l.text)} AI ${count(t.ais.length)}에게 ${l.asked}번 물었다${episode > 1 ? ` ${episode}화` : ""} #shorts`,
    ),
    desc: plain(
      [
        `${facts(m)[0]!.text}.`,
        "",
        `“${l.text}”에 불린 횟수(${day(t.from)} 주부터 ${day(t.to)} 주까지)`,
        ...order.map((i) => `· ${m.run[i]!.name} ${m.total[i]}번`),
        "",
        `${t.name} GenRank.com 순위(${day(t.week)} 에디션)`,
        ...byRank(m.run).map((r) => `${r.rank}위 ${r.name}`),
        "",
        "콩주머니 하나는 AI의 답 하나에 그 이름이 나왔다는 뜻입니다. 품질이나 판매 순위가 아닙니다.",
        `출처: GenRank.com https://www.genrank.com/ko-kr/q/${encodeURIComponent(l.slug)}`,
        `만든 곳: ${origin}/q/${encodeURIComponent(l.slug)}`,
        "",
        `#${t.title.replace(/[^0-9a-z가-힣]/gi, "")} #GenRank`,
      ].join("\n"),
    ),
  };
}
