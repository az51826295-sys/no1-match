/**
 * 운동회 한 장면을 그린다. t(초)와 경기(Match)만 있으면 언제나 같은 그림 — 미리 보기와 저장이 같은 함수를 쓴다.
 * 콩주머니 하나 = AI 의 답 하나에 그 이름이 나왔다. 던지는 AI 도, 날아오는 개수도, 그만큼 나아가는 거리도 기록 그대로다.
 */
import { byRank, count, day, facts, short, type Match } from "../src/plan.ts";
export const W = 1080,
  H = 1920;
export const COLORS = ["#D23528", "#1F63B5", "#F2B01E", "#277A42"] as const;
export const INK = "#23201B",
  CLAY = "#D79C62",
  CHALK = "#FFF8E8",
  FONT = '"Black Han Sans", "Malgun Gothic", sans-serif';
export type C = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  ease = (x: number) => {
    x = clamp(x);
    return x * x * (3 - 2 * x);
  },
  pop = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2),
  mix = (a: number, b: number, u: number) => a + (b - a) * u;
export const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

export function text(
  c: C,
  s: string,
  x: number,
  y: number,
  size: number,
  o: { fill?: string; line?: string; w?: number; max?: number; align?: CanvasTextAlign } = {},
) {
  c.font = `${size}px ${FONT}`;
  const wide = c.measureText(s).width;
  if (o.max && wide > o.max) c.font = `${(size = Math.floor((size * o.max) / wide))}px ${FONT}`;
  c.textAlign = o.align ?? "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  if (o.line) {
    c.strokeStyle = o.line;
    c.lineWidth = o.w ?? size * 0.2;
    c.strokeText(s, x, y);
  }
  c.fillStyle = o.fill ?? INK;
  c.fillText(s, x, y);
}
export function path(c: C, p: number[][]) {
  c.beginPath();
  p.forEach(([x, y], i) => (i ? c.lineTo(x!, y!) : c.moveTo(x!, y!)));
}
/** 먹선 두른 흰 팔다리 */
export function limb(c: C, p: number[][], w: number, color = CHALK) {
  c.lineCap = c.lineJoin = "round";
  path(c, p);
  c.strokeStyle = INK;
  c.lineWidth = w + 11;
  c.stroke();
  path(c, p);
  c.strokeStyle = color;
  c.lineWidth = w;
  c.stroke();
}
/** 두 마디 관절: a 에서 b 로, 굽는 쪽(dir) */
function joint(ax: number, ay: number, bx: number, by: number, l1: number, l2: number, dir: number): number[][] {
  let dx = bx - ax,
    dy = by - ay,
    d = Math.hypot(dx, dy) || 1;
  const m = l1 + l2 - 1;
  if (d > m) {
    bx = ax + (dx * m) / d;
    by = ay + (dy * m) / d;
    dx = bx - ax;
    dy = by - ay;
    d = m;
  }
  const a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)),
    g = Math.atan2(dy, dx) + a * dir;
  return [
    [ax, ay],
    [ax + Math.cos(g) * l1, ay + Math.sin(g) * l1],
    [bx, by],
  ];
}

