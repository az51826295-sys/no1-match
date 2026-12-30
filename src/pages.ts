/** 서버가 그리는 화면들. 자바스크립트 없이도 글·순위·근거·링크가 모두 보인다 */
import {
  asked,
  byRank,
  count,
  day,
  facts,
  josa,
  lineup,
  makeMatch,
  postText,
  short,
  solos,
  type Ask,
  type Match,
  type Topic,
} from "./plan.ts";
import { API_DOCS, NAME, REPO, SHOW } from "./site.ts";
import { weekStart, type Card, type Index } from "./store.ts";
import { GROUPS, TOPICS } from "./topics.ts";
import { about, edition, esc, evidence, link, out, ranking, throws } from "./view.ts";
import { DAYS, newestWeek, schedule, themes, today, type Slot } from "./week.ts";

const DAY = 86_400_000;
const icon = (d: string) =>
  `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ICONS = {
  save: icon('<path d="M12 4v11m0 0 5-5m-5 5-5-5M5 20h14"/>'),
  send: icon('<path d="M12 15V4m0 0L8 8m4-4 4 4M6 12H5v8h14v-8h-1"/>'),
  copy: icon('<path d="M9 9h10v11H9zM15 9V4H5v11h4"/>'),
  sound: icon('<path d="M5 9.5v5h3.5L13 18V6L8.500 9.500zM16.500 9a4.500 4.500 0 0 1 0 6"/>'),
};
/** 이름표에 붙는 박. 영상 속 박과 같은 그림이다 */
const GOURD =
  '<svg class="gourd" viewBox="0 0 40 44" width="34" height="38" aria-hidden="true"><path d="M20 0v6" stroke="#23201B" stroke-width="3"/><path d="M20 6a17 17 0 0 0 0 34z" fill="#1F63B5"/><path d="M20 6a17 17 0 0 1 0 34z" fill="#D23528"/><path d="M20 6a17 17 0 0 1 0 34 17 17 0 0 1 0-34zm0 0v34" fill="none" stroke="#23201B" stroke-width="3"/></svg>';

type Head = {
  title: string;
  desc: string;
  path: string;
  image?: string;
  origin: string;
  ld?: object;
  index?: boolean;
  /** 종목마다 지금 보여 주는 에디션. 내 연재에서 다음 화가 나왔는지 볼 때 쓴다 */ weeks?: Index;
};
export function page(h: Head, body: string): string {
  const url = h.origin + h.path,
    image = `${h.origin}${h.image ?? "/og/home.jpg"}`;
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(h.title)}</title>
<meta name="description" content="${esc(h.desc)}">
<link rel="canonical" href="${esc(url)}">${h.index === false ? '\n<meta name="robots" content="noindex">' : ""}
<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(NAME)}"><meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(h.title)}"><meta property="og:description" content="${esc(h.desc)}">
<meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(image)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#A9D3E6">
<link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/icon-180.png"><link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/fonts/black-han-sans-ko.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css">
<script src="/app.js" type="module"></script>${h.ld ? `\n<script type="application/ld+json">${JSON.stringify(h.ld).replace(/</g, "\\u003c")}</script>` : ""}
</head>
<body>
<a class="skip" href="#main">본문으로</a>
<header class="top"><a class="name" href="/">${GOURD}<span>${esc(NAME)}</span></a><nav aria-label="주 메뉴" data-weeks="${esc(h.weeks ? [...h.weeks.cards.map((c) => `${c.key}:${c.week}`), `week:${newestWeek(h.weeks)}`].join(",") : "")}"><a href="/#topics">종목</a><a href="/shorts">쇼츠 만들기<b data-new hidden></b></a></nav></header>
<main id="main">
${body}
</main>
<footer class="foot">
<p><b>출처: ${out("https://www.genrank.com/ko-kr", "GenRank.com")}</b> · 순위와 질문별 기록은 ${out(API_DOCS, "GenRank.com API v2")}로 받습니다. AI가 답에서 부른 이름을 센 기록이며, 품질이나 판매 순위가 아닙니다. GenRank.com이 이 영상이나 이름을 추천한다는 뜻도 아닙니다.</p>
<p>저장한 종목은 이 브라우저에만 적습니다. 영상도 이 기기 안에서 만들고 어디로도 보내지 않습니다. 방문 수만 쿠키 없이 셉니다(Cloudflare Web Analytics).${REPO ? ` · ${out(REPO, "소스 코드")}` : ""}</p>
</footer>
</body>
</html>`;
}
export const json = (x: unknown) => JSON.stringify(x).replace(/</g, "\\u003c");

/** 새 에디션이 나올 때가 지났는데 아직 못 받았으면 그렇다고 적는다 */
export function staleNote(week: string, now: number): string {
  const late = now - (weekStart(week) + 8 * DAY);
  if (late < 0) return "";
  return `<p class="warn" role="note">새 에디션을 아직 받지 못했습니다. 아래는 ${day(week)} 에디션 기록입니다.</p>`;
}

