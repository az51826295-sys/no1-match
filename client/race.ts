/** 거실 운동회를 실제로 뛰는 부분: 연습 다섯 걸음 → 세 판 → 결과 → 다음 사람. 걸음은 이 기기 밖으로 나가지 않는다 */
import { josa, short, type Topic } from "../src/plan.ts";
import {
  HOLD,
  lanes,
  makeRelay,
  PACES,
  ran,
  result,
  sample,
  type Family,
  type Pace,
  type Relay,
} from "../src/relay.ts";
import { font } from "./batch.ts";
import { W } from "./draw.ts";
import { backing } from "./mixer.ts";
import { board, plant } from "./flags.ts";
import { drawRelay } from "./relay-scene.ts";
import { save, Unable } from "./save.ts";
import { RATE, STEP_HZ } from "./sound.ts";
import { Feet, HURRY, sensor } from "./steps.ts";

const $ = <T extends Element = HTMLElement>(q: string, from: ParentNode = document) => from.querySelector<T>(q)!;
const WARM = 5;
const now = () => performance.now() / 1000;

/** 디딜 때 바로 나는 소리. 미리 만든 소리 파일이 없어 그 자리에서 짧게 낸다 */
class Foley {
  constructor(private readonly ac: AudioContext) {}
  private blip(hz: number, to: number, d: number, v: number, at = 0) {
    const o = this.ac.createOscillator(),
      g = this.ac.createGain(),
      t = this.ac.currentTime + at;
    o.frequency.setValueAtTime(hz, t);
    o.frequency.exponentialRampToValueAtTime(to, t + d);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g).connect(this.ac.destination);
    o.start(t);
    o.stop(t + d + 0.02);
  }
  step(i: number) {
    this.blip(STEP_HZ[i % 4]! * 1.5, STEP_HZ[i % 4]!, 0.09, 0.4);
  }
  thud() {
    this.blip(95, 32, 0.45, 0.9);
    [330, 294, 247].forEach((hz, i) => this.blip(hz, hz * 0.94, 0.15, 0.16, 0.2 + i * 0.16));
  }
}
/** 뛰는 사람은 화면을 못 본다. 판이 바뀔 때와 앞뒤가 바뀔 때만 기기의 목소리로 짧게 중계한다 */
class Caster {
  private last = -9;
  private readonly voice = globalThis.speechSynthesis?.getVoices().find((v) => v.lang.startsWith("ko"));
  say(text: string, wait = 2.6) {
    if (!globalThis.speechSynthesis || now() - this.last < wait) return;
    this.last = now();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ko-KR";
    u.rate = 1.25;
    if (this.voice) u.voice = this.voice;
    speechSynthesis.speak(u);
  }
  stop() {
    globalThis.speechSynthesis?.cancel();
  }
}

const foe = (r: Relay, k: number) => short(r.match.run[r.heats[k]!.foe[0]!]!.name, 12);