export type Pose = "ready" | "run" | "sad" | "cheer" | "stand" | "clap";
/** 졸라맨 선수. (x, y)는 두 발이 닿는 땅 */
export function man(c: C, x: number, y: number, s: number, color: string, pose: Pose, t: number, no = "", seed = 0) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  const ph = t * (pose === "sad" ? 7 : 15) + seed * 1.7,
    run = pose === "run" || pose === "sad",
    amp = pose === "sad" ? 0.42 : 1;
  c.fillStyle = "rgba(60,35,15,.22)";
  c.beginPath();
  c.ellipse(4, 4, 64, 13, 0, 0, 7);
  c.fill();
  const bob = run
    ? Math.abs(Math.sin(ph)) * 13 * amp
    : pose === "cheer"
      ? Math.abs(Math.sin(t * 8 + seed)) * 34
      : Math.sin(t * 3 + seed) * 2;
  const lean = pose === "run" ? 26 : pose === "sad" ? 20 : pose === "ready" ? 44 : 0,
    hipY = (pose === "ready" ? -78 : -96) - bob,
    shX = lean,
    shY = hipY - (pose === "ready" ? 62 : 82),
    headX = lean * 1.35 + (pose === "sad" ? 14 : 0),
    headY = shY - (pose === "sad" ? 34 : 46);
  const foot = (k: number): [number, number] => {
    if (!run) return pose === "ready" ? [k ? 34 : -58, -4] : [k ? 24 : -24, pose === "cheer" ? -bob * 0.9 : -2];
    const a = ph + (k ? Math.PI : 0);
    return [Math.cos(a) * 58 * amp + 6, -6 - Math.max(0, Math.sin(a)) * 46 * amp];
  };
  const hand = (k: number): [number, number] => {
    if (pose === "run") {
      const u = Math.cos(ph + (k ? 0 : Math.PI));
      /* 앞으로 갈 때는 턱 앞까지, 뒤로 갈 때는 허리 옆까지 */
      return [shX + 19 + u * 39, shY + 46 - Math.max(0, u) * 40 + Math.max(0, -u) * 26];
    }
    if (pose === "sad") return [shX + (k ? 16 : -6) + Math.sin(ph) * 8, shY + 80];
    if (pose === "ready") return [shX + (k ? 26 : -8), -8];
    if (pose === "cheer") return [shX + (k ? 58 : -58), shY - 62 + Math.sin(t * 16 + k * 2) * 10];
    if (pose === "clap") return [shX + (k ? 1 : -1) * (6 + Math.abs(Math.sin(t * 13)) * 22) + 10, shY + 22];
    return [shX + (k ? 34 : -34), shY + 66];
  };
  const [f0, f1, h0, h1] = [foot(0), foot(1), hand(0), hand(1)];
  limb(c, joint(shX, shY + 8, h0[0], h0[1], 42, 42, 1), 15);
  limb(c, joint(0, hipY, f0[0], f0[1], 52, 52, -1), 17);
  limb(
    c,
    [
      [0, hipY],
      [shX, shY],
    ],
    30,
  );
  limb(c, joint(0, hipY, f1[0], f1[1], 52, 52, -1), 17);
  /* 조끼와 등번호 */
  c.save();
  c.translate(shX / 2, (hipY + shY) / 2);
  c.rotate(Math.atan2(shX, hipY - shY));
  c.fillStyle = color;
  c.strokeStyle = INK;
  c.lineWidth = 5;
  c.beginPath();
  c.roundRect(-27, -45, 54, 76, 9);
  c.fill();
  c.stroke();
  if (no) text(c, no, 0, -6, 40, { fill: CHALK, max: 46 });
  c.restore();
  limb(c, joint(shX, shY + 8, h1[0], h1[1], 42, 42, run || pose === "ready" ? 1 : -1), 15);
  /* 머리 */
  c.beginPath();
  c.arc(headX, headY, 41, 0, 7);
  c.fillStyle = CHALK;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 6;
  c.stroke();
  c.save();
  c.beginPath();
  c.arc(headX, headY, 38, 0, 7);
  c.clip();
  c.fillStyle = color;
  c.fillRect(headX - 44, headY - 27, 88, 14);
  c.restore();
  const tail = Math.sin(t * 14 + seed) * 6;
  c.strokeStyle = color;
  c.lineWidth = 9;
  c.lineCap = "round";
  path(c, [
    [headX - 38, headY - 20],
    [headX - 60, headY - 24 + tail],
    [headX - 78, headY - 12 - tail],
  ]);
  c.stroke();
  const ex = pose === "stand" || pose === "cheer" || pose === "clap" ? 0 : 11,
    blink = Math.sin(t * 2.3 + seed * 5) > 0.985;
  c.fillStyle = c.strokeStyle = INK;
  c.lineWidth = 5;
  for (const k of [-1, 1]) {
    const px = headX + ex + k * 13,
      py = headY + 4;
    if (pose === "cheer") {
      path(c, [
        [px - 7, py + 3],
        [px, py - 5],
        [px + 7, py + 3],
      ]);
      c.stroke();
    } else if (blink) {
      path(c, [
        [px - 6, py],
        [px + 6, py],
      ]);
      c.stroke();
    } else {
      c.beginPath();
      c.ellipse(px, py, 5, 7.5, 0, 0, 7);
      c.fill();
    }
  }
  c.beginPath();
  if (pose === "sad") c.arc(headX + ex, headY + 27, 9, Math.PI * 1.15, Math.PI * 1.85);
  else if (pose === "cheer") {
    c.arc(headX, headY + 15, 13, 0, Math.PI);
    c.closePath();
    c.fill();
  } else c.arc(headX + ex, headY + 14, 8, 0.2, Math.PI - 0.2);
  c.stroke();
  if (pose === "sad") {
    c.fillStyle = "#7DB9DE";
    for (let i = 0; i < 2; i++) {
      const u = (t * 1.6 + i * 0.5) % 1;
      c.globalAlpha = 1 - u;
      c.beginPath();
      c.ellipse(headX - 34 - u * 36, headY - 8 + u * u * 54, 6, 9, 0.5, 0, 7);
      c.fill();
    }
  }
  c.restore();
}

/** 등에 꽂은 이름 깃발. 달리는 반대쪽으로 날려서 얼굴을 가리지 않는다 */
export function flag(c: C, x: number, y: number, s: number, name: string, color: string, t: number) {
  const size = 40;
  c.font = `${size}px ${FONT}`;
  const w = Math.min(290, c.measureText(name).width + 38),
    h = 62,
    px = Math.max(x - 34 * s, w + 14),
    top = y - 236 * s,
    wave = (u: number) => Math.sin(u * 5 + t * 10) * 7 * u;
  c.lineCap = "round";
  c.strokeStyle = INK;
  c.lineWidth = 9;
  path(c, [
    [x - 4 * s, y - 112 * s],
    [px, top],
  ]);
  c.stroke();
  c.beginPath();
  c.moveTo(px, top);
  for (let i = 1; i <= 10; i++) c.lineTo(px - (w * i) / 10, top + 4 + wave(i / 10));
  for (let i = 10; i >= 0; i--) c.lineTo(px - (w * i) / 10, top + 4 + h + wave(i / 10));
  c.closePath();
  c.fillStyle = color;
  c.fill();
  c.lineWidth = 5;
  c.lineJoin = "round";
  c.stroke();
  text(c, name, px - w / 2, top + 5 + h / 2 + wave(0.5), size, {
    fill: color === COLORS[2] ? INK : CHALK,
    max: w - 26,
  });
}
/** 콩주머니 */
export function bag(c: C, x: number, y: number, r: number, color: string, turn: number) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4,
      b = a + Math.PI / 2,
      p = [Math.cos(a) * r * 1.35, Math.sin(a) * r * 1.35],
      q = [Math.cos(b) * r * 1.35, Math.sin(b) * r * 1.35];
    if (!i) c.moveTo(p[0]!, p[1]!);
    c.quadraticCurveTo(Math.cos(a + Math.PI / 4) * r * 1.12, Math.sin(a + Math.PI / 4) * r * 1.12, q[0]!, q[1]!);
  }
  c.closePath();
  c.fillStyle = color;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = r * 0.26;
  c.lineJoin = "round";
  c.stroke();
  c.strokeStyle = CHALK;
  c.lineWidth = r * 0.14;
  c.setLineDash([r * 0.3, r * 0.26]);
  path(c, [
    [-r * 0.62, 0],
    [r * 0.62, 0],
  ]);
  c.stroke();
  c.restore();
}
function bunting(c: C, y: number, off: number, t: number) {
  const step = 300,
    k0 = Math.floor(off / step) - 1;
  c.strokeStyle = INK;
  c.lineWidth = 3;
  for (let k = k0; k < k0 + 6; k++) {
    const x0 = k * step - off,
      q = (u: number): [number, number] => [x0 + u * step, y + Math.sin(u * Math.PI) * 46];
    c.beginPath();
    c.moveTo(...q(0));
    for (let i = 1; i <= 12; i++) c.lineTo(...q(i / 12));
    c.stroke();
    for (let i = 0; i < 5; i++) {
      const [px, py] = q((i + 0.5) / 5),
        sw = Math.sin(t * 4 + k * 3 + i) * 5;
      c.beginPath();
      c.moveTo(px - 21, py);
      c.lineTo(px + 21, py);
      c.lineTo(px + sw, py + 44);
      c.closePath();
      c.fillStyle = [COLORS[0], CHALK, COLORS[1], COLORS[2], COLORS[3]][(((k * 5 + i) % 5) + 5) % 5]!;
      c.fill();
      c.stroke();
    }
  }
}