/** 미리 보기와 저장 단추. 움직이는 부분은 client/app.ts 가 맡는다 */
function stage(m: Match, picks: string, now: number, origin: string): string {
  const name = m.title;
  return `<div class="stage" data-stage data-run="${esc(m.run.map((r) => r.slug).join(","))}"${m.solo ? ` data-solo="${esc(m.solo)}"` : ""}>
<div class="screen"><canvas width="720" height="1280" role="img" aria-label="${esc(name)} 미리 보기: ${esc(m.run.map((r) => r.name).join(", "))}"></canvas><p class="wait" data-wait>운동장에 줄 긋는 중</p><button class="tap" type="button" data-play aria-label="멈춤"></button></div>
<div class="bar"><input type="range" min="0" max="1000" value="0" step="1" data-seek aria-label="영상 위치"><button type="button" class="small" data-sound aria-pressed="false">${ICONS.sound}<span>소리 켜기</span></button></div>
<button type="button" class="go" data-save>${ICONS.save}<span>이 영상 저장하기</span></button>
<p class="say" data-say role="status" aria-live="polite">세로 1080×1920 · ${Math.round(m.time.total)}초 · 소리까지 들어간 파일</p>
<div class="after" data-after hidden>
<button type="button" class="go second" data-send>${ICONS.send}<span>유튜브 앱으로 보내기</span></button>
<a class="go second" href="https://www.youtube.com/upload" target="_blank" rel="noopener" data-upload>유튜브 올리기 화면 열기</a>
<button type="button" class="small" data-copy="title">${ICONS.copy}<span>제목 복사</span></button><button type="button" class="small" data-copy="desc">${ICONS.copy}<span>설명 복사</span></button>
<a class="small" data-file>파일 다시 받기</a><a class="small" href="${esc(remind(origin, now))}" target="_blank" rel="noopener">다음 화 알림 넣기</a>
</div>
${picks}
</div>
<noscript><p class="warn">영상은 자바스크립트를 켜야 만들 수 있습니다. 순위와 질문별 기록은 아래에서 그대로 볼 수 있습니다.</p></noscript>
<script type="application/json" id="topic">${json(m.topic)}</script>`;
}
/** 올릴 때 붙여 넣는 제목과 설명 */
function words(m: Match, origin: string): string {
  const w = postText(m, origin);
  return `<div class="words"><h2>올릴 때 붙일 글</h2>
<label for="w-title">제목</label><div class="copy"><textarea id="w-title" rows="2" readonly data-title>${esc(w.title)}</textarea><button type="button" class="small" data-copy="title">${ICONS.copy}<span>제목 복사</span></button></div>
<label for="w-desc">설명</label><div class="copy"><textarea id="w-desc" rows="7" readonly data-desc>${esc(w.desc)}</textarea><button type="button" class="small" data-copy="desc">${ICONS.copy}<span>설명 복사</span></button></div></div>`;
}
/** 트랙 한 줄: 종목 이름, 이번 주 사실, 네 선수가 온 자리 */
const laneRow = (c: Card, no: number) =>
  `<li><a href="${link.topic(c.key)}"><span class="lane-no" aria-hidden="true">${no}</span><span class="lane-name">${esc(c.title)}</span><span class="lane-fact">${esc(c.fact.text)}</span><span class="lane-run" aria-hidden="true">${c.run.map((r, i) => `<i class="c${i}" style="--at:${r.at}"></i>`).join("")}</span></a></li>`;

const FRONT: readonly string[] = TOPICS.slice(0, 12);
/** 오늘의 경기. 누구나 아는 앞쪽 종목 가운데 이야깃거리가 센 것들이 날마다 하나씩 돌아간다 */
export function todays(index: Index, now: number): Card | undefined {
  const best = [...index.cards]
    .sort((a, b) => b.fact.score - a.fact.score || (a.key < b.key ? -1 : 1))
    .filter((c) => FRONT.includes(c.key) && c.fact.score >= 380);
  const list = best.length ? best : index.cards;
  return list[Math.floor((now + 9 * 3_600_000) / DAY) % Math.max(1, list.length)];
}

