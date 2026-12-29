/** 서버와 브라우저가 같이 쓰는 조각들. 처음 화면은 서버가, 선수를 바꾼 뒤에는 브라우저가 같은 함수로 그린다 */
import { SITE } from "./genrank.ts";
import { byRank, day, josa, short, type Match, type Topic } from "./plan.ts";

export const esc = (s: string | number) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const link = {
  topic: (key: string) => `/t/${key}`,
  runner: (slug: string) => `/r/${encodeURIComponent(slug)}`,
  category: (key: string) => `${SITE}/c/${key}`,
  question: (slug: string) => `${SITE}/q/${encodeURIComponent(slug)}`,
  entity: (slug: string) => `${SITE}/e/${encodeURIComponent(slug)}`,
};
/** GenRank.com 원본으로 나가는 링크. 숫자 옆에는 늘 이것을 둔다 */
export const out = (href: string, label: string, cls = "") =>
  `<a class="out ${cls}" href="${esc(href)}" target="_blank" rel="noopener">${esc(label)}</a>`;
export const edition = (week: string) => `${day(week)} 에디션`;
const sum = (l: readonly number[]) => l.reduce((a, b) => a + b, 0);

/** 질문마다 누가 몇 번 불렸나. 막대 한 칸이 AI 의 답 하나다 */
export function evidence(m: Match): string {
  const t = m.topic;
  return m.legs
    .map((l, k) => {
      const ask = t.asks.find((q) => q.slug === l.slug)!,
        first = ask.top[0],
        outside = first && !m.run.some((r) => r.slug === first.slug) ? first : null;
      return `<section class="ask" id="q${k + 1}" data-ask="${esc(l.slug)}">
  <h3><span class="no">${k + 1}</span>${esc(l.text)}</h3>
  <ul class="bars" style="--n:${l.asked}">${m.run
    .map(
      (r, i) => `
    <li><span class="who">${esc(short(r.name, 11))}</span><span class="track" aria-hidden="true"><i class="c${i}" style="--v:${l.calls[i]}"></i></span><b>${l.calls[i]}번</b></li>`,
    )
    .join("")}
  </ul>
  <p class="note">${l.asked}번 물음${outside ? ` · 이 질문에서 제일 많이 불린 이름은 따로 있습니다: ${out(link.entity(outside.slug), outside.name)} ${outside.calls}번` : ""} · ${out(link.question(l.slug), "답변 원본")}</p>
</section>`;
    })
    .join("\n");
}

/** 발표된 순위 여덟. 불린 횟수는 우리가 더한 값이라 따로 적는다 */
export function ranking(t: Topic, here = ""): string {
  return `<table class="rank"><caption>${esc(t.name)} 공식 순위 ${out(link.category(t.key), `GenRank.com ${edition(t.week)}`)}</caption>
<thead><tr><th scope="col">순위</th><th scope="col">이름</th><th scope="col">지난주</th><th scope="col">불린 횟수</th></tr></thead>
<tbody>${byRank(t.runners)
    .map((r) => {
      const i = t.runners.indexOf(r),
        move = r.prev === null ? "처음" : r.prev === r.rank ? "그대로" : `${r.prev}위`;
      return `<tr${r.slug === here ? ' class="here"' : ""}><td><b>${r.rank}위</b></td><th scope="row"><a href="${esc(link.runner(r.slug))}">${esc(r.name)}</a>${r.full === r.name ? "" : `<small>${esc(r.full)}</small>`} ${out(link.entity(r.slug), "원본")}</th><td>${move}</td><td>${sum(t.asks.map((q) => sum(q.calls[i]!)))}번</td></tr>`;
    })
    .join("")}</tbody></table>`;
}

/** 이 영상이 무엇을 센 것인지 한 문단 */
export const about = (m: Match) =>
  `AI ${m.topic.ais.length}곳(${m.topic.ais.map((a) => esc(a.name)).join(", ")})에 질문 ${m.legs.length}개를 모두 ${m.asked}번 물은 기록입니다. 답 하나에 이름이 나오면 콩주머니 하나, 선수는 받은 콩주머니만큼 달립니다. 달린 거리는 저희가 더한 값이고, 시상대 순위는 GenRank.com이 발표한 그대로입니다.${m.skipped ? ` 고른 선수가 거의 안 불린 질문 ${m.skipped}개는 영상에서 뺐습니다.` : ""}`;

export const reveal = (m: Match) => {
  const [a, b] = byRank(m.run);
  return `${josa(short(a!.name), "이", "가")} ${a!.rank}위, ${josa(short(b!.name), "이", "가")} ${b!.rank}위`;
};
