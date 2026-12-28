"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { useData, useUserData } from "@/stores/data";
import type { AgentRun, ApprovalRequest } from "@/types";
import { approvalStatusAt } from "@/features/agent/engine";
import { approvalForDisplay, simulationOutbox } from "@/features/agent/inbox";
import { useApprovalClock } from "./use-approval-clock";
import { readReviewEvidence, reviseReviewDraft } from "@/features/agent/review";
import { SAMSUNG_GBS } from "@/features/samsung-gbs";
import { JOBS, jobToText } from "@/mocks/jobs";
import { QUESTIONS } from "@/mocks/interview";
import { Badge, Card, Empty, SimBadge, Textarea } from "@/components/ui/primitives";
import { Button, buttonVariants } from "@/components/ui/button";
import { ApprovalStatusBadge } from "@/components/agents/approval-actions";
import { ReviewDecision } from "./review-decision";
import { SignalDetail } from "@/components/agents/signal-detail";
import { WorkTrace } from "./work-trace";
import { fmtDateTime } from "@/lib/utils";

export function WorkReview({ approval, fromHome, showTrace }: { approval: ApprovalRequest; fromHome: boolean; showTrace?: boolean }) {
  const { d } = useUserData();
  const update = useData(s => s.update);
  const clock = useApprovalClock(d.approvals);
  const [draft, setDraft] = useState<string[] | null>(null);
  const versions = d.jobVersions[approval.jobId] ?? [];
  const job = JOBS.find(item => item.id === approval.jobId);
  const current = versions.find(item => item.version === approval.jobVersion);
  const previous = versions.find(item => item.version === approval.jobVersion - 1);
  const run = d.runs.find(item => item.id === approval.runId);
  const { lgEvidence, strategyEvidence } = readReviewEvidence(run);
  const sources = lgEvidence ? [lgEvidence] : strategyEvidence?.sources ?? [];
  const isSamsung = approval.jobId === SAMSUNG_GBS && approval.kind === "지원 전략서";
  const interview = approval.kind === "면접 준비 자료";
  const reviewApproval = approvalForDisplay(approval, d.knownVersions, clock);
  const pending = reviewApproval.status === "대기" || reviewApproval.status === "나중에";
  const sent = simulationOutbox(d.outbox).find(row => row.approvalId === approval.id);
  const canEdit = pending && !approval.signal && !!approval.diff?.length && (d.knownVersions[approval.jobId] ?? 0) <= approval.jobVersion;
  const returnHref = fromHome ? "/dashboard#today" : `/inbox?tab=approvals&focus=${encodeURIComponent(approval.id)}`;
  const questions = interview && job ? QUESTIONS.filter(q => q.companyId === approval.companyId || q.roleKey === job.roleKey || !q.companyId).slice(0, 18) : [];

  const saveDraft = () => {
    if (!draft || !canEdit) return;
    let saved = false;
    update(currentData => ({
      approvals: currentData.approvals.map(item => {
        const status = approvalStatusAt(item);
        if (item.id !== approval.id || (status !== "대기" && status !== "나중에") || (currentData.knownVersions[item.jobId] ?? 0) > item.jobVersion) return item;
        const next = reviseReviewDraft(item, draft);
        saved = next !== item;
        return next;
      }),
    }));
    if (saved) {
      setDraft(null);
      toast.success("수정한 내용을 검토 초안에 저장했어요.");
    } else toast.error("현재 요청에 수정 내용을 저장할 수 없어요.");
  };

  return (
    <section aria-labelledby="work-review-title" className="space-y-4">
      <Link href={returnHref} className={buttonVariants({ size: "sm", variant: "ghost" })}><ArrowLeft />{fromHome ? "홈으로 돌아가기" : "승인 목록으로 돌아가기"}</Link>
      <Card className="space-y-5 p-5 sm:p-6">
        <header>
          <div className="flex flex-wrap items-center gap-2"><SimBadge /><ApprovalStatusBadge a={reviewApproval} /></div>
          <h2 id="work-review-title" className="mt-2 text-xl font-semibold">{approval.title}</h2>
          <p className="mt-1 text-sm text-fg-2">{approval.kind} · 공고 v{approval.jobVersion}</p>
        </header>
        <section className="rounded-xl bg-surface-2 p-4" aria-label="변경과 근거">
          <h3 className="font-semibold">무엇이 바뀌었나요?</h3>
          <p className="mt-1 text-sm">{approval.change}</p>
          <h3 className="mt-3 font-semibold">{isSamsung ? "전략과 일정을 조정한 이유" : "이 작업을 준비한 이유"}</h3>
          <p className="mt-1 text-sm text-fg-2">{lgEvidence?.reason ?? (isSamsung
            ? "공고 버전의 마감일에 맞춰 초안과 검토 시점을 계산했어요. 시장 조사와 사업성 분석은 프로젝트에서 확인된 경험을 근거로 삼았어요."
            : run?.reason ?? approval.output)}</p>
        </section>

        {job && current && (!approval.signal || approval.signal.type === "retry") && (
          <details className="rounded-xl border border-border p-4">
            <summary className="cursor-pointer text-sm font-semibold">공고 원문 보기 · 가상 공고</summary>
            <div className="mt-3 grid gap-4 lg:grid-cols-2">
              {[previous, current].filter(item => item !== undefined).map(version => (
                <section key={version.id} className="min-w-0">
                  <h4 className="mb-1 text-sm font-semibold">{version === current ? "검토 대상" : "이전 공고"} v{version.version}</h4>
                  <p className="mb-2 text-xs text-muted">접수 마감 {fmtDateTime(version.deadline)}</p>
                  <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words font-sans text-sm text-fg-2">
                    {jobToText({ ...job, versions: [version], currentVersion: version.version })}
                  </pre>
                </section>
              ))}
            </div>
          </details>
        )}
        {!!sources.length && (
          <details className="rounded-xl border border-border p-4">
            <summary className="cursor-pointer text-sm font-semibold">내 경력 원문 보기 · 예시 경력</summary>
            <div className="mt-3 space-y-3">
              {sources.map((source, index) => {
                const project = d.projects.find(item => item.id === source.projectId);
                const docs = (source.documentIds ?? []).map(id => d.documents.find(item => item.id === id)?.name ?? id);
                return (
                  <div key={`${source.projectId}-${index}`} className="rounded-lg bg-surface-2 p-3 text-sm">
                    <h4 className="font-semibold">{project?.name ?? source.projectId}</h4>
                    <blockquote className="mt-1 whitespace-pre-wrap text-fg-2">{source.quote}</blockquote>
                    {!!docs.length && <p className="mt-2 text-xs text-muted">연결 자료 {docs.join(" · ")}</p>}
                  </div>
                );
              })}
            </div>
          </details>
        )}

        {approval.signal && <SignalDetail a={approval} />}
        {!!approval.diff?.length && (
          <section aria-label="검토 초안" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">{isSamsung ? "지원 전략서 · 일정과 준비 항목" : "결과물 변경 전후"}</h3>
              {canEdit && !draft && <Button size="sm" variant="secondary" onClick={() => setDraft(approval.diff!.map(row => row.after))}>직접 편집</Button>}
            </div>
            {approval.diff.map((row, index) => (
              <div key={index} className="grid gap-2 rounded-lg border border-border p-3 text-sm sm:grid-cols-2 sm:gap-x-4">
                <h4 className="font-medium sm:col-span-2">{row.field}</h4>
                <div><div className="text-xs text-muted">변경 전</div><p className="mt-1 whitespace-pre-wrap break-words text-fg-2">{row.before}</p></div>
                <div><div className="text-xs text-primary">변경 후</div>{draft
                  ? <Textarea aria-label={`${row.field} 변경 후`} value={draft[index]} onChange={event => setDraft(draft.map((line, position) => position === index ? event.target.value : line))} className="mt-1" rows={3} />
                  : <p className="mt-1 whitespace-pre-wrap break-words">{row.after}</p>}</div>
              </div>
            ))}
            {draft && <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" disabled={!canEdit || draft.some(line => !line.trim())} onClick={saveDraft}>초안에 저장</Button>
              <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>편집 취소</Button>
              <span className="text-xs text-muted">수정은 이 검토 초안에 저장돼요.</span>
            </div>}
          </section>
        )}
        {interview && (
          <section className="space-y-2">
            <h3 className="font-semibold">면접 준비 자료</h3>
            <p className="text-sm text-fg-2">{approval.output}</p>
            {questions.length > 0 && <details><summary className="cursor-pointer text-sm font-medium">예시 면접 질문 {questions.length}개 보기</summary>
              <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm text-fg-2">{questions.map(question => <li key={question.id}>{question.question}</li>)}</ol>
            </details>}
          </section>
        )}
        {run ? <WorkTrace run={run} fromHome={fromHome} initiallyOpen={showTrace} /> : <p className="text-sm text-muted">연결된 실행 기록이 없어요.</p>}
        {approval.signal?.type !== "consistency" && <ReviewDecision approval={reviewApproval} editing={!!draft} />}
        {sent && (
          <section id="sent-record" className="scroll-mt-24 rounded-xl bg-surface-2 p-4" aria-label="승인하고 남긴 기록">
            <h3 className="font-semibold">승인하고 남긴 기록</h3>
            <p className="mt-1 text-xs text-muted">{fmtDateTime(sent.createdAt)} · {sent.channel} · 받는 곳 {sent.to} · 실제로 보내지는 않았어요.</p>
            <p className="mt-3 text-sm font-medium">{sent.subject}</p>
            <pre className="mt-1 max-h-72 overflow-auto whitespace-pre-wrap break-words font-sans text-sm text-fg-2">{sent.body}</pre>
          </section>
        )}
        <p className="text-xs text-muted">검토 기한 {fmtDateTime(approval.expiresAt)}</p>
      </Card>
    </section>
  );
}

export function HoldReview({ run }: { run: AgentRun }) {
  const artifact = run.steps.find(step => step.artifact?.name === "hold_reason.md")?.artifact;
  return (
    <section className="space-y-4" aria-labelledby="hold-review-title">
      <Link href="/dashboard#today" className={buttonVariants({ size: "sm", variant: "ghost" })}><ArrowLeft />홈으로 돌아가기</Link>
      <Card className="space-y-4 p-5 sm:p-6">
        <div className="flex items-center gap-2"><SimBadge /><Badge tone="warning">추가 확인</Badge></div>
        <h2 id="hold-review-title" className="text-xl font-semibold">{run.title}</h2>
        <p className="text-sm">{run.reason}</p>
        {artifact ? <pre className="whitespace-pre-wrap break-words rounded-lg bg-surface-2 p-3 font-sans text-sm text-fg-2">{artifact.content.replace(/^#.*\r?\n/, "").trim()}</pre>
          : <Empty title="별도의 확인 요청 문서가 없어요." />}
        <Link href={`/inbox?tab=activity&run=${encodeURIComponent(run.id)}`} className={buttonVariants({ size: "sm", variant: "secondary" })}>처리 기록 보기</Link>
      </Card>
    </section>
  );
}