export function home(o: { index: Index; topic: Topic; origin: string; now: number }): string {
  const { index, topic, origin, now } = o,
    m = makeMatch(topic)!,
    cards = new Map(index.cards.map((c) => [c.key, c])),
    newest = newestWeek(index),
    mixed = index.cards.filter((c) => c.week !== newest).length;
  const hot = [...index.cards]
    .filter((c) => c.key !== topic.key)
    .sort((a, b) => b.fact.score - a.fact.score)
    .slice(0, 3);
  const f = facts(m)[0]!;
  return page(
    {
      title: `얼굴 없이 만드는 이번 주 쇼츠 - AI가 부른 이름의 경주 | ${NAME}`,
      path: "/shorts",
      image: "/og/shorts.jpg",
      origin,
      weeks: index,
      desc: `AI가 부른 이름만큼 달리는 운동회 영상. 이번 주 종목 ${index.cards.length}개에서 하나를 고르면 30초 세로 영상이 파일로 저장됩니다. ${day(newest)} 에디션, 출처 GenRank.com.`,
      ld: {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        name: `${NAME} 쇼츠 만들기`,
        url: `${origin}/shorts`,
        applicationCategory: "MultimediaApplication",
        operatingSystem: "Any",
        inLanguage: "ko",
        offers: { "@type": "Offer", price: "0", priceCurrency: "KRW" },
        description: "얼굴도 목소리도 없이, 이번 주 쇼츠 한 편",
      },
    },
    `<section class="hero">
<div class="pitch"><h1>얼굴도 목소리도 없이,<br>이번 주 쇼츠 한 편</h1>
<p>AI가 부른 이름만큼 달리는 운동회 영상. 종목만 고르면 파일로 저장됩니다.</p></div>
${stage(m, `<a class="small wide" href="${link.topic(topic.key)}#pick">선수 바꾸기</a>`, now, origin)}
<div class="side"><p class="today"><b>오늘의 경기 · ${esc(m.title)}</b>${esc(f.text)}. ${out(link.category(topic.key), edition(topic.week))}</p>
<ol class="lanes wide-only">${hot.map((c, i) => laneRow(c, i + 1)).join("")}</ol></div>
</section>
${staleNote(newest, now)}
<section class="board" aria-labelledby="board-h"><h2 id="board-h">매일 올린다면, 이번 주 일곱 편</h2>
<ol class="days">${schedule(index)
      .map(
        (s, i) =>
          `<li${s.date === today(now) ? ' class="now"' : ""}><b>${DAYS[i]}</b><a href="${s.slug ? link.solo(s.slug) : link.topic(s.key)}">${esc(slotName(s))}</a></li>`,
      )
      .join("")}</ol>
<p><a class="go second" href="${link.week()}">일곱 편 한꺼번에 저장하러 가기</a></p>
<p class="themes">채널 성격에 맞춘 편성표: ${themes.map((x) => `<a href="${link.week(x)}">${esc(x)}</a>`).join(" ")}</p></section>
<section class="topics" id="topics" aria-labelledby="topics-h"><h2 id="topics-h">이번 주에 찍을 종목 ${index.cards.length}개</h2>
<p class="when">${edition(newest)} · 매주 일요일에 새로 잽니다${mixed ? ` · ${mixed}개 종목은 새 기록을 받는 중` : ""}</p>
${GROUPS.map((g) => {
  const l = g.keys.flatMap((k) => cards.get(k) ?? []);
  return l.length ? `<h3>${esc(g.name)}</h3><ol class="lanes">${l.map((c, i) => laneRow(c, i + 1)).join("")}</ol>` : "";
}).join("\n")}
</section>
<section class="series" id="series" aria-labelledby="series-h"><h2 id="series-h">내 연재</h2>
<div data-series><p>영상을 저장한 종목이 여기에 모입니다. 새 에디션이 나오면 같은 종목의 다음 화를 한꺼번에 만들 수 있습니다.</p></div>
<p class="remind"><a class="small" href="${esc(remind(origin, now))}" target="_blank" rel="noopener">월요일 아침 알림 넣기</a><a class="small" href="/weekly.ics">다른 달력(.ics)</a></p></section>
${found(index)}
<section class="rules" aria-labelledby="rules-h"><h2 id="rules-h">경기 규칙</h2>
<dl><dt>콩주머니 하나</dt><dd>AI의 답 하나에 그 이름이 나왔다는 뜻입니다. 던지는 AI도, 개수도 기록 그대로입니다.</dd>
<dt>달린 거리</dt><dd>최근 4주 동안 질문별로 불린 횟수를 더한 값입니다. 더하기는 저희가 했습니다.</dd>
<dt>박이 터지면</dt><dd>GenRank.com이 발표한 순위가 그대로 내려옵니다. 많이 불렸다고 늘 1위는 아닙니다.</dd></dl></section>`,
  );
}

