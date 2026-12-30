/**
 * 소리 만들기는 무겁다(28초짜리에 1초 남짓, 느린 폰은 몇 초). 화면 뒤쪽 일꾼(Worker)에게 맡겨서
 * 누르는 동안 화면이 멈추지 않게 한다. 한 번 만든 소리는 미리 듣기와 저장이 같이 쓴다.
 */
import type { Film } from "./film.ts";
import { mix, mixRelay } from "./sound.ts";

export type Sound = [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
const made = new WeakMap<Film, Promise<Sound>>();

export function soundOf(m: Film): Promise<Sound> {
  let p = made.get(m);
  if (!p) made.set(m, (p = away({ film: m, mine: true })));
  return p;
}
/** 뛰는 동안 틀어 둘 바탕 소리. 내 걸음 소리는 디딜 때 따로 낸다 */
export const backing = (m: Film): Promise<Sound> => away({ film: m, mine: false });
export type Order = { film: Film; mine: boolean };
export const make = ({ film, mine }: Order) => ("me" in film ? mixRelay(film, mine) : mix(film)) as Sound;
function away(m: Order): Promise<Sound> {
  return new Promise((go, no) => {
    /* 일꾼을 못 쓰는 브라우저에서는 이 자리에서 만든다 */
    const here = () => {
      try {
        go(make(m));
      } catch (e) {
        no(e);
      }
    };
    try {
      const w = new Worker("/mixer.js");
      w.onmessage = (e: MessageEvent<Sound>) => {
        w.terminate();
        go(e.data);
      };
      w.onerror = (e) => {
        e.preventDefault();
        w.terminate();
        here();
      };
      w.postMessage(m);
    } catch {
      here();
    }
  });
}
