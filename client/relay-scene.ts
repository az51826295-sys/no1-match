/** 거실 운동회의 한 장면. 뛰는 동안 보는 화면과 저장되는 영상이 같은 함수를 쓴다: 걸음의 시각(r.me.steps)만 있으면 된다 */
import { josa, short } from "../src/plan.ts";
import {
  callAt,
  DOWN,
  heatAt,
  HOLD,
  lanes,
  ran,
  REST,
  result,
  type Lane,
  type Mark,
  type Relay,
} from "../src/relay.ts";
import {
  bag,
  banner,
  clamp,
  COLORS,
  ease,
  field,
  flag,
  GOLD,
  gourd,
  H,
  hand,
  hash,
  INK,
  lane,
  LINES,
  lines,
  man,
  mix,
  path,
  pop,
  shout,
  source,
  text,
  truck,
  vert,
  W,
  type C,
  type Pose,
} from "./draw.ts";

const CHALK = "#FFF8E8",
  /** 위 레인부터: AI 가 부른 이름 셋, 앞사람, 나. 나는 늘 노랑이다 */
  RIVAL = [COLORS[0], COLORS[1], COLORS[3]],
  BEFORE = "#2B8A8A",
  ME = COLORS[2],
  FRONT = 640,
  /** 땅에서 한 걸음의 길이 */ STRIDE = 250,
  /** 결승 순간을 붙잡아 두는 시간. 네 레인을 확대해 누가 먼저 넘었는지 보여 준다 */
  PHOTO = 0.9;
const paint = (x: Lane | Mark) => (x.who === "me" ? ME : x.who === "before" ? BEFORE : RIVAL[x.run]!);
const badge = (x: Lane | Mark) => (x.who === "me" ? "나" : x.who === "before" ? "" : String(x.run + 1));
const foes = (r: Relay, k: number, max = 9) => {
  const l = r.heats[k]!.foe.map((i) => r.match.run[i]!.name);
  return l.length > 2
    ? `${short(l[0]!, max)} 등 ${l.length}`
    : l.map((x) => short(x, l.length > 1 ? 7 : max)).join("·");
};

