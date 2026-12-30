/**
 * 손에 쥔 폰의 흔들림으로 걸음을 센다.
 * 디딜 때마다 가속도의 크기가 한 번 솟는다. 천천히 변하는 무게(중력)를 빼고 솟은 꼭대기를 하나씩 센다.
 * 꼭대기가 내 평소 걸음보다 훨씬 높으면 "쿵"이다. 폰이 받은 충격이지 바닥의 소음을 잰 값은 아니다.
 */
export type Beat = { t: number; peak: number; thud: boolean };
const RISE = 1.6,
  FALL = 0.5,
  REST = 0.19;
/** 쿵으로 보는 세기: 평소 걸음의 배수와, 아무리 살살 걷는 사람도 넘어야 하는 바닥값(m/s²) */
const LOUD = 2.1,
  FLOOR = 13;

export class Feet {
  private slow = 0;
  private fast = 0;
  private last = -1;
  private top = 0;
  private topAt = 0;
  private up = false;
  /** 바닥까지 다 내려와야 다음 걸음을 받을 준비가 된다 */
  private armed = true;
  private beat = -1;
  private usual: number[] = [];
  /** 연습 걸음에서 익힌 평소 세기 */
  get base(): number {
    const l = [...this.usual].sort((a, b) => a - b);
    return l.length ? l[l.length >> 1]! : 5;
  }
  get limit(): number {
    return Math.max(FLOOR, this.base * LOUD);
  }
  /** t 초에 잰 가속도(무게 포함). 한 걸음이 끝나면 그 걸음을 돌려준다. learn 이면 세기를 평소 값으로 익힌다 */
  feel(t: number, x: number, y: number, z: number, learn = false): Beat | null {
    const g = Math.hypot(x, y, z);
    if (this.last < 0 || t - this.last > 0.5) {
      this.slow = g;
      this.fast = 0;
      this.up = false;
      this.last = t;
      return null;
    }
    const dt = Math.max(0.001, t - this.last);
    this.last = t;
    this.slow += (g - this.slow) * Math.min(1, dt / 0.9);
    this.fast += (g - this.slow - this.fast) * Math.min(1, dt / 0.028);
    const v = this.fast;
    if (!this.up) {
      if (v < Math.max(FALL, this.top * 0.2)) this.armed = true;
      /* 디딘 뒤의 잔떨림은 평소 걸음의 셋째 몫도 안 된다 */
      if (v > Math.max(RISE, this.usual.length ? this.base * 0.34 : 0) && this.armed && t - this.beat > REST) {
        this.up = true;
        this.armed = false;
        this.top = v;
        this.topAt = t;
      }
      return null;
    }
    if (v > this.top) {
      this.top = v;
      this.topAt = t;
      return null;
    }
    /* 꼭대기를 지나 반쯤 내려오면 한 걸음이다. 다 내려올 때까지 기다리면 화면이 늦는다 */
    if (v > Math.max(FALL, this.top * 0.55)) return null;
    this.up = false;
    this.beat = this.topAt;
    const thud = !learn && this.top > this.limit;
    if (learn) this.usual.push(this.top);
    return { t: this.topAt, peak: this.top, thud };
  }
}

/**
 * 센서를 켠다. 값이 실제로 들어와야 found 를 부른다: 컴퓨터에는 센서가 없어도 이벤트 이름만 있다.
 * 느린 폰은 첫 값이 1초 넘게 걸리므로 기다리다 포기하지 않고 계속 듣는다. 돌려주는 함수를 부르면 끈다.
 */
export async function sensor(
  on: (t: number, x: number, y: number, z: number) => void,
  found: () => void,
): Promise<() => void> {
  if (typeof DeviceMotionEvent === "undefined") return () => {};
  const ask = (DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
  if (ask)
    try {
      if ((await ask.call(DeviceMotionEvent)) !== "granted") return () => {};
    } catch {
      return () => {};
    }
  let live = false;
  const hear = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity;
    if (a?.x == null || a.y == null || a.z == null) return;
    if (!live) {
      live = true;
      found();
    }
    /* 화면이 바빠 늦게 처리되더라도 걸음의 때는 값이 생긴 때다 */
    on(e.timeStamp / 1000, a.x, a.y, a.z);
  };
  addEventListener("devicemotion", hear);
  return () => removeEventListener("devicemotion", hear);
}
/** 센서가 없을 때: 두드리기 한 번이 한 걸음. 숨 쉴 틈 없이 연달아 두드리면 발이 꼬인다 */
export const HURRY = 0.2;
