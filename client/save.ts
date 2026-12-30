/**
 * 영상 파일 만들기. 전부 이 기기 안에서 한다.
 *   1. 브라우저의 영상 변환기(WebCodecs)로 한 장씩 구워 mp4 로 묶는다 — 실시간보다 빠르다
 *   2. 그게 안 되는 브라우저는 화면을 틀어 놓고 녹화한다(MediaRecorder) — 영상 길이만큼 걸린다
 *   3. 둘 다 안 되면 무엇을 쓰면 되는지 말한다
 */
import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { H, W } from "./draw.ts";
import { drawFilm as draw, length, type Film } from "./film.ts";
import { soundOf } from "./mixer.ts";
import { RATE } from "./sound.ts";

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

type Video = VideoEncoderConfig & { kind: "avc" | "vp9" };
/**
 * 이 기기가 된다고 답한 설정을 좋은 것부터. 된다고 해 놓고 못 하는 기기가 있어서 하나만 고르지 않는다.
 * 안드로이드 크롬에는 세로 1080p H.264 를 못 굽는 것이 있다. 그때는 같은 크기의 VP9, 그다음은 720p H.264 로 내려간다.
 */
async function videoSettings(): Promise<Video[]> {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") return [];
  const out: Video[] = [];
  const ask = async (kind: Video["kind"], codec: string, size: number, how: HardwareAcceleration) => {
    const c: VideoEncoderConfig = {
      codec,
      width: W * size,
      height: H * size,
      framerate: FPS,
      bitrate: size === 1 ? 8_000_000 : 5_000_000,
      hardwareAcceleration: how,
      ...(kind === "avc" ? { avc: { format: "avc" } } : { latencyMode: "realtime" }),
    };
    try {
      if ((await VideoEncoder.isConfigSupported(c)).supported) out.push({ ...c, kind });
    } catch {
      /* 다음 것 */
    }
  };
  for (const how of ["no-preference", "prefer-software"] as const)
    for (const codec of ["avc1.640028", "avc1.4d0028", "avc1.42e028"])
      if (!out.some((x) => x.hardwareAcceleration === how)) await ask("avc", codec, 1, how);
  await ask("vp9", "vp09.00.40.08", 1, "no-preference");
  await ask("avc", "avc1.42e01f", 2 / 3, "no-preference");
  return out;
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

/**
 * 한 장씩 그려 mp4 로 묶는다. lanes 가 2면 앞 절반과 뒤 절반을 변환기 둘이 나눠 굽는다.
 * 그림은 시각만 있으면 어느 장이든 바로 그릴 수 있어서, 순서대로 굽지 않아도 된다.
 */
async function encode(
  m: Film,
  { kind, ...video }: Video,
  audio: AudioEncoderConfig & { kind: "aac" | "opus" },
  lanes: number,
  on: Progress,
  stop: AbortSignal,
): Promise<Saved> {
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    fastStart: "in-memory",
    video: { codec: kind, width: video.width, height: video.height, frameRate: FPS },
    audio: { codec: audio.kind, numberOfChannels: 2, sampleRate: RATE },
  });
  let broke: unknown,
    moved = performance.now();
  const alive = () => {
    moved = performance.now();
  };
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

  /* 소리는 뒤쪽에서 만들게 시켜 두고 그림부터 굽는다 */
  const made = soundOf(m);
  made.catch(() => {});
  const canvas = document.createElement("canvas");
  canvas.width = video.width;
  canvas.height = video.height;
  const c = canvas.getContext("2d", { alpha: false })!,
    frames = Math.round(length(m) * FPS),
    settings = new Set<string>();
  c.scale(video.width / W, video.height / H);
  const crew = Array.from({ length: lanes }, (_, k) => {
    const from = Math.round((k * frames) / lanes),
      to = Math.round(((k + 1) * frames) / lanes),
      kept: EncodedVideoChunk[] = [];
    const ve = new VideoEncoder({
      output: (chunk, meta) => {
        alive();
        const d = meta?.decoderConfig?.description;
        if (d) settings.add(String(new Uint8Array(ArrayBuffer.isView(d) ? d.buffer : (d as ArrayBuffer))));
        /* 앞 절반은 나오는 대로, 뒤 절반은 모아 두었다가 뒤에 잇는다 */
        if (k === 0) muxer.addVideoChunk(chunk, meta);
        else kept.push(chunk);
      },
      error: fail,
    });
    ve.configure(video);
    return { ve, from, to, next: from, kept };
  });
  try {
    for (let done = 0; done < frames;) {
      const free = crew.filter((x) => x.next < x.to && x.ve.encodeQueueSize <= 4);
      if (!free.length) {
        check();
        await new Promise((go) => setTimeout(go, 4));
        continue;
      }
      for (const x of free) {
        const i = x.next++;
        draw(c, m, i / FPS);
        const f = new VideoFrame(canvas, { timestamp: Math.round((i / FPS) * 1e6), duration: Math.round(1e6 / FPS) });
        x.ve.encode(f, { keyFrame: (i - x.from) % (FPS * 2) === 0 });
        f.close();
        done++;
      }
      if (done % 4 < free.length) {
        on((0.97 * done) / frames);
        await breathe();
        check();
      }
    }
    alive();
    for (const x of crew) await finish(x.ve);
  } finally {
    for (const { ve } of crew) if (ve.state !== "closed") ve.close();
    canvas.width = canvas.height = 0;
  }
  if (settings.size > 1) throw new Error("두 변환기의 설정이 달라 이을 수 없습니다");
  for (const x of crew) for (const chunk of x.kept) muxer.addVideoChunk(chunk);

  const [l, r] = await made,
    ae = new AudioEncoder({
      output: (chunk, meta) => {
        alive();
        muxer.addAudioChunk(chunk, meta);
      },
      error: fail,
    });
  alive();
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
  muxer.finalize();
  on(1);
  return { blob: new Blob([muxer.target.buffer], { type: "video/mp4" }), ext: "mp4", sound: true, how: "encode" };
}

async function record(m: Film, on: Progress, stop: AbortSignal): Promise<Saved> {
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
  const ac = new AudioContext({ sampleRate: RATE });
  void ac.resume();
  const [l, r] = await soundOf(m),
    b = ac.createBuffer(2, l.length, RATE);
  stop.throwIfAborted();
  b.copyToChannel(l, 0);
  b.copyToChannel(r, 1);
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
      on(Math.min(1, t / length(m)));
      if (t >= length(m)) break;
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
export async function save(m: Film, on: Progress, stop: AbortSignal, slow: () => void): Promise<Saved> {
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
    const videos = await videoSettings(),
      audio = await audioSetting();
    if (videos[0] && audio) {
      /* 폰은 메모리가 빠듯해 하나로, 컴퓨터는 둘로 나눠 굽는다 */
      const wide = !matchMedia("(pointer: coarse)").matches && (navigator.hardwareConcurrency ?? 1) >= 4;
      for (const [video, lanes] of [...(wide ? [[videos[0], 2] as const] : []), ...videos.map((v) => [v, 1] as const)])
        try {
          return await encode(m, video, audio, lanes, on, stop);
        } catch (e) {
          if (stop.aborted) throw e;
        }
    }
    slow();
    return await record(m, on, stop);
  } finally {
    void lock?.release().catch(() => {});
  }
}