/** 종목을 다 훑어야 보이는 일: 제일 많이 불린 이름과 발표된 1위가 어긋난 종목들. ask 를 주면 그 종목은 답을 가리고 문제로 남긴다 */
export function found(index: Index, ask = ""): string {
  const most = index.cards.filter((c) => c.most),
    zero = index.cards.filter((c) => c.zero && c.key !== ask);
  if (!most.length) return "";
  return `<section class="found" id="found" aria-labelledby="found-h"><h2 id="found-h">종목 ${index.cards.length}개 가운데 ${most.length}개는<br>제일 많이 불린 이름이 1위가 아닙니다</h2>
<p>GenRank.com 순위는 먼저 부른 이름일수록, 많이 쓰는 AI가 부를수록 점수를 더 줍니다. 그래서 횟수로는 이기고 순위로는 지는 이름이 나옵니다. 질문별 횟수를 더해 공식 순위 옆에 놓아야 보이는 일입니다.</p>
<ul class="gap">${most
    .map((c) =>
      c.key === ask
        ? `<li><a href="#quiz">${esc(c.title)}</a><span>지금 낸 문제입니다</span><span>뛰면 답이 열립니다</span></li>`
        : `<li><a href="${ask ? link.race(c.key) : link.topic(c.key)}">${esc(c.title)}</a><span><b>${esc(c.most!.name)}</b> ${out(link.entity(c.most!.slug), `${c.most!.calls}번`)}</span><span>1위 ${esc(c.most!.first)} ${c.most!.firstCalls}번</span>${out(link.category(c.key), day(c.week).slice(6))}</li>`,
    )
    .join("")}</ul>
${
  zero.length
    ? `<p>1위인데 한 번도 안 불린 질문도 있습니다. ${zero
        .slice(0, 3)
        .map(
          (c) =>
            `<a href="${link.topic(c.key)}">${esc(c.zero!.name)}</a>에게는 “${esc(c.zero!.ask)}”가 그랬습니다(${c.zero!.asked}번 중 0번, ${out(link.question(c.zero!.slug), "답변 원본")}).`,
        )
        .join(" ")}</p>`
    : ""
}</section>`;
}

/** 구글 캘린더에 매주 알림을 넣는 주소. race = 운동회 알림(일요일 오후) */
export const remind = (origin: string, now: number, race = false) =>
  `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text: race ? `${NAME}: 새 문제 나온 날` : `이번 주 ${SHOW} 올리기`, details: race ? `${origin}/#topics` : `${origin}/shorts#series`, dates: race ? `${stamp(nextMonday(now) - 64_800_000)}/${stamp(nextMonday(now) - 63_000_000)}` : `${stamp(nextMonday(now))}/${stamp(nextMonday(now) + 1_800_000)}`, recur: `RRULE:FREQ=WEEKLY;BYDAY=${race ? "SU" : "MO"}` })}`;
const stamp = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, "");
/** 다음 월요일 아침 9시(한국 시각) */
export function nextMonday(now: number): number {
  const k = new Date(now + 9 * 3_600_000),
    add = (8 - k.getUTCDay()) % 7 || 7;
  return Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() + add, 0, 0, 0);
}
export function calendar(origin: string, now: number): string {
  const at = nextMonday(now);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//no1-match//KO`,
    "BEGIN:VEVENT",
    `UID:weekly@${new URL(origin).host}`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(at)}`,
    `DTEND:${stamp(at + 1_800_000)}`,
    "RRULE:FREQ=WEEKLY;BYDAY=MO",
    `SUMMARY:이번 주 ${SHOW} 올리기`,
    `URL:${origin}/shorts#series`,
    `DESCRIPTION:${origin}/shorts#series`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:새 에디션이 나왔습니다",
    "TRIGGER:PT0M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

const slotName = (s: Slot) => (s.slug ? s.name : `${s.name} ${SHOW}`);
/** 편성표 한 칸에 들어가는 것 */
export type Row = { slot: Slot; match: Match; path: string };
/** 편성표의 이름만 있는 칸에, 창고에서 꺼낸 기록으로 경기를 붙인다 */
export const rowsOf = (slots: Slot[], topics: Map<string, Topic>): Row[] =>
  slots.flatMap((slot) => {
    const t = topics.get(slot.key),
      match = t && makeMatch(t, undefined, slot.slug ?? undefined);
    return match ? [{ slot, match, path: slot.slug ? link.solo(slot.slug) : link.topic(slot.key) }] : [];
  });