/** 땅이 시작되는 높이. 아래 420px 과 오른쪽 끝은 쇼츠 화면의 제목·단추에 가려서 중요한 것을 두지 않는다 */
export const G = 610,
  LINES = [702, 888, 1052, 1218, 1390],
  LANES = [
    { y: 872, s: 0.78 },
    { y: 1036, s: 0.83 },
    { y: 1202, s: 0.88 },
    { y: 1372, s: 0.93 },
  ],
  FRONT = 690,
  SPEED = 560;
export const lane = (i: number, n: number) => LANES[i + Math.floor((4 - n) / 2)]!;

export function field(c: C, off: number, t: number, hush = 0, lanes = true) {
  c.fillStyle = "#A9D3E6";
  c.fillRect(0, 0, W, G + 20);
  c.fillStyle = "#E9F3EE";
  c.fillRect(0, G - 170, W, 190);
  c.fillStyle = CHALK;
  for (let i = 0; i < 4; i++) {
    const x = ((((i * 420 - off * 0.04) % 1680) + 1680) % 1680) - 260,
      y = G - 232 + (i % 2) * 34;
    c.beginPath();
    c.ellipse(x, y, 96, 28, 0, 0, 7);
    c.ellipse(x + 54, y - 20, 58, 30, 0, 0, 7);
    c.fill();
  }
  /* 학교 */
  const sx = 1250 - ((off * 0.12) % 2400),
    y0 = G - 196;
  for (const x of [sx - 2400, sx, sx + 2400]) {
    if (x > W + 50 || x < -900) continue;
    c.fillStyle = "#EFE3C6";
    c.strokeStyle = INK;
    c.lineWidth = 5;
    c.fillRect(x, y0, 800, 190);
    c.strokeRect(x, y0, 800, 190);
    c.fillStyle = "#C96A4A";
    c.fillRect(x - 12, y0 - 20, 824, 26);
    c.strokeRect(x - 12, y0 - 20, 824, 26);
    c.fillStyle = "#8FB9C9";
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < 9; i++) {
        c.fillRect(x + 32 + i * 84, y0 + 26 + r * 74, 56, 44);
        c.strokeRect(x + 32 + i * 84, y0 + 26 + r * 74, 56, 44);
      }
    c.fillStyle = CHALK;
    c.beginPath();
    c.arc(x + 400, y0 - 34, 38, 0, 7);
    c.fill();
    c.stroke();
    path(c, [
      [x + 400, y0 - 34],
      [x + 400, y0 - 58],
    ]);
    c.stroke();
    path(c, [
      [x + 400, y0 - 34],
      [x + 418, y0 - 28],
    ]);
    c.stroke();
  }
  for (let i = 0; i < 9; i++) {
    const x = ((((i * 233 - off * 0.3) % 2100) + 2100) % 2100) - 140;
    c.fillStyle = INK;
    c.fillRect(x - 6, G - 50, 12, 60);
    c.fillStyle = i % 3 ? "#5E9B57" : "#86B04E";
    c.beginPath();
    c.arc(x, G - 72, 48, 0, 7);
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 5;
    c.stroke();
  }
  c.fillStyle = CLAY;
  c.fillRect(0, G, W, H - G);
  c.fillStyle = "rgba(120,70,30,.16)";
  for (let i = 0; i < 80; i++) {
    const y = G + 30 + hash(i) * 1220,
      x = ((((hash(i + 90) * 1500 - off * mix(0.7, 1.15, (y - G) / 1200)) % 1500) + 1500) % 1500) - 200;
    c.beginPath();
    c.ellipse(x, y, 10 + hash(i + 7) * 30, 3 + hash(i + 3) * 4, 0, 0, 7);
    c.fill();
  }
  /* 구경꾼 */
  for (let i = 0; i < 16; i++) {
    const x = ((((i * 118 - off * 0.4) % 1888) + 1888) % 1888) - 100,
      j = Math.abs(Math.sin(t * (4 + (i % 3)) + i)) * 12 * (1 - hush);
    c.fillStyle = COLORS[i % 4]!;
    c.strokeStyle = INK;
    c.lineWidth = 4;
    c.beginPath();
    c.roundRect(x - 20, G + 12 - j, 40, 50, 12);
    c.fill();
    c.stroke();
    c.fillStyle = CHALK;
    c.beginPath();
    c.arc(x, G - 8 - j, 22, 0, 7);
    c.fill();
    c.stroke();
  }
  c.fillStyle = CLAY;
  c.fillRect(0, G + 52, W, 24);
  if (lanes) {
    c.strokeStyle = CHALK;
    c.lineWidth = 8;
    for (const y of LINES) {
      path(c, [
        [0, y],
        [W, y],
      ]);
      c.stroke();
    }
  }
  bunting(c, 352, off * 0.5, t);
}
export const vert = (off: number, x: number, c: C) => {
  const px = x - off;
  if (px < -200 || px > W + 200) return;
  c.strokeStyle = CHALK;
  c.lineWidth = 16;
  path(c, [
    [px + 60, LINES[0]!],
    [px - 60, LINES[4]!],
  ]);
  c.stroke();
};

/* ── 구간 안의 시각표(0~1): 질문이 걸린다 → 콩주머니가 날아와 앉는다 → 한마디 ── */
const LAND = 0.24,
  POUR = 0.38,
  FLY = 0.15,
  SAY = 0.6;
