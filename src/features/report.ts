/**
 * 기업 리포트 (기업 분석 → 리포트). 숫자는 금융감독원 DART, 글은 ChatGPT가 공시 원문을 읽고 쓴 것(src/features/dart).
 * DART에 없는 자료의 쪽은 만들지 않는다. 채용공고와 경력은 예제·본인 입력 자료다.
 */
import type { Company, JobVersion, Project } from "@/types";
import { COMPANIES } from "@/mocks/companies";
import { JOBS, currentVersion } from "@/mocks/jobs";
import { ROLES } from "@/mocks/roles";
import { dartSummary, eokText, filingUrl, mainStatement, NO_YEAR, pctText, quoteText, ratios, type DartCompany, type Point } from "@/features/dart/data";

export type RBlock = { t: "p"; v: string } | { t: "ul"; v: string[] } | { t: "table"; head: string[]; rows: (string | number)[][] } | { t: "kpi"; v: [string, string][] } | { t: "chart"; kind: "revenue" | "margin" | "segments" };
export interface RPage { id: string; no: number; section: string; title: string; blocks: RBlock[] }

const eok = (v: number | null) => (v === null ? "-" : Math.round(v));
const words = (text: string) => new Set(text.split(/[^가-힣A-Za-z0-9]+/).filter((w) => w.length > 1));
/** 어느 직무에나 나오는 말. 이것만 겹치면 관련 경험으로 보지 않는다 */
const COMMON = new Set(["설계", "분석", "역량", "경험", "경력", "기획", "운영", "관리", "협업", "기반", "업무", "능력", "이해", "활용", "소통", "성과"]);
/** 필요한 역량과 낱말이 가장 많이 겹치는 내 프로젝트. 겹치는 낱말이 없으면 없음 */
export function projectFor(need: string, projects: Project[]): Project | undefined {
  const wanted = [...words(need)].filter((w) => !COMMON.has(w));
  return projects.map((p) => { const text = [p.name, p.role, p.outcome, p.process, ...p.quantitative].join(" "); return { p, hit: wanted.filter((w) => text.includes(w)).length }; })
    .filter((x) => x.hit > 0).sort((a, b) => b.hit - a.hit)[0]?.p;
}

/** 로그인한 사람의 화면: 예제 공고와 이어 쓴 '채용 배경'을 뺀다. 공시와 재무로 쓴 나머지는 그대로다 */
export const withoutSampleJobs = (dart: DartCompany): DartCompany => (dart.note.hiring.length ? { ...dart, note: { ...dart.note, hiring: [] } } : dart);