/** 편성표 화면: 월요일부터 일요일까지 하루 한 편. 고른 편을 한꺼번에 저장하고, 올릴 글을 날마다 복사한다 */
export function weekPage(o: {
  rows: Row[];
  index: Index;
  theme: string | null;
  turn: number;
  origin: string;
  now: number;
}): string {
  const { rows, index, theme, turn, origin, now } = o,
    week = newestWeek(index),
    mixed = index.cards.filter((c) => c.week !== week).length,
    date = today(now),
    left = rows.filter((r) => r.slot.date >= date).length || rows.length,
    from = rows[0]!.slot.date,
    to = rows.at(-1)!.slot.date,
    path = link.week(theme),
    names = (l: Slot[]) => l.map((s) => s.slug ?? s.key).join(),
    more = names(schedule(index, theme, turn + 1)) !== names(rows.map((r) => r.slot)),
    /* 질문 하나짜리는 길이가 같고, 종목 전체는 질문 수에 따라 다르다 */
    length = (f: (r: Row) => boolean) =>
      [...new Set(rows.filter(f).map((r) => Math.round(r.match.time.total)))].sort((a, b) => a - b).join("~"),
    ics = `${origin.replace(/^https?:/, "webcal:")}${path}.ics?h=19`;
  return page(
    {
      title: `${theme ? `${theme} 채널의 ` : ""}이번 주 쇼츠 편성표 - 하루 한 편, 일곱 편 | ${NAME}`,
      path,
      image: "/og/week.jpg",
      origin,
      weeks: index,
      desc: `${day(from)}부터 하루 한 편씩 올릴 ${theme ? `${theme} ` : ""}쇼츠 일곱 편. ${rows
        .slice(0, 2)
        .map((r) => `“${slotName(r.slot)}”`)
        .join(", ")} 등을 한꺼번에 저장하고 제목과 설명도 복사하세요. ${day(week)} 에디션, 출처 GenRank.com.`,
    },
    `<section class="board sheet" data-week="${week}" data-theme="${esc(theme ?? "")}"><h1>${theme ? `${esc(theme)} 채널,` : "하루 한 편,"}<br>이번 주 편성표</h1>
<p>평일은 질문 하나로 달리는 ${length((r) => !!r.slot.slug)}초, 주말은 종목 전체로 달리는 ${length((r) => !r.slot.slug)}초. 고른 편을 한꺼번에 저장해 두고 하루 하나씩 올리면 됩니다.</p>
<nav class="themes" aria-label="채널 성격">${[null, ...themes].map((x) => `<a href="${link.week(x)}"${x === theme ? ' aria-current="page"' : ""}>${esc(x ?? "전체")}</a>`).join("")}</nav>
<p class="when">${day(from)}부터 ${day(to).slice(6)}까지 · ${edition(week)}${mixed ? ` · 새 기록을 받는 중이라 ${mixed}개 종목은 지난 에디션` : ""}</p>${staleNote(week, now)}
<ol class="plan">${rows
      .map(({ slot: s, match: m, path }, i) => {
        const w = postText(m, origin),
          on = s.date >= date || left === rows.length;
        return `<li data-slot="${esc(s.slug ?? s.key)}" data-key="${esc(s.key)}"${s.slug ? ` data-solo="${esc(s.slug)}"` : ""}${s.date === date ? ' class="now"' : ""}>
<label><span class="day"><b>${DAYS[i]}</b> ${s.date === date ? "오늘" : `${Number(s.date.slice(5, 7))}.${Number(s.date.slice(8))}`}</span><canvas width="216" height="384" aria-hidden="true"></canvas><input type="checkbox" data-take${on ? " checked" : ""} aria-label="${DAYS[i]}요일 영상 저장하기"></label>
<div><h2><a href="${path}">${esc(slotName(s))}</a></h2><p>${esc(s.fact)}.</p>
<p class="meta">${out(s.slug ? link.question(s.slug) : link.category(s.key), `${s.slug ? "답변 원본" : "순위 원본"} · ${edition(m.topic.week).slice(6)}`)}<b data-saved hidden>저장함</b></p>
<details><summary>올릴 때 붙일 글</summary>
<label for="t${i}">제목</label><textarea id="t${i}" rows="2" readonly>${esc(w.title)}</textarea><button type="button" class="small" data-paste="t${i}">${ICONS.copy}<span>제목 복사</span></button>
<label for="d${i}">설명</label><textarea id="d${i}" rows="7" readonly>${esc(w.desc)}</textarea><button type="button" class="small" data-paste="d${i}">${ICONS.copy}<span>설명 복사</span></button></details></div></li>`;
      })
      .join("\n")}</ol>
<script type="application/json" id="topics">${json([...new Map(rows.map((r) => [r.slot.key, r.match.topic])).values()])}</script>
<button type="button" class="go" data-all>${ICONS.save}<span>고른 ${left}편 한꺼번에 저장</span></button>
<p class="say" data-all-say role="status" aria-live="polite">파일 이름이 곧 제목이라, 컴퓨터로 유튜브에 올리면 제목 칸이 채워져 있습니다</p>
<noscript><p class="warn">영상은 자바스크립트를 켜야 만들 수 있습니다. 편성표와 올릴 글은 위에서 그대로 볼 수 있습니다.</p></noscript>
${more ? `<p><a class="small wide" href="${path}?n=${turn + 1}" rel="nofollow">다른 일곱 편으로 바꾸기</a></p>` : ""}</section>
<section class="series" aria-labelledby="cal-h"><h2 id="cal-h">달력에 한 번 넣어 두면 매주 바뀝니다</h2>
<p>날마다 올릴 시각에 일정이 뜨고, 일정 안에 그날의 제목과 설명이 들어 있습니다. 새 에디션이 나오면 다음 주 일곱 편으로 저절로 바뀝니다.</p>
<p class="at"><label for="hour">올릴 시각</label> <select id="hour" data-hour>${[7, 8, 12, 17, 18, 19, 20, 21, 22].map((h) => `<option value="${h}"${h === 19 ? " selected" : ""}>${h < 12 ? `아침 ${h}시` : h === 12 ? "낮 12시" : h < 18 ? `낮 ${h - 12}시` : `저녁 ${h - 12}시`}</option>`).join("")}</select></p>
<p class="remind"><a class="small" data-cal href="https://calendar.google.com/calendar/r?cid=${encodeURIComponent(ics)}" target="_blank" rel="noopener">구글 캘린더(컴퓨터에서)</a><a class="small" data-cal href="${esc(ics)}">아이폰·맥 달력</a><a class="small" data-cal href="${path}.ics?h=19">달력 파일(.ics)</a></p>
<p class="tip">구글 캘린더는 새 편성표를 하루쯤 늦게 받아 갈 때가 있습니다.</p></section>
<section class="rules" aria-labelledby="how-h"><h2 id="how-h">일곱 편은 이렇게 고릅니다</h2>
<dl><dt>이야깃거리가 센 질문부터</dt><dd>발표된 1위와 제일 많이 불린 이름이 어긋난 질문, 1위가 한 번도 안 불린 질문이 앞에 섭니다. 무작위는 쓰지 않아서 누가 열어도 같은 편성표입니다.</dd>
<dt>같은 질문은 몇 주 쉬게</dt><dd>질문을 몇 주 치로 나눠 두고 차례로 꺼냅니다. 지난주에 올린 질문이 바로 다시 나오지 않습니다.</dd>
<dt>기록이 바뀌면 영상도 바뀝니다</dt><dd>횟수와 순위는 매주 일요일 GenRank.com의 새 에디션에서 받습니다. 위에 적은 글은 저장할 때의 에디션 기준입니다.</dd></dl></section>`,
  );
}