/** 막 내디딘 걸음은 0.16초에 걸쳐 부드럽게 나아간다 */
const glide = (at: readonly number[], t: number) => {
  let n = 0;
  for (const x of at) {
    if (x > t) break;
    n += ease((t - x) / 0.16);
  }
  return n;
};
/** 질문판: 이 판의 질문, 그리고 그 질문이 정한 상대와 결승선 */
function board(c: C, r: Relay, k: number, age: number) {
  const l = r.match.legs[k]!;
  c.save();
  c.translate(mix(-1100, 0, pop(clamp(age / 0.35))), 0);
  c.fillStyle = CHALK;
  c.strokeStyle = INK;
  c.lineWidth = 7;
  c.beginPath();
  c.roundRect(56, 150, 968, 232, 14);
  c.fill();
  c.stroke();
  c.fillStyle = INK;
  c.beginPath();
  c.roundRect(56, 306, 968, 76, [0, 0, 14, 14]);
  c.fill();
  const q = lines(c, l.text, 66, 900);
  if (q.length === 1) text(c, q[0]!, 540, 230, 68, { max: 916 });
  else q.forEach((s, i) => text(c, s, 540, 194 + i * 62, 54, { max: 916 }));
  text(c, `AI가 ${josa(foes(r, k), "을", "를")} ${r.heats[k]!.goal}번 불렀다`, 540, 346, 46, { fill: GOLD, max: 916 });
  c.restore();
}
/** 판마다 깃발 하나. 이긴 판은 노랑, 진 판은 빈 깃발 */
function flags(c: C, r: Relay, t: number, x0: number, y: number, z: number) {
  const { wins } = result(r);
  r.heats.forEach((h, k) => {
    const mine = ran(r, r.me, k).won,
      over = wins[k] ? t >= mine! : t >= h.to,
      age = over ? t - (wins[k] ? mine! : h.to) : 0,
      s = z * (over ? 1 + 0.5 * Math.max(0, 1 - age / 0.35) : 1);
    c.save();
    c.translate(x0 + (k - (r.heats.length - 1) / 2) * 118 * z, y);
    c.scale(s, s);
    c.strokeStyle = INK;
    c.lineWidth = 9;
    path(c, [
      [-30, -44],
      [-30, 46],
    ]);
    c.stroke();
    c.fillStyle = over ? (wins[k] ? GOLD : "#8D8474") : CHALK;
    c.lineWidth = 6;
    path(c, [
      [-28, -44],
      [40, -20],
      [-28, 6],
    ]);
    c.closePath();
    c.fill();
    c.stroke();
    text(c, String(k + 1), -8, -18, 30, { fill: INK });
    c.restore();
  });
}
/** 걸음판: 아이도 읽게 숫자를 크게. 이 판의 상대에게는 결승선을 같이 적는다 */
function score(c: C, r: Relay, t: number, bump: number) {
  const l = lanes(r, t),
    n = l.length,
    w = 968 / n;
  l.forEach((x, i) => {
    const me = x.who === "me",
      z = me ? 1 + 0.12 * bump : 1;
    c.save();
    c.translate(56 + w * (i + 0.5), 1512);
    c.scale(z, z);
    c.fillStyle = paint(x);
    c.strokeStyle = INK;
    c.lineWidth = me || x.foe ? 9 : 6;
    c.beginPath();
    c.roundRect(-w / 2 + 7, -88, w - 14, 176, 14);
    c.fill();
    c.stroke();
    const ink = me ? INK : CHALK;
    text(c, x.name, 0, -52, 38, { fill: ink, max: w - 34 });
    text(c, String(x.steps), 0, 26, 104, { fill: ink, max: w - 34 });
    c.restore();
    if (x.foe) {
      c.fillStyle = INK;
      c.beginPath();
      c.roundRect(56 + w * (i + 0.5) - 52, 1392, 104, 44, 8);
      c.fill();
      text(c, "상대", 56 + w * (i + 0.5), 1415, 32, { fill: GOLD });
    }
  });
}
/** 넘어진 선수: 옆으로 누워 별을 본다 */
function flat(c: C, x: number, y: number, s: number, age: number) {
  const u = clamp(age / 0.18);
  c.save();
  c.translate(x - 60 * u, y - 26 * u);
  c.rotate(-1.45 * ease(u) * (1 - ease((age - DOWN + 0.2) / 0.2)));
  man(c, 0, 0, s, ME, "sad", 0, "나");
  c.restore();
  for (let i = 0; i < 4 && age < DOWN - 0.2; i++) {
    const a = age * 6 + i * 1.57;
    c.save();
    c.translate(x - 190 * s + Math.cos(a) * 66, y - 96 * s + Math.sin(a) * 20);
    c.rotate(a);
    c.fillStyle = GOLD;
    c.strokeStyle = INK;
    c.lineWidth = 4;
    path(
      c,
      Array.from({ length: 10 }, (_, j) => {
        const g = (j * Math.PI) / 5,
          d = j % 2 ? 9 : 21;
        return [Math.cos(g) * d, Math.sin(g) * d];
      }),
    );
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  }
}
/** 맨 처음: 이름과 약속 한 줄 */
function rule(c: C, r: Relay, t: number) {
  const z = 1 + 0.03 * Math.sin(t * 6);
  c.save();
  c.translate(W / 2, 286);
  c.scale(z, z);
  text(c, r.match.topic.title, 0, -56, 132, { fill: GOLD, line: INK, w: 34, max: 940 });
  text(c, "살금살금 운동회", 0, 76, 104, { fill: CHALK, line: INK, w: 28, max: 940 });
  c.restore();
  shout(c, "질문이 바뀌면", t - 0.1, CHALK, 1530, 96);
  shout(c, "상대도 결승선도 바뀐다", t - 0.4, GOLD, 1650, 92);
}
/** 판을 여는 말: 몇 판, 상대, 몇 걸음 */
function intro(c: C, r: Relay, k: number, t: number, from: number) {
  const h = r.heats[k]!,
    left = h.from - t,
    a = t - from;
  if (left > 0.75) {
    shout(c, `${k + 1}판 상대 ${foes(r, k, 8)}`, a - 0.05, CHALK, 1000, 92);
    shout(c, `${h.goal}걸음`, a - 0.3, GOLD, 1150, 190);
  } else shout(c, "준비", 0.75 - left, CHALK, 1050, 190);
}

