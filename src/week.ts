/**
 * 일주일 편성표. 매주 채널을 채워야 하는 사람에게 하루 한 편씩 일곱 편을 골라 준다.
 *   - 평일 다섯은 질문 하나로 달리는 짧은 영상, 주말 둘은 종목 전체의 경기
 *   - 재료를 몇 주 치로 나눠 두고 주마다 다음 몫에서 고른다. 그래서 지난주에 올린 질문이 바로 다시 나오지 않는다
 *   - 같은 몫 안에서는 이야깃거리가 센 것부터. 평일 다섯은 되도록 서로 다른 종목, 이웃한 날은 다른 묶음
 * 무작위를 쓰지 않으므로 같은 에디션이면 누가 언제 열어도 같은 편성표다.
 */
import { postText, type Match } from "./plan.ts";
import { NAME } from "./site.ts";
import type { Index } from "./store.ts";
import { GROUPS } from "./topics.ts";

export type Slot = {
  /** 종목 */ key: string;
  /** 질문 하나로 달리면 그 질문, 종목 전체면 null */ slug: string | null;
  name: string;
  fact: string;
  group: string;
  /** 올리는 날 2026-12-28 */ date: string;
};
type Pick = Omit<Slot, "date"> & { score: number };

const DAY = 86_400_000,
  /** 편성을 처음 시작한 에디션 */ FIRST = Date.parse("2026-12-27");
export const DAYS = ["월", "화", "수", "목", "금", "토", "일"];
export const themes = GROUPS.map((g) => g.name);
export const newestWeek = (index: Index): string =>
  index.cards
    .map((c) => c.week)
    .sort()
    .at(-1) ?? "";
/** 한국 날짜 2026-12-30 */
export const today = (now: number) => new Date(now + 9 * 3_600_000).toISOString().slice(0, 10);

/** 순위나 점수와 상관없이 늘 같은 자리를 주는 값 */
const place = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
const id = (p: Pick) => p.slug ?? p.key;
const strong = (a: Pick, b: Pick) => b.score - a.score || (id(a) < id(b) ? -1 : 1);

/** 재료를 몇 주 치로 나누고, 이번 주 몫에서 turn 번째 묶음을 센 순서로 뽑는다 */
function deal(pool: Pick[], size: number, week: number, turn: number): Pick[] {
  const n = Math.max(1, Math.min(4, Math.floor(pool.length / size))),
    mine = [...pool]
      .sort((a, b) => place(id(a)) - place(id(b)))
      .filter((_, i) => Math.floor((i * n) / pool.length) === ((week % n) + n) % n)
      .sort(strong),
    rounds = Math.max(1, Math.floor(mine.length / size)),
    at = (((Math.floor(week / n) + turn) % rounds) + rounds) % rounds;
  let left = mine,
    out: Pick[] = [];
  for (let k = 0; k <= at; k++) {
    out = [];
    const seen = new Set<string>();
    /* 처음에는 종목이 겹치지 않게, 모자라면 겹쳐서라도 채운다 */
    for (const strict of [true, false])
      for (const p of left)
        if (out.length < size && !out.includes(p) && !(strict && seen.has(p.key))) {
          out.push(p);
          seen.add(p.key);
        }
    left = left.filter((p) => !out.includes(p));
  }
  return out;
}
/** 이웃한 날에 같은 묶음이 오지 않게 줄을 세운다 */
function spread(l: Pick[]): Pick[] {
  const left = [...l],
    out: Pick[] = [];
  while (left.length) {
    const i = left.findIndex((p) => p.group !== out.at(-1)?.group);
    out.push(...left.splice(Math.max(0, i), 1));
  }
  return out;
}

/** 월요일부터 일요일까지. 재료가 모자라면 있는 만큼만 돌려준다 */
export function schedule(index: Index, theme: string | null = null, turn = 0): Slot[] {
  const newest = newestWeek(index),
    group = new Map(GROUPS.flatMap((g) => g.keys.map((k) => [k as string, g.name]))),
    cards = index.cards.filter((c) => !theme || group.get(c.key) === theme);
  if (!newest) return [];
  const week = Math.round((Date.parse(newest) - FIRST) / (7 * DAY)),
    shorts = cards.flatMap((c) =>
      (c.shorts ?? []).map((q) => ({
        key: c.key,
        slug: q.slug as string | null,
        name: q.text,
        fact: q.fact,
        group: group.get(c.key)!,
        score: q.score,
      })),
    ),
    races = cards.map((c) => ({
      key: c.key,
      slug: null,
      name: c.title,
      fact: c.fact.text,
      group: group.get(c.key)!,
      score: c.fact.score,
    }));
  return [...spread(deal(shorts, 5, week, turn)), ...deal(races, 2, week, turn)].map(({ score: _, ...p }, i) => ({
    ...p,
    date: new Date(Date.parse(newest) + (i + 1) * DAY).toISOString().slice(0, 10),
  }));
}

/* ── 달력 ─────────────────────────────────────────────── */

const stamp = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, "");
const plain = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");
/** 달력 파일은 한 줄이 75바이트를 넘으면 안 된다. 한글이 가운데서 잘리지 않게 글자 단위로 접는다 */
function fold(line: string): string {
  const size = (c: string) => new TextEncoder().encode(c).length;
  let out = "",
    n = 0;
  for (const c of line) {
    if (n + size(c) > 74) {
      out += "\r\n ";
      n = 1;
    }
    out += c;
    n += size(c);
  }
  return out;
}
/** 한 번 구독해 두면 매주 새 편성표로 바뀌는 달력. 일정마다 올릴 제목과 설명이 들어 있다 */
export function feed(o: {
  rows: { slot: Slot; match: Match; path: string }[];
  theme: string | null;
  hour: number;
  origin: string;
  now: number;
}): string {
  const host = new URL(o.origin).host;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//no1-match//KO",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${plain(`${NAME} 편성표${o.theme ? ` (${o.theme})` : ""}`)}`,
    "X-WR-TIMEZONE:Asia/Seoul",
    "REFRESH-INTERVAL;VALUE=DURATION:PT12H",
    "X-PUBLISHED-TTL:PT12H",
    ...o.rows.flatMap(({ slot, match, path }) => {
      const at = Date.parse(slot.date) + (o.hour - 9) * 3_600_000,
        w = postText(match, o.origin);
      return [
        "BEGIN:VEVENT",
        `UID:${slot.date}-${place(slot.slug ?? slot.key).toString(36)}@${host}`,
        `DTSTAMP:${stamp(o.now)}`,
        `DTSTART:${stamp(at)}`,
        `DTEND:${stamp(at + 1_800_000)}`,
        `SUMMARY:${plain(`쇼츠 올리기 · ${slot.name}`)}`,
        `URL:${o.origin}${path}`,
        `DESCRIPTION:${plain(`영상 저장: ${o.origin}${path}\n\n제목\n${w.title}\n\n설명\n${w.desc}`)}`,
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:${plain(slot.name)}`,
        "TRIGGER:PT0M",
        "END:VALARM",
        "END:VEVENT",
      ];
    }),
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}
