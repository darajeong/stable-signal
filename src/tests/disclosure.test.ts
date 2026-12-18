import { describe, expect, it } from "vitest";
import { disclosureEvents, summarizePoints } from "@/features/backend/disclosure";
import type { BackendState } from "@/features/backend/client";

const BODY = `# 공시 면접 포인트: 신규시설투자등 (회원 데이터 플랫폼 구축)

## 공시 핵심 요약
- 회원 데이터 플랫폼을 구축합니다. [disclosures/D-001_related#5]

## 지원 직무와의 연결
- 지원 직무 "데이터 분석가 채용" ↔ 공시 "회원 데이터 플랫폼" [disclosures/D-001_related#5] (점수 4.27)

## 면접에서 쓸 포인트 3개
1. 공시의 "지표 체계" [disclosures/D-001_related#8] 내용을 들어 기여할 점을 말한다.
   - 연결할 내 경력 ("데이터 분석 경력"): 예시리테일 [U1/resume#1]
2. 두 번째 포인트 [disclosures/D-001_related#5]
3. 세 번째 포인트 [disclosures/D-001_related#6]
   - 연결할 내 경력: 근거 없음`;

describe("사건 4 공시 면접 포인트", () => {
  it("본문에서 제목·요약·연결·포인트를 꺼낸다", () => {
    const s = summarizePoints(BODY);
    expect(s.title).toBe("신규시설투자등 (회원 데이터 플랫폼 구축)");
    expect(s.summary).toHaveLength(1);
    expect(s.links[0]).toContain("데이터 분석가 채용");
    expect(s.points.map((p) => p.career)).toEqual(["연결할 내 경력 (\"데이터 분석 경력\"): 예시리테일 [U1/resume#1]", null, "연결할 내 경력: 근거 없음"]);
  });

  it("형식이 달라도 빈 값으로 돌려준다", () => {
    expect(summarizePoints("아무 글")).toEqual({ title: null, summary: [], links: [], points: [] });
  });

  it("공시 사건만 고른다", () => {
    const state = { events: [{ event_id: "DIS-D-001", event_type: "DISCLOSURE" }, { event_id: "JOB-001-v1" }] } as unknown as BackendState;
    expect(disclosureEvents(state).map((e) => e.event_id)).toEqual(["DIS-D-001"]);
    expect(disclosureEvents(null)).toEqual([]);
  });
});
