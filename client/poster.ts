/** 링크를 보냈을 때 뜨는 그림(1200×630). 매주 바뀌는 숫자와 이름은 넣지 않아 낡지 않는다 */
import { COLORS, man } from "./draw.ts";
export function poster(c: CanvasRenderingContext2D, first: string, second: string, line: string) {
  const INK = "#23201B",
    CHALK = "#FFF8E8",
    font = '"Black Han Sans", sans-serif';
  c.fillStyle = "#A9D3E6";
  c.fillRect(0, 0, 1200, 630);
  c.fillStyle = "#D79C62";
  c.fillRect(0, 326, 1200, 304);
  c.strokeStyle = CHALK;
  c.lineWidth = 7;
  for (const y of [326, 440, 560]) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(1200, y);
    c.stroke();
  }
  c.strokeStyle = INK;
  c.lineWidth = 3;
  for (let k = 0; k < 4; k++) {
    c.beginPath();
    c.moveTo(k * 300, 12);
    c.quadraticCurveTo(k * 300 + 150, 66, k * 300 + 300, 12);
    c.stroke();
    for (let i = 0; i < 5; i++) {
      const u = (i + 0.5) / 5,
        x = k * 300 + u * 300,
        y = 12 + 54 * 2 * u * (1 - u);
      c.beginPath();
      c.moveTo(x - 20, y);
      c.lineTo(x + 20, y);
      c.lineTo(x, y + 40);
      c.closePath();
      c.fillStyle = [COLORS[0], CHALK, COLORS[1], COLORS[2], COLORS[3]][i]!;
      c.fill();
      c.stroke();
    }
  }
  const word = (s: string, x: number, y: number, size: number, fill: string, max: number) => {
    c.font = `${size}px ${font}`;
    const w = c.measureText(s).width;
    if (w > max) c.font = `${Math.floor((size * max) / w)}px ${font}`;
    c.textBaseline = "middle";
    c.lineJoin = "round";
    c.strokeStyle = INK;
    c.lineWidth = size * 0.24;
    c.strokeText(s, x, y);
    c.fillStyle = fill;
    c.fillText(s, x, y);
  };
  word(first, 60, 138, 112, "#FFD95A", 1080);
  word(second, 60, 254, 102, CHALK, 1080);
  word(line, 60, 598, 34, CHALK, 1080);
  [250, 520, 800, 1070].forEach((x, i) =>
    man(c, x, 546 + (i % 2) * 8, 0.74, COLORS[i]!, "run", 0.31 + i * 0.17, String(i + 1), i),
  );
}
