/** 뒤쪽 일꾼. 경기를 받아 소리 두 줄(왼쪽·오른쪽)을 돌려준다 */
import type { Match } from "../src/plan.ts";
import { mix } from "./sound.ts";

onmessage = (e: MessageEvent<Match>) => {
  const [l, r] = mix(e.data);
  postMessage([l, r], { transfer: [l.buffer, r.buffer] });
};
