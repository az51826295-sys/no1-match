/** 길 안내. 화면은 pages.ts, 기록은 store.ts 가 맡는다. GenRank.com 은 크론만 부르고, 방문자가 와도 부르지 않는다 */
import { calendar, home, oops, rowsOf, runnerPage, sitemap, soloPage, todays, topicPage, weekPage } from "./pages.ts";
import { solos, type Topic } from "./plan.ts";
import { racePage, raceTopic } from "./race-page.ts";
import { readIndex, readTopic, refresh } from "./store.ts";
import { themePath } from "./topics.ts";
import { feed, schedule, themes } from "./week.ts";

export type Env = {
  DATA: KVNamespace;
  ASSETS: Fetcher;
  VERSION?: WorkerVersionMetadata;
  GENRANK_API_KEY?: string;
  /** 시험판이면 "1". 검색에 걸리지 않게 한다 */ TEST?: string;
};

const SAFE = {
  "content-security-policy":
    "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; connect-src 'self' https://cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
};
const send = (body: string, type: string, status = 200, age = 60) =>
  new Response(body, {
    status,
    headers: {
      "content-type": `${type}; charset=utf-8`,
      "cache-control": status === 200 ? `public, max-age=${age}, s-maxage=600, stale-while-revalidate=600` : "no-store",
      ...SAFE,
    },
  });
const html = (body: string, status = 200) => send(body, "text/html", status);

/** 기록은 한 주에 한 번만 바뀐다. 한 번 그린 화면을 10분 동안 나눠 써서, 사람이 몰려도 서버가 다시 셈하지 않게 한다 */
async function shared(req: Request, env: Env, ctx: ExecutionContext, draw: () => Promise<Response>): Promise<Response> {
  if (!env.VERSION?.id) return draw();
  const { origin, pathname, searchParams } = new URL(req.url),
    /* 화면을 바꾸는 값만 본다: 선수(r), 다른 편성(n), 달력 시각(h) */
    asked = ["r", "n", "h"]
      .filter((k) => searchParams.get(k))
      .map((k) => `&${k}=${encodeURIComponent(searchParams.get(k)!.slice(0, 600))}`)
      .join(""),
    key = new Request(`${origin}${pathname}?v=${env.VERSION.id}${asked}`),
    hit = await caches.default.match(key);
  if (hit) {
    /* 창고에서 꺼낸 화면은 Cloudflare 가 브라우저 보관 시간을 네 시간으로 늘려 놓는다. 새 에디션이 바로 보이게 1분으로 되돌린다 */
    const res = new Response(hit.body, hit);
    res.headers.set("cache-control", "public, max-age=60");
    return res;
  }
  const res = await draw();
  if (res.status === 200) ctx.waitUntil(caches.default.put(key, res.clone()));
  return res;
}

async function answer(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url),
    { origin } = url,
    now = Date.now();
  let path: string;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    path = "";
  }
  if (path === "/robots.txt")
    return send(`User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`, "text/plain", 200, 3600);
  if (path === "/weekly.ics") return send(calendar(origin, now), "text/calendar", 200, 3600);
  try {
    const index = await readIndex(env.DATA);
    if (path === "/sitemap.xml") return send(sitemap(origin, index), "application/xml", 200, 3600);
    if (!index.cards.length)
      return html(
        oops({
          origin,
          path,
          index,
          title: "첫 기록을 받아 오는 중입니다",
          text: "GenRank.com에서 이번 주 순위를 받고 있습니다. 몇 분 뒤에 다시 열어 주세요.",
        }),
        503,
      );
    if (path === "/shorts") {
      const card = todays(index, now)!,
        topic = await readTopic(env.DATA, card.key);
      if (topic) return html(home({ index, topic, origin, now }));
    }
    const race = path === "/" ? raceTopic(index, now) : /^\/run\/([a-z0-9-]+)$/.exec(path)?.[1],
      ground = race ? await readTopic(env.DATA, race) : null,
      raced = ground && racePage({ topic: ground, index, origin, now, front: path === "/" });
    if (raced) return html(raced);
    const t = /^\/t\/([a-z0-9-]+)$/.exec(path)?.[1],
      topic = t ? await readTopic(env.DATA, t) : null;
    if (topic)
      return html(topicPage({ topic, index, origin, now, picked: url.searchParams.get("r")?.split(",").slice(0, 8) }));
    const ask = /^\/q\/([^/]+)$/.exec(path)?.[1],
      owner = ask ? index.cards.find((c) => c.shorts?.some((q) => q.slug === ask)) : undefined,
      about = owner ? await readTopic(env.DATA, owner.key) : null;
    if (ask && about && solos(about).some((q) => q.slug === ask))
      return html(soloPage({ slug: ask, topic: about, index, origin, now }));
    const week = /^\/week(?:\/([^/]+?))?(\.ics)?$/.exec(path),
      theme = week?.[1] ? themes.find((x) => themePath(x) === week[1]) : null;
    if (week && theme !== undefined) {
      const number = (k: string, or: number, max: number) => {
          const v = Number(url.searchParams.get(k) ?? or);
          return Number.isInteger(v) && v >= 0 && v <= max ? v : or;
        },
        turn = number("n", 0, 20),
        slots = schedule(index, theme, turn),
        keys = [...new Set(slots.map((s) => s.key))],
        topics = (await Promise.all(keys.map((k) => readTopic(env.DATA, k)))).filter((x): x is Topic => !!x),
        rows = rowsOf(slots, new Map(topics.map((x) => [x.key, x])));
      if (rows.length)
        return week[2]
          ? send(feed({ rows, theme, hour: number("h", 19, 23), origin, now }), "text/calendar", 200, 3600)
          : html(weekPage({ rows, index, theme, turn, origin, now }));
    }
    const slug = /^\/r\/([^/]+)$/.exec(path)?.[1],
      keys = slug ? index.cards.filter((c) => c.runners.some((r) => r.slug === slug)).map((c) => c.key) : [];
    if (slug && keys.length) {
      const topics = (await Promise.all(keys.map((k) => readTopic(env.DATA, k)))).filter(
        (x): x is Topic => !!x && x.runners.some((r) => r.slug === slug),
      );
      if (topics.length) return html(runnerPage({ slug, topics, index, origin, now }));
    }
    return html(
      oops({
        origin,
        path: url.pathname,
        index,
        title: "여기는 비어 있는 레인입니다",
        text: "주소가 바뀌었거나, 이번 에디션 순위에서 빠진 이름일 수 있습니다.",
      }),
      404,
    );
  } catch {
    return html(
      oops({
        origin,
        path: url.pathname,
        index: { cards: [] },
        title: "기록 창고가 잠깐 막혔습니다",
        text: "조금 뒤에 다시 열어 주세요. 저장해 둔 연재 목록은 그대로 있습니다.",
      }),
      503,
    );
  }
}

export default {
  async fetch(req, env, ctx) {
    if (req.method !== "GET" && req.method !== "HEAD") return send("GET 만 받습니다", "text/plain", 405);
    const res = await shared(req, env, ctx, () => answer(req, env));
    if (!env.TEST) return res;
    const mine = new Response(res.body, res);
    mine.headers.set("x-robots-tag", "noindex");
    return mine;
  },
  async scheduled(_, env, ctx) {
    ctx.waitUntil(refresh(env).then((note) => console.log(note)));
  },
} satisfies ExportedHandler<Env>;
