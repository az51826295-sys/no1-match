/** 저장할 수 있는 영상 두 가지: 이름들의 경기(Match)와, 사람이 뛴 거실 운동회(Relay) */
import type { Match } from "../src/plan.ts";
import type { Relay } from "../src/relay.ts";
import { draw, type C } from "./draw.ts";
import { drawRelay } from "./relay-scene.ts";

export type Film = Match | Relay;
const relay = (f: Film): f is Relay => "me" in f;
export const length = (f: Film) => (relay(f) ? f.match : f).time.total;
export const drawFilm = (c: C, f: Film, t: number) => (relay(f) ? drawRelay(c, f, t) : draw(c, f, t));
