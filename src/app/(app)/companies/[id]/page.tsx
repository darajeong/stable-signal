"use client";
import * as React from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowRight, ExternalLink, FileText, Lightbulb, ShieldAlert, Target } from "lucide-react";
import { COMPANIES } from "@/mocks/companies";
import { dartSummary, eokText, isSaved, filingUrl, NO_YEAR, pctText, quoteText, ratios, sourceLine, type Point } from "@/features/dart/data";
import { rememberCompany } from "@/features/dart/cards";
import { statementOf, useCompany } from "@/features/dart/use-dart";
import { latestVersion } from "@/features/agent/engine";
import { withJob } from "@/features/job-journey";
import { JOBS, currentVersion } from "@/mocks/jobs";
import { withoutSampleJobs } from "@/features/report";
import { useData, useUserData } from "@/stores/data";
import { CompanyWait, ReadReport } from "@/components/companies/company-gate";
import { CompanyHeader } from "@/components/companies/company-header";
import { AiBadge, JumpBar, Sec, SrcBadge, type SecDef } from "@/components/jobs/sections";
import { CompanyNextStepFor } from "@/components/journey/journey";
import { MarginLine, MetricBar, RevenueOpCombo, RndBar, SegmentGrowth, SegmentStack, segmentGrowth, CashFlowChart } from "@/components/companies/fin-charts";
import { Badge, Card, CardHeader, CompanyMark, InferBadge, SourceBadge, Stat } from "@/components/ui/primitives";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { Button } from "@/components/ui/button";
import { Sig } from "@/components/brand/sig";
import { cn, fmtDate, pctChange } from "@/lib/utils";
import { compLabel } from "@/mocks/competencies";

/** AI가 쓴 한 줄과 근거가 된 공시 원문 */
function Points({ rows }: { rows: Point[] }) {
  return <ul className="mt-2 space-y-2.5 text-[14px]">{rows.map((x) => <li key={x.text}>• {x.text}<div className="mt-0.5 line-clamp-2 pl-3 text-[12px] leading-relaxed text-muted" title={quoteText(x.quote)}>&ldquo;{quoteText(x.quote)}&rdquo;</div></li>)}</ul>;
}

export default function CompanyPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}

