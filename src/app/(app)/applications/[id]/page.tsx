"use client";
import * as React from "react";
import Link from "next/link";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { ArrowRight, Bookmark, BookmarkCheck, FileText, Inbox, Mail, PenLine, RefreshCw, Send, Sparkles } from "lucide-react";
import { APP_STAGES, type AppStage, type ApprovalRequest } from "@/types";
import { useData, useUserData } from "@/stores/data";
import { Badge, Callout, Card, CardHeader, CompanyMark, Empty, Input, Label, MockBadge, NativeSelect, Stat, Textarea } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/overlay";
import { ApprovalActions, ApprovalStatusBadge, DiffTable, useApprovalActions } from "@/components/agents/approval-actions";
import { DayTimeline, LeaderView, MatchPanel } from "@/components/jobs/analysis";
import { RunView, DecisionBadge } from "@/components/agents/run-view";
import { Sig } from "@/components/brand/sig";
import { co, job as getJob } from "@/lib/lookup";
import { latestVersion } from "@/features/agent/engine";
import { analyzeVersion, matchJob } from "@/features/analysis";
import { buildBaseResumeHtml } from "@/features/resume";
import { FINANCIALS, ratios } from "@/mocks/companies";
import { QUESTIONS } from "@/mocks/interview";
import { cn, dday, fmtDate, fmtDateTime, fromNow, uid } from "@/lib/utils";
import { toast } from "sonner";

export default function WorkspacePage() {
  return <React.Suspense><Inner /></React.Suspense>;
}

