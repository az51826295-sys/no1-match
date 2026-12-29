/** 화면을 움직이는 부분. 글과 표는 서버가 이미 그려 두었고, 여기서는 영상·선수 고르기·저장·연재만 맡는다 */
import { facts, lineup, makeMatch, postText, type Match, type Topic } from "../src/plan.ts";
import { SHOW } from "../src/site.ts";
import { about, esc, evidence } from "../src/view.ts";
import { Player } from "./player.ts";
import { save, Unable, type Saved } from "./save.ts";
import { drop, episode, keep, read } from "./series.ts";

const $ = <T extends Element = HTMLElement>(q: string, from: ParentNode = document) => from.querySelector<T>(q);
const all = <T extends Element = HTMLElement>(q: string, from: ParentNode = document) => [
  ...from.querySelectorAll<T>(q),
];
const say = (text: string) => {
  const p = $("[data-say]");
  if (p) p.textContent = text;
};
const label = (b: Element | null, text: string) => {
  const s = b && $("span", b);
  if (s) s.textContent = text;
};
const fileName = (m: Match, ext: string) =>
  `${m.topic.title.replace(/[^0-9a-z가-힣]+/gi, "-")}-1위-결정전-${m.topic.week}.${ext}`;
const phone = matchMedia("(pointer: coarse)").matches;

/** 캔버스에 쓰는 글꼴. 늦으면 기다리지 않고 기본 글꼴로 시작했다가, 오면 바뀐다 */
const font = () =>
  Promise.race([
    Promise.all(["가1", "A1"].map((s) => document.fonts.load('40px "Black Han Sans"', s))).catch(() => []),
    new Promise((go) => setTimeout(go, 3000)),
  ]);

function download(blob: Blob, name: string): string {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  return url;
}