function Inner() {
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const { d, mine } = useUserData();
  const state = useCompany(id);
  const { c, data: dart, live } = state;
  const [theme, setTheme] = React.useState<number | null>(null);
  // 찾아서 연 회사는 기업 검색 목록에 카드로 남긴다
  const update = useData((s) => s.update);
  const settled = c && dart && !isSaved(c.id) ? dart : null;
  React.useEffect(() => {
    if (c && settled) update((dd) => { const next = rememberCompany(dd.foundCompanies, c, settled); return next === dd.foundCompanies ? {} : { foundCompanies: next }; });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- c와 settled는 그릴 때마다 새로 만들어진다. 내용이 바뀔 때만 적는다
  }, [c?.id, settled?.fetchedAt, settled?.noted, update]);
  if (!c || !dart) return <CompanyWait state={state} />;
  const { note, noted, profile, employees, segments, rnd, report } = mine ? withoutSampleJobs(dart) : dart;
  const fs = statementOf(dart), hasFs = fs.years.length > 0;
  const y = fs.years.at(-1) ?? NO_YEAR, p = fs.years.at(-2);
  const r = ratios(y, p), pr = p && ratios(p, fs.years.at(-3));
  const src = sourceLine(fs);
  const reportSrc = `자료 출처 · 금융감독원 DART ${report?.title ?? ""}`;
  const dis = dart.disclosures;
  const jobs = mine ? [] : JOBS.filter((j) => j.companyId === c.id);
  const comps = COMPANIES.filter((x) => c.competitors.includes(x.id) && dartSummary(x.id));
  const growth = segments && segments.years.length > 1 ? segmentGrowth(segments) : [];
  const gap = (a: number | null, b?: number | null) => (a === null || b === null || b === undefined ? undefined : a - b);
  const change = (key: "revenue" | "operatingIncome" | "netIncome" | "totalAssets") => { const now = y[key], before = p?.[key]; return typeof now === "number" && typeof before === "number" ? pctChange(now, before) : undefined; };
  const kpis: [string, string, number | undefined][] = [
    ["매출액", eokText(y.revenue), change("revenue")],
    ["영업이익", eokText(y.operatingIncome), change("operatingIncome")],
    ["당기순이익", eokText(y.netIncome), change("netIncome")],
    ["영업이익률", pctText(r.opMargin), gap(r.opMargin, pr?.opMargin)],
    ["매출 성장률", pctText(r.growth, 1, true), undefined],
    ["자산총계", eokText(y.totalAssets), change("totalAssets")],
    ["부채비율", pctText(r.debtRatio, 0), gap(r.debtRatio, pr?.debtRatio)],
    ["ROE", pctText(r.roe), gap(r.roe, pr?.roe)],
  ];
  const facts: [string, string][] = ([
    ["회사명", profile.corpName], ["업종", profile.industry ?? ""], ["종목코드", profile.stockCode ? `${profile.market} ${profile.stockCode}` : profile.market], ["설립일", profile.founded && fmtDate(profile.founded)], ["대표이사", profile.ceo],
    ["임직원 수", employees ? `${employees.count.toLocaleString()}명 (${employees.year}년 말)` : ""], ["평균 연봉", employees?.salary ? `${employees.salary.toLocaleString()}만원 (${employees.year}년)` : ""],
    ["본사", profile.address], ["주요 제품·서비스", note.products.join(", ")], ["주요 고객", note.customers.join(", ")], ["주요 국가·지역", note.regions.join(", ")], ["비즈니스 모델", note.business],
  ] as [string, string][]).filter(([, v]) => v);
  const dartBadge = <SrcBadge label="DART 자료" title="금융감독원 DART에 올라온 자료를 그대로 정리했어요" />;
  const aiBadge = <AiBadge title="ChatGPT가 공시를 읽고 해석·추론한 내용이에요" />;
  const sections: (SecDef & { show?: boolean })[] = [
    { id: "overview", label: "한눈에 보기", badge: <>{dartBadge}{aiBadge}</>, desc: "회사 소개 · 최근 공시 · 핵심 재무 숫자" },
    { id: "fin", label: "재무 요약", badge: dartBadge, desc: "최근 5개년 매출액과 영업이익", show: hasFs },
    { id: "seg", label: segments?.kind === "서비스" ? "서비스별 매출" : "사업부", badge: dartBadge, desc: "어디에서 얼마나 버는지", show: !!segments },
    { id: "growth", label: "성장성", badge: dartBadge, desc: "매출과 영업이익이 해마다 어떻게 달라졌는지", show: hasFs },
    { id: "profit", label: "수익성", badge: dartBadge, desc: "매출에서 얼마를 이익으로 남기는지", show: hasFs },
    { id: "cf", label: "현금흐름", badge: dartBadge, desc: "실제로 들어오고 나간 돈", show: hasFs },
    { id: "dis", label: "공시 목록", badge: dartBadge, desc: "최근에 올라온 공시부터 보여 드려요", show: dis.length > 0 },
    { id: "comp", label: "경쟁사", badge: dartBadge, desc: "같은 기준으로 나란히 비교한 숫자", show: comps.length > 0 },
    { id: "strategy", label: "사업 전략", badge: aiBadge, desc: "강점 · 약점 · 기회 · 위협과 앞으로의 방향" },
    { id: "recruit", label: "채용 인사이트", badge: aiBadge, desc: note.hiring.length ? "기업의 변화와 채용공고, 내 경험을 연결한 해석" : "면접에서 꺼낼 이야기와 역질문", show: note.hiring.length + note.interview.length > 0 },
    { id: "report", label: "리포트 보기", desc: "위 내용을 한 번에 읽는 문서", show: !!noted },
  ];
  const items = sections.filter((x) => x.show !== false); // DART에 자료가 없으면 메뉴를 뺀다
  const sec = (key: string) => sections.find((x) => x.id === key)!;
  const ht = theme !== null ? note.hiring[theme] : null;
  const selectedJob = jobs.find((j) => j.id === sp.get("job"));
  const evidenceJob = jobs.find((j) => j.title === ht?.job) ?? selectedJob ?? jobs[0];
  const required = evidenceJob ? (latestVersion(d, evidenceJob.id) ?? currentVersion(evidenceJob)).required : [];
  const evidence = ht ? [...new Set([...required.filter((rq) => rq.competencies.some((cc) => ht.need.includes(compLabel(cc).slice(0, 2)))), ...required])].slice(0, 3) : [];
  const relatedProject = ht ? d.projects.find((pp) => (ht.need.includes("제휴") && pp.competencies.includes("partnership")) || (ht.need.includes("데이터") && pp.competencies.includes("data")) || (ht.need.includes("성과") && pp.competencies.includes("finance")) || pp.competencies.includes("strategy")) : null;

  return (
    <div>
      <CompanyHeader c={c} at={dart.fetchedAt} live={live} />
      <JumpBar items={items} start={sp.get("tab")} className="-mt-4" />
      <div className="space-y-12 pt-6">
        <Sec s={sec("overview")}>
          <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
            <Card className="p-6">
              {noted && report ? <>
                <p className="text-[16px] leading-relaxed">{note.summary}</p>
                <p className="mt-2 text-xs text-muted">자료 출처 · DART 기업개황, <a href={filingUrl(report.no)} target="_blank" rel="noreferrer" className="text-primary hover:underline">{report.title}</a> · 소개와 비즈니스 모델은 ChatGPT가 보고서를 읽고 정리했어요.</p>
              </> : <><ReadReport state={state} dart={dart} /><p className="mt-3 text-xs text-muted">자료 출처 · DART 기업개황</p></>}
              <dl className="mt-5 grid gap-x-6 gap-y-3 text-[13px] sm:grid-cols-2">
                {facts.map(([k, v]) => <div key={k} className="grid grid-cols-[100px_1fr] gap-2"><dt className="text-muted">{k}</dt><dd className="min-w-0 break-words">{v}</dd></div>)}
              </dl>
            </Card>
            <Card>
              <CardHeader title="최근 공시" action={<Link href={withJob(`/companies/${c.id}/disclosures`, selectedJob?.id)} className="text-[13px] text-primary">전체</Link>} />
              {!dis.length && <p className="border-t border-border px-5 py-4 text-[13px] text-muted">최근 2년 안에 올라온 공시가 없어요.</p>}
              <ul className="divide-y divide-border border-t border-border">{dis.slice(0, 5).map((x) => <li key={x.no}><Link href={withJob(`/companies/${c.id}/disclosures?id=${x.no}`, selectedJob?.id)} className="block px-5 py-3 hover:bg-surface-2/50"><div className="flex items-center gap-2"><Badge size="sm">{x.kind}</Badge><span className="num text-[12px] text-muted">{fmtDate(x.date)}</span></div><div className="mt-1 text-[14px] font-medium">{x.title}</div></Link></li>)}</ul>
            </Card>
          </div>
          {hasFs ? <><Card className="mt-4 grid grid-cols-2 gap-px overflow-hidden bg-border p-0 md:grid-cols-4">
            {kpis.map(([l, v, t]) => <div key={l} className="bg-surface p-5"><Stat label={`${l} · ${y.year}`} value={v} trend={t} trendUnit={/률|비율|ROE/.test(l) ? "%p" : "%"} sub="전년 대비" /></div>)}
          </Card>
          <p className="mt-2 text-[11px] text-muted">{src}</p></> : <p className="mt-4 rounded-[12px] bg-surface-2 px-4 py-3 text-[14px] text-fg-2">DART에서 이 회사의 재무제표 숫자를 읽지 못했어요. 숫자를 짐작해서 채우지 않고 비워 두었어요.{report && <> <a href={filingUrl(report.no)} target="_blank" rel="noreferrer" className="text-primary hover:underline">{report.title} 원문 보기</a></>}</p>}
        </Sec>

        {hasFs && <Sec s={sec("fin")}>
          <div className="grid gap-4 lg:grid-cols-2"><MetricBar id={c.id} fs={fs} k="revenue" period="annual" years={5} unit="억원" title="최근 5개년 매출액" source={src} /><MetricBar id={c.id} fs={fs} k="operatingIncome" period="annual" years={5} unit="억원" title="최근 5개년 영업이익" color="var(--chart-3)" source={src} /></div>
          <div className="mt-4 flex justify-end"><Link href={withJob(`/companies/${c.id}/finance`, selectedJob?.id)}><Button variant="secondary" size="sm">재무 분석 전체 보기 ({fs.quarters.length ? "분기·재무제표" : "재무제표"})<ArrowRight /></Button></Link></div>
        </Sec>}
        {segments && <Sec s={sec("seg")}><div className="grid gap-4 lg:grid-cols-2"><SegmentStack id={c.id} segments={segments} source={reportSrc} />{growth.length > 0 && <SegmentGrowth id={c.id} segments={segments} source={reportSrc} />}</div></Sec>}
        {hasFs && <Sec s={sec("growth")}><div className={cn("grid gap-4", growth.length > 0 && "lg:grid-cols-2")}><RevenueOpCombo id={c.id} fs={fs} years={5} unit="억원" period="annual" source={src} />{growth.length > 0 && <Card className="p-6"><div className="text-[15px] font-semibold">{segments!.kind}별 비중과 성장률</div><ul className="mt-3 space-y-3">{growth.map((s) => <li key={s.name} className="flex items-center gap-3 text-[14px]"><span className="flex-1">{s.name}</span><span className="num text-muted">{s.share.toFixed(0)}%</span><span className={cn("num w-16 text-right font-semibold", (s.growth ?? 0) >= 0 ? "text-success" : "text-error")}>{pctText(s.growth, 1, true)}</span></li>)}</ul><p className="mt-5 text-[12px] text-muted">{segments!.years[0]}년 매출 비중과 전년 대비 성장률 · {reportSrc}</p></Card>}</div></Sec>}
        {hasFs && <Sec s={sec("profit")}><div className={cn("grid gap-4", rnd.length > 1 && "lg:grid-cols-2")}><MarginLine id={c.id} fs={fs} years={5} source={src} />{rnd.length > 1 && <RndBar id={c.id} rnd={rnd} unit="억원" source={reportSrc} />}</div></Sec>}
        {hasFs && <Sec s={sec("cf")}><div className="grid gap-4 lg:grid-cols-2"><CashFlowChart id={c.id} fs={fs} years={5} unit="억원" source={src} /><Card className="p-6"><div className="text-[15px] font-semibold">잉여현금흐름 (FCF)</div><ul className="mt-3 space-y-2">{fs.years.map((x) => { const f = ratios(x).fcf; return <li key={x.year} className="flex justify-between text-[14px]"><span className="text-muted">{x.year}</span><span className={cn("num font-semibold", (f ?? 0) < 0 && "text-error")}>{eokText(f)}</span></li>; })}</ul><p className="mt-4 text-[12px] text-muted">FCF = 영업활동현금흐름 − 유형자산 취득(CAPEX)</p></Card></div></Sec>}
        {dis.length > 0 && <Sec s={sec("dis")}><Card><ul className="divide-y divide-border">{dis.slice(0, 30).map((x) => <li key={x.no} className="flex flex-wrap items-center gap-3 px-5 py-3.5"><Badge size="sm">{x.kind}</Badge><Link href={withJob(`/companies/${c.id}/disclosures?id=${x.no}`, selectedJob?.id)} className="flex-1 text-[14px] font-medium hover:text-primary">{x.title}</Link><a href={filingUrl(x.no)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12px] text-primary hover:underline">DART 원문<ExternalLink className="size-3" /></a><span className="num text-[12px] text-muted">{fmtDate(x.date)}</span></li>)}</ul>{dis.length > 30 && <Link href={withJob(`/companies/${c.id}/disclosures`, selectedJob?.id)} className="block border-t border-border px-5 py-3 text-[13px] text-primary">공시 분석에서 {dis.length}건 모두 보기</Link>}</Card></Sec>}
        {comps.length > 0 && <Sec s={sec("comp")}>
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-[13px]">
              <thead><tr className="border-b border-border text-left text-[12px] text-muted"><th className="px-5 py-3 font-medium">기업</th><th className="px-3 py-3 font-medium">매출(억원)</th><th className="px-3 py-3 font-medium">성장률</th><th className="px-3 py-3 font-medium">영업이익률</th><th className="px-3 py-3 font-medium">부채비율</th><th className="px-3 py-3 font-medium">ROE</th></tr></thead>
              <tbody>{[c, ...comps].map((x) => { const f = dartSummary(x.id)!.years; const last = f.at(-1)!; const rr = ratios(last, f.at(-2)); return <tr key={x.id} className={cn("border-b border-border last:border-0", x.id === c.id && "bg-primary-surface/40")}><td className="px-5 py-3"><div className="flex items-center gap-2 font-medium"><CompanyMark name={x.name} color={x.color} size={24} className="rounded-[6px]" />{x.name}</div></td><td className="num px-3 py-3">{Math.round(last.revenue).toLocaleString()}</td><td className="num px-3 py-3">{pctText(rr.growth, 1, true)}</td><td className="num px-3 py-3">{pctText(rr.opMargin)}</td><td className="num px-3 py-3">{pctText(rr.debtRatio, 0)}</td><td className="num px-3 py-3">{pctText(rr.roe)}</td></tr>; })}</tbody>
            </table>
            <div className="border-t border-border px-5 py-3 text-[12px] text-muted">{y.year}년 연결 재무제표 기준 · 금융감독원 DART · 기업 검색에 있는 회사끼리만 비교해요.</div>
          </Card>
        </Sec>}
        <Sec s={sec("strategy")}>
          {!noted || !report ? <ReadReport state={state} dart={dart} /> : <>
          <p className="mb-4 flex flex-wrap items-center gap-2 rounded-[12px] bg-primary-surface/50 px-4 py-3 text-[13px] text-fg-2"><InferBadge />ChatGPT가 <a href={filingUrl(report.no)} target="_blank" rel="noreferrer" className="text-primary hover:underline">{report.title}</a>를 읽고 정리했어요. 회색 글은 근거가 된 원문이에요.</p>
          <div className="grid gap-4 md:grid-cols-2">
            {([["강점", note.strengths, "text-success"], ["약점", note.weaknesses, "text-error"], ["기회", note.opportunities, "text-info"], ["위협", note.threats, "text-warning"]] as const).map(([k, v, col]) => <Card key={k} className="p-5"><div className={cn("text-[13px] font-semibold", col)}>{k}</div><Points rows={v} /></Card>)}
            <Card className="p-5"><div className="flex items-center gap-2 text-[14px] font-semibold"><Target className="size-4 text-primary" />미래 사업 전략</div><Points rows={note.strategy} /></Card>
            <Card className="p-5"><div className="flex items-center gap-2 text-[14px] font-semibold"><ShieldAlert className="size-4 text-warning" />주요 리스크</div><Points rows={note.risks} /></Card>
          </div>
          </>}
        </Sec>
        {note.hiring.length + note.interview.length > 0 && <Sec s={sec("recruit")}>
          {note.hiring.length > 0 && <>
          <div className="mb-4"><div className="flex items-center gap-2 text-[16px] font-semibold tracking-tight">이 회사는 왜 지금 채용할까?<InferBadge /></div><p className="mt-1 text-[14px] text-fg-2">ChatGPT가 {report?.title}와 예제 채용공고를 연결한 해석이에요. 행을 선택하면 근거가 된 공시 원문, 채용공고 문구, 내 경력 자료를 함께 보여드려요.</p></div>
          <Card className="overflow-hidden">
            <table className="w-full text-[14px]">
              <thead><tr className="border-b border-border bg-surface-2/60 text-left text-[12px] text-muted"><th className="px-5 py-2.5 font-medium">기업의 변화 <span className="font-normal">· 공시 근거</span></th><th className="px-3 py-2.5 font-medium">JD 요구 역량 <span className="font-normal">· 공고 근거</span></th><th className="px-3 py-2.5 font-medium">개인 지원 전략 <span className="font-normal text-primary">· AI 추론</span></th><th className="w-10" /></tr></thead>
              <tbody>{note.hiring.map((h, i) => <tr key={h.job} onClick={() => setTheme(i)} className="cursor-pointer border-b border-border last:border-0 hover:bg-primary-surface/40"><td className="px-5 py-4 font-medium">{h.change}</td><td className="px-3 py-4">{h.need}<div className="mt-0.5 text-[12px] text-muted">{h.job}</div></td><td className="px-3 py-4 text-fg-2">{h.strategy}</td><td className="pr-4"><ArrowRight className="size-4 text-muted" /></td></tr>)}</tbody>
            </table>
          </Card>
          </>}
          <div className={cn("grid gap-4 lg:grid-cols-2", note.hiring.length > 0 && "mt-6")}>
            {note.hiring.length > 0 && <Card className="p-5"><div className="flex items-center gap-2 text-[14px] font-semibold"><Lightbulb className="size-4 text-warning" />지원자가 기여할 수 있는 영역<InferBadge /></div><ul className="mt-2 space-y-1.5 text-[14px]">{note.hiring.map((h) => <li key={h.job}>• {h.need} — {h.strategy}</li>)}</ul></Card>}
            <Card className="p-5"><div className="flex items-center gap-2 text-[14px] font-semibold">면접에서 사용할 핵심 인사이트<InferBadge /></div><ul className="mt-2 space-y-1.5 text-[14px]"><li>• {y.year}년 매출 {pctText(r.growth, 1, true)}, 영업이익률 {pctText(r.opMargin)}</li>{note.interview.map((x) => <li key={x}>• {x}</li>)}</ul></Card>
            {!note.hiring.length && note.questions.length > 0 && <Card className="p-5"><div className="flex items-center gap-2 text-[14px] font-semibold"><Lightbulb className="size-4 text-warning" />면접 끝에 할 역질문<InferBadge /></div><ul className="mt-2 space-y-1.5 text-[14px]">{note.questions.map((x) => <li key={x}>• {x}</li>)}</ul></Card>}
          </div>
          <Dialog open={!!ht} onOpenChange={(o) => !o && setTheme(null)}>
            {ht && <DialogContent title={ht.change} desc="세 가지 근거를 나란히 확인해요" size="xl">
              <div className="grid gap-4 md:grid-cols-3">
                <div className="rounded-[12px] border border-border p-4"><div className="mb-2 flex items-center gap-2 text-[12px] font-semibold text-muted"><FileText className="size-3.5" />공시 원문 <SourceBadge label="DART" /></div><div className="text-[13px] text-fg-2">&ldquo;{quoteText(ht.quote)}&rdquo;</div>{report && <a href={filingUrl(report.no)} target="_blank" rel="noreferrer" className="mt-2 inline-block text-[12px] text-primary hover:underline">{report.title}</a>}</div>
                <div className="rounded-[12px] border border-border p-4"><div className="mb-2 text-[12px] font-semibold text-muted">채용공고 문구{evidenceJob && ` · ${evidenceJob.title}`}</div>{evidenceJob && <ul className="space-y-1.5 text-[13px]">{evidence.map((rq) => <li key={rq.id} className="rounded bg-primary-surface px-1.5 py-0.5">&ldquo;{rq.text}&rdquo;</li>)}</ul>}</div>
                <div className="rounded-[12px] border border-border p-4"><div className="mb-2 text-[12px] font-semibold text-muted">내 경력 자료</div>{relatedProject ? <><div className="text-[14px] font-semibold">{relatedProject.name}</div><p className="mt-1 text-[13px] text-fg-2">{relatedProject.process}</p><div className="mt-2 text-[13px] font-medium text-success">{relatedProject.quantitative[0]}</div></> : <div className="text-[13px] text-muted">연결되는 경험이 없어요.</div>}</div>
              </div>
            </DialogContent>}
          </Dialog>
        </Sec>}
        {noted && <Sec s={sec("report")}><Card className="flex flex-col items-start gap-4 p-8 md:flex-row md:items-center"><Sig size={56} mood="working" /><div className="flex-1"><div className="text-[17px] font-semibold">{c.name} 심층 리서치 리포트</div><p className="mt-1 text-[14px] text-fg-2">3분 요약부터 심층 리포트까지. PDF 다운로드와 Notion 내보내기를 지원해요.</p></div><Link href={withJob(`/companies/${c.id}/report`, selectedJob?.id)}><Button>리포트 열기<ArrowRight /></Button></Link></Card></Sec>}
      </div>
      <CompanyNextStepFor companyId={c.id} name={c.name} />
    </div>
  );
}
