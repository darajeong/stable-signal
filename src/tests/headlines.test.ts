import { describe, expect, it } from "vitest";
import { applyHeadline, currentHeadline, generateHeadlines, pickMotif } from "@/features/headlines";

const base = { value: "책임감", exclude: ["책임감"], mood: "담백한", count: 5, lang: "ko" as const, body: "", useQuote: false, styles: ["진중함" as const, "은유적" as const], seed: 1 };

describe("소제목 만들기", () => {
  it("제외할 단어는 어떤 후보에도 들어가지 않는다", () => {
    const out = generateHeadlines(base);
    expect(out.length).toBeGreaterThan(0);
    expect(out.every((h) => !h.text.includes("책임감"))).toBe(true);
  });
  it("가치어가 없으면 지금 쓰는 본문 낱말로 소재를 고른다", () => {
    expect(pickMotif("실행력", "전환율 3.1%를 5.5%로 끌어올린 분석")).toBe("데이터");
    expect(pickMotif("실행력", "여러 파트너와 함께 조율했습니다")).toBe("협업");
  });
  it("같은 조건이면 같은 결과, 다시 만들기(seed)면 바뀐다", () => {
    expect(generateHeadlines(base)).toEqual(generateHeadlines(base));
    expect(generateHeadlines({ ...base, seed: 2 }).map((h) => h.text)).not.toEqual(generateHeadlines(base).map((h) => h.text));
  });
  it("본문 맨 위에 [소제목]을 넣고, 있으면 바꿔 끼운다", () => {
    const once = applyHeadline("지원 동기는 이렇습니다.", "숫자가 말하게 하는 법");
    expect(once).toBe("[숫자가 말하게 하는 법]\n지원 동기는 이렇습니다.");
    const twice = applyHeadline(once, "감이 아닌 근거로");
    expect(twice).toBe("[감이 아닌 근거로]\n지원 동기는 이렇습니다.");
    expect(currentHeadline(twice)).toBe("감이 아닌 근거로");
    expect(applyHeadline("", "첫 줄")).toBe("[첫 줄]\n");
  });
});
