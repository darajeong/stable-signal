import { describe, expect, it } from "vitest";
import type { CareerDocument, Project } from "@/types";
import { DRAFT_TAG, draftProjects, missingFields, projectSource, searchProjects, splitExperiences, unusedDocuments } from "@/features/projects-from-docs";

const doc = (over: Partial<CareerDocument>): CareerDocument => ({ id: "d1", userId: "u", name: "경력기술서.pdf", kind: "경력기술서", size: 1, mime: "application/pdf", uploadedAt: "2026-12-01T00:00:00Z", status: "분석 완료", inUse: true, simulated: false, ...over });

const TEXT = `[OTT 제휴 프로모션 운영]
2023.03 ~ 2024.02 콘텐츠 제휴사 12곳과 공동 프로모션을 기획하고 운영했습니다. SQL과 Tableau로 성과를 분석해 TVOD 매출 38% 증가를 달성했습니다.

[구매 로그 분석 TF]
구매 로그를 Python으로 분석해 리타겟팅 대상을 다시 나눴습니다. 전환율 3.1% → 5.5%로 개선했습니다.

연락처: dara@example.com`;

describe("자료 → 프로젝트 초안", () => {
  it("본문을 경험 문단으로 나눈다 (연락처 같은 짧은 줄은 버린다)", () => {
    const parts = splitExperiences(TEXT);
    expect(parts.map((p) => p.title)).toEqual(["OTT 제휴 프로모션 운영", "구매 로그 분석 TF"]);
  });
  it("숫자 성과·도구·기간은 본문에 있는 것만 옮긴다", () => {
    const [a, b] = draftProjects([doc({ extractedText: TEXT })], "u");
    expect(a.quantitative.join(" ")).toContain("38% 증가");
    expect(a.tools).toEqual(expect.arrayContaining(["SQL", "Tableau"]));
    expect(a.period.start).toBe("2023-03");
    expect(a.aiTags[0]).toBe(DRAFT_TAG);
    expect(a.role).toBe("");
    expect(b.quantitative).toEqual(["3.1% → 5.5%"]);
    expect(b.tools).toContain("Python");
  });
  it("본문 없는 링크는 1개 초안, 채울 칸이 남는다", () => {
    const [p] = draftProjects([doc({ id: "g", kind: "GitHub 링크", status: "링크", name: "https://github.com/demo/yt-dashboard", url: "https://github.com/demo/yt-dashboard" })], "u");
    expect(p.name).toBe("GitHub 저장소 · yt-dashboard");
    expect(missingFields(p)).toEqual(["담당 역할", "핵심성과", "기간", "소속"]);
  });
  it("이미 근거로 쓴 자료와 자격증은 후보에서 뺀다", () => {
    const docs = [doc({ id: "a" }), doc({ id: "b" }), doc({ id: "c", kind: "자격증" })];
    const used = [{ evidence: ["a"] } as Project];
    expect(unusedDocuments(docs, used).map((d) => d.id)).toEqual(["b"]);
  });
  it("출처를 근거 자료 종류로 판단한다", () => {
    const docs = [doc({ id: "f" }), doc({ id: "n", kind: "Notion 링크", status: "링크" })];
    const p = (evidence: string[], link?: string) => ({ evidence, link } as Project);
    expect(projectSource(p(["f"]), docs)).toBe("file");
    expect(projectSource(p(["n"]), docs)).toBe("notion");
    expect(projectSource(p([], "https://github.com/x/y"), docs)).toBe("github");
    expect(projectSource(p([]), docs)).toBe("manual");
  });
  it("내 프로젝트에서 찾기: 낱말이 겹치는 프로젝트만, 관련 칸과 함께", () => {
    const ps = draftProjects([doc({ extractedText: TEXT })], "u");
    const r = searchProjects("SQL을 쓴 경험은?", ps);
    expect(r[0].project.name).toBe("OTT 제휴 프로모션 운영");
    expect(searchProjects("요리 대회", ps)).toEqual([]);
  });
});
