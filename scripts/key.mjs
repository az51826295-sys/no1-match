/**
 * GenRank.com API 키를 Cloudflare 의 비밀 칸(GENRANK_API_KEY)에 넣는다 — `npm run key`
 * 키는 화면에 별표로만 보이고, 파일에도 기록에도 남기지 않는다.
 */
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const say = (s = "") => process.stdout.write(s + "\n");

/** 글자 대신 별표만 보이는 입력 칸 */
function ask() {
  return new Promise((done) => {
    const i = process.stdin;
    let v = "";
    i.setRawMode?.(true);
    i.resume();
    i.setEncoding("utf8");
    const show = () => process.stdout.write(`\r\x1b[K  키: ${"*".repeat(Math.min(v.length, 40))}`);
    const end = (out) => {
      i.off("data", on);
      i.off("end", fin);
      i.setRawMode?.(false);
      i.pause();
      say();
      done(out);
    };
    const fin = () => end(v || null);
    const on = (d) => {
      d = d.replace(/\x1b\[20[01]~/g, "");
      for (const c of d) {
        if (c === "\x03") {
          say();
          process.exit(1);
        }
        /* 붙여넣기 단축키가 글자로 넘어오는 터미널: 누른 사람의 뜻대로 붙여 넣는다 */
        if (c === "\x16" && process.platform === "win32") {
          try {
            v += execFileSync("powershell", ["-NoProfile", "-Command", "Get-Clipboard -Raw"], {
              encoding: "utf8",
            }).trim();
          } catch {
            /* 빈 클립보드 */
          }
          continue;
        }
        if (c === "\r" || c === "\n") {
          if (v.trim()) return end(v);
          continue;
        }
        if (c === "\x7f" || c === "\b") v = v.slice(0, -1);
        else if (c >= " ") v += c;
      }
      show();
    };
    i.on("data", on);
    i.on("end", fin);
    show();
  });
}

/** 값은 인자가 아니라 표준 입력으로 넘긴다(프로세스 목록에 안 보이게) */
export function store(name, value) {
  return new Promise((done) => {
    const p = spawn(process.execPath, [join(root, "node_modules/wrangler/bin/wrangler.js"), "secret", "put", name], {
      cwd: root,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("close", (code) => done({ ok: code === 0, out: out.replaceAll(value, "(키)") }));
    p.stdin.end(value);
  });
}

async function main() {
  say();
  say("  GenRank 키를 여기에 붙여 넣고 Enter 를 누르세요.");
  say("  글자는 별표(*)로만 보입니다.");
  say();
  for (;;) {
    const typed = (await ask())?.replace(/\s+/g, "");
    if (!typed) return;
    /* 두 번 붙여졌거나 앞뒤에 다른 글자가 묻어 와도 키만 골라낸다 */
    const key = typed.match(/grk_[0-9a-f]{40,}/gi)?.at(-1);
    if (!key) {
      say(
        `  GenRank 키가 아닙니다(붙여 넣은 글자 ${typed.length}개, ${typed.startsWith("grk_") ? "뒤가 잘렸습니다" : "grk_ 로 시작하지 않습니다"}).`,
      );
      say("  GenRank 화면에서 [복사]를 누르고 다시 붙여 넣으세요.");
      say();
      continue;
    }
    say("  키를 확인하는 중…");
    let status = 0;
    try {
      status = (
        await fetch("https://www.genrank.com/api/v2/runs?language=ko", {
          headers: { authorization: `Bearer ${key}` },
          signal: AbortSignal.timeout(20000),
        })
      ).status;
    } catch {
      /* 아래에서 말한다 */
    }
    if (status === 401) {
      say("  멈춘 키입니다. GenRank 화면에서 새 키를 발급받아 다시 붙여 넣으세요.");
      say();
      continue;
    }
    if (status !== 200)
      say(`  GenRank 가 지금 답하지 않습니다(${status || "연결 안 됨"}). 키는 그대로 넣어 두겠습니다.`);
    say("  넣는 중…");
    const r = await store("GENRANK_API_KEY", key);
    if (r.ok) {
      say();
      say("  됐습니다. 이제 아무것도 안 하셔도 됩니다.");
      say();
    } else {
      say("  넣지 못했습니다.");
      say(r.out.trim().split("\n").slice(-6).join("\n"));
    }
    return;
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
