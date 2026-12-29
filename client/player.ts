/** 미리 보기. 저장할 때와 똑같은 그림 함수를 화면 크기만 줄여서 쓴다 */
import type { Match } from "../src/plan.ts";
import { draw, W } from "./draw.ts";
import { soundOf } from "./mixer.ts";
import { RATE } from "./sound.ts";

export class Player {
  private at = 0;
  private last = 0;
  private on = false;
  private seen = true;
  private raf = 0;
  private ac?: AudioContext;
  private src?: AudioBufferSourceNode;
  private track?: { m: Match; b: AudioBuffer };
  loud = false;
  private readonly c: CanvasRenderingContext2D;
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private m: Match,
    private readonly tick: (at: number, playing: boolean) => void,
  ) {
    this.c = canvas.getContext("2d", { alpha: false })!;
    new IntersectionObserver(
      ([e]) => {
        this.seen = !!e?.isIntersecting;
        this.turn();
      },
      { threshold: 0.15 },
    ).observe(canvas);
    document.addEventListener("visibilitychange", () => this.turn());
  }
  get playing() {
    return this.on;
  }
  private paint() {
    const z = this.canvas.width / W;
    this.c.setTransform(z, 0, 0, z, 0, 0);
    draw(this.c, this.m, this.at);
    this.tick(this.at / this.m.time.total, this.on);
  }
  show(m: Match, at = 0) {
    this.m = m;
    this.at = at;
    this.mute();
    this.paint();
    this.turn();
  }
  play() {
    this.on = true;
    if (this.at >= this.m.time.total - 0.1) this.at = 0;
    this.turn();
  }
  pause() {
    this.on = false;
    this.turn();
    this.paint();
  }
  seek(part: number) {
    this.at = part * this.m.time.total;
    this.mute();
    this.paint();
    this.turn();
  }
  /** 소리는 누른 뒤에만 난다. 다 만들어지면 그때 보이는 장면부터 들린다 */
  async sound(yes: boolean) {
    this.loud = yes;
    if (yes) {
      this.ac ??= new AudioContext({ sampleRate: RATE });
      await this.ac.resume();
      if (!this.on) this.on = true;
    }
    this.mute();
    this.turn();
    if (yes) await this.ready();
  }
  private async ready() {
    const { m, ac } = this;
    if (!ac || this.track?.m === m) return;
    const [l, r] = await soundOf(m),
      b = ac.createBuffer(2, l.length, RATE);
    b.copyToChannel(l, 0);
    b.copyToChannel(r, 1);
    if (this.m !== m) return;
    this.track = { m, b };
    if (this.on && this.seen && !document.hidden) this.hear();
  }
  private mute() {
    this.src?.stop();
    this.src = undefined;
  }
  private hear() {
    if (!this.loud || !this.ac || this.src) return;
    if (this.track?.m !== this.m) {
      void this.ready();
      return;
    }
    this.src = this.ac.createBufferSource();
    this.src.buffer = this.track.b;
    this.src.connect(this.ac.destination);
    this.src.start(0, this.at);
    this.last = performance.now();
  }
  private turn() {
    cancelAnimationFrame(this.raf);
    const go = this.on && this.seen && !document.hidden;
    this.tick(this.at / this.m.time.total, this.on);
    if (!go) {
      this.mute();
      return;
    }
    this.hear();
    this.last = performance.now();
    let drawn = 0;
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      this.at += Math.min(0.25, (now - this.last) / 1000);
      this.last = now;
      if (this.at >= this.m.time.total) {
        this.at = 0;
        this.mute();
        this.hear();
      }
      if (now - drawn > 30) {
        drawn = now;
        this.paint();
      }
    };
    this.raf = requestAnimationFrame(loop);
  }
}
