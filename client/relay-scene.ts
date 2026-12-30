/** 거실 운동회의 한 장면. 뛰는 동안 보는 화면과 저장되는 영상이 같은 함수를 쓴다: 걸음의 시각(r.me.steps)만 있으면 된다 */
import { josa, short } from "../src/plan.ts";
import { callAt, counted, DOWN, lanes, result, type Relay } from "../src/relay.ts";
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
  SPEED = 520,
  /** 결승 순간을 붙잡아 두는 시간. 네 레인을 확대해 누가 앞섰는지 보여 준다 */
  PHOTO = 0.95;
const paint = (r: Relay, i: number, n: number) => (i === n - 1 ? ME : r.before && i === n - 2 ? BEFORE : RIVAL[i]!);

/** 막 내디딘 걸음은 0.16초에 걸쳐 부드럽게 나아간다 */
const glide = (at: readonly number[], t: number) => {
  let n = 0;
  for (const x of at) {
    if (x > t) break;
    n += ease((t - x) / 0.16);
  }
  return n;
};
function board(c: C, r: Relay, k: number, u: number) {
  const l = r.match.legs[k]!,
    x = mix(-1100, 0, pop(clamp(u / 0.06)));
  c.save();
  c.translate(x, 0);
  c.fillStyle = CHALK;
  c.strokeStyle = INK;
  c.lineWidth = 7;
  c.beginPath();
  c.roundRect(56, 150, 968, 196, 14);
  c.fill();
  c.stroke();
  const q = lines(c, l.text, 70, 900);
  if (q.length === 1) text(c, q[0]!, 540, 226, 70, { max: 916 });
  else q.forEach((s, i) => text(c, s, 540, 196 + i * 62, 56, { max: 916 }));
  /* 답이 나온 만큼 차오르는 줄 */
  c.fillStyle = "#E9DDBF";
  c.fillRect(84, 306, 912, 20);
  c.fillStyle = COLORS[0];
  c.fillRect(84, 306, 912 * clamp(u), 20);
  c.restore();
}
/** 걸음판: 아이도 읽게 숫자를 크게 */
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
    c.fillStyle = paint(r, i, n);
    c.strokeStyle = INK;
    c.lineWidth = me ? 9 : 6;
    c.beginPath();
    c.roundRect(-w / 2 + 7, -88, w - 14, 176, 14);
    c.fill();
    c.stroke();
    const ink = me ? INK : CHALK;
    text(c, x.name, 0, -52, 38, { fill: ink, max: w - 34 });
    text(c, String(x.steps), 0, 26, 104, { fill: ink, max: w - 34 });
    c.restore();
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
/** 출발 전에 한 번 읽는 두 줄 */
function rule(c: C, r: Relay, t: number) {
  const T = r.match.time,
    z = 1 + 0.03 * Math.sin(t * 6);
  c.save();
  c.translate(W / 2, 286);
  c.scale(z, z);
  text(c, r.match.topic.title, 0, -56, 132, { fill: GOLD, line: INK, w: 34, max: 940 });
  text(c, "살금살금 운동회", 0, 76, 104, { fill: CHALK, line: INK, w: 28, max: 940 });
  c.restore();
  const n = Math.ceil((T.start - t - 0.3) / 0.9);
  if (n > 0) shout(c, String(Math.min(3, n)), 0.9 - ((((T.start - 0.3 - t) % 0.9) + 0.9) % 0.9), CHALK, 1000, 320);
  else shout(c, "출발!", t - T.start + 0.3, GOLD, 1000, 220);
}

