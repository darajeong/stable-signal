import { describe, expect, it } from "vitest";
import { draftCoverLetter, fitLength, lengthOf, paragraphsOf, removeSentences, setParagraphHeadlines } from "@/features/cover-letter";
import { applyHeadlineAt, joinParagraphs, paragraphHeadlines, splitParagraphs } from "@/features/headlines";
import { COMPANIES } from "@/mocks/companies";
import { PROFILES, PROJECTS } from "@/mocks/users";

const company = COMPANIES.find((c) => c.id === "lg")!;
const project = PROJECTS.find((p) => p.quantitative.length && p.qualitative.length)!;
const draft = (limit: number) => draftCoverLetter({ company, jobTitle: "제휴마케팅", question: "지원 동기", limit, emphasis: "데이터로 설득하는 실행력", project, tone: "진정성 있는" });

describe("자기소개서 초안: 여러 문단", () => {
  it("문단 수는 고정하지 않는다: 600자 이하는 한 문단, 그보다 길면 2~4문단, 마무리는 기여 다짐", () => {
    for (const limit of [500, 350]) expect(paragraphsOf(draft(limit))).toHaveLength(1);
    for (const limit of [3000, 1000, 800]) {
      const ps = paragraphsOf(draft(limit));
      expect(ps.length).toBeGreaterThanOrEqual(2);
      expect(ps.length).toBeLessThanOrEqual(4);
      expect(ps[ps.length - 1]).toContain("기여하겠습니다");
    }
  });
  it("글자 수 한도에 가깝게 채운다 (경험·프로필·직무 정보가 있으면 90% 이상, 넘지는 않음)", () => {
    const second = PROJECTS.find((p) => p.id === "p-data")!;
    for (const limit of [500, 800, 1000]) {
      const n = draftCoverLetter({ company, jobTitle: "제휴마케팅", question: "", limit, emphasis: "데이터로 설득하는 실행력", project, project2: second, profile: PROFILES.dara, roleKey: "partner-mkt", tone: "진정성 있는" }).length;
      expect(n).toBeLessThanOrEqual(limit);
      expect(n / limit).toBeGreaterThanOrEqual(0.9);
    }
  });
  it("프로젝트마다 내용 길이가 달라 문단 수도 달라질 수 있다", () => {
    const counts = new Set(PROJECTS.map((p) => paragraphsOf(draftCoverLetter({ company, jobTitle: "제휴마케팅", question: "", limit: 1000, emphasis: "실행력", project: p, tone: "간결한" })).length));
    counts.forEach((n) => expect(n).toBeGreaterThanOrEqual(2));
  });
  it("글자 수를 줄여도 문단 나눔과 마지막(입사 후) 문단은 남긴다", () => {
    const short = draft(700);
    expect(short.length).toBeLessThanOrEqual(700);
    expect(paragraphsOf(short).length).toBeGreaterThanOrEqual(2);
    expect(short).toContain("기여하겠습니다");
  });
  it("글자 수 조정은 문단 맨 위 [소제목] 줄을 지우지 않는다", () => {
    const t = "[첫 소제목]\n첫 문장입니다. 둘째 문장입니다.\n\n[둘째 소제목]\n셋째 문장입니다. 넷째 문장입니다.";
    const out = fitLength(t, t.length - 5);
    expect(out).toContain("[첫 소제목]\n");
    expect(out).toContain("[둘째 소제목]\n");
    expect(paragraphsOf(out)).toHaveLength(2);
  });
  it("중복 문장을 지워도 문단 나눔은 남는다", () => {
    expect(removeSentences("가 문장입니다. 나 문장입니다.\n\n다 문장입니다.", ["나 문장입니다."])).toBe("가 문장입니다.\n\n다 문장입니다.");
  });
});

describe("문단마다 소제목", () => {
  const text = "강점은 실행력입니다.\n\n당시 협상이 반복되는 문제가 있었습니다.\n\n그 결과 매출 +38%라는 성과를 만들었습니다.\n\n입사 후에는 기여하겠습니다.";
  it("n번째 문단 맨 위에만 넣고, 있으면 바꿔 끼운다", () => {
    const once = applyHeadlineAt(text, 1, "문제를 쪼개면 길이 보인다");
    expect(splitParagraphs(once).map((p) => p.headline)).toEqual(["", "문제를 쪼개면 길이 보인다", "", ""]);
    const twice = applyHeadlineAt(once, 1, "모두 다른 기준을 하나로");
    expect(splitParagraphs(twice)[1]).toEqual({ headline: "모두 다른 기준을 하나로", body: "당시 협상이 반복되는 문제가 있었습니다." });
    expect(joinParagraphs(splitParagraphs(twice))).toBe(twice);
  });
  it("문단마다 후보를 만들고, 추천 문구는 두 문단에 겹치지 않는다", () => {
    const out = paragraphHeadlines(text, { exclude: [], mood: "담백한", lang: "ko", useQuote: false, styles: ["진중함"], seed: 1 });
    expect(out).toHaveLength(4);
    expect(out.every((c) => c.length > 0)).toBe(true);
    const firsts = out.map((c) => c[0].text);
    expect(new Set(firsts).size).toBe(firsts.length);
  });
  it("실제 초안에도 문단마다 후보가 3개씩 나온다", () => {
    const out = paragraphHeadlines(draft(3000), { exclude: [], mood: "담백한", lang: "ko", useQuote: false, styles: ["진중함", "은유적"], seed: 1 });
    expect(out.every((c) => c.length === 3)).toBe(true);
    const core = (t: string) => t.replace(/^그날, /, "").split(/[,?—]/)[0].trim();
    const firsts = out.map((c) => core(c[0].text));
    expect(new Set(firsts).size).toBe(firsts.length);
    out.forEach((c) => expect(new Set(c.map((h) => core(h.text))).size).toBe(c.length));
  });
});

describe("글자 수·중복·소제목을 초안에서 바로", () => {
  const base = { company, jobTitle: "제휴마케팅", question: "", emphasis: "데이터로 설득하는 실행력", project, tone: "진정성 있는" as const };
  it("공백 제외 기준이면 공백을 빼고 센 글자 수에 맞춘다", () => {
    for (const limit of [250, 300, 400]) {
      const t = draftCoverLetter({ ...base, limit, basis: "withoutSpace" });
      expect(lengthOf(t, "withoutSpace")).toBeLessThanOrEqual(limit);
    }
  });
  it("소제목을 켜면 문단마다 [소제목]이 붙고, 소제목까지 글자 수 안에 든다", () => {
    for (const limit of [1000, 800, 450, 350]) {
      const t = draftCoverLetter({ ...base, limit, headlines: true, seed: 3 });
      const ps = splitParagraphs(t);
      expect(ps.length).toBeGreaterThanOrEqual(limit > 600 ? 2 : 1);
      expect(ps.every((p) => p.headline)).toBe(true);
      expect(t.length).toBeLessThanOrEqual(limit);
    }
  });
  it("소제목을 끄면 모두 빠지고 본문은 그대로", () => {
    const plain = draftCoverLetter({ ...base, limit: 3000 });
    const on = setParagraphHeadlines(plain, true, { limit: 3000 });
    expect(splitParagraphs(on).every((p) => p.headline)).toBe(true);
    expect(setParagraphHeadlines(on, false, { limit: 3000 })).toBe(plain);
  });
  it("초안에는 중복 문장이 없다", () => {
    const t = draftCoverLetter({ ...base, limit: 3000 });
    const sents = t.split(/(?<=[.!?다])\s+/);
    expect(new Set(sents).size).toBe(sents.length);
  });
});
