/**
 * 소리도 전부 셈으로 만든다. 곡은 오펜바흐 「지옥의 오르페우스」(1858, 저작권 만료)의 캉캉 주제를 직접 합성했다.
 * 콩주머니가 앉는 소리는 그림과 같은 시각표(landAt)를 쓴다 — 톡 한 번이 AI 의 답 하나다.
 */
import { type Match } from "../src/plan.ts";
import { callAt, HOLD, ran, type Relay } from "../src/relay.ts";
import { landAt } from "./draw.ts";
export const RATE = 48000;
const TAU = Math.PI * 2,
  midi = (n: number) => 440 * 2 ** ((n - 69) / 12),
  NOTE: Record<string, number> = { C: 72, D: 74, E: 76, F: 77, G: 79, A: 81, B: 83, c: 84 };
/** 여덟분음표 하나가 한 글자, 점은 이어 끌기 */
const TUNE = "C...DFEDG.G.GAEFD.D.DFEDCcBAGFED" + "C...DFEDG.G.GAEFD.D.DFEDCGDEC.C.",
  BASS = [48, 43, 48, 43, 43, 48, 43, 43, 48, 43, 48, 43, 43, 48, 43, 48];

const TABLE = 2048,
  tables = new Map<number, Float32Array>();
/** 배음을 bright 개 쌓은 한 주기. 한 번만 셈해 두고 읽어 쓴다 */
function table(bright: number): Float32Array {
  let w = tables.get(bright);
  if (w) return w;
  w = new Float32Array(TABLE + 1);
  for (let i = 0; i <= TABLE; i++)
    for (let k = 1; k <= bright; k++) w[i]! += Math.sin((TAU * k * i) / TABLE) / k ** 1.25;
  tables.set(bright, w);
  return w;
}
/** 운동장 울림: 짧은 메아리 넷을 겹친다 */
function yard(l: Float32Array, wet: number, shift: number) {
  const out = new Float32Array(l.length);
  for (const [ms, g] of [
    [29.7, 0.74],
    [37.1, 0.72],
    [41.1, 0.7],
    [43.7, 0.68],
  ] as const) {
    const d = Math.round(((ms + shift) / 1000) * RATE),
      b = new Float32Array(d);
    let i = 0,
      low = 0;
    for (let k = 0; k < l.length; k++) {
      const y = b[i]!;
      low += (y - low) * 0.45;
      b[i] = l[k]! + low * g;
      out[k]! += y;
      if (++i === d) i = 0;
    }
  }
  for (let k = 0; k < l.length; k++) l[k]! += out[k]! * wet;
}

