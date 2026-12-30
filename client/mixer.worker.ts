/** 뒤쪽 일꾼. 주문을 받아 소리 두 줄(왼쪽·오른쪽)을 돌려준다 */
import { make, type Order } from "./mixer.ts";

onmessage = (e: MessageEvent<Order>) => {
  const [l, r] = make(e.data);
  postMessage([l, r], { transfer: [l.buffer, r.buffer] });
};
