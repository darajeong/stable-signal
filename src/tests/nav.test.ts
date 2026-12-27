import { describe, expect, it } from "vitest";
import { NAV_ITEMS, navChild, navSection } from "@/lib/nav";

/** 주소 → [상단 메뉴, 하위 탭] */
const CASES: [string, string | undefined, string | undefined][] = [
  ["/career/profile", "MY 커리어", "내 프로필"],
  ["/career/experience", "MY 커리어", "내 경험"],
  ["/career/notion", "MY 커리어", "내 경험"],
  ["/jobs", "직무 탐색", "공고 검색"],
  ["/jobs/lg-tvod", "직무 탐색", "공고 검색"],

  ["/jobs/analyze", "직무 탐색", "공고 직접 분석"],
  ["/jobs/history", "직무 탐색", "관심 공고"],
  ["/companies", "기업 분석", undefined],
  ["/companies/lg/finance", "기업 분석", undefined],
  ["/studio", "지원서 작성", "문서 홈"],
  ["/studio/resume", "지원서 작성", "경력기술서"],
  ["/studio/resume/write", "지원서 작성", "경력기술서"],
  ["/studio/documents", "지원서 작성", "문서 보관함"],
  ["/interview", "면접 준비", "면접 홈"],
  ["/interview/practice", "면접 준비", "AI 모의 면접"],
  ["/applications", "지원 관리", "지원 현황"],
  ["/applications/app-dara-toss-pm", "지원 관리", "공고별 지원 준비"],
  ["/applications/prepare", "지원 관리", "공고별 지원 준비"],
  ["/jobs/mail", "지원 관리", "공고별 지원 준비"], // 슬랙 단추가 여는 화면
  ["/applications/offers", "지원 관리", "처우 협의"],
  ["/applications/onboarding", "지원 관리", "입사 준비"],
  ["/inbox", "시그 레이더", undefined],
  ["/my/values", "더보기", "가치관 탐색"],
  ["/my/strengths", "더보기", "강점과 약점 분석"],
  ["/my/fortune", "더보기", "오늘의 면접 운세"],
  ["/dashboard", undefined, undefined],
  ["/settings", undefined, undefined],
  ["/demo", "시그 레이더", undefined],
];

it("경력기술서를 누르면 한 화면짜리 경력기술서가 바로 나온다", () => {
  expect(NAV_ITEMS.flatMap((x) => x.children ?? []).find((x) => x.label === "경력기술서")?.href).toBe("/studio/resume/write");
});

describe("상단 메뉴와 하위 탭", () => {
  it("상단 메뉴는 8개, 순서 고정", () => {
    expect(NAV_ITEMS.map((i) => i.label)).toEqual(["MY 커리어", "직무 탐색", "기업 분석", "지원서 작성", "면접 준비", "지원 관리", "시그 레이더", "더보기"]);
  });
  it.each(CASES)("%s → %s / %s", (path, top, child) => {
    const sec = navSection(path);
    expect(sec?.label).toBe(top);
    expect(sec ? navChild(path, sec)?.label : undefined).toBe(child);
  });
  it("하위 탭은 주소마다 정확히 하나만 켜진다", () => {
    for (const [path] of CASES) {
      // 메뉴판은 모든 상단 메뉴를 한꺼번에 펼치니, 다른 메뉴의 탭도 같이 켜지면 안 된다
      const hits = NAV_ITEMS.flatMap((x) => x.children ?? []).filter((c) => (c.match ? c.match.test(path) : path === c.href || path.startsWith(c.href + "/")));
      expect(hits.length).toBeLessThanOrEqual(1);
    }
  });
});

import { recordId, removeRecord, setSaved, upsertRecord, MAX_RECENT, type JobRecord } from "@/features/job-history";

describe("분석 기록", () => {
  const rec = (over: Partial<JobRecord>): JobRecord => ({ id: "x", kind: "custom", companyName: "A", title: "T", roleKey: "pm", segment: "경력", at: "2026-12-20T00:00:00Z", saved: false, requiredMet: 1, requiredTotal: 3, ...over });
  it("같은 JD 본문은 같은 기록 id (앞뒤 공백 무시)", () => {
    expect(recordId({ text: " JD 본문 " })).toBe(recordId({ text: "JD 본문" }));
    expect(recordId({ jobId: "lg-tvod" })).toBe("j-lg-tvod");
  });
  it("다시 분석하면 맨 위로 올라가고 저장 여부는 지킨다", () => {
    let list = upsertRecord([], rec({ id: "a" }));
    list = upsertRecord(list, rec({ id: "b" }));
    list = setSaved(list, "a", true);
    list = upsertRecord(list, { ...rec({ id: "a", title: "T2" }), saved: undefined });
    expect(list.map((r) => r.id)).toEqual(["a", "b"]);
    expect(list[0]).toMatchObject({ saved: true, title: "T2" });
  });
  it("저장 안 한 기록은 최근 30개만, 저장한 기록은 남는다", () => {
    let list = upsertRecord([], rec({ id: "keep", saved: true }));
    for (let i = 0; i < MAX_RECENT + 5; i++) list = upsertRecord(list, rec({ id: `r${i}` }));
    expect(list.filter((r) => !r.saved)).toHaveLength(MAX_RECENT);
    expect(list.some((r) => r.id === "keep")).toBe(true);
    expect(removeRecord(list, "keep").some((r) => r.id === "keep")).toBe(false);
  });
});
