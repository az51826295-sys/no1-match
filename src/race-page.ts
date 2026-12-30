/** 거실 운동회 화면. 자바스크립트가 없어도 상대가 몇 걸음을 뛰는지, 그 숫자가 어느 질문에서 왔는지 보인다 */
import { day } from "./plan.ts";
import { found, ICONS, json, page, remind, staleNote } from "./pages.ts";
import { makeRelay, PACES } from "./relay.ts";
import { LINE, NAME } from "./site.ts";
import { truth, type Truth } from "./truth.ts";
import { newestWeek } from "./week.ts";
import type { Topic } from "./plan.ts";
import type { Index } from "./store.ts";
import { GROUPS, type TopicKey } from "./topics.ts";
import { edition, esc, link, out } from "./view.ts";

/** 아이가 아는 이름이 나오는 종목. 첫 화면의 단추가 되고, 오늘의 종목도 이 안에서 날마다 바뀐다 */
const KIDS: readonly TopicKey[] = [
  "animals-dogs",
  "products-food-frozen",
  "animals-cats",
  "places-travel-countries",
  "products-food-instant",
  "content-film-animated",
  "products-food-chocolate",
  "products-baby-boardgames",
];
export function raceTopic(index: Index, now: number): string | undefined {
  const has = (f: (c: Index["cards"][number]) => boolean) =>
      KIDS.filter((k) => index.cards.some((c) => c.key === k && f(c))),
    /* 첫 화면의 제목이 "1위가 아닐 수도"라서, 정말로 어긋난 종목이 있으면 그 안에서 고른다 */
    odd = has((c) => !!c.most),
    l = odd.length ? odd : has(() => true);
  return l[Math.floor((now + 9 * 3_600_000) / 86_400_000) % Math.max(1, l.length)] ?? index.cards[0]?.key;
}

/** 뛰고 나면 열리는 답: 알아낸 사실, 질문별 근거, 원본. 뛰지 않는 사람은 아래에서 먼저 펼쳐 볼 수 있다 */
function reveal(t: Topic, x: Truth): string {
  const cell = (n: number, by: number, c: string) =>
      `<span class="bar" style="--v:${n};--n:${by}"><i class="${c}"></i><b>${n}번</b></span>`,
    top = x.kind === "top",
    asked = t.asks.reduce((n, q) => n + q.asked, 0),
    why =
      x.kind === "sum"
        ? `“${esc(x.key.text)}”에서 제일 크게 벌어졌습니다. GenRank.com 순위는 먼저 부른 이름과 많이 쓰는 AI가 부른 이름에 점수를 더 줍니다. 그래서 횟수와 순위가 어긋날 수 있습니다.`
        : x.kind === "one"
          ? x.total && x.total.b > x.total.a
            ? `질문 ${t.asks.length}개를 모두 더하면 다시 ${esc(x.b.name)} ${x.total.b}번, ${esc(x.a.name)} ${x.total.a}번입니다.`
            : `${esc(x.b.name)} 1위는 이 질문 하나가 아니라 ${esc(t.name)} 전체를 두고 매긴 순위입니다.`
          : `발표된 1위도 ${esc(x.king.name)}입니다.`,
    rows = (l: Truth["rows"]) =>
      l
        .map(
          (r) =>
            `<li${r === x.key && x.rows.length > 1 ? ' class="key"' : ""}><p>${esc(r.text)} <small>${out(link.question(r.slug), `${r.asked}번 물음, 답변 원본`)}</small></p>${cell(r.a, r.asked, "a")}${cell(r.b, r.asked, "b")}</li>`,
        )
        .join("\n");
  return `<p class="told">${esc(x.say)}</p>
<ul class="duel"><li class="who"><span class="a">${out(link.entity(x.a.slug), x.a.name)}</span><span class="b">${out(link.entity(x.b.slug), x.b.name)}${top ? "" : " <small>발표된 1위</small>"}</span></li>
${x.total && x.kind !== "one" ? `<li class="all"><p><b>질문 ${t.asks.length}개를 모두 더하면</b></p>${cell(x.total.a, asked, "a")}${cell(x.total.b, asked, "b")}</li>\n` : ""}${rows(x.rows.slice(0, 2))}</ul>
${x.rows.length > 2 ? `<details class="rest"><summary>나머지 질문 ${x.rows.length - 2}개도 보기</summary><ul class="duel">${rows(x.rows.slice(2))}</ul></details>` : ""}
<p class="why">${why}${x.kin ? " 비슷한 이름이 따로 불린 것은 더하지 않았습니다." : ""} 횟수 더하기는 저희가 했습니다. ${out(link.category(t.key), `${t.title} 공식 순위, ${edition(t.week)}`)}</p>`;
}