export function buildReport(c: Company, dart: DartCompany, projects: Project[], posting?: JobVersion): RPage[] {
  const { note, profile, employees, segments, rnd, report, filings } = dart;
  const fs = mainStatement(dart.finance);
  const ys = fs.years; const y = ys.at(-1) ?? NO_YEAR; const p = ys.at(-2);
  const r = ratios(y, p);
  const jobs = JOBS.filter((j) => j.companyId === c.id);
  const read = dart.disclosures.filter((d) => filings[d.no]);
  const comps = COMPANIES.filter((x) => c.competitors.includes(x.id) && dartSummary(x.id));
  const points = (rows: Point[]): RBlock => ({ t: "table", head: ["내용", "근거 (공시 원문)"], rows: rows.map((x) => [x.text, quoteText(x.quote)]) });
  const total = segments?.rows.reduce((sum, s) => sum + s.values[0], 0) ?? 0;
  const pages: (Omit<RPage, "no"> | false)[] = [
    { id: "cover", section: "표지", title: `${c.name} 심층 리서치 리포트`, blocks: [{ t: "p", v: `자료 확인일 ${dart.fetchedAt}${ys.length ? ` · 재무 ${y.year}년 ${fs.basis} 기준` : ""}` }, { t: "p", v: "재무 숫자와 공시는 금융감독원 DART 자료이고, 분석 글은 ChatGPT가 공시 원문을 읽고 썼습니다. 투자 판단에 사용할 수 없습니다." }, ...(ys.length ? [{ t: "kpi" as const, v: [["매출액", eokText(y.revenue)], ["영업이익률", pctText(r.opMargin)], ["매출 성장률", pctText(r.growth, 1, true)], ["ROE", pctText(r.roe)]] as [string, string][] }] : [])] },
    { id: "s1", section: "기업 개요", title: "기업 개요", blocks: [{ t: "p", v: note.summary }, { t: "table", head: ["항목", "내용"], rows: ([["회사명", profile.corpName], ["대표이사", profile.ceo], ["설립일", profile.founded], ["본사", profile.address], ["임직원", employees ? `${employees.count.toLocaleString()}명 (${employees.year}년 말)` : ""], ["평균 연봉", employees?.salary ? `${employees.salary.toLocaleString()}만원 (${employees.year}년)` : ""], ["상장", profile.stockCode ? `${profile.market} ${profile.stockCode}` : profile.market]] as [string, string][]).filter(([, v]) => v) }] },
    { id: "s2", section: "비즈니스 모델", title: "비즈니스 모델", blocks: [{ t: "p", v: note.business }, ...(note.products.length ? [{ t: "ul" as const, v: note.products.map((x) => `주요 제품·서비스: ${x}`) }] : [])] },
    note.customers.length + note.regions.length > 0 && { id: "s4", section: "고객과 지역", title: "고객과 지역", blocks: [{ t: "table", head: ["구분", "보고서에 나온 이름"], rows: [["주요 고객", note.customers.join(", ")], ["국가·지역", note.regions.join(", ")]].filter(([, v]) => v) }] },
    ys.length > 0 && { id: "s5a", section: "재무 분석", title: "재무 분석 · 성장성", blocks: [{ t: "chart", kind: "revenue" }, { t: "table", head: ["연도", "매출액(억원)", "영업이익(억원)", "순이익(억원)"], rows: ys.map((x) => [String(x.year), eok(x.revenue), eok(x.operatingIncome), eok(x.netIncome)]) }] },
    ys.length > 0 && { id: "s5b", section: "재무 분석", title: "재무 분석 · 수익성과 안정성", blocks: [{ t: "chart", kind: "margin" }, { t: "table", head: ["연도", "영업이익률", "부채비율", "ROE"], rows: ys.map((x, i) => { const rr = ratios(x, ys[i - 1]); return [String(x.year), pctText(rr.opMargin), pctText(rr.debtRatio), pctText(rr.roe)]; }) }] },
    !!segments && { id: "s5c", section: "재무 분석", title: `재무 분석 · ${segments.kind}별 매출`, blocks: [{ t: "chart", kind: "segments" }, { t: "table", head: [segments.kind, ...[...segments.years].reverse().map((x) => `${x}(억원)`), `${segments.years[0]} 비중`], rows: segments.rows.map((s) => [s.name, ...[...s.values].reverse().map(eok), total ? pctText((s.values[0] / total) * 100) : "-"]) }] },
    rnd.length > 0 && { id: "s5d", section: "재무 분석", title: "재무 분석 · 연구개발비", blocks: [{ t: "table", head: ["연도", "연구개발비(억원)", "매출 대비"], rows: rnd.map((x) => { const rev = ys.find((v) => v.year === x.year)?.revenue; return [String(x.year), eok(x.value), rev ? pctText((x.value / rev) * 100) : "-"]; }) }] },
    !!note.market && { id: "s6", section: "산업 및 시장", title: "산업 및 시장", blocks: [{ t: "p", v: note.market }] },
    comps.length > 0 && { id: "s7", section: "경쟁사 분석", title: "경쟁사 분석", blocks: [{ t: "table", head: ["기업", "매출(억원)", "영업이익률", "성장률"], rows: [c, ...comps].map((x) => { const f = dartSummary(x.id)!.years; const last = f.at(-1)!; const rr = ratios(last, f.at(-2)); return [x.name, eok(last.revenue), pctText(rr.opMargin), pctText(rr.growth, 1, true)]; }) }, { t: "p", v: `${y.year}년 연결 재무제표 기준. 기업 검색에 있는 회사끼리만 비교합니다.` }] },
    note.strengths.length > 0 && { id: "s8", section: "강점과 약점", title: "강점과 약점", blocks: [points(note.strengths), ...(note.weaknesses.length ? [{ t: "p" as const, v: "약점" }, points(note.weaknesses)] : [])] },
    note.opportunities.length + note.threats.length > 0 && { id: "x1", section: "기회와 위협", title: "기회와 위협", blocks: [...(note.opportunities.length ? [points(note.opportunities)] : []), ...(note.threats.length ? [{ t: "p" as const, v: "위협" }, points(note.threats)] : [])] },
    note.risks.length > 0 && { id: "s9", section: "주요 리스크", title: "주요 리스크", blocks: [points(note.risks)] },
    note.strategy.length > 0 && { id: "s10", section: "미래 사업 전략", title: "미래 사업 전략", blocks: [points(note.strategy)] },
    note.hiring.length > 0 && { id: "s11", section: "채용 직무와의 연결", title: "채용 직무와의 연결", blocks: [{ t: "table", head: ["기업의 변화", "JD 요구 역량", "개인 지원 전략"], rows: note.hiring.map((h) => [h.change, `${h.need} (${h.job})`, h.strategy]) }, ...(posting ? [{ t: "p" as const, v: `선택한 예제 공고 · ${posting.title} · v${posting.version}` }, { t: "ul" as const, v: posting.required.map((requirement) => `필수 요건 · ${requirement.text}`) }] : [{ t: "ul" as const, v: jobs.map((j) => `예제 공고 · ${currentVersion(j).title} (${ROLES[j.roleKey].name})`) }])] },
    ...read.map((d, i) => ({ id: `d${i + 1}`, section: "최근 공시", title: d.title, blocks: [{ t: "p" as const, v: `${d.date} · ${filings[d.no].summary}` }, ...(filings[d.no].points.length ? [points(filings[d.no].points)] : []), ...(filings[d.no].interview.length ? [{ t: "ul" as const, v: filings[d.no].interview.map((x) => `면접 포인트 · ${x}`) }] : [])] })),
    note.hiring.length > 0 && { id: "x4", section: "지원자 기여 영역", title: "지원자가 기여할 수 있는 영역", blocks: [{ t: "ul", v: note.hiring.map((h) => { const mine = projectFor(h.need, projects); return `${h.need} — ${mine ? `근거: ${mine.name} (${mine.quantitative[0] ?? mine.outcome})` : "근거 경험 보완 필요"}`; }) }] },
    { id: "x5", section: "면접 인사이트", title: "면접에서 사용할 핵심 인사이트", blocks: [{ t: "ul", v: [...(ys.length ? [`${y.year}년 매출 ${pctText(r.growth, 1, true)}, 영업이익률 ${pctText(r.opMargin)}: 성장과 수익성을 함께 묻는 질문 대비`] : []), ...note.interview] }, ...(note.questions.length ? [{ t: "ul" as const, v: note.questions.map((x) => `역질문 · ${x}`) }] : [])] },
    { id: "src", section: "출처 목록", title: "출처 목록", blocks: [{ t: "ul", v: [...(report ? [`금융감독원 DART · ${report.title} · ${filingUrl(report.no)}`] : []), ...fs.sources.filter((s) => s.no !== report?.no).map((s) => `금융감독원 DART · ${s.title} · ${filingUrl(s.no)}`), ...read.filter((d) => d.no !== report?.no).map((d) => `금융감독원 DART · ${d.title} (${d.date}) · ${filingUrl(d.no)}`), ...(posting ? [`Stable Signal 예제 공고 · ${posting.title} · v${posting.version}`] : []), "사용자 내 경험 (본인 입력 데이터)"] }, { t: "p", v: "분석 글은 ChatGPT가 위 공시를 읽고 썼습니다. 원문에서 근거를 찾을 수 없는 문장은 뺐습니다." }] },
  ];
  return pages.filter((pg) => pg !== false).map((pg, i) => ({ ...pg, no: i + 1 }));
}