async function start() {
  const node = $("#topic"),
    canvas = $<HTMLCanvasElement>("[data-stage] canvas");
  if (!node || !canvas) return;
  const topic = JSON.parse(node.textContent!) as Topic,
    picks = $("[data-pick]");
  let m = makeMatch(topic, $("[data-stage]")!.dataset.run!.split(","))!,
    made: { file: File; url: string } | null = null,
    job: AbortController | null = null;
  if (!m) return;

  const seek = $<HTMLInputElement>("[data-seek]")!,
    tap = $<HTMLButtonElement>("[data-play]")!;
  const player = new Player(canvas, m, (at, playing) => {
    if (document.activeElement !== seek || playing) seek.value = String(Math.round(at * 1000));
    tap.dataset.on = String(playing);
    tap.setAttribute("aria-label", playing ? "멈춤" : "재생");
  });
  await font();
  $("[data-wait]")?.remove();
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  player.show(m, still ? 1 : 0);
  if (!still) player.play();
  void document.fonts.ready.then(() => {
    if (!player.playing) player.show(m, 1);
  });
  tap.onclick = () => (player.playing ? player.pause() : player.play());
  seek.oninput = () => player.seek(Number(seek.value) / 1000);
  const sound = $<HTMLButtonElement>("[data-sound]")!;
  sound.onclick = async () => {
    const yes = !player.loud;
    sound.setAttribute("aria-pressed", String(yes));
    label(sound, yes ? "준비 중" : "소리 켜기");
    try {
      await player.sound(yes);
    } catch {
      say("이 브라우저에서는 미리 듣기가 안 됩니다. 저장한 파일에는 소리가 들어갑니다.");
    }
    label(sound, player.loud ? "소리 끄기" : "소리 켜기");
  };

  const go = $<HTMLButtonElement>("[data-save]")!,
    after = $("[data-after]")!,
    send = $<HTMLButtonElement>("[data-send]")!,
    link = $<HTMLAnchorElement>("[data-file]")!,
    idle = $("[data-say]")!.textContent!;
  const texts = () => {
    const w = postText(m, location.origin, episode(topic.key, topic.week)),
      t = $<HTMLTextAreaElement>("[data-title]"),
      d = $<HTMLTextAreaElement>("[data-desc]");
    if (t) t.value = w.title;
    if (d) d.value = w.desc;
    return w;
  };
  const rest = () => {
    go.style.removeProperty("--p");
    go.classList.remove("busy");
    label(go, made ? "다시 저장하기" : "이 영상 저장하기");
  };
  const reset = () => {
    job?.abort();
    if (made) URL.revokeObjectURL(made.url);
    made = null;
    after.hidden = true;
    rest();
    say(idle);
    texts();
  };
  texts();

  go.onclick = async () => {
    if (job) {
      job.abort();
      return;
    }
    job = new AbortController();
    const mine = job,
      t0 = performance.now(),
      playing = player.playing;
    player.pause();
    go.classList.add("busy");
    after.hidden = true;
    let slow = false;
    label(go, "0% · 누르면 그만두기");
    say(phone ? "화면을 켜 둔 채 기다려 주세요" : "만드는 중입니다");
    try {
      const r: Saved = await save(
        m,
        (p) => {
          go.style.setProperty("--p", `${Math.round(p * 100)}%`);
          const left = ((performance.now() - t0) / Math.max(p, 0.01)) * (1 - p);
          label(go, `${Math.round(p * 100)}% · 누르면 그만두기`);
          if (p > 0.08)
            say(`${Math.max(1, Math.round(left / 1000))}초쯤 남았습니다${phone ? " · 화면을 켜 두세요" : ""}`);
        },
        mine.signal,
        () => {
          slow = true;
          say("이 브라우저는 영상 길이만큼 걸립니다. 화면을 켜 두세요.");
        },
      );
      if (mine.signal.aborted) throw mine.signal.reason;
      const file = new File([r.blob], fileName(m, r.ext), { type: r.blob.type });
      made = { file, url: download(r.blob, fileName(m, r.ext)) };
      const n = keep(topic.key, topic.title, topic.week);
      texts();
      void series();
      link.href = made.url;
      link.download = file.name;
      send.hidden = !navigator.canShare?.({ files: [file] });
      $("[data-upload]")!.hidden = phone && !send.hidden;
      after.hidden = false;
      after.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
      say(
        `${n}화를 저장했습니다 · ${(r.blob.size / 1e6).toFixed(1)}MB · ${Math.round((performance.now() - t0) / 1000)}초 걸림${slow ? " (녹화 방식)" : ""}`,
      );
    } catch (e) {
      say(
        mine.signal.aborted
          ? "그만뒀습니다. 다시 누르면 처음부터 만듭니다."
          : e instanceof Unable
            ? e.message
            : "영상을 만들다 멈췄습니다. 다른 탭을 닫고 다시 눌러 주세요. 그래도 안 되면 크롬에서 열어 주세요.",
      );
    } finally {
      if (job === mine) job = null;
      rest();
      if (playing) player.play();
    }
  };
  send.onclick = async () => {
    if (!made) return;
    try {
      await navigator.share({ files: [made.file], title: texts().title });
    } catch (e) {
      if ((e as Error).name !== "AbortError") say("보내기가 막혔습니다. 저장된 파일을 유튜브 앱에서 골라 주세요.");
    }
  };
  for (const b of all<HTMLButtonElement>("[data-copy]"))
    b.onclick = async () => {
      const box = $<HTMLTextAreaElement>(b.dataset.copy === "title" ? "[data-title]" : "[data-desc]")!,
        was = $("span", b)!.textContent!;
      let ok = true;
      try {
        await navigator.clipboard.writeText(box.value);
      } catch {
        box.focus();
        box.select();
        ok = document.execCommand("copy");
      }
      label(b, ok ? "복사했습니다" : "길게 눌러 복사해 주세요");
      setTimeout(() => label(b, was), 1800);
    };

  /* 선수 바꾸기: 둘에서 넷. 다섯째를 누르면 먼저 고른 선수가 자리를 내준다 */
  if (picks) {
    const boxes = all<HTMLInputElement>("input", picks);
    let chosen = m.run.map((r) => r.slug);
    const paint = () => {
      for (const x of boxes) {
        const i = m.run.findIndex((r) => r.slug === x.value);
        x.checked = chosen.includes(x.value);
        x.nextElementSibling!.className = i >= 0 && x.checked ? `c${i}` : "";
      }
    };
    const apply = (next: string[]) => {
      const match = next.length >= 2 ? makeMatch(topic, next) : null;
      if (!match) {
        say(
          next.length < 2
            ? "둘은 있어야 경기가 됩니다."
            : "이 선수들은 같은 질문에서 불린 기록이 없습니다. 다른 선수를 골라 주세요.",
        );
        paint();
        return;
      }
      chosen = next;
      m = match;
      reset();
      paint();
      player.show(m);
      player.play();
      const f = facts(m),
        more = $("[data-facts]"),
        four = lineup(topic).map((r) => r.slug),
        base = four.length === next.length && four.every((x) => next.includes(x));
      $("[data-evidence]")!.innerHTML = evidence(m);
      $("[data-about]")!.innerHTML = about(m);
      $("[data-fact]")!.textContent = `${f[0]!.text}.`;
      if (more)
        more.innerHTML = f
          .slice(1, 5)
          .filter((x) => x.kind !== "plain")
          .map((x) => `<li>${esc(x.text)}.</li>`)
          .join("");
      history.replaceState(
        null,
        "",
        base ? location.pathname : `${location.pathname}?r=${next.map(encodeURIComponent).join(",")}`,
      );
    };
    for (const x of boxes)
      x.onchange = () => apply(x.checked ? [...chosen, x.value].slice(-4) : chosen.filter((y) => y !== x.value));
    $<HTMLButtonElement>("[data-reset]")!.onclick = () => apply(lineup(topic).map((r) => r.slug));
  }
}