const picker = (
  m: Match,
) => `<fieldset class="pick" id="pick" data-pick><legend>달릴 선수 <span>넷까지 · 새로 누르면 먼저 고른 선수가 빠집니다</span></legend>
<div>${byRank(m.topic.runners)
  .map((r) => {
    const i = m.run.indexOf(r);
    return `<label><input type="checkbox" name="r" value="${esc(r.slug)}"${i >= 0 ? " checked" : ""}><span${i >= 0 ? ` class="c${i}"` : ""}>${esc(r.name)}</span></label>`;
  })
  .join("")}</div>
<button type="button" class="small" data-reset>순위대로 넷</button></fieldset>`;

export function topicPage(o: { topic: Topic; index: Index; origin: string; now: number; picked?: string[] }): string {
  const { topic: t, index, origin, now } = o,
    m = makeMatch(t, o.picked) ?? makeMatch(t)!,
    name = t.title,
    all = facts(m),
    group = GROUPS.find((g) => g.keys.some((k) => k === t.key));
  const near = index.cards
    .filter((c) => c.key !== t.key)
    .sort(
      (a, b) =>
        Number(group?.keys.some((k) => k === b.key) ?? 0) - Number(group?.keys.some((k) => k === a.key) ?? 0) ||
        b.fact.score - a.fact.score,
    )
    .slice(0, 4);
  return page(
    {
      title: `${name} ${SHOW} - AI가 부른 ${name} 순위 영상 | ${NAME}`,
      path: link.topic(t.key),
      image: `/og/${t.key}.jpg`,
      origin,
      weeks: index,
      desc: `${all[0]!.text}. ${lineup(t)
        .map((r) => r.name)
        .join(", ")}의 경기를 30초 세로 영상으로 저장하세요. ${day(t.week)} 에디션, 출처 GenRank.com.`,
      ld: {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: NAME, item: origin },
          { "@type": "ListItem", position: 2, name: `${name} ${SHOW}`, item: origin + link.topic(t.key) },
        ],
      },
    },
    `<section class="hero one">
<div class="pitch"><p class="crumb"><a href="/shorts#topics">종목 ${index.cards.length}개</a> <a href="${link.race(t.key)}">이 종목으로 직접 뛰기</a></p><h1>${esc(name)} ${SHOW}</h1>
<p class="fact" data-fact>${esc(all[0]!.text)}.</p>
<p class="src">${out(link.category(t.key), `GenRank.com ${edition(t.week)}`)}</p>${staleNote(t.week, now)}</div>
${stage(m, picker(m), now, origin)}
<div class="side">${words(m, origin)}</div>
</section>
<section class="record" aria-labelledby="record-h"><h2 id="record-h">질문마다 불린 횟수</h2>
<p class="when">${day(t.from).slice(6)} 주부터 ${day(t.to).slice(6)} 주까지 · 막대 한 칸이 AI의 답 하나</p>
<div data-evidence>${evidence(m)}</div>
<p class="how" data-about>${about(m)}</p></section>
<section class="official" aria-label="공식 순위">${ranking(t)}</section>
${
  all.length > 1
    ? `<section class="more" aria-labelledby="more-h"><h2 id="more-h">이 경기의 다른 이야깃거리</h2><ul data-facts>${all
        .slice(1, 5)
        .filter((f) => f.kind !== "plain")
        .map((f) => `<li>${esc(f.text)}.</li>`)
        .join("")}</ul></section>`
    : ""
}
<section class="topics next" aria-labelledby="next-h"><h2 id="next-h">다음 종목</h2><ol class="lanes">${near.map((c, i) => laneRow(c, i + 1)).join("")}</ol></section>`,
  );
}

