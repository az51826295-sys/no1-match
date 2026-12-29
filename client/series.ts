/** 내 연재: 저장한 종목과 에디션을 이 브라우저에만 적어 둔다. 화수는 저장한 에디션 수로 센다 */
const KEY = "no1-series";
/** name = 화면에 보일 이름, of = 어느 종목의 기록을 쓰나(예전에 적은 것에는 없고, 그때는 열쇠가 곧 종목이다) */
export type Series = Record<string, { name: string; weeks: string[]; of?: string }>;
export function read(): Series {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return v && typeof v === "object" ? (v as Series) : {};
  } catch {
    return {};
  }
}
function write(s: Series) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* 저장이 막힌 브라우저에서도 영상은 만들어진다 */
  }
}
export function keep(key: string, name: string, week: string, of: string): number {
  const s = read(),
    one = s[key] ?? { name, weeks: [] };
  if (!one.weeks.includes(week)) one.weeks.push(week);
  one.weeks.sort();
  s[key] = { name, weeks: one.weeks, of };
  write(s);
  return one.weeks.indexOf(week) + 1;
}
export function drop(key: string) {
  const s = read();
  delete s[key];
  write(s);
}
/** 이 에디션이 몇 화인가. 아직 저장 전이면 다음 화 */
export function episode(key: string, week: string): number {
  const w = read()[key]?.weeks ?? [],
    i = w.indexOf(week);
  return i >= 0 ? i + 1 : w.length + 1;
}

/* 편성표에서 저장한 편. 에디션이 바뀌면 지난 것은 지운다 */
const WEEK = "no1-week";
export function saved(week: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(WEEK) ?? "{}") as Record<string, unknown>;
    return Array.isArray(v[week]) ? (v[week] as string[]) : [];
  } catch {
    return [];
  }
}
export function stamp(week: string, slot: string) {
  try {
    localStorage.setItem(WEEK, JSON.stringify({ [week]: [...new Set([...saved(week), slot])] }));
  } catch {
    /* 표시만 안 남는다 */
  }
}