/** 홈의 내 연재: 새 에디션이 나온 종목을 모아 한꺼번에 만든다 */
async function series() {
  const box = $("[data-series]"),
    mine = read(),
    keys = Object.keys(mine),
    weeks = new Map(($("[data-weeks]")?.dataset.weeks ?? "").split(",").map((x) => x.split(":") as [string, string])),
    due = keys.filter((k) => weeks.has(k) && !mine[k]!.weeks.includes(weeks.get(k)!)),
    dot = $("[data-new]");
  if (dot) {
    dot.hidden = !due.length;
    dot.textContent = due.length ? String(due.length) : "";
  }
  if (!box || !keys.length) return;
  if (due.length) $(".hero")?.after($("#series")!);
  box.innerHTML = `<ul class="shows">${keys
    .map((k) => {
      const s = mine[k]!,
        ready = due.includes(k);
      return `<li data-show="${esc(k)}"><a href="/t/${esc(k)}">${esc(s.name)} ${SHOW}</a><span>${ready ? `<b>${s.weeks.length + 1}화 나올 차례</b>` : `${s.weeks.length}화까지 저장함`}</span><button type="button" class="x" data-drop="${esc(k)}" aria-label="${esc(s.name)} 연재 그만두기">그만</button></li>`;
    })
    .join(
      "",
    )}</ul>${due.length ? `<button type="button" class="go" data-batch><span>이번 주 ${due.length}편 한꺼번에 저장</span></button>` : "<p>이번 에디션은 모두 저장했습니다. 다음 에디션은 일요일에 나옵니다.</p>"}<p data-batch-say role="status" aria-live="polite"></p>`;
  for (const b of all<HTMLButtonElement>("[data-drop]", box))
    b.onclick = () => {
      drop(b.dataset.drop!);
      if (Object.keys(read()).length) void series();
      else location.reload();
    };
  const batch = $<HTMLButtonElement>("[data-batch]", box);
  if (!batch) return;
  let stop: AbortController | null = null;
  batch.onclick = async () => {
    if (stop) {
      stop.abort();
      return;
    }
    stop = new AbortController();
    const tell = (s: string) => {
      $("[data-batch-say]", box)!.textContent = s;
    };
    let done = 0;
    await font();
    try {
      for (const k of due) {
        const doc = new DOMParser().parseFromString(
            await (await fetch(`/t/${k}`, { signal: stop.signal })).text(),
            "text/html",
          ),
          t = JSON.parse(doc.querySelector("#topic")!.textContent!) as Topic,
          m = makeMatch(t);
        if (!m) continue;
        const r = await save(
          m,
          (p) => {
            batch.classList.add("busy");
            batch.style.setProperty("--p", `${Math.round(((done + p) / due.length) * 100)}%`);
            if (!done && phone) tell("화면을 켜 둔 채 기다려 주세요");
            label(batch, `${done + 1}/${due.length} ${Math.round(p * 100)}% · 누르면 그만두기`);
          },
          stop.signal,
          () => {},
        );
        download(r.blob, fileName(m, r.ext));
        keep(k, t.title, t.week);
        done++;
        tell(`${done}편 저장했습니다. 제목과 설명은 종목 화면에서 복사할 수 있습니다.`);
      }
      const text = `${done}편 모두 저장했습니다. 제목과 설명은 종목 화면에서 복사할 수 있습니다.`;
      await series();
      $("[data-batch-say]")!.textContent = text;
    } catch {
      tell(
        stop.signal.aborted
          ? `${done}편까지 저장하고 멈췄습니다.`
          : `${done}편까지 저장했습니다. 나머지는 다시 눌러 주세요.`,
      );
      batch.classList.remove("busy");
      label(batch, "나머지 저장하기");
      stop = null;
    }
  };
}

void start();
void series();
