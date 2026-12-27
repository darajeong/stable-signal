import { describe, expect, it } from "vitest";
import { changesOf, figuresIn, lostFigures, markNew } from "@/features/sheet-diff";
import { passagesOf } from "@/features/source-passage";
import type { CareerDocument, Project } from "@/types";

const fresh = (text: string, before: string) => markNew(text, before).filter((x) => x.fresh).map((x) => x.text.trim());
const project = (more: Partial<Project> = {}): Project => ({ id: "p", userId: "u", name: "가온몰 상품 페이지 개선", originalName: "가온몰 상품 페이지 개선", period: { start: "2023-03", end: "2023-08" }, org: "가온몰", purpose: "", problem: "", process: "이탈 구간을 분석", role: "", roles: [{ kind: "문제 해결", text: "이탈 구간을 분석" }], outcome: "구매 전환율 개선", quantitative: [], qualitative: [], tools: [], competencies: [], industries: [], evidence: ["d1"], aiTags: [], updatedAt: "", ...more });
const doc = (more: Partial<CareerDocument> = {}): CareerDocument => ({ id: "d1", userId: "u", name: "경력기술서.docx", kind: "경력기술서", size: 1, mime: "", uploadedAt: "", inUse: true, status: "분석 완료", ...more } as CareerDocument);

describe("다듬기 전후 비교", () => {
  it("새로 들어간 말만 표시하고, 조사만 바뀐 말과 있던 숫자는 두고, 글자는 하나도 잃지 않는다", () => {
    expect(fresh("GA4로 이탈 구간을 분석해 전환율 2.7%로 개선", "이탈 구간 분석. 전환율 개선")).toEqual(["GA4로", "2.7%로"]);
    expect(fresh("해지율 12%에서 8%로 감소", "해지율이 12% → 8%")).toEqual(["감소"]);
    const text = "처음 쓰는  글이에요. 그대로!";
    expect(markNew(text, "").map((x) => x.text).join("")).toBe(text);
  });

  it("성과로 볼 숫자만 센다", () => {
    expect(figuresIn("구매 전환율 1.8%에서 2.7%로 개선, 월 매출 3,200만원 증가")).toEqual(["1.8%", "2.7%", "3,200만원"]);
    expect(figuresIn("2024년 3월부터 2024.05까지 GA4와 B2B 캠페인, 2023 결산")).toEqual([]);
    expect(figuresIn("제휴사 24곳, 5%p 상승")).toEqual(["24곳", "5%p"]);
  });

  it("달라진 점을 짧게 알려 준다", () => {
    const base = { name: "가", period: "", outcome: "좋아짐", roles: [{ text: "가" }], tools: ["SQL"], knowledge: [] };
    expect(changesOf(base, { ...base, outcome: "해지율 12%에서 8%로 감소\n비용 3억원 절감" })).toEqual(["핵심성과 1개 → 2개", "성과 속 숫자 0개 → 3개"]);
    expect(changesOf(base, base)).toEqual([]);
  });

  it("다듬으면서 빠진 성과 숫자를 알려 준다. 담당 역할로 옮겨 간 숫자는 빠진 것이 아니다", () => {
    const base = { name: "가", period: "", outcome: "2022년 매출 25% 증가\n재계약 금액 18% 인상\n제휴사 24곳 유지", roles: [], tools: [], knowledge: [] };
    expect(lostFigures(base, { ...base, outcome: "매출 전년 대비 25% 증가", roles: [{ text: "제휴사 24곳 관리" }] })).toEqual(["18%"]);
    expect(lostFigures(base, base)).toEqual([]);
    // 같은 값을 다르게 적은 것은 빠진 것이 아니다
    expect(lostFigures({ ...base, outcome: "가입 9천 명, 매출 3,200만원, 방문 1.4만 명" }, { ...base, outcome: "가입 9,000명, 매출 3200만 원, 방문 14,000명" })).toEqual([]);
  });
});

describe("자료에서 프로젝트가 나오는 부분 찾기", () => {
  const text = `# 경력기술서\n\n## 가온몰 상품 페이지 개선\n2023.03 – 2023.08\n- 이탈 구간을 분석\n- 구매 전환율 1.8%에서 2.7%로 개선\n${"- 화면 구성을 바꾸고 결과를 기록\n".repeat(40)}\n## 다온 멤버십 앱 출시\n2022.01 – 2022.12\n- 가입자 45만명 달성\n${"- 회원 등급과 혜택을 정리\n".repeat(40)}`;
  it("이 프로젝트의 자료만 보고, 다른 프로젝트 부분은 빼고, 숫자가 있는 부분만 준다", () => {
    const got = passagesOf(project(), [doc({ extractedText: text }), doc({ id: "other", extractedText: text })]);
    expect(got).toContain("2.7%");
    expect(got).not.toContain("45만명");
    expect(passagesOf(project(), [doc({ extractedText: "## 가온몰 상품 페이지 개선\n구매 전환율 개선" })])).toBe("");
  });
  it("뺀 자료와 깃허브는 보지 않는다", () => {
    expect(passagesOf(project(), [doc({ extractedText: text, inUse: false })])).toBe("");
    expect(passagesOf(project(), [doc({ extractedText: text, kind: "GitHub 링크" })])).toBe("");
  });
});