/** j 번째 콩주머니가 앉는 때. 그림과 소리가 같이 쓴다 */
export const landAt = (j: number, n: number) => LAND + POUR * ((j + 1) / n);
const landed = (n: number, fu: number) => (n ? clamp(Math.floor(((fu - LAND) / POUR) * n + 1e-6), 0, n) : 0);
/** 지금까지 온 거리(0~1). 구간 안에서는 콩주머니가 앉는 만큼 나아간다 */
export function dist(m: Match, i: number, t: number): number {
  const u = clamp((t - m.time.start) / m.time.leg, 0, m.legs.length),
    k = Math.min(m.legs.length - 1, Math.floor(u));
  return mix(m.at[k]![i]!, m.at[k + 1]![i]!, ease((u - k - LAND) / (POUR + 0.06)));
}
const scroll = (m: Match, t: number) => {
  const { start, tape } = m.time;
  return t < start ? 0 : t < tape ? (t - start) * SPEED : (tape - start) * SPEED + 230 * ease((t - tape) / 1.2);
};

/** 두 줄로 나눌 때 두 줄의 길이가 가장 비슷한 띄어쓰기에서 끊는다 */
export function lines(c: C, s: string, size: number, max: number): string[] {
  c.font = `${size}px ${FONT}`;
  if (c.measureText(s).width <= max) return [s];
  const w = s.split(" ");
  let out = [s],
    best = Infinity;
  for (let i = 1; i < w.length; i++) {
    const l = [w.slice(0, i).join(" "), w.slice(i).join(" ")],
      m = Math.max(...l.map((x) => c.measureText(x).width));
    if (m < best) {
      best = m;
      out = l;
    }
  }
  return out;
}
/** 질문판: 지금 AI 들에게 묻는 질문과, 그 답에서 이름이 불린 횟수 */
function board(c: C, m: Match, k: number, u: number, t: number) {
  const l = m.legs[k]!,
    x = mix(-1100, 0, pop(clamp(u / 0.1))) + mix(0, 1100, ease((u - 0.96) / 0.04)),
    n = m.run.length,
    w = 928 / n;
  c.save();
  c.translate(x, 0);
  c.strokeStyle = INK;
  c.lineWidth = 7;
  c.fillStyle = "#E9DDBF";
  c.beginPath();
  c.roundRect(748, 84, 276, 90, 14);
  c.fill();
  c.stroke();
  text(c, m.solo ? `${l.asked}번 물음` : `질문 ${k + 1}/${m.legs.length} · ${l.asked}번 물음`, 886, 116, 30, {
    max: 250,
  });
  c.fillStyle = CHALK;
  c.beginPath();
  c.roundRect(56, 146, 968, 210, 14);
  c.fill();
  c.stroke();
  const q = lines(c, l.text, 62, 900);
  if (q.length === 1) text(c, q[0]!, 540, 214, 62, { max: 916 });
  else q.forEach((s, i) => text(c, s, 540, 188 + i * 58, 52, { max: 916 }));
  m.run.forEach((_, i) => {
    const v = landed(l.calls[i]!, u),
      hit = v < l.calls[i]! && v > 0 ? 1 + 0.025 * Math.sin(t * 60) : 1;
    c.save();
    c.translate(76 + i * w + w / 2, 312);
    c.scale(hit, hit);
    c.fillStyle = COLORS[i]!;
    c.strokeStyle = INK;
    c.lineWidth = 5;
    c.beginPath();
    c.roundRect(-(w - 14) / 2, -28, w - 14, 56, 8);
    c.fill();
    c.stroke();
    text(c, `${v}번`, 0, 1, 42, { fill: i === 2 ? INK : CHALK, max: w - 30 });
    c.restore();
  });
  c.restore();
}
/* ── 심판차: 심판(AI)들이 짐칸에 타고 나란히 달리며 콩주머니를 던진다. AI 가 늘면 자리만 좁아진다 ── */
const BED = 776,
  seat = (a: number, n: number) => 74 + (BED / n) * (a + 0.5),
  size = (n: number) => Math.min(1, BED / n / 122);
