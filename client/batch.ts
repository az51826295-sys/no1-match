/** 화면 여러 개의 영상을 차례로 만들어 파일로 남긴다. 내 연재와 편성표가 같이 쓴다 */
import { makeMatch, postText, type Match, type Topic } from "../src/plan.ts";
import { save } from "./save.ts";

/** 파일 이름에 못 쓰는 글자를 닮은 글자로 바꾼다 */
const SAFE: Record<string, string> = { "?": "？", ":": "：", "/": "／", '"': "”", "|": "｜", "*": "＊" };
/** 파일 이름 = 유튜브 제목. 컴퓨터로 올리면 유튜브가 파일 이름을 제목 칸에 넣어 준다 */
export const fileName = (m: Match, ext: string) =>
  `${postText(m, location.origin)
    .title.replace(/[?:/"|*]/g, (c) => SAFE[c]!)
    .replace(/[\\<>]/g, " ")
    .trim()}.${ext}`;

export function download(blob: Blob, name: string): string {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  return url;
}

/** 캔버스에 쓰는 글꼴. 늦으면 기다리지 않고 기본 글꼴로 시작했다가, 오면 바뀐다 */
export const font = () =>
  Promise.race([
    Promise.all(["가1", "A1"].map((s) => document.fonts.load('40px "Black Han Sans"', s))).catch(() => []),
    new Promise((go) => setTimeout(go, 3000)),
  ]);

/** href 화면에 실린 기록을 읽어 그 화면의 기본 경기를 만든다. 새 에디션에서 빠진 질문이면 null */
export async function load(href: string, signal: AbortSignal): Promise<Match | null> {
  const doc = new DOMParser().parseFromString(await (await fetch(href, { signal })).text(), "text/html"),
    found = doc.querySelector("#topic")?.textContent;
  return found
    ? makeMatch(JSON.parse(found) as Topic, undefined, doc.querySelector<HTMLElement>("[data-stage]")?.dataset.solo)
    : null;
}

export async function bakeAll(
  list: ((signal: AbortSignal) => Promise<Match | null>)[],
  signal: AbortSignal,
  on: { progress(i: number, p: number): void; saved(i: number, m: Match): void; missed(i: number): void },
): Promise<void> {
  await font();
  for (const [i, open] of list.entries()) {
    const m = await open(signal);
    if (!m) {
      on.missed(i);
      continue;
    }
    const r = await save(
      m,
      (p) => on.progress(i, p),
      signal,
      () => {},
    );
    if (signal.aborted) throw signal.reason;
    const url = download(r.blob, fileName(m, r.ext));
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    on.saved(i, m);
  }
}