export function racePage(o: {
  topic: Topic;
  index: Index;
  origin: string;
  now: number;
  front: boolean;
}): string | null {
  const { topic: t, index, origin, now, front } = o,
    r = makeRelay(t, "easy", { name: "나", steps: [] });
  if (!r) return null;
  const m = r.match,
    x = truth(t),
    cards = new Map(index.cards.map((c) => [c.key, c])),
    asked = m.asked,
    foe = (k: number) => {
      const l = r.heats[k]!.foe.map((i) => m.run[i]!.name);
      return l.length > 2 ? `${l[0]} 등 ${l.length}` : l.join("·");
    },
    plan = r.heats.map((h, k) => `${foe(k)} ${h.goal}걸음`),
    order = m.run.map((_, i) => i).sort((a, b) => m.total[b]! - m.total[a]!),
    /* 상대의 이름은 문제의 답을 흘리므로 판이 열릴 때까지 가린다 */
    heats = `<ol class="heats">${m.legs.map((l, k) => `<li><i>${k + 1}</i><span>${esc(l.text)}</span><b>${r.heats[k]!.goal}걸음 <small>${out(link.question(l.slug), "답변 원본")}</small></b></li>`).join("")}</ol>`,
    kids = KIDS.flatMap((k) => cards.get(k) ?? []),
    shown = kids.some((c) => c.key === t.key) ? kids : [cards.get(t.key)!, ...kids].filter(Boolean);
  return page(
    {
      title: front
        ? `${NAME} - 쿵 하면 넘어지는 거실 운동회`
        : `${t.title}, AI가 제일 많이 부른 이름은 1위일까 | ${NAME}`,
      path: front ? "/" : link.race(t.key),
      image: front ? "/og/home.jpg" : `/og/run-${t.key}.jpg`,
      origin,
      weeks: index,
      desc: front
        ? `AI가 제일 많이 부른 이름이 1위가 아닌 종목이 ${index.cards.length}개 가운데 ${index.cards.filter((c) => c.most).length}개. 가족끼리 먼저 맞혀 보고, 거실에서 뛰어 확인합니다. 쿵 하면 넘어집니다. ${day(t.week)} 에디션, 출처 GenRank.com.`
        : `${x ? `${x.say} ` : ""}먼저 맞혀 보고 거실에서 뛰어 확인합니다. 상대는 ${plan.join(", ")}. ${day(t.week)} 에디션, 출처 GenRank.com.`,
      ...(front
        ? {
            ld: {
              "@context": "https://schema.org",
              "@type": "WebApplication",
              name: NAME,
              url: origin,
              applicationCategory: "GameApplication",
              operatingSystem: "Any",
              inLanguage: "ko",
              offers: { "@type": "Offer", price: "0", priceCurrency: "KRW" },
              description: LINE,
            },
          }
        : {}),
    },
    `<section class="hero race" data-race data-key="${esc(t.key)}">
<div class="pitch"><h1>${front ? "AI가 제일 많이 부른 이름, 1위가 아닐 수도" : `${esc(t.title)} 운동회`}</h1>
<p>먼저 맞혀 보고, 거실에서 뛰어 확인하세요. <b>쿵 하면 넘어집니다.</b></p>
<div class="wide-only">${heats}</div></div>
<div class="ground" id="quiz">${
      x
        ? `<div class="quiz" data-quiz><p class="hint">${esc(x.hint)}</p><h2>${esc(x.ask)}</h2>
<div class="picks">${x.picks.map((p) => `<button type="button" data-guess="${esc(p.slug)}" disabled>${esc(p.name)}</button>`).join("")}</div></div>`
        : ""
    }<div class="screen"><canvas width="720" height="1280" data-show role="img" aria-label="${esc(t.title)} 운동회 시범 장면: ${esc(m.run.map((x) => x.name).join(", "))}"></canvas><p class="wait" data-wait>운동장에 줄 긋는 중<span class="late">늦어지고 있습니다.<br><a href="">다시 불러오기</a></span></p></div>
<button type="button" class="${x ? "later" : "go"}" data-start disabled><span>${x ? "안 고르고 바로 뛰기" : "뛰기 시작"}</span></button></div>
<div class="side"><h2 class="mini">다른 문제</h2>
<nav class="chips" aria-label="종목">${shown.map((c) => `<a href="${link.race(c.key)}" data-key="${c.key}" data-edition="${c.week}"${c.key === t.key ? ' aria-current="page"' : ""}>${esc(c.title)}</a>`).join("")}<a href="#topics">모두 ${index.cards.length}개</a></nav>
${heats}
<p class="when">질문 하나가 한 판. AI ${t.ais.length}곳이 제일 많이 부른 이름이 상대로 나오고, 불린 횟수가 결승선입니다. ${out(link.category(t.key), edition(t.week))}</p>
<fieldset class="pace"><legend>빠르기</legend><label><input type="radio" name="pace" value="easy" checked><span>아이랑</span></label><label><input type="radio" name="pace" value="fast"><span>어른끼리</span></label></fieldset>
<p class="safe">폰은 꼭 쥐고, 발밑은 비우고, 양말은 벗고. 뒤꿈치를 들면 잘 안 넘어집니다.</p></div>
</section>
${staleNote(t.week, now)}
<div class="yard" data-yard hidden role="dialog" aria-modal="true" aria-label="거실 운동회">
<div class="track"><canvas width="720" height="1280" data-live></canvas>
<div class="warm" data-warm><p class="big">한 번 디디면 한 걸음,<br>AI가 부른 횟수가 결승선</p><ol class="feet" data-feet aria-hidden="true">${"<li></li>".repeat(5)}</ol><p data-warm-say role="status" aria-live="polite"></p></div>
<button type="button" class="hit" data-hit aria-label="두드려서 한 걸음"></button>
<button type="button" class="quit" data-quit aria-label="그만하기">그만</button></div>
<div class="done" data-done hidden>
<p class="verdict" data-verdict hidden></p>
<div class="fact" data-fact></div>
<p class="line" data-line></p>
<a class="go" data-more href="#topics"><span>다음 문제</span></a>
<p class="mine" data-mine></p>
<label class="who">뛴 사람 <input type="text" maxlength="6" value="나" data-name autocomplete="off"></label>
<button type="button" class="go second" data-next><span>다음 사람 뛰기</span></button>
<button type="button" class="go second" data-keep>${ICONS.save}<span>뛴 모습 영상으로 저장</span></button>
<p class="say" data-keep-say role="status" aria-live="polite">세로 영상. 얼굴은 나오지 않습니다</p>
<div class="after"><button type="button" class="small" data-pass hidden>${ICONS.send}<span>가족에게 보내기</span></button><button type="button" class="small" data-again>혼자 다시 뛰기</button><button type="button" class="small" data-close>종목 바꾸기</button></div>
</div></div>
<noscript><p class="warn">뛰기는 자바스크립트를 켜야 됩니다. 상대의 걸음 수와 근거는 아래에서 볼 수 있습니다.</p></noscript>
<section class="proof">${
      x
        ? `<details><summary>뛰지 않고 답과 근거 보기</summary><div data-truth data-answer="${esc(x.a.slug)}" data-name="${esc(x.a.name)}">${reveal(t, x)}</div></details>
`
        : ""
    }<details><summary>상대가 이만큼 뛰는 까닭</summary>
<p>이 걸음 수는 저희가 정하지 않았습니다. 질문마다 AI가 답하며 이름을 부른 횟수입니다. 제일 많이 불린 이름(굵은 글씨)이 그 판의 상대입니다.</p>
<ul class="rivals">${order.map((i) => `<li><i class="c${[0, 1, 3][i]}"></i>${out(link.entity(m.run[i]!.slug), m.run[i]!.name)}<b>${m.total[i]}번</b></li>`).join("")}</ul>
<table><thead><tr><th scope="col">질문</th>${order.map((i) => `<th scope="col">${esc(m.run[i]!.name)}</th>`).join("")}</tr></thead><tbody>${m.legs
      .map(
        (l) =>
          `<tr><th scope="row">${esc(l.text)} <small>${l.asked}번 물음 · ${out(link.question(l.slug), "답변 원본")}</small></th>${order.map((i) => (l.best.includes(i) ? `<td><strong>${l.calls[i]}</strong></td>` : `<td>${l.calls[i]}</td>`)).join("")}</tr>`,
      )
      .join(
        "",
      )}</tbody><tfoot><tr><th scope="row">세 질문을 더하면</th>${order.map((i) => `<td>${m.total[i]}</td>`).join("")}</tr></tfoot></table>
<p class="when">${day(t.from)} 주부터 ${day(t.to)} 주까지의 답. 매주 일요일 새 기록이 나오면 상대의 걸음도 바뀝니다. <a href="${link.topic(t.key)}">${esc(t.title)} 기록 모두 보기</a></p></details>
<details><summary>경기 규칙</summary>
<dl><dt>질문 하나가 한 판</dt><dd>그 질문에서 제일 많이 불린 이름이 상대이고, 불린 횟수가 결승선입니다. 상대보다 먼저 넘으면 깃발을 하나 받습니다. 세 판을 뜁니다.</dd>
<dt>한 번 디디면 한 걸음</dt><dd>폰이 받은 흔들림 한 번을 한 걸음으로 칩니다. 발바닥을 보는 것이 아니라서 손만 흔들어도 셉니다. 심판은 옆에 있는 가족입니다. 컴퓨터에서는 스페이스바를 누르거나 화면을 두드립니다.</dd>
<dt>쿵 하면 넘어짐</dt><dd>처음 다섯 걸음으로 평소 세기를 익히고, 그보다 훨씬 세게 디디면 1초 동안 넘어집니다. 폰이 받은 충격을 재는 것이라 바닥의 소음을 잰 값은 아닙니다.</dd>
<dt>다음 사람이 이어 뛰기</dt><dd>아이가 뛴 기록이 한 레인에 남고, 엄마나 아빠가 그 옆에서 뜁니다.</dd>
<dt>박이 터지면</dt><dd>GenRank.com이 발표한 1위가 나옵니다. 깃발은 오늘 거실의 결과라서 1위와 다를 수 있습니다.</dd></dl>
<p>질문은 이름이 여섯 번 이상 불린 것 가운데 상대가 서로 다른 셋을 먼저 고릅니다. 상대는 아이랑 뛸 때 ${PACES.easy}초, 어른끼리 뛸 때 ${PACES.fast}초에 한 걸음을 딛습니다. 결승선까지의 걸음 수는 어느 쪽이든 같습니다.</p></details></section>
${front ? found(index, t.key) : ""}
<section class="topics" id="topics" aria-labelledby="topics-h"><h2 id="topics-h">우리 집 깃발</h2>
<p data-flags>문제 ${index.cards.length}개, 종목마다 깃발 셋. 뛰면 여기에 꽂힙니다.</p>
<p class="when">일요일에 새 에디션이 나오면 답과 결승선이 바뀌어, 깃발을 다시 걸고 뜁니다. 이 기기에만 남습니다. <a href="${esc(remind(origin, now, true))}" target="_blank" rel="noopener">일요일마다 알림 받기</a></p>
${GROUPS.map((g) => {
  const l = g.keys.flatMap((k) => cards.get(k) ?? []);
  return l.length
    ? `<h3>${esc(g.name)}</h3><nav class="chips" aria-label="${esc(g.name)}">${l.map((c) => `<a href="${link.race(c.key)}" data-key="${c.key}" data-edition="${c.week}"${c.key === t.key ? ' aria-current="page"' : ""}>${esc(c.title)}</a>`).join("")}</nav>`
    : "";
}).join("\n")}
<p class="when">${edition(newestWeek(index))} · 뛰지 않고 영상만 만들려면 <a href="/shorts">쇼츠 만들기</a></p></section>
<script type="application/json" id="ground">${json(t)}</script>`,
  );
}
