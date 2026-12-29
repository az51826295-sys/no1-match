/** 내 연재: 저장한 종목과 에디션을 이 브라우저에만 적어 둔다. 화수는 저장한 에디션 수로 센다 */
const KEY = "no1-series";
export type Series = Record<string, { name: string; weeks: string[] }>;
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
export function keep(key: string, name: string, week: string): number {
  const s = read(),
    one = s[key] ?? { name, weeks: [] };
  if (!one.weeks.includes(week)) one.weeks.push(week);
  one.weeks.sort();
  s[key] = { name, weeks: one.weeks };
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
