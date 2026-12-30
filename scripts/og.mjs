/**
 * 링크 미리 보기 그림과 앱 아이콘을 굽는다: npm run og
 * 크롬이 깔린 컴퓨터에서 CHROME=<실행 파일 경로> 로 부른다. 그림은 public/og 에 저장돼 함께 배포된다.
 */
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import puppeteer from "puppeteer-core";

const bundle = async (code) =>
  (
    await build({
      stdin: { contents: code, resolveDir: process.cwd(), loader: "ts" },
      bundle: true,
      write: false,
      format: "iife",
      target: "es2022",
    })
  ).outputFiles[0].text;
const js = await bundle(
  `import { poster } from "./client/poster.ts"; import { TOPICS } from "./src/topics.ts"; import { topicTitle } from "./src/names.ts"; import { LINE, NAME, SHOW } from "./src/site.ts"; Object.assign(window, { poster, TOPICS, topicTitle, LINE, NAME, SHOW });`,
);
const data = (f) => readFileSync(f).toString("base64"),
  names = JSON.parse(readFileSync("scripts/og-names.json", "utf8"));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME, headless: "new" }),
  page = await browser.newPage();
await page.setContent(
  `<style>@font-face{font-family:"Black Han Sans";src:url(data:font/woff2;base64,${data("public/fonts/black-han-sans-ko.woff2")})}@font-face{font-family:"Black Han Sans";src:url(data:font/woff2;base64,${data("public/fonts/black-han-sans-latin.woff2")});unicode-range:U+0020-007E,U+00A0-00FF}</style><body>`,
);
await page.addScriptTag({ content: js });
mkdirSync("public/og", { recursive: true });
const jobs = await page.evaluate(async (names) => {
  await Promise.all(["가", "A"].map((s) => document.fonts.load('40px "Black Han Sans"', s)));
  const bake = (a, b, line) => {
    const c = document.createElement("canvas");
    c.width = 1200;
    c.height = 630;
    window.poster(c.getContext("2d"), a, b, line);
    return c.toDataURL("image/jpeg", 0.86).split(",")[1];
  };
  return [
    ["home", bake("쿵 하면 넘어지는", "거실 운동회", "살금살금, AI와 함께 뛴다")],
    ["shorts", bake("얼굴도 목소리도 없이", "이번 주 쇼츠 한 편", window.NAME)],
    ["week", bake("하루 한 편이면", "이번 주 편성표", window.NAME)],
    ...window.TOPICS.map((k) => [`run-${k}`, bake(window.topicTitle(k, names[k]), "거실 운동회", "질문마다 상대가 바뀐다")]),
    ...window.TOPICS.map((k) => [k, bake(window.topicTitle(k, names[k]), window.SHOW, "AI가 부른 만큼 달린다")]),
  ];
}, names);
for (const [name, b64] of jobs) writeFileSync(`public/og/${name}.jpg`, Buffer.from(b64, "base64"));
for (const size of [180, 512]) {
  await page.setViewport({ width: size, height: size });
  await page.setContent(
    `<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${readFileSync("public/icon.svg", "utf8").replace('rx="14"', "")}`,
  );
  await page.screenshot({ path: `public/icon-${size}.png` });
}
await browser.close();
console.log(jobs.length, "장");