/** 상대가 지금까지 딛은 걸음 */
const called = (l: Lane[]) => l.find((x) => x.foe)?.steps ?? 0;
/** demo = 사람이 뛴 기록이 아니라 보여 주는 화면. 그렇다고 적는다 */
export function drawRelay(c: C, r: Relay, at: number, demo = false) {
  const m = r.match,
    T = m.time,
    t = clamp(at, 0, T.total - 0.001);
  c.save();
  c.clearRect(0, 0, W, H);
  if (t < T.podium) {
    const k = heatAt(r, t),
      h = r.heats[k]!,
      racing = t >= h.from && t < h.to,
      /* 이 판이 화면에 나온 때 */ from = k ? r.heats[k - 1]!.to + HOLD : 0,
      all = lanes(r, t),
      n = all.length,
      L = all.map((_, i) => lane(i, n)),
      mine = ran(r, r.me, k),
      old = r.before ? ran(r, r.before, k) : null,
      down = mine.falls.find((x) => t >= x && t < x + DOWN),
      hit = down === undefined ? 9 : t - down;
    if (hit < 0.3) {
      /* 화면이 울려도 가장자리가 비지 않게 살짝 당겨 놓고 흔든다 */
      const j = 1 - hit / 0.3;
      c.translate(-W * 0.02 + Math.sin(t * 95) * 15 * j, -H * 0.02 + Math.cos(t * 80) * 20 * j);
      c.scale(1.04, 1.04);
    }
    const calls = (i: number) => Array.from({ length: m.legs[k]!.calls[i]! }, (_, j) => callAt(r, i, k, j)),
      d = all.map((x) => glide(x.who === "ai" ? calls(x.run) : x.who === "before" ? old!.good : mine.good, t)),
      /* 땅은 앞선 쪽을 따라 흐른다. 상대는 고르게 딛으므로 걸음 사이도 이어서 흐르게 한다 */
      far = Math.max(...d, h.goal * clamp((t - h.from) / (h.to - h.from))),
      gap = Math.max(9, far - Math.min(...d)),
      off = (r.heats.slice(0, k).reduce((a, x) => a + x.goal, 0) + far) * STRIDE + k * 700,
      /* 판의 끝: 내가 먼저 넘으면 그 순간, 아니면 상대가 넘은 순간 */
      done = mine.won ?? h.to,
      q = t - done,
      shot = q < 0 ? 0 : ease(q / 0.12) * (1 - ease((q - PHOTO) / 0.3)),
      zoom = 1 + 0.36 * shot,
      place = (i: number) => mix(300, FRONT - ((far - d[i]!) / gap) * 380, ease((t - h.from) / 0.6));
    c.save();
    c.translate(FRONT * (1 - zoom), 1130 * (1 - zoom));
    c.scale(zoom, zoom);
    field(c, off, t, t > T.review ? 1 : 0);
    truck(
      c,
      m,
      t,
      off,
      m.topic.ais.map((_, a) =>
        racing
          ? h.show.some((i) =>
              m.legs[k]!.by[i]!.some((x, j) => x === a && Math.abs(callAt(r, i, k, j) - 0.3 - t) < 0.24),
            )
          : false,
      ),
    );
    vert(off, 330, c);
    /* 결승선: 이 질문에서 제일 많이 불린 횟수만큼 떨어져 있다 */
    const goal = FRONT + 74 + (h.goal - far) * STRIDE;
    if (goal < W + 300) {
      const at = (y: number) => goal + 60 - (120 * (y - LINES[0]!)) / (LINES[4]! - LINES[0]!);
      for (let i = 0; i < 16; i++)
        for (let j = 0; j < 2; j++) {
          const y0 = mix(LINES[0]!, LINES[4]!, i / 16),
            y1 = mix(LINES[0]!, LINES[4]!, (i + 1) / 16);
          c.fillStyle = (i + j) % 2 ? INK : CHALK;
          path(c, [
            [at(y0) + j * 26, y0],
            [at(y0) + j * 26 + 27, y0],
            [at(y1) + j * 26 + 27, y1],
            [at(y1) + j * 26, y1],
          ]);
          c.fill();
        }
    }
    all.forEach((x, i) => {
      const me = x.who === "me",
        end = me ? mine.won : x.who === "before" ? old!.won : x.foe ? h.to : null,
        past = end !== null && t >= end ? t - end : -1,
        px = place(i) + (past >= 0 ? 170 * ease(past / 0.45) : 0),
        good = me ? mine.good : x.who === "before" ? old!.good : null,
        lately = good ? good.some((g) => g <= t && t - g < 0.6) : racing,
        first = past >= 0 && (me || mine.won === null || x.who === "before"),
        pose: Pose =
          t < h.from
            ? h.from - t < 0.75
              ? "ready"
              : "stand"
            : past > 0.35
              ? first
                ? "cheer"
                : "stand"
              : lately
                ? "run"
                : t >= h.to
                  ? "clap"
                  : "stand",
        y = L[i]!.y,
        s = L[i]!.s * (me ? 1.12 : 1),
        color = paint(x);
      if (me && down !== undefined) {
        flat(c, px, y, s, hit);
        return;
      }
      flag(c, px, y + (pose === "ready" ? 26 : 0), s, x.name, color, t);
      /* 다리는 걸음 수로만 움직인다. 멈추면 다리도 멈춘다 */
      man(c, px, y, s, color, pose, pose === "run" ? (Math.PI * d[i]!) / 15 : t, badge(x), i);
      if (me && d[i]! % 1 > 0.01 && racing) {
        c.fillStyle = "rgba(255,248,232,.9)";
        for (let j = 0; j < 4; j++) {
          c.beginPath();
          c.arc(px - 56 - j * 26, y - 6 - hash(j + Math.floor(d[i]!)) * 16, 12 - j * 2, 0, 7);
          c.fill();
        }
      }
    });
    c.restore();
    if (q >= 0 && q < 0.16) {
      c.fillStyle = `rgba(255,248,232,${0.85 * (1 - q / 0.16)})`;
      c.fillRect(-20, -20, W + 40, H + 40);
    }
    const early = k === 0 && t < 1.9;
    if (t < T.review && !early) board(c, r, k, t - (k ? from : 1.9));
    if (racing)
      h.show.forEach((i, row) => {
        const l = m.legs[k]!;
        for (let j = 0; j < l.calls[i]!; j++) {
          const land = callAt(r, i, k, j),
            v = (t - land + 0.34) / 0.34;
          if (v <= 0 || v >= 1) continue;
          const [hx, hy] = hand(m, l.by[i]![j]!, land - 0.34);
          bag(
            c,
            mix(hx, place(row), v),
            mix(hy, L[row]!.y - 120 * L[row]!.s, v * v) - Math.sin(v * Math.PI) * 60,
            21,
            RIVAL[i]!,
            t * 12 + j,
          );
        }
      });
    if (early) rule(c, r, t);
    else if (t < T.review) {
      score(c, r, t, Math.max(0, 1 - (t - (mine.good.findLast((g) => g <= t) ?? -9)) / 0.16));
      flags(c, r, t, 540, 1662, 0.9);
      if (t < h.from) intro(c, r, k, t, k ? from : 1.9);
      else if (hit < 0.95) {
        shout(c, "쿵!", hit, COLORS[0], 1000, 330);
        shout(c, "살금살금!", hit - 0.25, GOLD, 1240, 110);
      } else if (mine.won !== null && t >= mine.won) shout(c, "먼저 넘었다!", q, GOLD, 1790, 130);
      else if (t >= h.to) {
        const left = h.goal - mine.good.length;
        shout(c, `${left}걸음 모자랐다`, q, CHALK, 1790, 116);
      } else {
        const left = h.goal - all.at(-1)!.steps,
          foe = h.goal - called(all);
        if (left <= 5) shout(c, `${left}걸음만 더!`, 9, COLORS[0], 1790, 120);
        else if (left < foe) shout(c, "내가 앞섰다!", 9, GOLD, 1790, 92);
        else if (left === foe) shout(c, "나란히!", 9, CHALK, 1790, 92);
        else shout(c, `상대까지 ${left - foe}걸음`, 9, CHALK, 1790, 92);
        if (t - h.from < 0.6) shout(c, "출발!", t - h.from + 0.05, GOLD, 1000, 220);
      }
    } else {
      const u = (t - T.review) / (T.podium - T.review);
      c.fillStyle = `rgba(35,32,27,${0.42 * ease(u / 0.2)})`;
      c.fillRect(-20, -20, W + 40, H + 40);
      gourd(c, W / 2, mix(-260, 470, pop(clamp(u / 0.3))), 178, 0, u > 0.3 ? Math.sin(t * 34) * 0.08 * u : 0);
      shout(c, "GenRank.com 순위는 박 속에", u * 1.2, CHALK, 1700, 78);
    }
    /* 판이 바뀔 때 종이 한 장이 지나가며 운동장을 바꾼다 */
    const edge = r.heats
      .slice(0, -1)
      .map((x) => (t - x.to - HOLD) / 0.28)
      .find((v) => Math.abs(v) < 1);
    if (edge !== undefined) {
      const x = W * 1.25 * -edge;
      c.fillStyle = GOLD;
      path(c, [
        [x - W * 0.65 + 140, -30],
        [x + W * 1.4 + 140, -30],
        [x + W * 1.4 - 140, H + 30],
        [x - W * 0.65 - 140, H + 30],
      ]);
      c.fill();
    }
  } else ending(c, r, t, t - T.podium);
  if (demo) {
    c.fillStyle = INK;
    c.beginPath();
    c.roundRect(838, 84, 186, 54, 8);
    c.fill();
    text(c, "시범", 931, 112, 36, { fill: GOLD });
  }
  source(c, m);
  c.restore();
}

