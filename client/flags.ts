/** 우리 집 깃발: 종목마다 이번 에디션에서 꽂은 깃발 수를 이 브라우저에만 적어 둔다 */
const KEY = "no1-flags";
/** week = 뛴 에디션, won = 그때 제일 많이 받은 깃발, hit = 문제를 맞혔나(안 골랐으면 없다) */
export type Flag = { week: string; won: number; hit?: boolean };
export function flags(): Record<string, Flag> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return v && typeof v === "object" ? (v as Record<string, Flag>) : {};
  } catch {
    return {};
  }
}
export function plant(key: string, week: string, won: number, hit?: boolean) {
  const all = flags(),
    old = all[key]?.week === week ? all[key] : undefined,
    /* 답을 본 뒤에 다시 고른 것은 맞힌 것으로 치지 않는다 */
    first = old ? old.hit : hit;
  all[key] = { week, won: Math.max(won, old?.won ?? 0), ...(first === undefined ? {} : { hit: first }) };
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* 표시만 안 남는다 */
  }
}
/** 목록에 깃발을 꽂고, 아직 안 뛴 종목 가운데 다음 것을 돌려준다 */
export function board(here: string): { next: HTMLAnchorElement | null; text: string } {
  const all = flags(),
    links = [...document.querySelectorAll<HTMLAnchorElement>("a[data-key]")],
    keys = new Set(links.map((a) => a.dataset.key!));
  let done = 0,
    won = 0,
    hits = 0,
    again = 0;
  for (const a of links) {
    const f = all[a.dataset.key!],
      old = !!f && f.week < a.dataset.edition!;
    a.classList.toggle("ran", !!f && !old);
    a.querySelector("small")?.remove();
    if (!f) continue;
    const s = document.createElement("small");
    s.textContent = old ? "새 문제" : `깃발 ${f.won}`;
    a.append(s);
  }
  for (const k of keys) {
    const f = all[k];
    if (!f) continue;
    if (f.week < links.find((a) => a.dataset.key === k)!.dataset.edition!) again++;
    else {
      done++;
      won += f.won;
      if (f.hit) hits++;
    }
  }
  const open = links.filter((a) => a.dataset.key !== here && !a.classList.contains("ran")),
    text = done
      ? `문제 ${keys.size}개 가운데 ${done}개를 뛰어 깃발 ${won}개${hits ? `, 맞힌 문제 ${hits}개` : ""}.${again ? ` 새 에디션으로 다시 열린 문제 ${again}개.` : ""}`
      : again
        ? `새 에디션이 나왔습니다. 뛰었던 문제 ${again}개가 다시 열렸습니다.`
        : "";
  return { next: open[0] ?? links.find((a) => a.dataset.key !== here) ?? null, text };
}
