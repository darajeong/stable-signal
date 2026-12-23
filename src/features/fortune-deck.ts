import { TAROT } from "@/mocks/personal";
import { hashString, seeded } from "@/lib/utils";

const PER_DAY = 3;
const CYCLE = TAROT.length / PER_DAY; // 열두 장을 세 장씩, 나흘이면 한 바퀴

function shuffled(userId: string, cycle: number) {
  const r = seeded(hashString(`${userId}:${cycle}:deck`));
  r(); // 비슷한 씨앗끼리 첫 값이 비슷하게 나와서 하나 버린다
  const cards = [...TAROT];
  for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  return cards;
}

/**
 * 오늘 놓이는 카드 세 장. 하루 동안은 같고, 날이 바뀌면 반드시 달라진다.
 * 사람마다 열두 장을 섞어 세 장씩 나흘 동안 나눠 보여 주고, 나흘마다 다시 섞는다.
 */
export function dailyDeck(userId: string, day: string) {
  const n = Math.floor(Date.parse(day) / 86400000);
  const cycle = Math.floor(n / CYCLE);
  const at = (n % CYCLE) * PER_DAY;
  const deck = shuffled(userId, cycle).slice(at, at + PER_DAY);
  // 새로 섞은 첫날이 우연히 전날과 똑같으면 순서를 뒤집는다
  if (at === 0 && shuffled(userId, cycle - 1).slice(-PER_DAY).every((c, i) => c.id === deck[i].id)) deck.reverse();
  return deck;
}