/** 화면에서 심판차가 선 자리. 왼쪽에서 들어와서, 결승 뒤에는 오른쪽으로 빠진다 */
const truckX = (m: Match, t: number) => mix(-1080, 0, ease(t / 1.05)) + 1220 * ease((t - m.time.tape - 0.15) / 1.15);
const armUp = (t: number, a: number) => Math.sin(t * 19 + a * 1.3);
export const hand = (m: Match, a: number, t: number): [number, number] => {
  const n = m.topic.ais.length,
    z = size(n);
  return [truckX(m, t) + seat(a, n) + (38 - 10 * armUp(t, a)) * z, 512 - (70 * armUp(t, a) + 10) * z];
};
const plate = (s: string): string[] => {
  const i = s.indexOf(" ");
  return i > 0 && s.length > 6 ? [s.slice(0, i), s.slice(i + 1)] : [s];
};
export function truck(c: C, m: Match, t: number, off: number, busy: boolean[]) {
  const x0 = truckX(m, t),
    n = m.topic.ais.length,
    z = size(n),
    w = BED / n;
  if (x0 < -1070 || x0 > W + 20) return;
  const hop = Math.sin(t * 17) * 3;
  c.save();
  c.translate(x0, hop);
  c.lineJoin = c.lineCap = "round";
  m.topic.ais.forEach((_, a) => {
    const x = seat(a, n),
      up = busy[a] ? armUp(t, a) : -0.7 + 0.1 * Math.sin(t * 3 + a),
      hy = 470 - Math.abs(Math.sin(t * 6 + a)) * 5;
    c.save();
    c.translate(x, 512);
    c.scale(z, z);
    const y = (hy - 512) / z;
    c.fillStyle = INK;
    c.strokeStyle = INK;
    c.lineWidth = 6;
    c.beginPath();
    c.roundRect(-31, y + 36, 62, 110, 20);
    c.fill();
    limb(
      c,
      [
        [-20, 4],
        [-42, 26],
        [-30, 52],
      ],
      12,
    );
    limb(
      c,
      [
        [20, 4],
        [44 - 6 * up, -4 - 30 * up],
        [38 - 10 * up, -10 - 70 * up],
      ],
      12,
    );
    c.fillStyle = CHALK;
    c.strokeStyle = INK;
    c.lineWidth = 6;
    c.beginPath();
    c.arc(0, y, 38, 0, 7);
    c.fill();
    c.stroke();
    c.fillStyle = "#6E6250";
    c.beginPath();
    c.arc(0, y - 9, 38, Math.PI * 1.02, Math.PI * 1.98);
    c.closePath();
    c.fill();
    c.stroke();
    c.beginPath();
    c.roundRect(-6, y - 17, 60, 11, 5);
    c.fill();
    c.stroke();
    c.fillStyle = INK;
    for (const e of [2, 21]) {
      c.beginPath();
      c.ellipse(e, y + 7, 4.2, 6.5, 0, 0, 7);
      c.fill();
    }
    c.beginPath();
    if (busy[a]) {
      c.ellipse(12, y + 22, 7, 3 + 5 * Math.abs(up), 0, 0, 7);
      c.fill();
    } else {
      c.lineWidth = 4;
      c.arc(12, y + 15, 7, 0.3, 2.84);
      c.stroke();
    }
    c.restore();
  });
  c.strokeStyle = INK;
  c.lineWidth = 7;
  c.fillStyle = "#E9DDBF";
  path(c, [
    [866, 656],
    [866, 496],
    [954, 496],
    [1000, 572],
    [1016, 580],
    [1016, 656],
  ]);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = "#8FB9C9";
  path(c, [
    [888, 574],
    [888, 516],
    [942, 516],
    [976, 574],
  ]);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = COLORS[2];
  c.beginPath();
  c.arc(1006, 612, 11, 0, 7);
  c.fill();
  c.stroke();
  c.fillStyle = "#B98450";
  c.beginPath();
  c.rect(58, 560, 800, 96);
  c.fill();
  c.stroke();
  m.topic.ais.forEach((ai, a) => {
    const x = seat(a, n),
      l = plate(ai.name);
    c.fillStyle = CHALK;
    c.lineWidth = 4;
    c.beginPath();
    c.rect(x - w / 2 + 6, 566, w - 12, 64);
    c.fill();
    c.stroke();
    l.forEach((s, i) => text(c, s, x, l.length > 1 ? 584 + i * 28 : 599, l.length > 1 ? 26 : 34, { max: w - 20 }));
  });
  for (const x of [190, 318, 926]) {
    c.fillStyle = INK;
    c.beginPath();
    c.arc(x, 668 - hop, 36, 0, 7);
    c.fill();
    c.fillStyle = "#B8AD98";
    c.beginPath();
    c.arc(x, 668 - hop, 15, 0, 7);
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 5;
    const g = (off - x0 * -1) / 36;
    for (let i = 0; i < 2; i++) {
      path(c, [
        [x + Math.cos(g + i * 1.57) * 14, 668 - hop + Math.sin(g + i * 1.57) * 14],
        [x - Math.cos(g + i * 1.57) * 14, 668 - hop - Math.sin(g + i * 1.57) * 14],
      ]);
      c.stroke();
    }
  }
  c.restore();
}
/** 바구니: 지금까지 받은 콩주머니를 하나도 빼지 않고 쌓는다 */
const sprites = new Map<string, OffscreenCanvas>();
function sprite(color: string, r: number) {
  const k = color + r;
  let s = sprites.get(k);
  if (!s) {
    const d = Math.ceil(r * 3);
    s = new OffscreenCanvas(d, d);
    bag(s.getContext("2d")!, d / 2, d / 2, r, color, 0);
    sprites.set(k, s);
  }
  return s;
}
function baskets(c: C, m: Match, t: number) {
  const n = m.run.length,
    w = 944 / n,
    most = Math.max(...m.total, 1),
    per = Math.max(5, Math.round((w - 40) / clamp(Math.sqrt(((w - 40) * 186) / (0.9 * most)), 11, 38))),
    step = (w - 40) / per,
    r = step * 0.42,
    u = (t - m.time.start) / m.time.leg,
    k = clamp(Math.floor(u), 0, m.legs.length - 1),
    y = 1776;
  m.run.forEach((p, i) => {
    const x = 68 + i * w,
      now =
        u < 0
          ? 0
          : u >= m.legs.length
            ? m.total[i]!
            : m.legs.slice(0, k).reduce((a, l) => a + l.calls[i]!, 0) + landed(m.legs[k]!.calls[i]!, u - k),
      s = sprite(COLORS[i]!, r),
      left = x + (w - 14 - per * step) / 2;
    for (let j = 0; j < now; j++) {
      const row = Math.floor(j / per);
      c.drawImage(
        s,
        left + ((j % per) + 0.5 + (row % 2 ? 0.18 : -0.18)) * step - s.width / 2,
        y - 12 - (row + 0.5) * step * 0.9 - s.height / 2,
      );
    }
    c.fillStyle = CHALK;
    c.strokeStyle = INK;
    c.lineWidth = 6;
    c.beginPath();
    c.roundRect(x, y, w - 14, 108, [6, 6, 16, 16]);
    c.fill();
    c.stroke();
    c.fillStyle = COLORS[i]!;
    c.fillRect(x + 3, y + 3, w - 20, 12);
    text(c, short(p.name, 9), x + (w - 14) / 2, y + 36, 32, { max: w - 40 });
    text(c, String(now), x + (w - 14) / 2, y + 78, 52);
  });
}
export function shout(c: C, s: string, age: number, color: string = CHALK, y = 1478, size = 92) {
  if (age <= 0) return;
  const z = 0.6 + 0.4 * pop(clamp(age / 0.3));
  c.save();
  c.translate(500, y);
  c.scale(z, z);
  c.rotate(-0.015);
  text(c, s, 0, 0, size, { fill: color, line: INK, w: size * 0.24, max: 860 });
  c.restore();
}
export const GOLD = "#FFD95A";
export const source = (c: C, m: Match) => {
  c.font = `30px ${FONT}`;
  const s = `출처: GenRank.com · ${day(m.topic.week)} 에디션`,
    w = c.measureText(s).width + 36;
  c.fillStyle = "rgba(35,32,27,.86)";
  c.beginPath();
  c.roundRect(56, 84, w, 48, 8);
  c.fill();
  text(c, s, 74, 109, 30, { fill: CHALK, align: "left" });
};