/** 소리를 얹는 자리와 악기들. 경기 영상과 거실 운동회가 같이 쓴다 */
function studio(total: number, music = true) {
  const n = Math.ceil(total * RATE),
    L = new Float32Array(n),
    R = new Float32Array(n);
  let seed = 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
  const add = (t: number, d: number, f: (x: number) => number, pan = 0) => {
    const a = Math.max(0, Math.round(t * RATE)),
      z = Math.min(n, a + Math.round(d * RATE)),
      l = Math.min(1, 1 - pan),
      r = Math.min(1, 1 + pan);
    for (let i = a; i < z; i++) {
      const v = f((i - a) / RATE);
      L[i]! += v * l;
      R[i]! += v * r;
    }
  };
  const tone = (t: number, d: number, hz: number, v: number, pan = 0, bright = 5) => {
    const w = table(bright),
      step = (hz * TABLE) / RATE,
      a = Math.max(0, Math.round(t * RATE)),
      z = Math.min(n, a + Math.round((d + 0.05) * RATE)),
      l = v * Math.min(1, 1 - pan),
      r = v * Math.min(1, 1 + pan),
      fall = Math.exp(-2.6 / RATE),
      rise = 0.008 * RATE,
      hold = d * RATE,
      tail = 0.05 * RATE;
    let ph = 0,
      e = 1;
    for (let i = a; i < z; i++) {
      const x = i - a,
        k = ph | 0,
        y =
          (w[k]! + (w[k + 1]! - w[k]!) * (ph - k)) *
          e *
          (x < rise ? x / rise : x > hold ? Math.max(0, 1 - (x - hold) / tail) : 1);
      L[i]! += y * l;
      R[i]! += y * r;
      ph += step;
      if (ph >= TABLE) ph -= TABLE;
      if (x < hold) e *= fall;
    }
  };
  const noise = (t: number, d: number, v: number, cut: number, shape: (x: number) => number, pan = 0) => {
    let y = 0;
    add(
      t,
      d,
      (x) => {
        y += (rnd() - y) * cut;
        return y * v * shape(x);
      },
      pan,
    );
  };
  const tune = (from: number, to: number, step: number, key: number, v: number) => {
    if (!music) return;
    for (let i = 0; from + i * step < to - 0.02; i++) {
      const c = TUNE[i % TUNE.length]!,
        at = from + i * step;
      if (c !== ".") {
        let len = 1;
        while (TUNE[(i + len) % TUNE.length] === "." && len < 4) len++;
        const d = Math.min(len * step * 0.86, to - at);
        tone(at, d, midi(NOTE[c]! + key), v, -0.12);
        tone(at, d, midi(NOTE[c]! + key - 12), v * 0.55, 0.2, 7);
      }
      if (i % 2 === 0) {
        const root = BASS[Math.floor(i / 4) % BASS.length]! + key,
          on = i % 4 === 0;
        if (on) tone(at, step * 1.3, midi(root), v * 1.5, 0, 4);
        else for (const q of [16, 19, 24]) tone(at, step * 0.7, midi(root + q), v * 0.32, 0.25, 4);
        noise(at, 0.09, on ? v * 1.4 : v * 2.2, on ? 0.05 : 0.6, (x) => Math.exp(-x * 45));
      }
    }
  };
  const cheer = (t: number, d: number, v: number) => {
    for (const p of [-0.5, 0.5])
      noise(
        t,
        d,
        v,
        0.16,
        (x) => Math.min(1, x / 0.18) * Math.max(0, 1 - x / d) * (0.75 + 0.25 * Math.sin(x * 21 + p)),
        p,
      );
  };
  const whistle = (t: number, d: number, v = 0.16) =>
    add(
      t,
      d,
      (x) =>
        (Math.sin(TAU * 2350 * x + 5 * Math.sin(TAU * 32 * x)) + 0.4 * Math.sin(TAU * 2790 * x)) *
        v *
        Math.min(1, x / 0.01) *
        Math.min(1, (d - x) / 0.03),
    );
  const horn = (t: number, d: number, v: number, pan = 0) => {
    for (const hz of [349, 440])
      add(
        t,
        d,
        (x) => {
          let y = 0;
          for (let k = 1; k <= 7; k++) y += Math.sin(TAU * hz * k * x) / k;
          return y * v * Math.min(1, x / 0.02) * Math.min(1, (d - x) / 0.04);
        },
        pan,
      );
  };
  /** 천에 콩이 든 주머니가 등에 앉는 소리. 선수마다 음이 다르다 */
  const plop = (t: number, hz: number, v: number, pan: number) => {
    add(t, 0.11, (x) => Math.sin(TAU * hz * (1 + 0.5 * Math.exp(-x * 60)) * x) * v * Math.exp(-x * 34), pan);
    noise(t, 0.045, v * 1.5, 0.5, (x) => Math.exp(-x * 95), pan);
  };

  const finish = () => {
    yard(L, 0.055, 0);
    yard(R, 0.055, 1.3);
    /* 끝손질: 큰 소리는 부드럽게 눌러 담고, 아주 높은 결은 깎는다.
       표본 사이의 꼭대기까지 0dB 아래로 남아야 AAC 로 줄인 뒤 폰 스피커에서 찢어지지 않는다(재 본 값: test/sound.test.ts) */
    const DRIVE = 1.9,
      PEAK = 0.66;
    let top = 0;
    for (const b of [L, R]) {
      let p = 0,
        q = 0;
      for (let i = 0; i < n; i++) {
        const x = Math.tanh(b[i]! * DRIVE),
          y = 0.25 * x + 0.5 * p + 0.25 * q;
        q = p;
        p = x;
        b[i] = y;
        top = Math.max(top, Math.abs(y));
      }
    }
    const g = PEAK / (top || 1),
      fade = RATE * 0.35;
    for (let i = 0; i < n; i++) {
      const e = g * Math.min(1, (n - i) / fade);
      L[i]! *= e;
      R[i]! *= e;
    }
    return [L, R] as [Float32Array, Float32Array];
  };
  return { n, add, tone, noise, tune, cheer, whistle, horn, plop, finish };
}