/** demo = 사람이 뛴 기록이 아니라 보여 주는 화면. 그렇다고 적는다 */
export function drawRelay(c: C, r: Relay, at: number, demo = false) {
  const m = r.match,
    T = m.time,
    t = clamp(at, 0, T.total - 0.001),
    all = lanes(r, t),
    n = all.length,
    L = Array.from({ length: n }, (_, i) => lane(i, n)),
    off = t < T.start ? 0 : (Math.min(t, T.tape) - T.start) * SPEED + 220 * ease((t - T.tape - PHOTO) / 1.2);
  c.save();
  c.clearRect(0, 0, W, H);
  if (t < T.podium) {
    const u = clamp((t - T.start) / T.leg, 0, m.legs.length - 1e-6),
      k = Math.floor(u),
      racing = t >= T.start && t < T.tape,
      { good, falls } = counted(r.me.steps, T.start, T.tape),
      down = falls.find((x) => t >= x && t < x + DOWN),
      hit = down === undefined ? 9 : t - down;
    if (hit < 0.3) {
      /* 화면이 울려도 가장자리가 비지 않게 살짝 당겨 놓고 흔든다 */
      const j = 1 - hit / 0.3;
      c.translate(-W * 0.02 + Math.sin(t * 95) * 15 * j, -H * 0.02 + Math.cos(t * 80) * 20 * j);
      c.scale(1.04, 1.04);
    }
    const calls = m.run.map((_, i) =>
        m.legs.flatMap((l, q) => Array.from({ length: l.calls[i]! }, (_, j) => callAt(m, i, q, j))),
      ),
      d = [
        ...calls.map((l) => glide(l, t)),
        ...(r.before ? [glide(counted(r.before.steps, T.start, T.tape).good, t)] : []),
        glide(good, t),
      ],
      far = Math.max(...d),
      gap = Math.max(14, far - Math.min(...d));
    const shot = t < T.tape ? 0 : ease((t - T.tape) / 0.14) * (1 - ease((t - T.tape - PHOTO) / 0.3)),
      zoom = 1 + 0.42 * shot;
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
          ? m.legs[k]!.by.some((l, i) => l.some((x, j) => x === a && Math.abs(callAt(m, i, k, j) - 0.3 - t) < 0.24))
          : false,
      ),
    );
    vert(off, 330, c);
    const goal = (T.tape - T.start) * SPEED + FRONT + 70 - off;
    if (goal < W + 300) {
      c.strokeStyle = CHALK;
      c.lineWidth = 26;
      path(c, [
        [goal + 60, LINES[0]!],
        [goal - 60, LINES[4]!],
      ]);
      c.stroke();
    }
    all.forEach((x, i) => {
      const me = x.who === "me",
        px =
          mix(300, FRONT - ((far - d[i]!) / gap) * 400, ease((t - T.start) / 0.6)) +
          90 * ease((t - T.tape - PHOTO) / 1.1),
        color = paint(r, i, n),
        fresh = d[i]! % 1 > 0.01,
        lately = me ? good.some((g) => g <= t && t - g < 0.6) || shot > 0.5 : racing || shot > 0.5,
        won = x.steps === Math.max(...all.map((y) => y.steps)),
        pose: Pose =
          t < T.start - 0.3
            ? "ready"
            : t >= T.tape + PHOTO + 0.1
              ? won
                ? "cheer"
                : "stand"
              : lately
                ? "run"
                : "stand",
        y = L[i]!.y,
        s = L[i]!.s * (me ? 1.12 : 1);
      if (me && down !== undefined && t < T.tape) {
        flat(c, px, y, s, hit);
        return;
      }
      flag(c, px, y + (pose === "ready" ? 26 : 0), s, x.name, color, t);
      /* 다리는 걸음 수로만 움직인다. 멈추면 다리도 멈춘다 */
      man(c, px, y, s, color, pose, pose === "run" ? (Math.PI * d[i]!) / 15 : t, me ? "나" : String(i + 1), i);
      if (me && fresh && racing) {
        c.fillStyle = "rgba(255,248,232,.9)";
        for (let j = 0; j < 4; j++) {
          c.beginPath();
          c.arc(px - 56 - j * 26, y - 6 - hash(j + Math.floor(d[i]!)) * 16, 12 - j * 2, 0, 7);
          c.fill();
        }
      }
    });
    c.restore();
    if (shot && t - T.tape < 0.16) {
      c.fillStyle = `rgba(255,248,232,${0.85 * (1 - (t - T.tape) / 0.16)})`;
      c.fillRect(-20, -20, W + 40, H + 40);
    }
    if (racing) {
      board(c, r, k, u - k);
      m.run.forEach((_, i) => {
        const q = m.legs[k]!;
        for (let j = 0; j < q.calls[i]!; j++) {
          const land = callAt(m, i, k, j),
            v = (t - land + 0.34) / 0.34;
          if (v <= 0 || v >= 1) continue;
          const [hx, hy] = hand(m, q.by[i]![j]!, land - 0.34),
            tx = FRONT - ((far - d[i]!) / gap) * 400,
            ty = L[i]!.y - 120 * L[i]!.s;
          bag(c, mix(hx, tx, v), mix(hy, ty, v * v) - Math.sin(v * Math.PI) * 60, 21, RIVAL[i]!, t * 12 + j);
        }
      });
      score(c, r, t, Math.max(0, 1 - (t - (good.findLast((g) => g <= t) ?? -9)) / 0.16));
      if (hit < 0.95) shout(c, "쿵!", hit, COLORS[0], 1000, 330);
      if (down !== undefined) shout(c, "살금살금!", hit - 0.25, GOLD, 1700, 110);
      else {
        const now = [...all].sort((a, b) => b.steps - a.steps)[0]!,
          me = all.at(-1)!,
          left = T.tape - t;
        shout(
          c,
          left < 5
            ? `${Math.ceil(left)}`
            : me.steps === now.steps
              ? all.filter((x) => x.steps === me.steps).length > 1
                ? "나란히!"
                : "내가 앞섰다!"
              : `${short(now.name, 7)}까지 ${now.steps - me.steps}걸음`,
          9,
          left < 5 ? COLORS[0] : now.steps <= me.steps ? GOLD : CHALK,
          1700,
          left < 5 ? 190 : 88,
        );
      }
    } else if (t < T.start) rule(c, r, t);
    else {
      score(c, r, t, 0);
      const s = result(r);
      if (t < T.review) {
        const p = t - T.tape;
        if (p < PHOTO + 0.1) shout(c, "사진 판정", p - 0.12, CHALK, 280, 150);
        else {
          if (s.comeback) shout(c, "막판 역전!", p - PHOTO - 0.2, COLORS[0], 470, 150);
          shout(c, `${s.place}등!`, p - PHOTO - 0.1, GOLD, 270, 210);
        }
        shout(c, `${r.me.name} ${s.mine}걸음`, p - PHOTO - 0.4, CHALK, 1700, 110);
      } else {
        const q = (t - T.review) / (T.podium - T.review);
        c.fillStyle = `rgba(35,32,27,${0.42 * ease(q / 0.2)})`;
        c.fillRect(-20, -20, W + 40, H + 40);
        gourd(c, W / 2, mix(-260, 470, pop(clamp(q / 0.3))), 178, 0, q > 0.3 ? Math.sin(t * 34) * 0.08 * q : 0);
        shout(c, "GenRank.com 순위는 박 속에", q * 1.2, CHALK, 1700, 78);
      }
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
    order = s.all.map((_, i) => i).sort((a, b) => s.all[b]!.steps - s.all[a]!.steps || b - a),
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
      w = 236,
      px = 540 + (j - (n - 1) / 2) * (w + 6),
      place = 1 + s.all.filter((y) => y.steps > x.steps).length,
      h = Math.max(120, 300 - (place - 1) * 60) * pop(clamp((q - 0.25 - 0.1 * (n - j)) / 0.35)),
      color = paint(r, i, n);
    c.fillStyle = x.who === "me" ? GOLD : CHALK;
    c.strokeStyle = INK;
    c.lineWidth = 7;
    c.beginPath();
    c.rect(px - w / 2, floor - h, w, h);
    c.fill();
    c.stroke();
    if (h > 100) {
      text(c, `${x.steps}걸음`, px, floor - h + 42, 48, { max: w - 20 });
      c.fillStyle = color;
      c.fillRect(px - w / 2 + 4, floor - h + 72, w - 8, 44);
      text(c, x.name, px, floor - h + 95, 34, { fill: x.who === "me" ? INK : CHALK, max: w - 20 });
    }
    man(c, px, floor - h - 4, 0.92, color, place === 1 ? "cheer" : "clap", t, x.who === "me" ? "나" : String(i + 1), i);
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
  const asked = m.legs.reduce((a, l) => a + l.asked, 0),
    rival = s.all.filter((x) => x.who === "ai" && x.steps < s.mine).sort((a, b) => b.steps - a.steps)[0];
  if (t < T.end) {
    shout(c, `AI 답 ${asked}개 가운데`, q - 0.6, CHALK, 1510, 70);
    shout(c, `${s.loud.name} ${s.loud.steps}번 불렸다`, q - 0.9, GOLD, 1610, 96);
  } else {
    if (rival) {
      shout(c, `AI가 ${rival.steps}번 부른 ${josa(rival.name, "을", "를")}`, t - T.end, CHALK, 1500, 78);
      shout(c, `${s.mine}걸음으로 이겼다!`, t - T.end - 0.2, GOLD, 1605, 112);
    } else shout(c, `${s.mine}걸음, ${s.place}등`, t - T.end, GOLD, 1550, 120);
    shout(c, s.falls ? `쿵 ${s.falls}번` : "쿵 한 번도 안 했다!", t - T.end - 0.4, CHALK, 1710, 66);
  }
}
