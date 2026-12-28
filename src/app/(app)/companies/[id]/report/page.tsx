"use client";
import * as React from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import type { Company } from "@/types";
import { Bookmark, BookmarkCheck, ChevronLeft, ChevronRight, Download, NotebookPen, Search } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { eokText, filingUrl, NO_YEAR, pctText, ratios, shortWon, type DartCompany } from "@/features/dart/data";
import { statementOf, useCompany } from "@/features/dart/use-dart";
import { useUserData } from "@/stores/data";
import { buildReport, reportLines, withoutSampleJobs, type RBlock, type RPage } from "@/features/report";
import { CompanyWait, ReadReport } from "@/components/companies/company-gate";
import { CompanyHeader } from "@/components/companies/company-header";
import { CompanyNextStepFor, useJourney } from "@/components/journey/journey";
import { Badge, Card, Input, Segmented, InferBadge, SourceBadge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { NotionSend } from "@/components/career/notion-send";
import { SERIES, axisProps, gridProps } from "@/components/charts/chart-kit";
import { exportPdf } from "@/lib/export";
import { scheduledInterviews } from "@/features/agent/preparation";
import { seoulDay, shiftDemoDate } from "@/lib/schedule";
import { cn, fmtDate } from "@/lib/utils";
import { toast } from "sonner";

type Mode = "3min" | "brief" | "detail" | "deep";

function Block({ b, dart, highlight }: { b: RBlock; dart: DartCompany; highlight?: string }) {
  const hl = (s: string) => {
    if (!highlight) return s;
    const i = s.toLowerCase().indexOf(highlight.toLowerCase());
    if (i < 0) return s;
    return <>{s.slice(0, i)}<mark className="rounded bg-warning-surface px-0.5 text-fg">{s.slice(i, i + highlight.length)}</mark>{s.slice(i + highlight.length)}</>;
  };
  if (b.t === "p") return <p className="text-[14px] leading-relaxed text-fg-2">{hl(b.v)}</p>;
  if (b.t === "ul") return <ul className="space-y-1.5 text-[14px]">{b.v.map((x) => <li key={x} className="flex gap-2"><span className="mt-2 size-1 shrink-0 rounded-full bg-fg-2" /><span>{hl(x)}</span></li>)}</ul>;
  if (b.t === "kpi") return <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{b.v.map(([k, v]) => <div key={k} className="rounded-[10px] border border-border p-3"><div className="text-[11px] text-muted">{k}</div><div className="num mt-1 text-[18px] font-bold">{v}</div></div>)}</div>;
  if (b.t === "table") return <div className="overflow-x-auto"><table className="w-full text-[13px]"><thead><tr>{b.head.map((h) => <th key={h} className="border-b border-border py-2 pr-3 text-left font-medium text-muted">{h}</th>)}</tr></thead><tbody>{b.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={cn("border-b border-border py-2 pr-3", typeof c === "number" && "num")}>{typeof c === "number" ? c.toLocaleString() : hl(String(c))}</td>)}</tr>)}</tbody></table></div>;
  const parts = (dart.segments?.rows ?? []).filter((s) => s.values.some((v) => v > 0));
  const data = b.kind === "segments"
    ? (dart.segments?.years ?? []).map((year, k) => ({ label: String(year), ...Object.fromEntries(parts.map((s) => [s.name, Math.max(0, Math.round(s.values[k]))])) })).reverse()
    : statementOf(dart).years.map((y) => ({ label: String(y.year), 매출액: Math.round(y.revenue), 영업이익률: Number((ratios(y).opMargin ?? 0).toFixed(1)) }));
  return (
    <div className="h-[200px]">
      <ResponsiveContainer>
        {b.kind === "margin" ? (
          <LineChart data={data}><CartesianGrid {...gridProps} /><XAxis dataKey="label" {...axisProps} /><YAxis {...axisProps} unit="%" width={40} /><Line dataKey="영업이익률" stroke={SERIES[0]} strokeWidth={2} dot={{ r: 4 }} isAnimationActive={false} /></LineChart>
        ) : b.kind === "segments" ? (
          <BarChart data={data}><CartesianGrid {...gridProps} /><XAxis dataKey="label" {...axisProps} /><YAxis {...axisProps} width={64} />{parts.map((s, i) => <Bar key={s.name} dataKey={s.name} stackId="a" fill={SERIES[i] ?? "var(--chart-5)"} stroke="var(--surface)" strokeWidth={2} isAnimationActive={false} />)}</BarChart>
        ) : (
          <BarChart data={data}><CartesianGrid {...gridProps} /><XAxis dataKey="label" {...axisProps} /><YAxis {...axisProps} width={64} /><Bar dataKey="매출액" fill={SERIES[0]} radius={[4, 4, 0, 0]} isAnimationActive={false} /></BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

function PageView({ pg, dart, highlight }: { pg: RPage; dart: DartCompany; highlight?: string }) {
  return (
    <article className="space-y-4">
      <div className="flex items-center justify-between text-[12px] text-muted"><span>{pg.section}</span><span className="num">p.{pg.no}</span></div>
      <h2 className="text-[22px] font-bold tracking-tight">{pg.title}</h2>
      {pg.blocks.map((b, i) => <Block key={i} b={b} dart={dart} highlight={highlight} />)}
    </article>
  );
}

export default function ReportPage() {
  return <React.Suspense><ReportRoute /></React.Suspense>;
}

function ReportRoute() {
  const sp = useSearchParams();
  return <ReportInner key={sp.toString()} />;
}

function ReportInner() {
  const { id } = useParams<{ id: string }>();
  const state = useCompany(id);
  const { c, data: dart, live } = state;
  if (!c || !dart) return <CompanyWait state={state} />;
  if (!dart.noted) return (
    <div>
      <CompanyHeader c={c} at={dart.fetchedAt} live={live} />
      <Card className="p-6">
        <h2 className="text-[17px] font-semibold">아직 리포트가 없어요</h2>
        <p className="mt-1 mb-4 text-[14px] text-fg-2">보고서를 정리하면 3분 요약, 면접 전날 1페이지, 심층 리포트를 볼 수 있어요. 한 번 정리하면 다음부터는 바로 열려요.</p>
        <ReadReport state={state} dart={dart} />
      </Card>
    </div>
  );
  return <Report c={c} dart={dart} live={live} />;
}

/** 이 화면은 자료를 받은 뒤 브라우저에서만 그려져서 바로 읽어도 된다 */
function readMarks(key: string): string[] {
  try { return JSON.parse(localStorage.getItem(key) ?? "[]") as string[]; } catch { return []; }
}

function Report({ c, dart, live }: { c: Company; dart: DartCompany; live: boolean }) {
  const sp = useSearchParams();
  const id = c.id;
  const { d, mine } = useUserData();
  const journey = useJourney();
  const [mode, setMode] = React.useState<Mode>(sp.get("mode") === "brief" ? "brief" : "deep");
  const [page, setPage] = React.useState(0);
  const [q, setQ] = React.useState("");
  const [marked, setMarked] = React.useState<{ key: string; ids: string[] }>();
  const [notion, setNotion] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const printRef = React.useRef<HTMLDivElement>(null);
  const bookmarkKey = `ss-bm-${d.workspaceId ?? d.userId}-${id}`;
  const marks = marked?.key === bookmarkKey ? marked.ids : readMarks(bookmarkKey);
  const context = journey?.company.id === c.id ? journey : undefined;
  const posting = context?.version;
  const today = seoulDay();
  const schedules = context ? scheduledInterviews(d.calendar, d.applications, d.userId, context.job.id, today) : [];
  const interview = schedules.find((item) => item.id === sp.get("event")) ?? schedules[0];
  const project = context?.topProject;
  const pages = buildReport(c, mine ? withoutSampleJobs(dart) : dart, d.projects.filter((project) => !project.archived), posting);
  const { note } = dart;
  const fs = statementOf(dart); const y = fs.years.at(-1) ?? NO_YEAR; const r = ratios(y, fs.years.at(-2));
  const hits = q ? pages.filter((pg) => JSON.stringify(pg).toLowerCase().includes(q.toLowerCase())) : [];
  const toggleMark = (pid: string) => { const n = marks.includes(pid) ? marks.filter((x) => x !== pid) : [...marks, pid]; setMarked({ key: bookmarkKey, ids: n }); try { localStorage.setItem(bookmarkKey, JSON.stringify(n)); } catch { /* ignore */ } };
  const pdf = async () => { if (!printRef.current) return; setBusy(true); try { await exportPdf(printRef.current, `${c.name}_${mode}_리포트`); toast.success("PDF를 다운로드했어요."); } finally { setBusy(false); } };
  const cur = pages[page];
  const briefBody = (
    <section className="space-y-5" aria-label="면접 전날 1페이지">
      <div><p className="text-sm text-muted">면접 전날 1페이지{!mine && " · 시뮬레이션"}</p><h2 className="text-[22px] font-bold">{c.name}{posting ? ` · ${posting.title}` : ""} · 면접 브리핑</h2></div>
      {interview ? <div className="rounded-lg bg-primary-surface p-4 text-sm"><b>{interview.date === shiftDemoDate(today, 1) ? "내일 면접" : "예정된 면접"}</b> · {fmtDate(interview.date)} · {interview.time ?? "시간 확인 필요"}<p className="mt-1">{interview.title}</p>{interview.memo && <p className="mt-1 whitespace-pre-wrap">{interview.memo}</p>}</div> : <p className="text-sm text-muted">이 공고에 연결된 예정 면접이 없어요. 준비용 브리핑을 보여드려요.</p>}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg bg-surface-2 p-4"><h3 className="text-sm font-semibold">기업 수치 · DART 재무제표</h3>{y.year > 0 ? <><p className="mt-2 text-sm">매출 {shortWon(y.revenue)}원 · 영업이익률 {pctText(r.opMargin)} · 성장률 {pctText(r.growth, 1, true)}</p><p className="mt-1 text-xs text-muted">{y.year}년 {fs.basis} 기준</p></> : <p className="mt-2 text-sm">DART에서 재무제표 숫자를 읽지 못했어요.</p>}</div>
        <div className="rounded-lg bg-surface-2 p-4"><h3 className="text-sm font-semibold">기업 전략 · 공시에서 정리</h3><ul className="mt-2 space-y-1 text-sm">{note.strategy.slice(0, 3).map((x) => <li key={x.text}>{x.text}</li>)}</ul>{dart.report && <a className="mt-2 inline-block text-xs text-primary hover:underline" href={filingUrl(dart.report.no)} target="_blank" rel="noreferrer">DART · {dart.report.title}</a>}</div>
        <div className="rounded-lg bg-surface-2 p-4 md:col-span-2"><h3 className="text-sm font-semibold">이 직무에 연결할 내 경험</h3>{project ? <><Link className="mt-2 block font-medium text-primary hover:underline" href={`/career/experience?open=${encodeURIComponent(project.id)}#project-archive`}>{project.name}</Link><p className="mt-1 text-sm">{project.role} · {project.outcome}</p>{context?.businessProject && context.businessProject.id !== project.id && <Link className="mt-2 block text-sm text-primary hover:underline" href={`/career/experience?open=${encodeURIComponent(context.businessProject.id)}#project-archive`}>{context.businessProject.name}</Link>}</> : <p className="mt-1 text-sm text-muted">선택한 공고에 연결할 경력 근거를 등록해 주세요.</p>}</div>
        <div className="rounded-lg border border-border p-4 md:col-span-2"><h3 className="text-sm font-semibold">역질문</h3><ul className="mt-2 space-y-1 text-sm">{note.questions.map((x) => <li key={x}>• {x}</li>)}<li>• 입사 후 3개월 안에 기대하는 성과는 무엇인가요?</li></ul></div>
      </div>
    </section>
  );

  return (
    <div>
      <CompanyHeader c={c} at={dart.fetchedAt} live={live} />
      <p className="mb-4 text-sm text-muted">자료 출처 · 금융감독원 DART {dart.report?.title}{y.year > 0 && ` · 재무 ${y.year}년 ${fs.basis} 기준`} · 글은 ChatGPT가 공시 원문을 읽고 정리했어요.</p>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Segmented value={mode} onChange={setMode} options={[{ value: "3min", label: "3분 핵심 요약" }, { value: "brief", label: "면접 전날 1페이지" }, { value: "detail", label: "상세 기업 분석" }, { value: "deep", label: `심층 리포트 (${pages.length}p)` }]} />
        <div className="ml-auto flex gap-2"><Button variant="secondary" size="sm" onClick={() => setNotion(true)}><NotebookPen />Notion 내보내기</Button><Button size="sm" onClick={pdf} loading={busy}><Download />PDF 다운로드</Button></div>
      </div>

      {mode === "deep" ? (
        <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
          <aside className="space-y-4 lg:sticky lg:top-24 lg:h-fit">
            <div className="relative"><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="리포트 내 검색" className="h-9 pl-9 text-[13px]" aria-label="리포트 검색" /></div>
            {q && <div className="text-[12px] text-muted">{hits.length}개 페이지에서 발견</div>}
            <nav className="max-h-[56vh] overflow-y-auto rounded-[12px] border border-border bg-surface p-1.5 scroll-thin" aria-label="목차">
              {pages.map((pg, i) => (
                <button key={pg.id} onClick={() => setPage(i)} className={cn("flex w-full items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-left text-[13px]", page === i ? "bg-surface-2 font-medium" : "text-fg-2 hover:bg-surface-2", q && !hits.includes(pg) && "opacity-40")}>
                  <span className="num w-5 text-[11px] text-muted">{pg.no}</span><span className="flex-1 truncate">{pg.title}</span>{marks.includes(pg.id) && <BookmarkCheck className="size-3.5 text-primary" />}
                </button>
              ))}
            </nav>
            {marks.length > 0 && <div><div className="mb-1 text-[12px] font-medium text-muted">북마크</div><div className="flex flex-wrap gap-1">{marks.map((m) => { const pg = pages.find((x) => x.id === m); return pg ? <button key={m} onClick={() => setPage(pg.no - 1)}><Badge tone="primary" size="sm">p.{pg.no} {pg.title.slice(0, 8)}</Badge></button> : null; })}</div></div>}
          </aside>
          <div>
            <Card className="min-h-[640px] p-8 md:p-10">
              <div className="mb-6 flex items-center justify-between"><div className="flex flex-wrap gap-1.5"><SourceBadge label="DART 자료" /><InferBadge /></div><button onClick={() => toggleMark(cur.id)} className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-fg">{marks.includes(cur.id) ? <><BookmarkCheck className="size-4 text-primary" />북마크됨</> : <><Bookmark className="size-4" />북마크</>}</button></div>
              <PageView pg={cur} dart={dart} highlight={q} />
            </Card>
            <div className="mt-3 flex items-center justify-between">
              <Button variant="secondary" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft />이전</Button>
              <span className="num text-[13px] text-muted">{page + 1} / {pages.length}</span>
              <Button variant="secondary" size="sm" disabled={page === pages.length - 1} onClick={() => setPage(page + 1)}>다음<ChevronRight /></Button>
            </div>
          </div>
        </div>
      ) : (
        <Card className="mx-auto max-w-[860px] p-8 md:p-10">
          {mode === "3min" && (
            <div className="space-y-6">
              <div className="flex items-center gap-2"><h2 className="text-[22px] font-bold">{c.name} 3분 핵심 요약</h2><InferBadge /></div>
              {[["무엇으로 돈을 버나", note.business], ["지금 숫자는", y.year > 0 ? `${y.year}년 매출 ${eokText(y.revenue)}원(${pctText(r.growth, 1, true)}), 영업이익률 ${pctText(r.opMargin)}` : ""], ["어디로 가나", note.strategy.map((x) => x.text).join(" ")], ["왜 지금 뽑나", note.hiring.map((h) => `${h.change} → ${h.need}`).join(" / ")], ["조심할 것", note.risks.map((x) => x.text).join(" ")]].filter(([, v]) => v).map(([k, v]) => <div key={k} className="grid gap-1 border-b border-border pb-4 md:grid-cols-[160px_1fr]"><div className="text-[13px] font-semibold text-muted">{k}</div><div className="text-[15px] leading-relaxed">{v}</div></div>)}
            </div>
          )}
          {mode === "brief" && briefBody}
          {mode === "detail" && <div className="space-y-10">{pages.filter((pg) => /^s/.test(pg.id)).map((pg) => <PageView key={pg.id} pg={pg} dart={dart} />)}</div>}
        </Card>
      )}

      {/* PDF 출력용 (화면 밖) */}
      <div className="pointer-events-none fixed top-0 -left-[10000px]" aria-hidden>
        <div ref={printRef} className="force-light w-[794px] bg-white p-10 text-[#111113]">
          <div className="mb-6 text-[11px] text-[#71717a]">Stable Signal · {c.name} · 자료 출처 금융감독원 DART · {dart.fetchedAt} 확인 · 글 ChatGPT</div>
          {mode === "brief" ? briefBody : (mode === "deep" ? pages : mode === "detail" ? pages.filter((pg) => /^s/.test(pg.id)) : pages.slice(0, 2)).map((pg) => <div key={pg.id} className="mb-10"><PageView pg={pg} dart={dart} /></div>)}
        </div>
      </div>
      <NotionSend open={notion} onOpenChange={setNotion} title={`${c.name} 기업 리서치`} lines={reportLines(pages)} instead="PDF로 내려받아 주세요." />
      <CompanyNextStepFor companyId={c.id} name={c.name} />
    </div>
  );
}