/** 박. open 0 = 닫힘, 1 = 활짝 */
export function gourd(c: C, x: number, y: number, r: number, open: number, shake: number) {
  c.save();
  c.translate(x, y - r);
  c.rotate(shake);
  c.strokeStyle = INK;
  c.lineWidth = 8;
  path(c, [
    [0, -700],
    [0, 6],
  ]);
  c.stroke();
  for (const k of [-1, 1]) {
    c.save();
    c.rotate(-k * open * 1.25);
    c.beginPath();
    c.arc(0, r, r, -Math.PI / 2, Math.PI / 2, k < 0);
    c.closePath();
    c.fillStyle = k < 0 ? COLORS[1] : COLORS[0];
    c.fill();
    c.lineWidth = 7;
    c.stroke();
    c.save();
    c.clip();
    c.fillStyle = "rgba(255,248,232,.24)";
    for (let i = 0; i < 9; i++) {
      c.save();
      c.translate(k * (18 + hash(i + 4) * (r - 20)), 20 + hash(i + 30) * (2 * r - 40));
      c.rotate(hash(i) * 3);
      c.fillRect(-26, -16, 52, 32);
      c.restore();
    }
    c.restore();
    c.restore();
  }
  c.fillStyle = INK;
  c.beginPath();
  c.arc(0, 0, 13, 0, 7);
  c.fill();
  c.restore();
}
/** 박에서 풀려 내려오는 현수막: 종목·순위·에디션 날짜를 늘 같이 적는다 */
export function banner(c: C, m: Match, u: number, t: number) {
  const k = m.run[m.champion]!,
    h = 350 * ease(u),
    y = 392,
    w = 700,
    x = W / 2 - w / 2;
  if (h < 6) return;
  c.save();
  c.beginPath();
  c.rect(x - 40, y - 10, w + 80, h + 40);
  c.clip();
  const sw = (v: number) => Math.sin(v * 4 + t * 3) * 6 * v;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x + w, y);
  for (let i = 1; i <= 8; i++) c.lineTo(x + w + sw(i / 8), y + (h * i) / 8);
  for (let i = 8; i >= 1; i--) c.lineTo(x + sw(i / 8), y + (h * i) / 8);
  c.closePath();
  c.fillStyle = CHALK;
  c.fill();
  c.strokeStyle = INK;
  c.lineWidth = 7;
  c.stroke();
  c.fillStyle = COLORS[0];
  c.fillRect(x + 12, y + 14, w - 24, 8);
  if (h > 40) c.fillRect(x + 12 + sw(1), y + h - 22, w - 24, 8);
  c.beginPath();
  c.rect(x - 20, y, w + 40, h);
  c.clip();
  /* 종목 이름이 길면 두 줄로 나눠 적는다. 한 줄에 우겨 넣으면 폰에서 안 읽힌다 */
  const head = `${m.topic.name}${m.solo ? " 전체 순위" : ""}`,
    where = `GenRank.com ${k.rank}위${k.rank === 1 ? "" : " · 이번 선수 중 최고"}`;
  c.font = `44px ${FONT}`;
  const two = c.measureText(`${head} ${where}`).width > (w - 70) * 1.15;
  if (two) {
    text(c, head, W / 2, y + 52, 42, { max: w - 70 });
    text(c, where, W / 2, y + 102, 42, { max: w - 70 });
  } else text(c, `${head} ${where}`, W / 2, y + 66, 44, { max: w - 70 });
  text(c, short(k.name, 14), W / 2, y + (two ? 202 : 180), two ? 140 : 168, { fill: COLORS[0], max: w - 80 });
  text(c, `${day(m.topic.week)} 에디션`, W / 2, y + 296, 42, { max: w - 70 });
  c.restore();
  c.fillStyle = "#9A6B3F";
  c.strokeStyle = INK;
  c.lineWidth = 5;
  c.beginPath();
  c.roundRect(x - 26, y - 12, w + 52, 20, 10);
  c.fill();
  c.stroke();
  c.beginPath();
  c.roundRect(x - 26 + sw(ease(u)), y + h - 8, w + 52, 20, 10);
  c.fill();
  c.stroke();
}