type ReportLine = { tag: "h2" | "h3" | "p" | "li"; text: string };
/** 노션에 넣을 줄. 노션 페이지 이름이 표지를 대신하고, 표는 한 줄씩 풀어 쓴다. 차트는 바로 아래 표에 같은 숫자가 있어서 뺀다 */
export function reportLines(pages: RPage[]): ReportLine[] {
  const li = (text: string): ReportLine => ({ tag: "li", text });
  const row = (head: string[], [first, ...rest]: string[]) =>
    rest.length === 1 ? (head[1].startsWith("근거") ? `${first} (근거: ${rest[0]})` : `${first}: ${rest[0]}`) : `${first}: ${rest.map((x, i) => `${head[i + 1]} ${x}`).join(" · ")}`;
  return pages.flatMap((pg) => [
    ...(pg.id === "cover" ? [] : [{ tag: "h2" as const, text: pg.title }]),
    ...pg.blocks.flatMap((b): ReportLine[] => b.t === "p" ? [{ tag: b.v === "약점" || b.v === "위협" ? "h3" : "p", text: b.v }]
      : b.t === "ul" ? b.v.map(li)
      : b.t === "table" ? b.rows.map((r) => li(row(b.head, r.map((x) => typeof x === "number" ? x.toLocaleString() : x))))
      : b.t === "kpi" ? [{ tag: "p", text: b.v.map(([k, v]) => `${k} ${v}`).join(" · ") }] : []),
  ]);
}
