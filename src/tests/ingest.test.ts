import { describe, expect, it } from "vitest";
import { findDuplicate, readDocument, recoChanged } from "@/features/ingest";
import { topRecommended } from "@/features/job-recommend";
import { DOCUMENTS, PROFILES, PROJECTS } from "@/mocks/users";
import type { CareerDocument } from "@/types";
import { extractTextFromFile } from "@/lib/file-extract";

const NOW = new Date("2026-12-20T09:00:00+09:00");
const dara = { userId: "dara", projects: PROJECTS.filter((p) => p.userId === "dara"), profile: PROFILES.dara };
const txt = (name: string, text: string, kind: CareerDocument["kind"] = "경력기술서"): CareerDocument => ({ id: `d-${name}`, userId: "dara", name, kind, size: text.length, mime: "text/plain", uploadedAt: "", status: "분석 완료", inUse: true, simulated: false, extractedText: text });

it("본문을 읽지 않은 링크와 이미지에서 경력 초안을 만들지 않는다", () => {
  for (const doc of [
    { ...txt("예시 링크", ""), status: "링크" as const, url: "https://example.com/project" },
    { ...txt("예시 이미지.png", ""), status: "원본 보관" as const, mime: "image/png" },
  ]) expect(readDocument(dara, doc, NOW).projects).toEqual([]);
});

const BODY = `[프로젝트] 구독 해지 방어 캠페인
문제: 해지율 상승
역할: 캠페인 기획 리드
성과: 해지율 12% → 8%
도구: SQL, Braze

[프로젝트] 파트너 정산 자동화
문제: 수작업 정산 오류
역할: 요건 정의
성과: 정산 시간 70% 단축
도구: Excel VBA
SQLD 취득`;

it("TXT 파일의 본문을 브라우저 추출 경로에서 읽고 초안에 원본 ID를 연결한다", async () => {
  const file = new File([BODY], "합성 경력기술서.txt", { type: "text/plain" });
  const doc = txt(file.name, await extractTextFromFile(file));
  const { projects } = readDocument(dara, doc, NOW);
  expect(projects.length).toBeGreaterThan(0);
  expect(projects.every(project => project.evidence.includes(doc.id))).toBe(true);
});

describe("자료를 올리면 바로 읽는다", () => {
  it("읽으면 프로젝트를 만들고 NEW로 표시하며, 결과 카드에 수를 남긴다", () => {
    const doc = txt("새_경력기술서.txt", BODY);
    const r = readDocument(dara, doc, NOW);
    expect(r.projects.length).toBeGreaterThan(0);
    expect(r.projects.every((p) => p.fresh && p.evidence.includes(doc.id))).toBe(true);
    expect(r.result.projectIds).toEqual(r.projects.map((p) => p.id));
    expect(r.result.docName).toBe("새_경력기술서.txt");
    expect(r.result.seen).toBe(false);
    expect(r.result.profileCount).toBeGreaterThan(0); // SQLD·Braze 등 프로필에 없는 값
  });

  it("같은 자료를 다시 읽어도 이미 만든 프로젝트는 다시 만들지 않는다", () => {
    const doc = txt("새_경력기술서.txt", BODY);
    const first = readDocument(dara, doc, NOW);
    const again = readDocument({ ...dara, projects: [...first.projects, ...dara.projects] }, doc, NOW);
    expect(again.projects).toEqual([]);
  });

  it("자격증 파일은 프로젝트를 만들지 않는다", () => {
    const r = readDocument(dara, { ...txt("SQLD_합격증.png", ""), kind: "자격증", extractedText: undefined }, NOW);
    expect(r.projects).toEqual([]);
  });

  it("같은 이름·크기 파일은 중복으로 찾는다", () => {
    const docs = DOCUMENTS.filter((d) => d.userId === "dara");
    const a = docs[0];
    expect(findDuplicate(docs, a.name, a.size)?.id).toBe(a.id);
    expect(findDuplicate(docs, a.name, a.size + 1)).toBeUndefined();
    expect(findDuplicate(docs, "없는.pdf", 1)).toBeUndefined();
  });

  it("추천 직무 상위 목록이 바뀌었는지 알려 준다", () => {
    expect(recoChanged({ recoBefore: ["A", "B"], recoAfter: ["B", "A"] })).toBe(false);
    expect(recoChanged({ recoBefore: ["A", "B"], recoAfter: ["A", "C"] })).toBe(true);
    expect(topRecommended(dara.projects).length).toBeLessThanOrEqual(3);
    expect(topRecommended([])).toEqual([]);
  });
});
