/**
 * 영상 파일 만들기. 전부 이 기기 안에서 한다.
 *   1. 브라우저의 영상 변환기(WebCodecs)로 한 장씩 구워 mp4 로 묶는다 — 실시간보다 빠르다
 *   2. 그게 안 되는 브라우저는 화면을 틀어 놓고 녹화한다(MediaRecorder) — 영상 길이만큼 걸린다
 *   3. 둘 다 안 되면 무엇을 쓰면 되는지 말한다
 */
import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import type { Match } from "../src/plan.ts";
import { draw, H, W } from "./draw.ts";
import { mix, RATE } from "./sound.ts";

export type Saved = { blob: Blob; ext: "mp4" | "webm"; sound: boolean; how: "encode" | "record" };
export type Progress = (part: number) => void;
export class Unable extends Error {}

const FPS = 30,
  STALL = 20_000;
/** 화면이 숨어도 느려지지 않게 setTimeout 대신 메시지로 숨을 돌린다 */
const breathe = () =>
  new Promise<void>((go) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => {
      c.port1.close();
      go();
    };
    c.port2.postMessage(0);
  });

async function videoSetting(): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") return null;
  for (const hardwareAcceleration of ["no-preference", "prefer-software"] as const)
    for (const codec of ["avc1.640028", "avc1.4d0028", "avc1.42e028"]) {
      const c: VideoEncoderConfig = {
        codec,
        width: W,
        height: H,
        framerate: FPS,
        bitrate: 8_000_000,
        hardwareAcceleration,
        avc: { format: "avc" },
      };
      try {
        if ((await VideoEncoder.isConfigSupported(c)).supported) return c;
      } catch {
        /* 다음 것 */
      }
    }
  return null;
}
async function audioSetting(): Promise<(AudioEncoderConfig & { kind: "aac" | "opus" }) | null> {
  if (typeof AudioEncoder === "undefined") return null;
  for (const [kind, codec, bitrate] of [
    ["aac", "mp4a.40.2", 192_000],
    ["aac", "mp4a.40.2", 128_000],
    ["opus", "opus", 160_000],
  ] as const) {
    const c = { codec, sampleRate: RATE, numberOfChannels: 2, bitrate };
    try {
      if ((await AudioEncoder.isConfigSupported(c)).supported) return { ...c, kind };
    } catch {
      /* 다음 것 */
    }
  }
  return null;
}

async function encode(
  m: Match,
  video: VideoEncoderConfig,
  audio: AudioEncoderConfig & { kind: "aac" | "opus" },
  on: Progress,
  stop: AbortSignal,
): Promise<Saved> {
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    fastStart: "in-memory",
    video: { codec: "avc", width: W, height: H, frameRate: FPS },
    audio: { codec: audio.kind, numberOfChannels: 2, sampleRate: RATE },
  });
  let broke: unknown,
    moved = performance.now();
  const fail = (e: unknown) => {
    broke ??= e;
  };
  const check = () => {
    stop.throwIfAborted();
    if (broke) throw broke;
    if (performance.now() - moved > STALL) throw new Error("변환기가 멈췄습니다");
  };
  const finish = async (x: { flush(): Promise<void> }) => {
    let done = false;
    const f = x.flush().then(() => {
      done = true;
    }, fail);
    while (!done) {
      check();
      await Promise.race([f, new Promise((r) => setTimeout(r, 250))]);
    }
    check();
  };
  /* 소리 먼저 */
  const [l, r] = mix(m),
    ae = new AudioEncoder({
      output: (c, meta) => {
        moved = performance.now();
        muxer.addAudioChunk(c, meta);
      },
      error: fail,
    });
  ae.configure(audio);
  for (let i = 0, step = 4800; i < l.length; i += step) {
    const n = Math.min(step, l.length - i),
      data = new Float32Array(n * 2);
    data.set(l.subarray(i, i + n));
    data.set(r.subarray(i, i + n), n);
    const a = new AudioData({
      format: "f32-planar",
      sampleRate: RATE,
      numberOfFrames: n,
      numberOfChannels: 2,
      timestamp: Math.round((i / RATE) * 1e6),
      data,
    });
    ae.encode(a);
    a.close();
  }
  await finish(ae);
  ae.close();
  on(0.03);
  /* 그림 */
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d", { alpha: false })!,
    frames = Math.round(m.time.total * FPS);
  const ve = new VideoEncoder({
    output: (k, meta) => {
      moved = performance.now();
      muxer.addVideoChunk(k, meta);
    },
    error: fail,
  });
  ve.configure(video);
  try {
    for (let i = 0; i < frames; i++) {
      draw(c, m, i / FPS);
      const f = new VideoFrame(canvas, { timestamp: Math.round((i / FPS) * 1e6), duration: Math.round(1e6 / FPS) });
      ve.encode(f, { keyFrame: i % (FPS * 2) === 0 });
      f.close();
      while (ve.encodeQueueSize > 5) {
        check();
        await new Promise((go) => setTimeout(go, 4));
      }
      if (i % 4 === 3) {
        on(0.03 + (0.95 * i) / frames);
        await breathe();
        check();
      }
    }
    moved = performance.now();
    await finish(ve);
  } finally {
    if (ve.state !== "closed") ve.close();
    canvas.width = canvas.height = 0;
  }
  muxer.finalize();
  on(1);
  return { blob: new Blob([muxer.target.buffer], { type: "video/mp4" }), ext: "mp4", sound: true, how: "encode" };
}

