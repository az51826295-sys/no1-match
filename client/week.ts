/** 편성표 화면: 날마다 작은 미리 보기, 날짜 고르기, 한꺼번에 저장, 올릴 글 복사, 달력 시각 */
import { makeMatch, type Match, type Topic } from "../src/plan.ts";
import { themePath } from "../src/topics.ts";
import { bakeAll, font } from "./batch.ts";
import { copy } from "./copy.ts";
import { Player } from "./player.ts";
import { Unable } from "./save.ts";
import { keep, saved, stamp } from "./series.ts";

export async function week() {
  const box = document.querySelector<HTMLElement>("[data-week]");
  if (!box) return;
  const edition = box.dataset.week!,
    theme = box.dataset.theme!,
    rows = [...box.querySelectorAll<HTMLElement>("[data-slot]")],
    go = box.querySelector<HTMLButtonElement>("[data-all]")!,
    text = go.querySelector("span")!,
    say = box.querySelector<HTMLElement>("[data-all-say]")!,
    take = (li: HTMLElement) => li.querySelector<HTMLInputElement>("[data-take]")!,
    phone = matchMedia("(pointer: coarse)").matches,
    topics = new Map(
      (JSON.parse(box.querySelector("#topics")!.textContent!) as Topic[]).map((t) => [t.key, t] as const),
    ),
    races = new Map<HTMLElement, Match>();
  let stop: AbortController | null = null;
  for (const li of rows) races.set(li, makeMatch(topics.get(li.dataset.key!)!, undefined, li.dataset.solo)!);

  const mark = (li: HTMLElement) => {
    li.querySelector<HTMLElement>("[data-saved]")!.hidden = false;
    take(li).checked = false;
  };
  const picked = () => rows.filter((li) => take(li).checked);
  const label = () => {
    const n = picked().length;
    go.disabled = !n;
    text.textContent = n ? `고른 ${n}편 한꺼번에 저장` : "저장할 날을 고르세요";
  };
  const done = saved(edition);
  for (const li of rows) {
    if (done.includes(li.dataset.slot!)) mark(li);
    take(li).onchange = label;
  }
  label();

  go.onclick = async () => {
    if (stop) {
      stop.abort();
      return;
    }
    const list = picked(),
      mine = (stop = new AbortController());
    let n = 0;
    for (const li of rows) take(li).disabled = true;
    go.classList.add("busy");
    say.textContent = phone ? "화면을 켜 둔 채 기다려 주세요" : "차례로 만드는 중입니다";
    text.textContent = `1/${list.length} 0% · 누르면 그만두기`;
    try {
      await bakeAll(
        list.map((li) => async () => races.get(li)!),
        mine.signal,
        {
          progress(i, p) {
            go.style.setProperty("--p", `${Math.round(((i + p) / list.length) * 100)}%`);
            text.textContent = `${i + 1}/${list.length} ${Math.round(p * 100)}% · 누르면 그만두기`;
          },
          saved(i) {
            n++;
            stamp(edition, list[i]!.dataset.slot!);
            mark(list[i]!);
            say.textContent = `${n}편 저장했습니다${phone ? " · 화면을 켜 두세요" : ""}`;
          },
          missed() {},
        },
      );
      say.textContent = `${n}편 모두 저장했습니다. 날마다 하나씩 올리고, 글은 그 날의 “올릴 때 붙일 글”에서 복사하세요.`;
    } catch (e) {
      say.textContent = mine.signal.aborted
        ? `${n}편까지 저장하고 멈췄습니다.`
        : e instanceof Unable
          ? e.message
          : `${n}편까지 저장했습니다. 나머지는 다시 눌러 주세요.`;
    } finally {
      if (n)
        keep(
          theme ? `week/${themePath(theme)}` : "week",
          theme ? `${theme} 편성표` : "매일 한 편 편성표",
          edition,
          "week",
        );
      stop = null;
      go.classList.remove("busy");
      go.style.removeProperty("--p");
      for (const li of rows) take(li).disabled = false;
      label();
    }
  };
  for (const b of box.querySelectorAll<HTMLButtonElement>("[data-paste]"))
    b.onclick = () => void copy(b, document.querySelector<HTMLTextAreaElement>(`#${b.dataset.paste}`)!.value);
  const hour = document.querySelector<HTMLSelectElement>("[data-hour]");
  if (hour)
    hour.onchange = () => {
      for (const a of document.querySelectorAll<HTMLAnchorElement>("[data-cal]"))
        a.href = a.getAttribute("href")!.replace(/h(=|%3D)\d+$/, `h$1${hour.value}`);
    };

  /* 결승선 바로 앞 장면을 걸어 둔다. 마우스를 올리면 처음부터 달린다 */
  await font();
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  for (const [li, m] of races) {
    const at = m.time.tape - 0.35,
      pic = li.querySelector("canvas")!,
      player = new Player(pic, m, () => {});
    player.show(m, at);
    if (still || phone) continue;
    pic.onpointerenter = () => {
      player.show(m);
      player.play();
    };
    pic.onpointerleave = () => {
      player.pause();
      player.show(m, at);
    };
  }
}