export function mix(m: Match, music = true): [Float32Array, Float32Array] {
  const T = m.time,
    { add, tone, noise, tune, cheer, whistle, horn, plop, finish } = studio(T.total, music);
  /* 심판차가 들어온다 → 호루라기 → 출발 총소리 */
  noise(
    0,
    1.2,
    0.5,
    0.045,
    (x) => Math.min(1, x / 0.3) * Math.max(0, 1 - x / 1.2) * (0.7 + 0.3 * Math.sin(x * 95)),
    -0.3,
  );
  horn(0.34, 0.13, 0.05, -0.2);
  horn(0.54, 0.3, 0.05);
  cheer(0, 2.2, 0.32);
  whistle(1.45, 0.45);
  const gun = T.start - 0.35;
  noise(gun, 0.5, 1.5, 0.75, (x) => Math.exp(-x * 17));
  add(gun, 0.3, (x) => Math.sin(TAU * (120 - 180 * x) * x) * 0.6 * Math.exp(-x * 14));
  tune(T.start, T.tape, 0.1953125, 0, 0.105);
  for (let t = T.start; t < T.tape + 0.8; t += 0.105)
    noise(t, 0.05, music ? 0.42 : 0.7, 0.12, (x) => Math.exp(-x * 80), Math.sin(t * 40) * 0.6);
  m.legs.forEach((l, k) => {
    const t = T.start + k * T.leg,
      big = Math.max(1, ...l.calls);
    tone(t + 0.02, 0.09, midi(91), 0.08);
    tone(t + 0.12, 0.16, midi(96), 0.08);
    l.calls.forEach((z, i) => {
      for (let j = 0; j < z; j++)
        plop(
          t + landAt(j, z) * T.leg,
          midi([60, 64, 67, 72][i]! + (j / big) * 5),
          0.15 / Math.sqrt(m.run.length),
          (i - (m.run.length - 1) / 2) * 0.3,
        );
    });
    const after = t + (landAt(0, 1) + 0.02) * T.leg;
    if (l.overtake) {
      cheer(after - 0.1, 1.2, 0.8);
      tone(after, 0.3, midi(79), 0.12);
      tone(after + 0.1, 0.4, midi(84), 0.12);
    } else if (l.zero.length)
      [67, 66, 65, 64].forEach((q, i) => tone(after + i * 0.13, i === 3 ? 0.36 : 0.11, midi(q - 5), 0.12, 0, 8));
  });
  cheer(T.tape, 1.5, 1.0);
  /* 박 터뜨리기: 그림에서 콩주머니 스물여섯이 박에 맞는 때마다 */
  const span = T.podium - T.review;
  for (let j = 0; j < 26; j++) {
    const t = T.review + (0.22 + (j / 26) * 0.6 + 0.18) * span;
    if (t < T.podium) {
      add(t, 0.16, (x) => Math.sin(TAU * (150 - 260 * x) * x) * 0.34 * Math.exp(-x * 26));
      noise(t, 0.05, 0.5, 0.35, (x) => Math.exp(-x * 80), Math.sin(j * 3) * 0.4);
    }
  }
  noise(T.podium, 1.6, 0.75, 0.95, (x) => Math.exp(-x * 3.2));
  add(T.podium, 0.4, (x) => Math.sin(TAU * (95 - 90 * x) * x) * 0.7 * Math.exp(-x * 9));
  for (const q of [60, 64, 67, 72, 76]) tone(T.podium, 0.9, midi(q), 0.13, (q - 67) / 30, 6);
  cheer(T.podium, 3.2, 1.0);
  tune(T.podium + 0.78, T.end - 0.05, 0.1953125, 0, 0.085);
  tone(T.end, 0.18, midi(79), 0.16);
  tone(T.end + 0.2, 0.18, midi(76), 0.16);
  tone(T.end + 0.42, 1.2, midi(84), 0.18);
  return finish();
}