export function draw(c: C, m: Match, at: number) {
  const T = m.time,
    t = clamp(at, 0, T.total - 0.001),
    off = scroll(m, t),
    n = m.run.length;
  c.save();
  c.clearRect(0, 0, W, H);
  if (t < T.podium) {
    const u = (t - T.start) / T.leg,
      k = clamp(Math.floor(u), 0, m.legs.length - 1),
      fu = u - k,
      racing = t >= T.start && t < T.tape,
      l = m.legs[k]!,
      flip = LAND + POUR;
    const jolt = racing && l.overtake && fu > flip - 0.04 && fu < flip + 0.1 ? Math.sin(t * 90) * 8 : 0;
    if (jolt) {
      c.translate(W / 2 + jolt, H / 2 + jolt * 0.6);
      c.scale(1.02, 1.02);
      c.translate(-W / 2, -H / 2);
    }
    field(c, off, t, t > T.review ? 1 : 0);
    truck(
      c,
      m,
      t,
      off,
      m.topic.ais.map((_, a) => racing && fu > LAND - FLY && fu < flip - 0.02 && l.by.some((q) => q.includes(a))),
    );
    baskets(c, m, t);
    vert(off, 330, c);
    for (let i = 1; i < m.legs.length; i++) vert(off, 330 + SPEED * T.leg * i, c);
    const goal = (T.tape - T.start) * SPEED + FRONT + 72,
      d = m.run.map((_, i) => dist(m, i, t)),
      far = Math.max(...d),
      gap = Math.max(0.12, ...m.at.map((a) => Math.max(...a) - Math.min(...a)));
    {
      const px = goal - off;
      if (px < W + 300) {
        c.strokeStyle = CHALK;
        c.lineWidth = 26;
        path(c, [
          [px + 60, LINES[0]!],
          [px - 60, LINES[4]!],
        ]);
        c.stroke();
        c.fillStyle = INK;
        c.fillRect(px + 52, 440, 14, 270);
        c.fillStyle = CHALK;
        c.strokeStyle = INK;
        c.lineWidth = 5;
        c.beginPath();
        c.rect(px + 66, 444, 190, 84);
        c.fill();
        c.stroke();
        text(c, "결승", px + 161, 487, 56, { fill: COLORS[0] });
        if (t < T.tape + 0.06) {
          c.strokeStyle = COLORS[0];
          c.lineWidth = 14;
          path(c, [
            [px + 56, 640],
            [px - 62, 1290],
          ]);
          c.stroke();
        }
      }
    }
    const where = m.run.map((_, i) => {
      const back = ((far - d[i]!) / gap) * 400;
      let x = mix(300, FRONT - back, ease((t - T.start) / 0.6));
      if (t >= T.tape) x += ease((t - T.tape) / 1.1) * (m.mostCalled.includes(i) ? 120 : 30);
      return x;
    });
    m.run.forEach((r, i) => {
      const L = lane(i, n),
        x = where[i]!,
        hit = racing && fu > LAND && fu < flip + 0.06 && l.calls[i]! > 0,
        sad = racing && l.zero.includes(i) && l.best.length > 0 && fu > 0.24 && fu < 0.95,
        done = t > T.tape + 0.9,
        won = m.mostCalled.includes(i);
      const pose: Pose =
        t < T.start - 0.3 ? "ready" : done ? (t > T.review ? "stand" : won ? "cheer" : "stand") : sad ? "sad" : "run";
      if (hit && l.best.includes(i)) {
        c.fillStyle = "rgba(255,248,232,.85)";
        for (let j = 0; j < 6; j++) {
          const q = (t * 2.4 + j / 6) % 1;
          c.beginPath();
          c.arc(x - 60 - q * 170, L.y - 8 - q * 34 - hash(j) * 18, 7 + q * 24, 0, 7);
          c.globalAlpha = 1 - q;
          c.fill();
        }
        c.globalAlpha = 1;
      }
      flag(c, x, L.y + (pose === "ready" ? 26 : 0), L.s, short(r.name, 10), COLORS[i]!, t);
      man(c, x, L.y, L.s, COLORS[i]!, pose, t, String(i + 1), i);
      if (racing && fu > flip - 0.1 && fu < flip + 0.24) {
        const q = (fu - flip + 0.1) / 0.34,
          z = l.calls[i]!;
        c.globalAlpha = 1 - ease((q - 0.65) / 0.35);
        text(
          c,
          z ? `+${z}` : "0",
          clamp(x + 150, 0, 930),
          L.y - 112 * L.s - ease(q) * 34,
          62 + (l.best.includes(i) ? 26 : 0),
          { fill: z ? CHALK : "#D9C7A6", line: INK, w: 15 },
        );
        c.globalAlpha = 1;
      }
    });
    if (racing) {
      board(c, m, k, fu, t);
      l.calls.forEach((z, i) => {
        const L = lane(i, n);
        for (let j = 0; j < z; j++) {
          const [mx, my] = hand(m, l.by[i]![j]!, T.start + (k + landAt(j, z) - FLY) * T.leg),
            v = (fu - landAt(j, z) + FLY) / FLY;
          if (v <= 0 || v >= 1.5) continue;
          const s = hash(j * 7 + i * 31 + k),
            tx = where[i]! + (s - 0.5) * 70,
            ty = L.y - (70 + s * 90) * L.s;
          if (v < 1)
            bag(
              c,
              mix(mx, tx, v),
              mix(my, ty, v * v) - Math.sin(v * Math.PI) * (30 + s * 60),
              15 + 6 * L.s,
              COLORS[i]!,
              t * 12 + j,
            );
          else {
            const q = (v - 1) / 0.5;
            c.globalAlpha = 1 - q;
            c.strokeStyle = CHALK;
            c.lineWidth = 6;
            for (let a = 0; a < 5; a++) {
              const g = a * 1.256 + s * 6;
              path(c, [
                [tx + Math.cos(g) * (12 + q * 16), ty + Math.sin(g) * (12 + q * 16)],
                [tx + Math.cos(g) * (22 + q * 30), ty + Math.sin(g) * (22 + q * 30)],
              ]);
              c.stroke();
            }
            c.globalAlpha = 1;
          }
        }
      });
      if (fu > SAY) shout(c, l.say, (fu - SAY) * T.leg, l.overtake ? GOLD : CHALK);
    }
    if (t < T.start) {
      const z = 1 + 0.035 * Math.sin(t * 6),
        go = T.start - 0.35;
      c.save();
      c.translate(W / 2, 288);
      c.rotate(-0.025);
      c.scale(z, z);
      if (m.solo) {
        /* 질문이 곧 제목이다. 두 줄에 들어가는 제일 큰 글씨로 */
        const s =
            [124, 112, 100, 88, 78].find((z) => {
              const l = lines(c, m.legs[0]!.text, z, 940);
              return Math.max(...l.map((x) => c.measureText(x).width)) <= 940;
            }) ?? 70,
          l = lines(c, m.legs[0]!.text, s, 940);
        l.forEach((x, i) =>
          text(c, x, 0, (i - (l.length - 1) / 2) * s * 1.12, s, {
            fill: i ? CHALK : GOLD,
            line: INK,
            w: s * 0.26,
            max: 960,
          }),
        );
      } else {
        text(c, m.topic.title, 0, -66, 128, { fill: GOLD, line: INK, w: 32, max: 960 });
        text(c, "1위 결정전", 0, 66, 140, { fill: CHALK, line: INK, w: 36, max: 960 });
      }
      c.restore();
      if (t < go) {
        shout(c, `AI ${count(m.topic.ais.length)}에게 ${m.asked}번 물었다`, 1, CHALK, 1446, 62);
        shout(c, "부른 만큼 달린다", 1, GOLD, 1530, 92);
      } else shout(c, "출발!", t - go, GOLD, 1490, 120);
    } else if (t >= T.tape && t < T.review) {
      const w = m.mostCalled;
      shout(c, "제일 많이 불린 선수", t - T.tape - 0.1, CHALK, 240, 84);
      shout(
        c,
        `${w
          .slice(0, 2)
          .map((i) => short(m.run[i]!.name, 8))
          .join("·")} ${m.total[w[0]!]}번`,
        t - T.tape - 0.3,
        GOLD,
      );
    } else if (t >= T.review) {
      /* 순위는 박 속에 */
      const q = (t - T.review) / (T.podium - T.review),
        drop = pop(clamp(q / 0.3)),
        hits = q > 0.3 ? Math.sin(t * 34) * 0.09 * ((q - 0.3) / 0.7) : 0;
      c.fillStyle = `rgba(35,32,27,${0.42 * ease(q / 0.2)})`;
      c.fillRect(-20, -20, W + 40, H + 40);
      gourd(c, W / 2, mix(-260, 470, drop), 178, 0, hits);
      for (let j = 0; j < 26; j++) {
        const v = (q - 0.22 - (j / 26) * 0.6) / 0.18;
        if (v <= 0 || v >= 1) continue;
        const i = j % n,
          L = lane(i, n),
          s = hash(j + 3);
        bag(
          c,
          mix(where[i]!, W / 2 + (s - 0.5) * 220, v),
          mix(L.y - 200, 470 + (hash(j + 9) - 0.5) * 220, v) - Math.sin(v * Math.PI) * 90,
          20,
          COLORS[i]!,
          t * 12 + j,
        );
      }
      shout(
        c,
        m.twist
          ? m.run[m.champion]!.rank === 1
            ? "많이 불렸다고 1위는 아니다"
            : "발표된 순위는 또 다르다"
          : m.solo
            ? "전체 순위는 박 속에"
            : "공식 순위는 박 속에",
        (q - 0.12) * 1.4,
        m.twist ? GOLD : CHALK,
      );
    }
  } else {
    const q = t - T.podium,
      rank = byRank(m.run).map((r) => m.run.indexOf(r)),
      spot = [
        { x: 512, h: 284 },
        { x: 248, h: 226 },
        { x: 776, h: 186 },
      ],
      floor = 1386;
    field(c, 900, t, 0, false);
    c.fillStyle = "rgba(255,217,90,.26)";
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283 + t * 0.25;
      c.beginPath();
      c.moveTo(W / 2, 560);
      c.arc(W / 2, 560, 1500, a, a + 0.26);
      c.closePath();
      c.fill();
    }
    for (let i = 0; i < 110; i++) {
      const v = q * (0.3 + hash(i + 5) * 0.26) + (i % 3 ? 0 : hash(i)),
        f = v % 1;
      c.save();
      c.translate(
        W / 2 + (hash(i + 40) - 0.5) * W * Math.min(1.1, 0.3 + q * 1.6) + Math.sin(t * 3 + i) * 26,
        380 + f * 1100 - (1 - Math.min(1, q * 2)) * 40,
      );
      c.rotate(t * 5 + i);
      c.fillStyle = [...COLORS, CHALK][i % 5]!;
      c.fillRect(-9, -5, 18, 11);
      c.restore();
    }
    gourd(c, W / 2, mix(470, 404, ease(q / 0.4)), 178, ease(q / 0.35), Math.sin(t * 5) * 0.03 * Math.exp(-q));
    banner(c, m, (q - 0.08) / 0.45, t);
    baskets(c, m, t);
    rank.slice(0, 3).forEach((i, j) => {
      const s = spot[j]!,
        up = pop(clamp((q - 0.2 - 0.12 * (2 - j)) / 0.35)),
        top = floor - s.h * up,
        r = m.run[i]!,
        z = j ? 0.98 : 1.08;
      c.save();
      c.beginPath();
      c.rect(0, 0, W, floor + 4);
      c.clip();
      c.fillStyle = j ? CHALK : GOLD;
      c.strokeStyle = INK;
      c.lineWidth = 7;
      c.beginPath();
      c.rect(s.x - 130, top, 260, floor - top + 20);
      c.fill();
      c.stroke();
      text(c, `${r.rank}위`, s.x, top + (j ? 46 : 60), j ? 62 : 92, { max: 220 });
      c.fillStyle = COLORS[i]!;
      c.fillRect(s.x - 126, top + (j ? 82 : 112), 252, 54);
      text(c, short(r.name, 9), s.x, top + (j ? 110 : 140), 40, { fill: i === 2 ? INK : CHALK, max: 232 });
      if (r.prev !== null)
        text(c, r.prev === r.rank ? "지난주 그대로" : `지난주 ${r.prev}위`, s.x, top + (j ? 162 : 198), 32, {
          max: 220,
        });
      c.restore();
      man(c, s.x, top - 4, z, COLORS[i]!, j ? "clap" : "cheer", t, String(i + 1), i);
    });
    c.strokeStyle = CHALK;
    c.lineWidth = 8;
    path(c, [
      [0, floor + 4],
      [W, floor + 4],
    ]);
    c.stroke();
    const four = rank[3];
    if (four !== undefined) {
      man(c, 968, floor + 2, 0.74, COLORS[four]!, "stand", t, String(four + 1), four);
      text(c, `${m.run[four]!.rank}위`, 968, floor - 226, 40, { fill: CHALK, line: INK, w: 10 });
    }
    if (t < T.end) {
      const f = facts(m)[0]!,
        ask = f.slug ? m.legs.find((x) => x.slug === f.slug)?.text : undefined;
      if (ask) shout(c, `“${ask}”`, q - 0.55, CHALK, 1440, 46);
      shout(c, f.say, q - (ask ? 0.95 : 0.6), GOLD, ask ? 1514 : 1478, 82);
    } else {
      const two = m.question.length > 13 ? m.question.split(/(?<=[?]) /) : [m.question];
      two.forEach((s, i) =>
        shout(c, s, t - T.end - i * 0.12, GOLD, two.length > 1 ? 1440 + i * 88 : 1478, two.length > 1 ? 80 : 96),
      );
    }
  }
  source(c, m);
  c.restore();
}
