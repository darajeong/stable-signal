import { describe, expect, it } from "vitest";
import { dailyDeck } from "@/features/fortune-deck";
import { USERS } from "@/mocks/users";

const day = (i: number) => new Date(Date.UTC(2026, 11, 23 + i)).toISOString().slice(0, 10);

describe("오늘의 카드 세 장", () => {
  it("하루 동안은 같고, 서로 다른 세 장이다", () => {
    const deck = dailyDeck("dara", day(0));
    expect(dailyDeck("dara", day(0))).toEqual(deck);
    expect(new Set(deck.map((c) => c.id)).size).toBe(3);
  });
  it("여러 해 동안 전날과 똑같은 날이 없고, 열두 장이 모두 나온다", () => {
    for (const u of USERS) {
      const decks = Array.from({ length: 1500 }, (_, i) => dailyDeck(u.id, day(i)).map((c) => c.id));
      decks.forEach((d, i) => { if (i) expect(d.join()).not.toBe(decks[i - 1].join()); });
      expect(new Set(decks.flat()).size).toBe(12);
    }
  });
});