/** 내 걸음마다 나는 소리의 높이. 넉 걸음이 한 마디라 박자를 잡기 쉽다 */
export const STEP_HZ = [392, 440, 392, 523] as const;
/**
 * 거실 운동회의 소리. mine 이 false 면 내 걸음 소리를 뺀 바탕만 만든다:
 * 뛰는 동안에는 바탕을 틀어 놓고 걸음 소리는 디딜 때마다 그 자리에서 낸다.
 */
export function mixRelay(r: Relay, mine = true): [Float32Array, Float32Array] {
  const m = r.match,
    T = m.time,
    { add, tone, noise, tune, cheer, whistle, plop, finish } = studio(T.total);
  r.heats.forEach((h, k) => {
    const open = k ? r.heats[k - 1]!.to + HOLD : 0,
      mineAt = ran(r, r.me, k);
    /* 다음 질문이 나오는 소리, 준비, 출발 */
    [67, 72, 76].forEach((q, i) => tone(open + 0.1 + i * 0.12, 0.16, midi(q), 0.14));
    tone(h.from - 0.75, 0.16, midi(72), 0.16);
    tone(h.from - 0.02, 0.5, midi(84), 0.18);
    whistle(h.from - 0.02, 0.3, 0.1);
    /* 곡은 판이 갈수록 조금 높아진다 */
    tune(h.from, h.to, 0.2, k * 2, 0.075);
    h.show.forEach((i, row) => {
      for (let j = 0; j < m.legs[k]!.calls[i]!; j++)
        plop(callAt(r, i, k, j), [196, 247, 294][row] ?? 220, h.foe.includes(i) ? 0.13 : 0.06, (row - 1) * 0.4);
    });
    if (mine) {
      mineAt.good.forEach((t, i) => plop(t, STEP_HZ[i % 4]!, 0.34, 0));
      for (const t of mineAt.falls) {
        add(t, 0.45, (x) => Math.sin(TAU * (88 - 70 * x) * x) * 0.9 * Math.exp(-x * 8));
        noise(t, 0.2, 0.7, 0.12, (x) => Math.exp(-x * 16));
        [64, 62, 59].forEach((q, i) => tone(t + 0.2 + i * 0.16, 0.14, midi(q), 0.12, 0, 8));
      }
      if (mineAt.won !== null) {
        [72, 76, 79, 84].forEach((q, i) => tone(mineAt.won! + i * 0.08, 0.3, midi(q), 0.16));
        cheer(mineAt.won, 1.1, 0.6);
      }
    }
    if (h.to < T.tape) whistle(h.to, 0.35, 0.09);
  });
  whistle(T.tape, 0.7);
  cheer(T.tape, 2, 0.9);
  for (let j = 0; j < 14; j++) {
    const t = T.review + 0.25 + (j / 14) * (T.podium - T.review - 0.3);
    add(t, 0.16, (x) => Math.sin(TAU * (150 - 260 * x) * x) * 0.3 * Math.exp(-x * 26));
  }
  noise(T.podium, 1.4, 0.7, 0.95, (x) => Math.exp(-x * 3.2));
  for (const q of [60, 64, 67, 72, 76]) tone(T.podium, 0.9, midi(q), 0.13, (q - 67) / 30, 6);
  cheer(T.podium, 2.8, 1);
  tune(T.podium + 0.8, T.end, 0.2, 0, 0.08);
  [79, 76, 84].forEach((q, i) => tone(T.end + i * 0.21, i === 2 ? 1.1 : 0.18, midi(q), 0.16));
  return finish();
}
