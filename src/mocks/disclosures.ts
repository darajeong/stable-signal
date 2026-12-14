import type { Disclosure, DisclosureType } from "@/types";
import { COMPANIES, FINANCIALS } from "./companies";

/**
 * 공시 예시는 모두 가상이다. 실제 DART 접수번호·원문 링크를 생성하지 않는다.
 * OpenDART 연동 시 DartService 구현체만 교체한다.
 */

const T: { type: DisclosureType; title: (n: string) => string; date: string; loc: string }[] = [
  { type: "사업보고서", title: () => "사업보고서 (2025.12)", date: "2026-03-14", loc: "II. 사업의 내용 > 1. 사업의 개요 / 2. 주요 제품 및 서비스" },
  { type: "분기보고서", title: () => "분기보고서 (2026.09)", date: "2026-11-13", loc: "III. 재무에 관한 사항 > 1. 요약재무정보" },
  { type: "반기보고서", title: () => "반기보고서 (2026.06)", date: "2026-08-14", loc: "II. 사업의 내용 > 7. 기타 참고사항" },
];

const EXTRA: Record<string, { type: DisclosureType; title: string; date: string; summary: string; seg: string; rel: string }[]> = {
  lg: [
    { type: "신규사업·투자", title: "타법인 주식 및 출자증권 취득결정 (콘텐츠 플랫폼, 가상)", date: "2026-10-02", summary: "FAST·TVOD 콘텐츠 수급을 위한 콘텐츠 플랫폼 지분 취득(가상 시나리오).", seg: "HE·MS(TV·플랫폼)", rel: "콘텐츠 파트너십 확대 → 제휴마케팅 수요 증가" },
    { type: "정정공시", title: "[기재정정] 분기보고서 (2026.09) — 부문별 매출 재분류(가상)", date: "2026-11-27", summary: "플랫폼 서비스 매출을 HE 부문 내 별도 항목으로 재분류(가상).", seg: "HE·MS(TV·플랫폼)", rel: "플랫폼 매출의 독립 관리 → KPI 책임 명확화" },
  ],
  samsung: [{ type: "주요경영사항", title: "시설투자 결정 (가상)", date: "2026-09-20", summary: "AI 메모리 생산 시설 투자(가상).", seg: "DS(반도체)", rel: "글로벌 사업 전략 직무의 투자 효과 분석 수요" }],
  naver: [{ type: "주요경영사항", title: "AI 사업 조직 개편 (가상)", date: "2026-10-15", summary: "생성형 AI 서비스 조직 통합(가상).", seg: "서치플랫폼", rel: "AI 서비스 기획자 수요" }],
  kakao: [{ type: "주요경영사항", title: "비핵심 계열사 정리 (가상)", date: "2026-08-30", summary: "핵심 사업 집중(가상).", seg: "포털·기타 플랫폼", rel: "톡비즈 마케팅 집중" }],
};

export const DISCLOSURES: Disclosure[] = [];
for (const co of COMPANIES) {
  const fs = FINANCIALS[co.id];
  const y = fs.years[4];
  const py = fs.years[3];
  const g = (((y.revenue - py.revenue) / py.revenue) * 100).toFixed(1);
  const om = ((y.operatingIncome / y.revenue) * 100).toFixed(1);
  T.forEach((t, i) => {
    const id = `dis-${co.id}-${i}`;
    const topSeg = [...y.segments].sort((a, b) => b.revenue - a.revenue)[0];
    DISCLOSURES.push({
      id, companyId: co.id, title: t.title(co.name), type: t.type, date: t.date, location: t.loc,
      changes: i === 0
        ? [`매출액 ${g}% 변동(전년 대비)`, `영업이익률 ${om}%`, `주요 전략: ${co.strategy[0]}`]
        : i === 1
          ? [`${topSeg.name} 부문 매출 비중 확대`, "판관비 중 연구개발비 비중 유지", "환율 영향 언급"]
          : ["신규 사업 진행 현황 업데이트", `${co.strategy[1] ?? co.strategy[0]} 관련 투자 언급`],
      summary: i === 0
        ? `${co.name}은 2025년 매출 ${Math.round(y.revenue).toLocaleString()}억원(가상), 영업이익률 ${om}%를 기록. ${co.summary}`
        : i === 1
          ? `3분기 누적 기준 ${topSeg.name}이 매출을 견인. 경영진은 ${co.strategy[0]}을 핵심 과제로 언급(가상).`
          : `상반기 ${co.strategy.join(", ")} 관련 진행 사항을 기재(가상).`,
      segment: topSeg.name,
      jobRelevance: co.hiringThemes[0]?.need ? `${co.hiringThemes[0].change} → '${co.hiringThemes[0].need}' 역량 수요와 연결` : "-",
      interviewPoints: [`${co.strategy[0]}이 지원 직무 KPI에 주는 영향`, `${co.risks[0]}에 대한 대응 방안`, `${topSeg.name} 부문 성장 동력`],
      prevId: i > 0 ? `dis-${co.id}-${i - 1}` : undefined,
      body: `【가상 공시 예시 — 실제 공시 원문이 아닙니다】\n\n${t.loc}\n\n1. 개요\n${co.summary}\n\n2. 사업 부문\n${y.segments.map((s) => `- ${s.name}: ${s.revenue.toLocaleString()}억원`).join("\n")}\n\n3. 경영 전략\n${co.strategy.map((s) => `- ${s}`).join("\n")}\n\n4. 위험 요인\n${co.risks.map((s) => `- ${s}`).join("\n")}`,
    });
  });
  (EXTRA[co.id] ?? []).forEach((e, i) => {
    DISCLOSURES.push({
      id: `dis-${co.id}-x${i}`, companyId: co.id, title: e.title, type: e.type, date: e.date, location: "주요사항보고서 본문(가상)",
      changes: [e.summary], summary: e.summary, segment: e.seg, jobRelevance: e.rel,
      interviewPoints: [`${e.title.split("(")[0].trim()}의 배경과 직무 연결`, "향후 1~2년 내 사업 영향"],
      body: `【가상 공시 예시 — 실제 공시 원문이 아닙니다】\n\n${e.title}\n\n${e.summary}\n\n관련 사업부: ${e.seg}`,
    });
  });
}
DISCLOSURES.sort((a, b) => b.date.localeCompare(a.date));