/** 박이 터지고 나면: 발표된 순위, 내 등수, 그리고 이번 기록에서 제일 많이 불린 이름 */
function ending(c: C, r: Relay, t: number, q: number) {
  const m = r.match,
    T = m.time,
    s = result(r),
    n = s.all.length,
    order = s.all.map((_, i) => i).sort((a, b) => s.all[b]!.flags - s.all[a]!.flags || b - a),
    floor = 1390;
  field(c, 900, t, 0, false);
  for (let i = 0; i < 90; i++) {
    const v = (q * (0.3 + hash(i + 5) * 0.26) + (i % 3 ? 0 : hash(i))) % 1;
    c.save();
    c.translate(W / 2 + (hash(i + 40) - 0.5) * W * Math.min(1.1, 0.3 + q * 1.6), 380 + v * 1100);
    c.rotate(t * 5 + i);
    c.fillStyle = [...COLORS, CHALK][i % 5]!;
    c.fillRect(-9, -5, 18, 11);
    c.restore();
  }
  gourd(c, W / 2, mix(470, 404, ease(q / 0.4)), 178, ease(q / 0.35), Math.sin(t * 5) * 0.03 * Math.exp(-q));
  banner(c, m, (q - 0.08) / 0.45, t);
  order.forEach((i, j) => {
    const x = s.all[i]!,
      w = Math.min(236, 960 / n - 6),
      px = 540 + (j - (n - 1) / 2) * (w + 6),
      h = (120 + x.flags * 62) * pop(clamp((q - 0.25 - 0.1 * (n - j)) / 0.35)),
      color = paint(x);
    c.fillStyle = x.who === "me" ? GOLD : CHALK;
    c.strokeStyle = INK;
    c.lineWidth = 7;
    c.beginPath();
    c.rect(px - w / 2, floor - h, w, h);
    c.fill();
    c.stroke();
    if (h > 100) {
      text(c, x.flags ? `깃발 ${x.flags}` : "깃발 없음", px, floor - h + 42, 46, { max: w - 20 });
      c.fillStyle = color;
      c.fillRect(px - w / 2 + 4, floor - h + 72, w - 8, 44);
      text(c, x.name, px, floor - h + 95, 34, { fill: x.who === "me" ? INK : CHALK, max: w - 20 });
    }
    man(c, px, floor - h - 4, 0.92, color, x.flags === s.all[order[0]!]!.flags ? "cheer" : "clap", t, badge(x), i);
  });
  c.strokeStyle = CHALK;
  c.lineWidth = 8;
  path(c, [
    [0, floor + 4],
    [W, floor + 4],
  ]);
  c.stroke();
  /* 위 현수막은 GenRank.com 의 순위, 아래 시상대는 오늘 거실의 결과다. 둘을 섞지 않는다 */
  text(c, "오늘 거실 운동회", 540, 846, 50, { fill: CHALK, line: INK, w: 14 });
  if (t < T.end) {
    shout(c, `AI 답 ${m.asked}개 가운데`, q - 0.6, CHALK, 1510, 70);
    shout(c, `${s.loud.name} ${s.loud.steps}번 불렸다`, q - 0.9, GOLD, 1610, 96);
  } else {
    const a = t - T.end;
    shout(c, s.won ? `${r.heats.length}판에 깃발 ${s.won}개!` : "다음엔 깃발 하나!", a, GOLD, 1510, 118);
    if (s.near) shout(c, `${s.near.k + 1}판은 ${s.near.gap}걸음 모자랐다`, a - 0.25, CHALK, 1625, 76);
    else shout(c, "세 상대를 모두 이겼다", a - 0.25, CHALK, 1625, 76);
    shout(c, s.falls ? `쿵 ${s.falls}번` : "쿵 한 번도 안 했다!", a - 0.45, CHALK, 1725, 66);
  }
}
