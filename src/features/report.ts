import type { Company, JobVersion, Project } from "@/types";
import { FINANCIALS, ratios, COMPANIES } from "@/mocks/companies";
import { DISCLOSURES } from "@/mocks/disclosures";
import { JOBS, currentVersion } from "@/mocks/jobs";
import { ROLES } from "@/mocks/roles";

export type RBlock = { t: "p"; v: string } | { t: "ul"; v: string[] } | { t: "table"; head: string[]; rows: (string | number)[][] } | { t: "kpi"; v: [string, string][] } | { t: "chart"; kind: "revenue" | "margin" | "segments" };
export interface RPage { id: string; no: number; section: string; title: string; blocks: RBlock[] }

const pct = (v: number) => `${v >= 0 ? "" : ""}${v.toFixed(1)}%`;

export function buildReport(c: Company, projects: Project[], posting?: JobVersion): RPage[] {
  const fs = FINANCIALS[c.id];
  const ys = fs.years; const y = ys[4]; const p = ys[3];
  const r = ratios(y, p);
  const jobs = JOBS.filter((j) => j.companyId === c.id);
  const dis = DISCLOSURES.filter((d) => d.companyId === c.id);
  const comps = COMPANIES.filter((x) => c.competitors.includes(x.id));
  const pages: Omit<RPage, "no">[] = [
    { id: "cover", section: "표지", title: `${c.name} 심층 리서치 리포트`, blocks: [{ t: "p", v: `작성: Stable Signal 예시 리서치 · 기준일 ${fs.asOf}` }, { t: "p", v: "본 리포트의 재무·공시 수치는 실제 기업명을 사용한 가상 데이터입니다. 실제 실적이 아니며 투자 판단에 사용할 수 없습니다." }, { t: "kpi", v: [["매출액", `${y.revenue.toLocaleString()}억`], ["영업이익률", pct(r.opMargin)], ["매출 성장률", pct(r.growth)], ["ROE", pct(r.roe)]] }] },
    { id: "s1", section: "1. 기업 개요", title: "기업 개요", blocks: [{ t: "p", v: c.summary }, { t: "table", head: ["항목", "내용"], rows: [["설립", `${c.founded}년`], ["본사", c.hq], ["임직원", `${c.employees.toLocaleString()}명(가상)`], ["상장", c.ticker ? `${c.market} ${c.ticker}` : c.market]] }] },
    { id: "s2", section: "2. 비즈니스 모델", title: "비즈니스 모델", blocks: [{ t: "p", v: c.businessModel }, { t: "ul", v: c.segments.map((s) => `${s.name}: 매출 비중 약 ${(s.share * 100).toFixed(0)}% (2021 기준, 가상)`) }] },
    { id: "s3", section: "3. 주요 제품 및 서비스", title: "주요 제품 및 서비스", blocks: [{ t: "ul", v: c.products }] },
    { id: "s4", section: "4. 고객 분석", title: "고객 분석", blocks: [{ t: "ul", v: c.customers.map((x) => `${x} — 주요 매출원`) }, { t: "p", v: `주요 시장: ${c.markets.join(", ")}` }] },
    { id: "s5a", section: "5. 재무 분석", title: "재무 분석 ① 성장성", blocks: [{ t: "chart", kind: "revenue" }, { t: "table", head: ["연도", "매출액(억원)", "영업이익(억원)", "순이익(억원)"], rows: ys.map((x) => [x.year, x.revenue, x.operatingIncome, x.netIncome]) }] },
    { id: "s5b", section: "5. 재무 분석", title: "재무 분석 ② 수익성·안정성", blocks: [{ t: "chart", kind: "margin" }, { t: "table", head: ["연도", "영업이익률", "부채비율", "ROE"], rows: ys.map((x, i) => { const rr = ratios(x, ys[i - 1]); return [x.year, pct(rr.opMargin), pct(rr.debtRatio), pct(rr.roe)]; }) }] },
    { id: "s5c", section: "5. 재무 분석", title: "재무 분석 ③ 사업부", blocks: [{ t: "chart", kind: "segments" }, { t: "table", head: ["사업부", "2024(억원)", "2025(억원)", "성장률"], rows: y.segments.map((s) => { const ps = p.segments.find((x) => x.name === s.name)!; return [s.name, ps.revenue, s.revenue, pct(((s.revenue - ps.revenue) / ps.revenue) * 100)]; }) }] },
    { id: "s6", section: "6. 산업 및 시장 분석", title: "산업 및 시장", blocks: [{ t: "p", v: `${c.industry} 산업은 ${c.swot.o.join(", ")} 기회와 ${c.swot.t.join(", ")} 위협이 공존합니다(AI 추론).` }] },
    { id: "s7", section: "7. 경쟁사 분석", title: "경쟁사 분석", blocks: [{ t: "table", head: ["기업", "매출(억원)", "영업이익률", "성장률"], rows: [c, ...comps].map((x) => { const f = FINANCIALS[x.id]; const rr = ratios(f.years[4], f.years[3]); return [x.name, f.years[4].revenue, pct(rr.opMargin), pct(rr.growth)]; }) }, { t: "p", v: `정성 비교 대상: ${c.competitorNames.join(", ")}` }] },
    { id: "s8", section: "8. 경쟁우위", title: "경쟁우위", blocks: [{ t: "ul", v: c.moat }] },
    { id: "s9", section: "9. 최근 이슈 및 리스크", title: "최근 이슈 및 리스크", blocks: [{ t: "ul", v: c.risks }, { t: "ul", v: dis.slice(0, 3).map((d) => `${d.date} ${d.title} — ${d.summary}`) }] },
    { id: "s10", section: "10. 미래 사업 전략", title: "미래 사업 전략", blocks: [{ t: "ul", v: c.strategy }] },
    { id: "s11", section: "11. 채용 직무와의 연결", title: "채용 직무와의 연결", blocks: [{ t: "table", head: ["기업의 변화", "JD 요구 역량", "개인 지원 전략"], rows: c.hiringThemes.map((h) => [h.change, h.need, h.strategy]) }, ...(posting ? [{ t: "p" as const, v: `선택한 예시 공고 · ${posting.title} · v${posting.version}` }, { t: "ul" as const, v: posting.required.map((requirement) => `필수 요건 · ${requirement.text}`) }] : [{ t: "ul" as const, v: jobs.map((j) => `${currentVersion(j).title} (${ROLES[j.roleKey].name})`) }])] },
    { id: "x1", section: "부록 A. SWOT", title: "SWOT 분석", blocks: [{ t: "table", head: ["구분", "내용"], rows: [["Strengths", c.swot.s.join(", ")], ["Weaknesses", c.swot.w.join(", ")], ["Opportunities", c.swot.o.join(", ")], ["Threats", c.swot.t.join(", ")]] }] },
    { id: "x2", section: "부록 B. 사업부별 성장 동력", title: "사업부별 성장 동력", blocks: [{ t: "ul", v: y.segments.map((s) => `${s.name}: 매출 ${s.revenue.toLocaleString()}억원, 비중 ${((s.revenue / y.revenue) * 100).toFixed(1)}%`) }] },
    { id: "x3", section: "부록 C. 최근 전략 변화", title: "최근 전략 변화 (공시 기반)", blocks: [{ t: "ul", v: dis.map((d) => `${d.date} · ${d.type} · ${d.changes[0]}`) }] },
    { id: "x4", section: "부록 D. 지원자 기여 영역", title: "지원자가 기여할 수 있는 영역", blocks: [{ t: "ul", v: c.hiringThemes.map((h) => { const pr = projects.find((pp) => pp.competencies.some((cc) => h.need.includes("데이터") ? cc === "data" : h.need.includes("제휴") ? cc === "partnership" : cc === "finance")); return `${h.need} — ${pr ? `근거: ${pr.name} (${pr.quantitative[0] ?? pr.outcome})` : "근거 경험 보완 필요"}`; }) }] },
    { id: "x5", section: "부록 E. 면접 인사이트", title: "면접에서 사용할 핵심 인사이트", blocks: [{ t: "ul", v: [`매출 성장 ${pct(r.growth)} 대비 영업이익률 ${pct(r.opMargin)}: 성장보다 수익성의 질을 묻는 질문 대비`, `${c.strategy[0]}이(가) 지원 직무 KPI에 주는 영향`, `리스크 '${c.risks[0]}'에 대한 내 관점 1문장`, `${dis[0]?.title ?? "최근 공시"}를 활용한 역질문`] }] },
    { id: "src", section: "출처 목록", title: "출처 목록", blocks: [{ t: "ul", v: ["Stable Signal 기업 프로필 (예시)", `Stable Signal 가상 재무제표 · ${fs.basis} · 기준일 ${fs.asOf}`, ...(posting ? [`Stable Signal 예시 공고 · ${posting.title} · v${posting.version}`] : []), ...dis.map((d) => `가상 공시 예시: ${d.title} (${d.date}) — 실제 DART 링크 아님`), "사용자 내 경험 (본인 입력 데이터)"] }, { t: "p", v: "이 리포트에는 Stable Signal 시연용 자료와 등록한 경력 자료가 사용됐습니다." }] },
  ];
  return pages.map((pg, i) => ({ ...pg, no: i + 1 }));
}

export function reportToText(c: Company, pages: RPage[]) {
  return pages.map((pg) => [`## ${pg.no}. ${pg.title}`, ...pg.blocks.map((b) => b.t === "p" ? b.v : b.t === "ul" ? b.v.map((x) => `- ${x}`).join("\n") : b.t === "table" ? [b.head.join(" | "), ...b.rows.map((r) => r.join(" | "))].join("\n") : b.t === "kpi" ? b.v.map(([k, v]) => `${k}: ${v}`).join(" · ") : `[차트: ${b.kind}]`)].join("\n")).join("\n\n");
}