export async function race() {
  const box = document.querySelector<HTMLElement>("[data-race]"),
    data = document.querySelector("#ground")?.textContent;
  if (!box || !data) return;
  const topic = JSON.parse(data) as Topic,
    yard = $("[data-yard]"),
    live = $<HTMLCanvasElement>("[data-live]"),
    show = $<HTMLCanvasElement>("[data-show]"),
    warm = $("[data-warm]"),
    done = $("[data-done]"),
    hit = $<HTMLButtonElement>("[data-hit]"),
    start = $<HTMLButtonElement>("[data-start]"),
    name = $<HTMLInputElement>("[data-name]"),
    keep = $<HTMLButtonElement>("[data-keep]"),
    pass = $<HTMLButtonElement>("[data-pass]"),
    still = matchMedia("(prefers-reduced-motion: reduce)").matches,
    phone = matchMedia("(pointer: coarse)").matches,
    picks = [...document.querySelectorAll<HTMLButtonElement>("[data-guess]")],
    proof = document.querySelector<HTMLElement>("[data-truth]"),
    /** 이 화면에 들어와서 고른 답. 다음 사람이 뛰어도 그대로 둔다 */ guess = { slug: "", name: "" };
  const pen = (canvas: HTMLCanvasElement) => {
    const c = canvas.getContext("2d", { alpha: false })!,
      z = canvas.width / W;
    c.setTransform(z, 0, 0, z, 0, 0);
    return c;
  };
  const pace = () =>
    ($<HTMLInputElement>("[name=pace]:checked").value in PACES
      ? $<HTMLInputElement>("[name=pace]:checked").value
      : "easy") as Pace;

  let ac: AudioContext | null = null,
    before: Family | null = null,
    film: Relay | null = null,
    /** 지금 켜 둔 것들을 한 번에 끈다 */ off: (() => void)[] = [],
    turn = 0;
  const clear = () => {
    turn++;
    for (const f of off.splice(0)) f();
  };
  const close = () => {
    clear();
    before = null;
    yard.hidden = true;
    document.documentElement.classList.remove("running");
    start.focus();
  };

  const run = async (family: Family | null) => {
    clear();
    const mine = turn;
    before = family;
    film = null;
    log = { n: 0, from: 0, to: 0, peaks: [], usual: 0, limit: 0, wait: 0 };
    yard.hidden = false;
    done.hidden = true;
    warm.hidden = false;
    hit.hidden = false;
    document.documentElement.classList.add("running");
    hit.focus();
    const r = makeRelay(topic, pace(), { name: "나", steps: [] }, before)!,
      T = r.match.time,
      c = pen(live),
      say = $("[data-warm-say]"),
      toes = [...$("[data-feet]").children],
      feet = new Feet(),
      caster = new Caster();
    for (const x of toes) x.className = "";
    drawRelay(c, r, 0.02);
    say.textContent = "센서를 켜는 중";
    ac ??= new AudioContext({ sampleRate: RATE });
    void ac.resume();
    const sound = new Foley(ac),
      ready = backing(r).catch(() => null);

    let warmed = 0,
      zero = Infinity,
      last = -9,
      steps = 0,
      lock: WakeLockSentinel | null = null;
    /** 한 걸음. at 은 디딘 때 */
    const foot = (at: number, thud: boolean) => {
      if (mine !== turn) return;
      if (zero === Infinity) {
        if (warmed >= WARM) return;
        toes[warmed++]!.className = "on";
        sound.step(warmed);
        if (warmed === WARM) go();
        return;
      }
      const t = at - zero,
        k = r.heats.findIndex((h) => t >= h.from && t < h.to);
      if (k < 0) return;
      const was = ran(r, r.me, k);
      if (was.won !== null) return;
      r.me.steps.push(thud ? { t, thud } : { t });
      const is = ran(r, r.me, k);
      if (is.falls.length > was.falls.length) {
        sound.thud();
        navigator.vibrate?.(180);
        caster.say("쿵! 살금살금", 0);
      } else if (is.good.length > was.good.length) sound.step(steps++);
      if (is.won !== null) {
        navigator.vibrate?.([60, 50, 60]);
        caster.say("이겼다!", 0);
      }
    };
    const tapped = () => {
      const t = now(),
        gap = t - last;
      last = t;
      foot(t, zero !== Infinity && gap < HURRY);
    };
    /* 화면이나 스페이스바 두드리기는 늘 받아 두되, 센서가 살아나면 끈다. 두 가지를 같이 세면 두 걸음이 된다 */
    let motion = false;
    const press = (e: Event) => {
        e.preventDefault();
        if (!motion) tapped();
      },
      key = (e: KeyboardEvent) => {
        if (e.repeat || motion || (e.key !== " " && e.key !== "Enter")) return;
        e.preventDefault();
        tapped();
      };
    hit.addEventListener("pointerdown", press);
    addEventListener("keydown", key);
    off.push(
      () => hit.removeEventListener("pointerdown", press),
      () => removeEventListener("keydown", key),
    );
    /* 센서 허락은 누른 그 자리에서 물어야 한다(아이폰) */
    const quiet = await sensor(
      (t, x, y, z) => {
        if (!motion) return;
        const b = feet.feel(t, x, y, z, zero === Infinity);
        if (zero !== Infinity) {
          log.n++;
          log.from ||= t;
          log.to = t;
          if (b) log.peaks.push(b.peak);
          if (b) log.wait = Math.max(log.wait, now() - b.t);
          log.usual = feet.base;
          log.limit = feet.limit;
        }
        if (b) foot(b.t, b.thud);
      },
      () => {
        /* 이미 두드려서 연습을 시작했으면 도중에 바꾸지 않는다 */
        if (mine !== turn || warmed) return;
        motion = true;
        hit.hidden = true;
        say.textContent = "폰을 가슴 앞에 쥐고 제자리에서 다섯 걸음. 평소 세기를 익힙니다";
      },
    );
    if (mine !== turn) return quiet();
    off.push(quiet);
    setTimeout(() => {
      if (mine !== turn || motion || warmed) return;
      say.textContent = phone
        ? "흔들림이 안 잡히면 화면을 다섯 번 두드리세요. 너무 빨리 두드리면 넘어집니다"
        : "스페이스바를 다섯 번. 폰으로 열면 진짜로 뜁니다. 너무 빨리 누르면 넘어집니다";
    }, 900);
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    addEventListener("keydown", esc);
    off.push(
      () => removeEventListener("keydown", esc),
      () => caster.stop(),
    );

    const go = async () => {
      say.textContent = "좋아요. 곧 출발합니다";
      const [track] = await Promise.all([ready, new Promise((ok) => setTimeout(ok, 500))]);
      if (mine !== turn || !ac) return;
      warm.hidden = true;
      try {
        lock = (await navigator.wakeLock?.request("screen")) ?? null;
      } catch {
        /* 없어도 된다 */
      }
      if (mine !== turn) return void lock?.release();
      off.push(() => void lock?.release().catch(() => {}));
      if (track) {
        const b = ac.createBuffer(2, track[0].length, RATE),
          src = ac.createBufferSource(),
          low = ac.createGain();
        b.copyToChannel(track[0], 0);
        b.copyToChannel(track[1], 1);
        src.buffer = b;
        low.gain.value = 0.7;
        src.connect(low).connect(ac.destination);
        src.start();
        off.push(() => src.stop());
      }
      zero = now();
      let ahead = "",
        ended = false,
        told = 0,
        closed = 0,
        summed = false,
        opened = false,
        raf = 0;
      const gone = () => {
        if (document.hidden && !ended) close();
      };
      document.addEventListener("visibilitychange", gone);
      off.push(
        () => cancelAnimationFrame(raf),
        () => document.removeEventListener("visibilitychange", gone),
      );
      const loop = () => {
        const t = now() - zero;
        drawRelay(c, r, Math.min(t, T.total - 0.01));
        r.heats.forEach((h, k) => {
          const open = k ? r.heats[k - 1]!.to + HOLD : 1.9,
            names = h.foe.map((i) => short(r.match.run[i]!.name, 12));
          /* 화면을 못 봐도 누구와 몇 걸음인지 안다 */
          if (t >= open && told <= k) {
            told = k + 1;
            caster.say(`${k + 1}판. ${names[0]}${names.length > 1 ? ` 등 ${names.length}` : ""}, ${h.goal}걸음`, 0);
          }
          if (t >= h.to && closed <= k) {
            closed = k + 1;
            const x = ran(r, r.me, k);
            if (x.won === null) caster.say(`${h.goal - x.good.length}걸음 모자랐다`, 0);
          }
          if (t > h.from + 2 && t < h.to - 1.5 && ran(r, r.me, k).won === null) {
            const l = lanes(r, t),
              gap = l.at(-1)!.steps - l.find((x) => x.foe)!.steps,
              now = gap > 0 ? "앞섰다" : gap < 0 ? "뒤졌다" : ahead;
            if (now !== ahead) {
              ahead = now;
              caster.say(now);
            }
          }
        });
        if (t >= T.tape && !ended) {
          ended = true;
          quiet();
          film = r;
        }
        if (t >= T.podium + 0.5 && !opened) {
          opened = true;
          if (proof) caster.say(`제일 많이 불린 이름은 ${proof.dataset.name}`, 0);
        }
        if (t >= T.review + 0.3 && !summed) {
          summed = true;
          caster.say(`깃발 ${result(r).won}개`, 0);
        }
        if (t >= T.podium + 2.6 && done.hidden) finish(r);
        if (t < T.total) raf = requestAnimationFrame(loop);
      };
      loop();
    };
  };

  /** 결과. 숫자는 걸음과 기록에서만 가져온다 */
  /** 주소 끝에 #sensor 를 붙이면 걸음을 어떻게 셌는지 숫자로 보여 준다. 폰마다 다른 센서를 살필 때 쓴다 */
  let log = { n: 0, from: 0, to: 0, peaks: [] as number[], usual: 0, limit: 0, wait: 0 };
  const finish = (r: Relay) => {
    const s = result(r);
    const right = guess.slug && proof ? guess.slug === proof.dataset.answer : undefined,
      verdict = $("[data-verdict]"),
      more = $<HTMLAnchorElement>("[data-more]");
    verdict.hidden = right === undefined;
    verdict.textContent = right ? `맞혔습니다! ${guess.name}` : `고른 이름은 ${guess.name}`;
    verdict.classList.toggle("right", !!right);
    $("[data-fact]").innerHTML = proof?.innerHTML ?? "";
    plant(topic.key, topic.week, s.won, right);
    const { next, text } = board(topic.key);
    more.href = next?.href ?? "#topics";
    $("span", more).textContent = next ? `다음 문제: ${next.firstChild?.textContent ?? ""}` : "다음 문제";
    $("[data-mine]").textContent = text;
    if (text) $("[data-flags]").textContent = text;
    $("[data-line]").textContent = `${r.heats.length}판 가운데 ${s.won}판을 이겨 깃발 ${s.won}개. ${
      s.near
        ? `${s.near.k + 1}판은 ${josa(foe(r, s.near.k), "을", "를")} 잡는 데 ${s.near.gap}걸음 모자랐습니다.`
        : "세 상대를 모두 이겼습니다."
    }${s.falls ? ` 쿵 ${s.falls}번.` : ""}`;
    name.value = before ? (before.name === "엄마" ? "아빠" : "엄마") : "나";
    hit.hidden = true;
    pass.hidden = true;
    $("[data-keep-say]").textContent =
      location.hash === "#sensor"
        ? log.n
          ? `센서 초당 ${Math.round(log.n / Math.max(0.1, log.to - log.from))}번, 센 것 ${log.peaks.length}, 평소 ${log.usual.toFixed(1)}, 쿵 기준 ${log.limit.toFixed(1)}, 제일 센 것 ${Math.max(0, ...log.peaks).toFixed(1)}, 늦음 ${Math.round(log.wait * 1000)}ms`
          : "센서 없이 두드려서 뛰었습니다"
        : "세로 영상. 얼굴은 나오지 않습니다";
    done.hidden = false;
    done.scrollTop = 0;
    more.focus({ preventScroll: true });
  };
  const called = () => name.value.trim() || "나";
  start.onclick = () => {
    guess.slug = "";
    void run(null);
  };
  /* 답을 누른 그 자리에서 바로 뛴다. 아이폰은 이 누름으로 센서 허락도 묻는다 */
  for (const b of picks)
    b.onclick = () => {
      guess.slug = b.dataset.guess!;
      guess.name = b.textContent!;
      void run(null);
    };
  $("[data-quit]").onclick = $("[data-close]").onclick = close;
  $("[data-again]").onclick = () => void run(before);
  /* 뛴 사람의 이름은 다음 경기에서 깃발에 적힌다. "나"로 두면 다음 사람과 헷갈리므로 앞사람이라고 적는다 */
  $("[data-next]").onclick = () => {
    if (film) void run({ name: called() === "나" ? "앞사람" : called(), steps: film.me.steps });
  };

  let job: AbortController | null = null,
    file: File | null = null;
  keep.onclick = async () => {
    if (job) return job.abort();
    if (!film) return;
    const mine = (job = new AbortController()),
      text = $("span", keep),
      tell = $("[data-keep-say]"),
      r = { ...film, me: { ...film.me, name: called() } };
    keep.classList.add("busy");
    try {
      const out = await save(
        r,
        (p) => {
          keep.style.setProperty("--p", `${Math.round(p * 100)}%`);
          text.textContent = `${Math.round(p * 100)}% · 누르면 그만두기`;
        },
        mine.signal,
        () => {
          tell.textContent = "이 브라우저는 영상 길이만큼 걸립니다. 화면을 켜 두세요.";
        },
      );
      if (mine.signal.aborted) throw mine.signal.reason;
      file = new File([out.blob], `살금살금 운동회 ${topic.title} 깃발 ${result(r).won}개.${out.ext}`, {
        type: out.blob.type,
      });
      const a = document.createElement("a"),
        url = URL.createObjectURL(file);
      a.href = url;
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      pass.hidden = !navigator.canShare?.({ files: [file] });
      tell.textContent = `저장했습니다 · ${(out.blob.size / 1e6).toFixed(1)}MB`;
    } catch (e) {
      tell.textContent = mine.signal.aborted
        ? "그만뒀습니다."
        : e instanceof Unable
          ? e.message
          : "영상을 만들다 멈췄습니다. 다른 탭을 닫고 다시 눌러 주세요.";
    } finally {
      job = null;
      keep.classList.remove("busy");
      keep.style.removeProperty("--p");
      text.textContent = "뛴 모습 영상으로 저장";
    }
  };
  pass.onclick = async () => {
    try {
      if (file) await navigator.share({ files: [file] });
    } catch {
      /* 보내기를 닫았다 */
    }
  };

  /* 뛸 준비가 먼저다. 글꼴이나 시범이 늦어도 단추는 눌린다 */
  start.disabled = false;
  for (const b of picks) b.disabled = false;
  const { text: mine } = board(topic.key);
  if (mine) $("[data-flags]").textContent = mine;

  /* 첫 화면에서 혼자 달리는 시범. 보일 때만 그린다 */
  await font();
  document.querySelector("[data-wait]")?.remove();
  const demo = makeRelay(topic, "easy", { name: "나", steps: [] });
  if (!demo) return;
  demo.me.steps = sample(demo);
  /* 시범에서 이름이 보이면 답을 흘린다 */
  if (proof) demo.match.run = demo.match.run.map((x) => ({ ...x, name: "?", full: "?" }));
  const until = proof ? demo.match.time.tape : demo.match.time.total;
  const front = pen(show);
  let seen = true,
    from = now() - 2.1;
  new IntersectionObserver(([e]) => {
    seen = !!e?.isIntersecting;
  }).observe(show);
  const idle = () => {
    if (yard.hidden && seen && !document.hidden) drawRelay(front, demo, (now() - from) % until, true);
    if (!still) setTimeout(() => requestAnimationFrame(idle), 24);
  };
  if (still) from = now() - demo.heats[0]!.to + 2;
  idle();
}