/** 질문 한 줄: 질문, 이야깃거리, 선수들이 온 자리 */
const askRow = (t: Topic, q: Ask, no: number) => {
  const m = makeMatch(t, undefined, q.slug)!,
    last = m.at.at(-1)!;
  return `<li><a href="${link.solo(q.slug)}"><span class="lane-no" aria-hidden="true">${no}</span><span class="lane-name ask-name">${esc(q.text)}</span><span class="lane-fact">${esc(facts(m)[0]!.text)}</span><span class="lane-run" aria-hidden="true">${m.run.map((_, i) => `<i class="c${i}" style="--at:${Math.round(last[i]! * 1000) / 1000}"></i>`).join("")}</span></a></li>`;
};

/** 질문 하나의 화면: 그 질문에 AI 들이 누구를 불렀나, 그리고 그 질문만으로 달리는 짧은 영상 */
export function soloPage(o: { slug: string; topic: Topic; index: Index; origin: string; now: number }): string {
  const { slug, topic: t, index, origin, now } = o,
    m = makeMatch(t, undefined, slug)!,
    l = m.legs[0]!,
    q = t.asks.find((x) => x.slug === slug)!,
    f = facts(m),
    rest = solos(t).filter((x) => x.slug !== slug),
    outside = q.top.filter((x) => !m.run.some((r) => r.slug === x.slug));
  return page(
    {
      title: `${asked(q.text)} AI ${count(t.ais.length)}에게 물었더니 | ${NAME}`,
      path: link.solo(slug),
      image: `/og/${t.key}.jpg`,
      origin,
      weeks: index,
      desc: `${f[0]!.text}. ${m.run.map((r, i) => `${r.name} ${m.total[i]}번`).join(", ")}. ${Math.round(m.time.total)}초 세로 영상으로 저장하세요. ${day(t.week)} 에디션, 출처 GenRank.com.`,
      ld: {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: NAME, item: origin },
          { "@type": "ListItem", position: 2, name: `${t.title} ${SHOW}`, item: origin + link.topic(t.key) },
          { "@type": "ListItem", position: 3, name: q.text, item: origin + link.solo(slug) },
        ],
      },
    },
    `<section class="hero one">
<div class="pitch"><p class="crumb"><a href="/#topics">종목</a> <a href="${link.topic(t.key)}">${esc(t.title)}</a></p><h1 class="asked">“${esc(q.text)}”</h1>
<p class="fact" data-fact>${esc(f[0]!.text)}.</p>
<p class="src">${out(link.question(slug), `GenRank.com 답변 원본 · ${edition(t.week)}`)}</p>${staleNote(t.week, now)}</div>
${stage(m, `<a class="small wide" href="${link.topic(t.key)}">${esc(t.title)} 질문을 모두 합친 경기</a>`, now, origin)}
<div class="side">${words(m, origin)}</div>
</section>
<section class="record" aria-labelledby="record-h"><h2 id="record-h">콩주머니를 던진 AI</h2>
<p class="when">${day(t.from).slice(6)} 주부터 ${day(t.to).slice(6)} 주까지 ${l.asked}번 물음 · ${out(link.question(slug), "답변 원본")}</p>
${throws(m)}
${outside.length ? `<p class="note">이 질문에 많이 불렸지만 ${esc(t.name)} 순위 여덟 안에 없거나 이번에 안 뛴 이름: ${outside.map((x) => `${out(link.entity(x.slug), x.name)} ${x.calls}번`).join(", ")}</p>` : ""}
<p class="how">${about(m)}</p></section>
<section class="official" aria-label="공식 순위">${ranking(t)}</section>
${rest.length ? `<section class="topics next" aria-labelledby="next-h"><h2 id="next-h">${esc(t.title)}, 다른 질문으로 달리기</h2><ol class="lanes">${rest.map((x, i) => askRow(t, x, i + 1)).join("")}</ol></section>` : ""}`,
  );
}

