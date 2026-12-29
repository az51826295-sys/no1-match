/** public/ 을 dist/ 로 옮기고 브라우저 코드를 한 파일로 묶는다 */
import { build } from "esbuild";
import { cpSync, rmSync } from "node:fs";

rmSync("dist", { recursive: true, force: true });
cpSync("public", "dist", { recursive: true });
await build({
  entryPoints: { app: "client/app.ts", mixer: "client/mixer.worker.ts" },
  outdir: "dist",
  bundle: true,
  minify: true,
  format: "esm",
  target: ["es2022", "safari16.4"],
  charset: "utf8",
  legalComments: "linked",
});
await build({
  entryPoints: ["client/style.css"],
  outfile: "dist/style.css",
  bundle: true,
  minify: true,
  external: ["/fonts/*"],
  target: ["safari16.4", "chrome110"],
});
console.log("dist/ 준비 끝");