async function record(m: Match, on: Progress, stop: AbortSignal): Promise<Saved> {
  const type =
      typeof MediaRecorder === "undefined"
        ? undefined
        : ["video/mp4;codecs=avc1.42E028,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find(
            (x) => MediaRecorder.isTypeSupported(x),
          ),
    canvas = document.createElement("canvas");
  if (!type || !canvas.captureStream)
    throw new Unable("이 브라우저는 영상 파일을 만들지 못합니다. 크롬이나 사파리의 새 버전에서 열어 주세요.");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d", { alpha: false })!;
  draw(c, m, 0);
  const ac = new AudioContext({ sampleRate: RATE }),
    [l, r] = mix(m),
    b = ac.createBuffer(2, l.length, RATE);
  b.copyToChannel(l as Float32Array<ArrayBuffer>, 0);
  b.copyToChannel(r as Float32Array<ArrayBuffer>, 1);
  const src = ac.createBufferSource(),
    dest = ac.createMediaStreamDestination();
  src.buffer = b;
  src.connect(dest);
  const stream = canvas.captureStream(FPS);
  for (const t of dest.stream.getAudioTracks()) stream.addTrack(t);
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 160_000 }),
    parts: Blob[] = [];
  rec.ondataavailable = (e) => {
    if (e.data.size) parts.push(e.data);
  };
  const ended = new Promise<void>((go, no) => {
    rec.onstop = () => go();
    rec.onerror = () => no(new Error("녹화가 끊겼습니다"));
  });
  try {
    await ac.resume();
    rec.start(1000);
    src.start();
    const t0 = ac.currentTime;
    for (;;) {
      stop.throwIfAborted();
      const t = ac.currentTime - t0;
      draw(c, m, t);
      on(Math.min(1, t / m.time.total));
      if (t >= m.time.total) break;
      await new Promise((go) => requestAnimationFrame(go));
    }
  } finally {
    if (rec.state !== "inactive") rec.stop();
  }
  await ended;
  for (const t of stream.getTracks()) t.stop();
  void ac.close();
  const mp4 = type.startsWith("video/mp4");
  return {
    blob: new Blob(parts, { type: mp4 ? "video/mp4" : "video/webm" }),
    ext: mp4 ? "mp4" : "webm",
    sound: true,
    how: "record",
  };
}

/** 만드는 동안 화면이 꺼지지 않게 붙든다 */
export async function save(m: Match, on: Progress, stop: AbortSignal, slow: () => void): Promise<Saved> {
  let lock: WakeLockSentinel | null = null;
  try {
    lock = (await navigator.wakeLock?.request("screen")) ?? null;
  } catch {
    /* 없어도 된다 */
  }
  /* 단추 글이 먼저 바뀌고 나서 무거운 일을 시작한다 */
  on(0);
  await new Promise((go) => setTimeout(go, 60));
  stop.throwIfAborted();
  try {
    const video = await videoSetting(),
      audio = await audioSetting();
    if (video && audio) {
      try {
        return await encode(m, video, audio, on, stop);
      } catch (e) {
        if (stop.aborted) throw e;
        /* 된다고 해 놓고 못 하는 기기가 있다. 소프트웨어로 한 번 더, 그래도 안 되면 녹화 */
        if (video.hardwareAcceleration !== "prefer-software")
          try {
            return await encode(
              m,
              { ...video, codec: "avc1.42e028", hardwareAcceleration: "prefer-software" },
              audio,
              on,
              stop,
            );
          } catch (again) {
            if (stop.aborted) throw again;
          }
      }
    }
    slow();
    return await record(m, on, stop);
  } finally {
    void lock?.release().catch(() => {});
  }
}
