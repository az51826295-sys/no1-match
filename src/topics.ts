/**
 * 이 서비스가 다루는 종목(GenRank.com 카테고리 키). 지수 전체를 다시 싣지 않도록 서른으로 묶는다.
 * 앞에 있을수록 새 에디션을 먼저 읽는다.
 */
export const TOPICS = [
  "animals-dogs",
  "content-tv-kdramas",
  "animals-cats",
  "products-food-instant",
  "software-ai-assistants",
  "services-retail-convenience",
  "places-travel-countries",
  "products-vehicles-ev",
  "content-film-korean",
  "content-gaming-mobile",
  "places-cafes",
  "products-fashion-watches",
  "content-webtoons",
  "products-vehicles-suvs",
  "products-food-chocolate",
  "content-tv-variety",
  "content-gaming-pc",
  "products-baby-boardgames",
  "software-ecommerce-secondhand",
  "content-tv-anime",
  "products-food-frozen",
  "places-travel-mountains",
  "products-electronics-audio",
  "content-film-animated",
  "content-manga",
  "products-food-softdrinks",
  "places-cities",
  "content-gaming-esports",
  "content-film-hollywood",
  "software-ai-image",
] as const;
export type TopicKey = (typeof TOPICS)[number];

/** 묶음 이름을 주소에 쓰는 꼴: 볼 거리 → 볼-거리 */
export const themePath = (name: string) => name.replace(/\s+/g, "-");
/** 홈 화면의 묶음. 채널 성격별 편성표도 이 묶음으로 짠다 */
export const GROUPS: readonly { name: string; keys: readonly TopicKey[] }[] = [
  {
    name: "볼거리",
    keys: [
      "content-tv-kdramas",
      "content-film-korean",
      "content-tv-variety",
      "content-webtoons",
      "content-tv-anime",
      "content-film-animated",
      "content-manga",
      "content-film-hollywood",
    ],
  },
  {
    name: "먹을거리",
    keys: [
      "products-food-instant",
      "services-retail-convenience",
      "places-cafes",
      "products-food-chocolate",
      "products-food-frozen",
      "products-food-softdrinks",
    ],
  },
  { name: "동물", keys: ["animals-dogs", "animals-cats"] },
  {
    name: "게임",
    keys: ["content-gaming-mobile", "content-gaming-pc", "content-gaming-esports", "products-baby-boardgames"],
  },
  { name: "갈 곳", keys: ["places-travel-countries", "places-cities", "places-travel-mountains"] },
  {
    name: "살 것",
    keys: [
      "products-vehicles-ev",
      "products-vehicles-suvs",
      "products-fashion-watches",
      "products-electronics-audio",
      "software-ecommerce-secondhand",
    ],
  },
  { name: "AI", keys: ["software-ai-assistants", "software-ai-image"] },
];