/** 이름 하나의 화면: 어떤 질문에서 불리고, 어떤 질문에서는 안 불리나 */
export function runnerPage(o: { slug: string; topics: Topic[]; index: Index; origin: string; now: number }): string {
  const t = o.topics[0]!,
    r = t.runners.find((x) => x.slug === o.slug)!,
    rivals = byRank(t.runners.filter((x) => x !== r))
      .sort((a, b) => Math.abs(a.rank - r.rank) - Math.abs(b.rank - r.rank))
      .slice(0, 3),
    m = makeMatch(t, [r.slug, ...rivals.map((x) => x.slug)]) ?? makeMatch(t)!;
  const rows = o.topics
      .flatMap((x) => {
        const i = x.runners.findIndex((y) => y.slug === o.slug);
        const own = new Set(solos(x).map((q) => q.slug));
        return x.asks.map((q) => ({ x, q, own: own.has(q.slug), calls: q.calls[i]!.reduce((a, b) => a + b, 0) }));
      })
      .sort((a, b) => b.calls / b.q.asked - a.calls / a.q.asked),
    top = rows[0]!,
    none = rows.filter((x) => !x.calls),
    name = short(r.name, 14);
  const line = top.calls
    ? `${josa(name, "은", "는")} “${top.q.text}”에서 ${top.q.asked}번 중 ${top.calls}번 불렸고, 한 번도 안 불린 질문은 ${none.length ? `${none.length}개` : "없습니다"}${none.length ? "입니다" : ""}`
    : `${josa(name, "은", "는")} 이번 에디션의 질문에서 한 번도 안 불렸습니다`;
  return page(
    {
      title: `${name}, AI는 어떤 질문에서 부를까 - ${t.title} ${r.rank}위 | ${NAME}`,
      path: link.runner(o.slug),
      image: `/og/${t.key}.jpg`,
      origin: o.origin,
      weeks: o.index,
      desc: `${line}. ${t.name} ${r.rank}위(${edition(t.week)}, 출처 GenRank.com). ${josa(name, "이", "가")} 달리는 영상도 저장하세요.`,
    },
    `<section class="hero one">
<div class="pitch"><p class="crumb"><a href="/#topics">종목</a> <a href="${link.topic(t.key)}">${esc(t.title)}</a></p><h1>${esc(name)}</h1>${r.full === r.name ? "" : `<p class="full">${esc(r.full)}</p>`}
<p class="fact">${esc(line)}.</p>
<p class="src">${o.topics
      .map((x) => {
        const y = x.runners.find((z) => z.slug === o.slug)!;
        return `${esc(x.name)} ${y.rank}위 · ${out(link.entity(o.slug), `GenRank.com ${edition(x.week)}`)}`;
      })
      .join("<br>")}</p>${staleNote(t.week, o.now)}</div>
${stage(m, `<p class="with">순위가 가까운 ${esc(rivals.map((x) => short(x.name)).join(", "))}와 함께 달립니다.</p><a class="small wide" href="${link.topic(t.key)}?r=${m.run.map((x) => encodeURIComponent(x.slug)).join(",")}#pick">선수 바꾸기</a>`, o.now, o.origin)}
<div class="side">${words(m, o.origin)}</div>
</section>
<section class="record" aria-labelledby="record-h"><h2 id="record-h">${esc(name)}, 질문마다 불린 횟수</h2>
<ul class="bars solo">${rows.map(({ q, calls, own }) => `<li style="--n:${q.asked}">${own ? `<a class="who" href="${link.solo(q.slug)}">${esc(q.text)}</a>` : `<span class="who">${esc(q.text)}</span>`}<span class="track" aria-hidden="true"><i class="c0" style="--v:${calls}"></i></span><b>${calls}번</b>${out(link.question(q.slug), `${q.asked}번 물음`)}</li>`).join("")}</ul></section>
${o.topics.map((x) => `<section class="official" aria-label="${esc(x.name)} 공식 순위">${ranking(x, o.slug)}</section>`).join("\n")}`,
  );
}

/** 못 찾았거나 아직 준비가 안 됐을 때. 갈 곳을 늘 같이 준다 */
export function oops(o: { origin: string; path: string; title: string; text: string; index: Index }): string {
  return page(
    { title: `${o.title} | ${NAME}`, desc: o.text, path: o.path, origin: o.origin, index: false },
    `<section class="oops"><h1>${esc(o.title)}</h1><p>${esc(o.text)}</p>${
      o.index.cards.length
        ? `<h2>지금 달릴 수 있는 종목</h2><ol class="lanes">${o.index.cards
            .slice(0, 6)
            .map((c, i) => laneRow(c, i + 1))
            .join("")}</ol>`
        : `<p>${out("https://www.genrank.com/ko-kr", "GenRank.com에서 직접 보기")}</p>`
    }</section>`,
  );
}

export function sitemap(origin: string, index: Index): string {
  const seen = new Map<string, string>(),
    week = index.cards
      .map((c) => c.week)
      .sort()
      .at(-1);
  if (week)
    for (const p of ["/", "/shorts", link.week(), ...themes.map((x) => link.week(x))]) seen.set(encodeURI(p), week);
  for (const c of index.cards) seen.set(link.race(c.key), c.week);
  for (const c of index.cards) seen.set(link.topic(c.key), c.week);
  for (const c of index.cards) for (const q of c.shorts ?? []) seen.set(link.solo(q.slug), c.week);
  for (const c of index.cards)
    for (const r of c.runners) if (!seen.has(link.runner(r.slug))) seen.set(link.runner(r.slug), c.week);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...seen].map(([p, w]) => `<url><loc>${esc(origin + p)}</loc><lastmod>${w}</lastmod></url>`).join("\n")}\n</urlset>\n`;
}