function Inner() {
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const router = useRouter();
  const { d, user } = useUserData();
  const update = useData((s) => s.update);
  const move = useData((s) => s.moveApplication);
  const app = d.applications.find((a) => a.id === id);
  const [tab, setTab] = React.useState(sp.get("tab") ?? "strategy");
  const [runOpen, setRunOpen] = React.useState<string | null>(null);
  if (!app) return <Empty icon={<Sig mood="concerned" size={56} />} title="지원 건을 찾을 수 없어요." desc="다른 사용자의 지원 건이거나 삭제되었을 수 있어요. 사용자별 작업 공간은 서로 분리돼요." action={<Link href="/applications"><Button size="sm">지원 현황으로</Button></Link>} />;
  const c = co(app.companyId);
  const job = getJob(app.jobId);
  const versions = d.jobVersions[app.jobId];
  const v = latestVersion(d, app.jobId);
  const prev = versions.find((x) => x.version === v.version - 1);
  const a = analyzeVersion(job.roleKey, v, c.name, v.title);
  const m = matchJob({ jobId: job.id, userId: d.userId, roleKey: job.roleKey, version: v, projects: d.projects, profile: d.profile });
  const approvals = d.approvals.filter((x) => x.jobId === app.jobId);
  const pending = approvals.find((x) => x.status === "대기" || x.status === "나중에");
  const runs = d.runs.filter((r) => r.jobId === app.jobId);
  const resume = d.resumes.find((r) => r.applicationId === app.id);
  const fs = FINANCIALS[c.id]; const y = fs.years[4]; const r = ratios(y, fs.years[3]);
  const qs = QUESTIONS.filter((q) => q.companyId === c.id || (!q.companyId && q.roleKey === undefined)).slice(0, 8);

  const ensureResume = () => {
    if (resume) return resume.id;
    const rid = `resume-${d.userId}-${app.id}`;
    const html = buildBaseResumeHtml(d.profile, user.name, d.projects);
    const now = new Date().toISOString();
    update((dd) => ({ resumes: [...dd.resumes, { id: rid, userId: dd.userId, title: `${c.name} ${job.title} 경력기술서`, kind: "경력기술서", jobId: job.id, applicationId: app.id, html, updatedAt: now, versions: [{ id: uid("ver"), label: "원본 (마스터에서 복제)", createdAt: now, html, source: "원본" }] }] }));
    return rid;
  };

  return (
    <div>
      {/* 상단 정보 */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <CompanyMark name={c.name} color={c.color} size={60} className="rounded-[16px]" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted"><Link href={`/companies/${c.id}`} className="font-medium text-fg-2 hover:text-primary">{c.name}</Link><span>· 기업별 작업 공간</span><MockBadge label="가상 공고" /></div>
          <h1 className="mt-1 flex items-center gap-2 text-[26px] font-bold tracking-[-0.03em] md:text-[30px]">{v.title}<button onClick={() => update((dd) => ({ applications: dd.applications.map((x) => (x.id === app.id ? { ...x, starred: !x.starred } : x)) }))} aria-label="즐겨찾기">{app.starred ? <BookmarkCheck className="size-6 text-primary" /> : <Bookmark className="size-6 text-muted" />}</button></h1>
          <div className="mt-3 grid grid-cols-2 gap-4 rounded-[14px] border border-border bg-surface p-4 sm:grid-cols-3 lg:grid-cols-6">
            <div><div className="text-[12px] text-muted">공고 버전</div><div className="mt-1 flex items-center gap-1.5 font-semibold">v{v.version}{app.jobVersion < v.version && <Badge size="sm" tone="warning">지원서 v{app.jobVersion} 기준</Badge>}</div></div>
            <div><div className="text-[12px] text-muted">지원 상태</div><NativeSelect value={app.stage} onChange={(e) => { const rr = move(app.id, e.target.value as AppStage); if (rr) (rr.decision === "ACTION" ? toast.success : toast)(`${e.target.value}로 변경했어요.`, { description: rr.run.reason }); }} className="mt-1 h-8 text-[13px]" aria-label="지원 상태">{APP_STAGES.map((s) => <option key={s}>{s}</option>)}</NativeSelect></div>
            <div><div className="text-[12px] text-muted">마감일</div><div className="mt-1 font-semibold">{fmtDate(v.deadline)} <span className="text-error">{dday(v.deadline)}</span></div></div>
            <div><div className="text-[12px] text-muted">마지막 업데이트</div><div className="mt-1 font-semibold">{fromNow(app.updatedAt)}</div></div>
            <div><div className="text-[12px] text-muted">AI 분석 상태</div><div className="mt-1"><Badge tone={app.aiStatus === "최신" ? "success" : app.aiStatus === "확인 필요" ? "warning" : "primary"}><Sparkles />{app.aiStatus}</Badge></div></div>
            <div><div className="text-[12px] text-muted">필수요건 근거</div><div className="num mt-1 font-semibold">{m.requiredMet}/{m.requiredTotal}</div></div>
          </div>
        </div>
      </div>

      {/* 핵심 변경 이벤트 */}
      {pending && (
        <Card className="mt-5 overflow-hidden border-primary/40">
          <div className="flex flex-col gap-4 bg-primary-surface/50 p-5 md:flex-row md:items-start">
            <Sig size={44} mood="working" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><span className="text-[16px] font-semibold">{pending.kind === "경력기술서 수정안" ? "채용공고가 변경되었습니다." : "AI가 작업을 준비했습니다."}</span><ApprovalStatusBadge a={pending} /></div>
              <p className="mt-1 text-[14px] text-fg-2">{pending.change}</p>
              {pending.kind === "경력기술서 수정안" && <p className="mt-0.5 text-[14px] text-fg-2">관련 프로젝트 {m.topProjects.filter((t) => t.project.competencies.includes("data")).length}건을 확인하여 {pending.output}을 준비했습니다.</p>}
              <div className="mt-4 max-w-xl rounded-[12px] border border-border bg-surface p-3"><DiffTable a={pending} /></div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-border px-5 py-3">
            <Button size="xs" variant="secondary" onClick={() => setTab("posting")}>변경 원문 보기</Button>
            <Button size="xs" variant="secondary" onClick={() => { const rid = ensureResume(); router.push(`/studio/resume?doc=${rid}&job=${job.id}&mode=compare`); }}>수정안 비교</Button>
            <Button size="xs" variant="secondary" onClick={() => setTab("match")}>근거 확인</Button>
            <Button size="xs" variant="secondary" onClick={() => { const rid = ensureResume(); router.push(`/studio/resume?doc=${rid}&job=${job.id}&mode=edit`); }}><PenLine />직접 수정</Button>
            <div className="ml-auto"><ApprovalActions a={pending} compact /></div>
          </div>
        </Card>
      )}

      <Tabs value={tab} onValueChange={setTab} className="mt-6">
        <TabsList>
          {[["strategy", "지원 전략"], ["posting", "채용공고 원문"], ["job", "직무 분석"], ["company", "기업 분석"], ["match", "나와의 적합도"], ["resume", "경력기술서"], ["cover", "자기소개서"], ["interview", "면접 준비"], ["hr", "HR 커뮤니케이션"], ["offer", "처우 협의"], ["history", "지원 이력"], ["ai", "AI 활동 기록"]].map(([val, l]) => <TabsTrigger key={val} value={val}>{l}</TabsTrigger>)}
        </TabsList>
        <div className="pt-6">
          <TabsContent value="strategy">
            <div className="grid gap-4 lg:grid-cols-3">
              <Card className="p-6 lg:col-span-2">
                <div className="text-[13px] text-muted">지원 전략 요약 (근거 포함)</div>
                <h3 className="mt-1 text-[19px] font-semibold tracking-tight">&ldquo;{c.hiringThemes[0].need}&rdquo;을(를) {m.topProjects[0]?.project.name ?? "대표 경험"}으로 증명한다</h3>
                <ol className="mt-5 space-y-4">
                  {c.hiringThemes.map((h, i) => (
                    <li key={h.change} className="flex gap-4"><span className="num flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-surface text-[13px] font-bold text-primary">{i + 1}</span><div><div className="text-[14px] font-semibold">{h.strategy}</div><div className="mt-0.5 text-[13px] text-fg-2">기업 변화: {h.change} → 요구 역량: {h.need}</div><div className="mt-0.5 text-[12px] text-muted">근거: {h.source}</div></div></li>
                  ))}
                </ol>
              </Card>
              <Card className="p-6">
                <div className="text-[14px] font-semibold">이번 지원에 쓸 프로젝트</div>
                <ol className="mt-3 space-y-2.5">{m.topProjects.slice(0, 3).map((t) => <li key={t.project.id} className="text-[13px]"><div className="font-medium">{t.rank}. {t.project.name}</div><div className="text-muted">{t.outcome}</div></li>)}</ol>
                <div className="mt-5 text-[14px] font-semibold">다음 할 일</div>
                <ul className="mt-2 space-y-1.5 text-[13px]">
                  {pending && <li className="flex gap-2"><span className="text-primary">●</span>수정안 검토 후 승인/거절</li>}
                  <li className="flex gap-2"><span className="text-muted">○</span>제출 서류 확인: {v.documents?.join(", ") ?? "공고 원문 확인 필요"}</li>
                  <li className="flex gap-2"><span className="text-muted">○</span>지원은 기업 채용 사이트에서 직접 진행 (자동 지원 없음)</li>
                </ul>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="posting">
            <div className="grid gap-4 lg:grid-cols-2">
              {[prev, v].filter(Boolean).map((ver) => (
                <Card key={ver!.id} className={cn("p-6", ver!.version === v.version && prev && "border-primary/40")}>
                  <div className="flex items-center gap-2"><Badge tone={ver!.version === v.version ? "primary" : "neutral"}>v{ver!.version} {ver!.version === v.version ? "현재" : "이전"}</Badge><span className="text-[12px] text-muted">{fmtDateTime(ver!.publishedAt)}</span></div>
                  {ver!.changeNote && <div className="mt-3 rounded-[10px] bg-warning-surface px-3 py-2 text-[13px] text-warning">{ver!.changeNote}</div>}
                  <div className="mt-4 text-[12px] font-semibold text-muted">주요 업무</div><ul className="mt-1 space-y-1 text-[14px]">{ver!.responsibilities.map((x) => <li key={x}>• {x}</li>)}</ul>
                  <div className="mt-4 text-[12px] font-semibold text-muted">자격 요건</div><ul className="mt-1 space-y-1 text-[14px]">{ver!.required.map((x) => <li key={x.id} className={cn(prev && ver!.version === v.version && !prev.required.some((p) => p.text === x.text) && "rounded bg-success-surface px-1 font-medium text-success")}>• {x.text}</li>)}</ul>
                  <div className="mt-4 text-[12px] font-semibold text-muted">우대 사항</div><ul className="mt-1 space-y-1 text-[14px]">{ver!.preferred.map((x) => <li key={x.id} className={cn(prev && ver!.version === prev.version && !v.preferred.some((p) => p.text === x.text) && "text-fg-2 line-through decoration-error/50")}>• {x.text}</li>)}</ul>
                  <div className="mt-4 text-[12px] font-semibold text-muted">제출 서류</div><div className="mt-1 text-[14px]">{ver!.documents?.join(", ") ?? <span className="text-warning">표기 없음</span>}</div>
                </Card>
              ))}
            </div>
            <p className="mt-3 text-[12px] text-muted">출처 · {job.source} · 실제 기업명을 사용한 가상 공고입니다.</p>
          </TabsContent>

          <TabsContent value="job"><div className="space-y-8"><DayTimeline a={a} /><div><div className="mb-3 text-[16px] font-semibold">팀장의 시선</div><LeaderView a={a} companyName={c.name} title={v.title} /></div></div></TabsContent>
          <TabsContent value="company">
            <div className="grid gap-4 md:grid-cols-4">{[["매출액(2025)", `${(y.revenue / 10000).toFixed(1)}조`, r.growth], ["영업이익률", `${r.opMargin.toFixed(1)}%`, undefined], ["부채비율", `${r.debtRatio.toFixed(0)}%`, undefined], ["ROE", `${r.roe.toFixed(1)}%`, undefined]].map(([l, val, t]) => <Card key={l as string} className="p-5"><Stat label={l as string} value={val as string} trend={t as number | undefined} sub={t !== undefined ? "YoY" : undefined} /></Card>)}</div>
            <Card className="mt-4 overflow-hidden"><CardHeader title="이 회사는 왜 지금 채용할까?" action={<Link href={`/companies/${c.id}?tab=recruit`} className="text-[13px] text-primary">기업 분석 전체</Link>} /><table className="w-full text-[14px]"><tbody>{c.hiringThemes.map((h) => <tr key={h.change} className="border-t border-border"><td className="px-5 py-3 font-medium">{h.change}</td><td className="px-3 py-3">{h.need}</td><td className="px-5 py-3 text-fg-2">{h.strategy}</td></tr>)}</tbody></table></Card>
            <p className="mt-2 text-[11px] text-muted">가상 재무 데이터 · 기준일 {fs.asOf}</p>
          </TabsContent>
          <TabsContent value="match"><MatchPanel m={m} jobId={job.id} companyId={c.id} applicationHref={`/studio/resume?job=${job.id}&mode=compare`} /></TabsContent>
          <TabsContent value="resume">
            <Card className="flex flex-col items-start gap-4 p-6 md:flex-row md:items-center">
              <FileText className="size-8 text-primary" />
              <div className="flex-1"><div className="text-[16px] font-semibold">{resume ? resume.title : "이 지원 건 전용 경력기술서가 아직 없어요"}</div><div className="mt-1 text-[13px] text-muted">{resume ? `버전 ${resume.versions.length}개 · 최근 수정 ${fromNow(resume.updatedAt)} · 같은 지원 건의 공고·근거가 자동으로 연결돼요.` : "마스터 경력기술서를 복제해 이 공고 기준으로 수정할 수 있어요."}</div></div>
              <div className="flex gap-2"><Button variant="secondary" size="sm" onClick={() => { const rid = ensureResume(); router.push(`/studio/resume?doc=${rid}&job=${job.id}&mode=edit`); }}>편집</Button><Button size="sm" onClick={() => { const rid = ensureResume(); router.push(`/studio/resume?doc=${rid}&job=${job.id}&mode=compare`); }}>공고 기준 수정안 비교<ArrowRight /></Button></div>
            </Card>
          </TabsContent>
          <TabsContent value="cover">
            <Card className="p-6"><div className="text-[15px] font-semibold">{c.name} 자기소개서</div><p className="mt-1 text-[13px] text-muted">{d.coverLetters.filter((x) => x.companyId === c.id).length}개 문항 작성됨</p>
              <ul className="mt-3 space-y-2">{d.coverLetters.filter((x) => x.companyId === c.id).map((cl) => <li key={cl.id} className="rounded-[10px] border border-border p-3 text-[13px]"><div className="font-medium">{cl.question}</div><div className="mt-1 line-clamp-2 text-fg-2">{cl.text}</div></li>)}</ul>
              <Link href={`/studio/cover-letter?company=${c.id}&job=${job.id}`}><Button size="sm" className="mt-4">자기소개서 작성<ArrowRight /></Button></Link></Card>
          </TabsContent>
          <TabsContent value="interview">
            <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
              <Card><CardHeader title="이 지원 건 예상 질문" action={<Link href={`/interview/questions?company=${c.id}`} className="text-[13px] text-primary">전체 보기</Link>} /><ul className="divide-y divide-border border-t border-border">{qs.map((q) => <li key={q.id} className="px-5 py-3"><div className="flex items-center gap-2"><Badge size="sm">{q.type}</Badge><span className="text-[12px] text-muted">{q.interviewer}</span></div><div className="mt-1 text-[14px] font-medium">{q.question}</div></li>)}</ul></Card>
              <Card className="p-5"><Sig size={44} mood="cheer" /><div className="mt-3 text-[15px] font-semibold">면접 패키지</div><p className="mt-1 text-[13px] text-fg-2">서류 합격으로 상태를 바꾸면 기업 요약, 예상 질문·꼬리 질문, 역질문, 체크리스트, 전날 브리핑이 준비돼요.</p><Link href={`/interview?company=${c.id}`}><Button size="sm" className="mt-4 w-full">면접 홈으로</Button></Link><Link href={`/interview/practice?company=${c.id}`}><Button size="sm" variant="secondary" className="mt-2 w-full">AI 모의 면접</Button></Link></Card>
            </div>
          </TabsContent>
          <TabsContent value="hr"><HRTab appId={app.id} companyName={c.name} /></TabsContent>
          <TabsContent value="offer">
            <Card className="p-6"><div className="text-[15px] font-semibold">처우 협의</div><p className="mt-1 text-[13px] text-fg-2">{app.stage === "처우 협의" || app.stage === "최종 합격" ? "오퍼레터나 HR 메일을 입력하면 현재 회사·복수 오퍼와 확정/변동 보상을 나눠 비교해요." : `현재 단계는 '${app.stage}'예요. 최종 합격 이후 처우 비교를 시작할 수 있어요.`}</p><Link href={`/applications/offers?app=${app.id}`}><Button size="sm" className="mt-4">처우 비교 열기<ArrowRight /></Button></Link></Card>
          </TabsContent>
          <TabsContent value="history">
            <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
              <Card className="p-6"><ol className="relative space-y-5 border-l border-border pl-6">{[...app.history].reverse().map((h, i) => <li key={i} className="relative"><span className="absolute top-1 -left-[29px] size-2.5 rounded-full border-2 border-primary bg-surface" /><div className="text-[14px] font-medium">{h.from ? `${h.from} → ${h.to}` : `${h.to} 등록`}</div><div className="text-[12px] text-muted">{fmtDateTime(h.at)}</div></li>)}</ol></Card>
              <Card className="p-5"><Label htmlFor="notes">메모</Label><Textarea id="notes" rows={8} defaultValue={app.notes} onBlur={(e) => { update((dd) => ({ applications: dd.applications.map((x) => (x.id === app.id ? { ...x, notes: e.target.value } : x)) })); toast("메모를 저장했어요."); }} placeholder="이 지원 건에 대한 메모" /></Card>
            </div>
          </TabsContent>
          <TabsContent value="ai">
            <Card className="overflow-hidden"><ul className="divide-y divide-border">{runs.map((rr) => <li key={rr.id}><button onClick={() => setRunOpen(runOpen === rr.id ? null : rr.id)} className="flex w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-surface-2/40"><DecisionBadge d={rr.decision} code={rr.reasonCode} /><span className="flex-1 text-[14px]">{rr.reason}</span><span className="font-mono text-[11px] text-muted">{rr.reasonCode}</span><span className="text-[12px] text-muted">{fromNow(rr.createdAt)}</span></button>{runOpen === rr.id && <div className="px-5 pb-5"><RunView run={rr} /></div>}</li>)}{!runs.length && <li className="p-6 text-[13px] text-muted">이 공고에 대한 AI 처리 기록이 없어요.</li>}</ul></Card>
            <div className="mt-4 space-y-2">{approvals.map((x) => <div key={x.id} className="flex items-center gap-3 rounded-[10px] border border-border bg-surface px-4 py-2.5 text-[13px]"><ApprovalStatusBadge a={x} /><span className="flex-1">{x.kind} · v{x.jobVersion}</span><span className="text-muted">{fromNow(x.createdAt)}</span></div>)}</div>
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}

const TEMPLATES = [
  { k: "일정 확인", s: "[면접 일정 확인] {name} 드림", b: "안녕하세요, 채용 담당자님.\n안내해 주신 면접 일정 확인했습니다. 해당 일정에 참석하겠습니다.\n준비해야 할 자료가 있다면 알려주시면 감사하겠습니다.\n\n{name} 드림" },
  { k: "진행 문의", s: "[지원 진행 상황 문의] {name}", b: "안녕하세요.\n지원한 포지션의 전형 진행 상황을 여쭙고자 연락드립니다.\n바쁘신 중에 확인 부탁드립니다.\n\n{name} 드림" },
  { k: "감사 인사", s: "[면접 감사 인사] {name}", b: "안녕하세요.\n오늘 면접 기회를 주셔서 감사합니다. 말씀해 주신 사업 방향이 인상 깊었습니다.\n좋은 결과로 다시 인사드릴 수 있기를 바랍니다.\n\n{name} 드림" },
];

function HRTab({ appId, companyName }: { appId: string; companyName: string }) {
  const { d, user } = useUserData();
  const update = useData((s) => s.update);
  const act = useApprovalActions();
  const app = d.applications.find((a) => a.id === appId)!;
  const [subject, setSubject] = React.useState(TEMPLATES[0].s.replace("{name}", user.name));
  const [body, setBody] = React.useState(TEMPLATES[0].b.replace(/{name}/g, user.name));
  const [to, setTo] = React.useState(app.hrMails[0]?.from ?? `recruit@${app.companyId}.demo`);
  const mailApprovals = d.approvals.filter((a) => a.applicationId === appId && a.kind === "HR 메일 발송");
  const request = () => {
    const now = new Date(); const exp = new Date(now); exp.setDate(exp.getDate() + 3);
    const ap: ApprovalRequest = { id: uid("apr"), userId: d.userId, runId: "", jobId: app.jobId, jobVersion: d.knownVersions[app.jobId], applicationId: appId, companyId: app.companyId, title: `${companyName} · HR 메일`, change: "사용자 작성 메일 발송 요청", output: subject, kind: "HR 메일 발송", status: "대기", createdAt: now.toISOString(), expiresAt: exp.toISOString(), outbox: { to, subject, body, channel: "이메일(모의)" } };
    update((dd) => ({ approvals: [ap, ...dd.approvals] }));
    toast.success("발송 승인 요청을 만들었어요.", { description: "승인하면 모의 발송함에만 기록돼요. 실제로 발송되지 않아요." });
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
      <Card>
        <CardHeader icon={<Inbox className="size-4" />} title="수신함" desc="HR 메일을 붙여넣어 등록할 수 있어요." />
        <ul className="divide-y divide-border border-t border-border">{app.hrMails.map((mm) => <li key={mm.id} className="px-5 py-3.5"><div className="flex items-center gap-2 text-[12px] text-muted"><Badge size="sm" tone={mm.direction === "수신" ? "info" : "success"}>{mm.direction}</Badge>{mm.from}<span className="ml-auto">{fmtDateTime(mm.at)}</span></div><div className="mt-1 text-[14px] font-medium">{mm.subject}</div><p className="mt-1 text-[13px] whitespace-pre-wrap text-fg-2">{mm.body}</p></li>)}{!app.hrMails.length && <li className="px-5 py-6 text-[13px] text-muted">받은 HR 메일이 없어요.</li>}</ul>
        <div className="border-t border-border p-4"><AddMail appId={appId} /></div>
      </Card>
      <Card className="p-5">
        <div className="flex items-center gap-2 text-[15px] font-semibold"><Mail className="size-4" />메일 초안</div>
        <div className="mt-3 flex flex-wrap gap-1.5">{TEMPLATES.map((t) => <button key={t.k} onClick={() => { setSubject(t.s.replace("{name}", user.name)); setBody(t.b.replace(/{name}/g, user.name)); }} className="rounded-full border border-border px-2.5 py-1 text-[12px] hover:border-primary hover:text-primary">{t.k}</button>)}</div>
        <div className="mt-4 space-y-3"><div><Label>받는 사람</Label><Input value={to} onChange={(e) => setTo(e.target.value)} /></div><div><Label>제목</Label><Input value={subject} onChange={(e) => setSubject(e.target.value)} /></div><div><Label>본문</Label><Textarea rows={8} value={body} onChange={(e) => setBody(e.target.value)} /></div></div>
        <Callout tone="warning" className="mt-3">실제 이메일은 발송되지 않아요. 승인 후 모의 발송함에 한 번만 기록됩니다.</Callout>
        <Button className="mt-3 w-full" onClick={request}><Send />발송 승인 요청</Button>
        {mailApprovals.length > 0 && <div className="mt-4 space-y-2">{mailApprovals.map((x) => <div key={x.id} className="flex items-center gap-2 rounded-[10px] border border-border px-3 py-2 text-[13px]"><ApprovalStatusBadge a={x} /><span className="flex-1 truncate">{x.output}</span>{x.status === "대기" && <><Button size="xs" onClick={() => act.approve(x)}>승인</Button><Button size="xs" variant="danger-soft" onClick={() => act.reject(x)}>거절</Button></>}</div>)}</div>}
      </Card>
    </div>
  );
}

function AddMail({ appId }: { appId: string }) {
  const update = useData((s) => s.update);
  const [open, setOpen] = React.useState(false);
  const [text, setText] = React.useState("");
  if (!open) return <Button size="xs" variant="secondary" onClick={() => setOpen(true)}><RefreshCw />HR 메일 붙여넣기</Button>;
  return (
    <div className="space-y-2"><Textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="받은 메일 본문을 붙여넣으세요" /><div className="flex gap-2"><Button size="xs" onClick={() => { if (!text.trim()) return; update((dd) => ({ applications: dd.applications.map((a) => (a.id === appId ? { ...a, hrMails: [{ id: uid("mail"), at: new Date().toISOString(), from: "붙여넣은 메일", subject: text.split("\n")[0].slice(0, 40), body: text, direction: "수신" as const }, ...a.hrMails] } : a)) })); setText(""); setOpen(false); toast.success("메일을 등록했어요."); }}>등록</Button><Button size="xs" variant="ghost" onClick={() => setOpen(false)}>취소</Button></div></div>
  );
}

