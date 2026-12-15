"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Clock3, FileDiff, FileText, MoreHorizontal, PenLine, ScrollText, Workflow, X } from "lucide-react";
import type { ApprovalRequest } from "@/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import { Dialog, DialogContent, Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from "@/components/ui/overlay";
import { useUserData } from "@/stores/data";
import { RunView } from "./run-view";
import { useApprovalActions } from "./approval-actions-core";
import { SignalDetail, SignalDialog } from "./signal-detail";
import { DISCLOSURES } from "@/mocks/disclosures";
import { cn, fmtDateTime } from "@/lib/utils";
import { jobToText } from "@/mocks/jobs";
import { JOBS } from "@/mocks/jobs";

export const approvalTone: Record<ApprovalRequest["status"], "primary" | "success" | "error" | "neutral" | "warning"> = { 대기: "primary", 승인: "success", 거절: "error", 무효화: "neutral", 만료: "neutral", 나중에: "warning" };

export function ApprovalStatusBadge({ a }: { a: ApprovalRequest }) {
  const label = a.status === "대기" ? "검토 대기" : a.status === "무효화" ? "최신 변경으로 무효화" : a.status === "나중에" ? "나중에 확인" : a.status;
  return <Badge tone={approvalTone[a.status]} size="sm">{label}</Badge>;
}

export { useApprovalActions } from "./approval-actions-core";

export function DiffTable({ a }: { a: ApprovalRequest }) {
  if (!a.diff?.length) return null;
  return (
    <table className="w-full text-[13px]">
      <thead><tr className="text-left text-[12px] text-muted"><th className="py-2 pr-3 font-medium">변경 항목</th><th className="py-2 pr-3 font-medium">기존</th><th className="py-2 font-medium">수정안</th></tr></thead>
      <tbody>{a.diff.map((d) => (
        <tr key={d.field} className="border-t border-border"><td className="py-2.5 pr-3 font-medium">{d.field}</td><td className="py-2.5 pr-3 text-muted line-through decoration-error/50">{d.before}</td><td className="py-2.5 font-medium text-success">{d.after}</td></tr>
      ))}</tbody>
    </table>
  );
}

export function ApprovalActions({ a, compact }: { a: ApprovalRequest; compact?: boolean }) {
  const { d } = useUserData();
  const act = useApprovalActions();
  const router = useRouter();
  const [dlg, setDlg] = React.useState<null | "diff" | "source" | "run" | "signal">(null);
  const run = d.runs.find((r) => r.id === a.runId);
  const versions = d.jobVersions[a.jobId] ?? [];
  const cur = versions.find((v) => v.version === a.jobVersion);
  const prev = versions.find((v) => v.version === a.jobVersion - 1);
  const job = JOBS.find((j) => j.id === a.jobId);
  const pending = a.status === "대기" || a.status === "나중에";
  const disclosure = a.signal?.type === "disclosure" ? DISCLOSURES.find((x) => x.id === (a.signal as { disclosureId: string }).disclosureId) : undefined;
  const openResult = () => (a.signal ? (a.status === "승인" && a.applicationId && (a.signal.type === "retry" || a.signal.type === "disclosure") ? router.push(`/applications/${a.applicationId}${a.signal.type === "disclosure" ? "?tab=company" : ""}`) : setDlg("signal")) : router.push(resultHref));
  const hasSource = !a.signal || a.signal.type === "retry" || a.signal.type === "disclosure";
  const resultHref = a.kind === "경력기술서 수정안" ? `/studio/resume?doc=resume-${d.userId}-lg&mode=compare&job=${a.jobId}` : a.kind === "면접 준비 자료" ? `/interview?company=${a.companyId}` : a.applicationId ? `/applications/${a.applicationId}` : `/jobs/${a.jobId}/match`;
  return (
    <>
      <div className={cn("flex flex-wrap items-center gap-1.5", compact && "justify-end")}>
        {!compact && <Button size="xs" variant="secondary" onClick={() => setDlg("diff")}><FileDiff />변경 전후</Button>}
        {!compact && hasSource && <Button size="xs" variant="secondary" onClick={() => setDlg("source")}><ScrollText />원문 보기</Button>}
        <Button size="xs" variant="secondary" onClick={openResult}><FileText />결과물 열기</Button>
        {pending && <Button size="xs" variant="primary" onClick={() => act.approve(a)}><Check />승인</Button>}
        {pending && <Button size="xs" variant="danger-soft" onClick={() => act.reject(a)}><X />거절</Button>}
        <Dropdown>
          <DropdownTrigger asChild><Button size="icon-sm" variant="ghost" aria-label="더 보기"><MoreHorizontal /></Button></DropdownTrigger>
          <DropdownContent>
            {compact && <DropdownItem icon={<FileDiff />} onSelect={() => setDlg("diff")}>변경 전후 확인</DropdownItem>}
            {compact && hasSource && <DropdownItem icon={<ScrollText />} onSelect={() => setDlg("source")}>원문 보기</DropdownItem>}
            {!a.signal && <DropdownItem icon={<PenLine />} onSelect={() => router.push(resultHref.includes("studio") ? resultHref.replace("compare", "edit") : resultHref)}>편집</DropdownItem>}
            {a.status === "대기" && <DropdownItem icon={<Clock3 />} onSelect={() => act.snooze(a)}>나중에 확인</DropdownItem>}
            <DropdownItem icon={<Workflow />} onSelect={() => setDlg("run")}>AI 처리 과정 보기</DropdownItem>
          </DropdownContent>
        </Dropdown>
      </div>
      <Dialog open={dlg === "diff"} onOpenChange={(o) => !o && setDlg(null)}>
        <DialogContent title="변경 전후 확인" desc={`${a.title} · 공고 v${a.jobVersion}`} size="lg" footer={pending && a.signal?.type !== "consistency" ? <><Button variant="secondary" size="sm" onClick={() => { act.reject(a); setDlg(null); }}>거절</Button><Button size="sm" onClick={() => { act.approve(a); setDlg(null); }}>승인</Button></> : undefined}>
          <div className="space-y-5">
            <div className="rounded-[12px] bg-primary-surface p-4 text-[14px]"><div className="text-[12px] font-semibold text-primary">감지된 변경</div><div className="mt-1 text-fg">{a.change}</div></div>
            <DiffTable a={a} />
            {a.signal && <SignalDetail a={a} onDone={() => setDlg(null)} />}
            {!a.signal && prev && cur && (
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-[12px] border border-border p-4"><div className="mb-2 text-[12px] font-semibold text-muted">v{prev.version} 필수사항</div><ul className="space-y-1.5 text-[13px]">{prev.required.map((r) => <li key={r.id}>• {r.text}</li>)}</ul></div>
                <div className="rounded-[12px] border border-primary/40 p-4"><div className="mb-2 text-[12px] font-semibold text-primary">v{cur.version} 필수사항</div><ul className="space-y-1.5 text-[13px]">{cur.required.map((r) => <li key={r.id} className={cn(!prev.required.some((p) => p.text === r.text) && "rounded bg-success-surface px-1 font-medium text-success")}>• {r.text}</li>)}</ul></div>
              </div>
            )}
            <div className="text-[12px] text-muted">요청 생성 {fmtDateTime(a.createdAt)} · 만료 {fmtDateTime(a.expiresAt)} · 승인 직전 최신 버전과 만료 여부를 다시 확인해요.</div>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={dlg === "source"} onOpenChange={(o) => !o && setDlg(null)}>
        {disclosure ? (
          <DialogContent title="공시 원문 (가상)" desc={`${disclosure.title} · ${disclosure.location}`} size="lg" footer={<Link href={`/companies/${disclosure.companyId}/disclosures?id=${disclosure.id}`} className="text-[13px] text-primary">공시 화면 열기 →</Link>}>
            <pre className="font-sans text-[14px] leading-relaxed whitespace-pre-wrap text-fg">{disclosure.body}</pre>
          </DialogContent>
        ) : (
          <DialogContent title="채용공고 원문 (가상)" desc="실제 기업명을 사용한 가상 공고 · Mock Adapter" size="lg" footer={<Link href={`/jobs/${a.jobId}/preview`} className="text-[13px] text-primary">직무 분석 열기 →</Link>}>
            <pre className="font-sans text-[14px] leading-relaxed whitespace-pre-wrap text-fg">{job ? jobToText({ ...job, versions, currentVersion: a.jobVersion }) : "공고 원문을 찾을 수 없어요."}</pre>
          </DialogContent>
        )}
      </Dialog>
      <Dialog open={dlg === "run"} onOpenChange={(o) => !o && setDlg(null)}>
        <DialogContent title="AI 처리 과정" desc="에이전트별 작업 상태 · 사용 자료 · 도구 호출 · 중간 결과물" size="lg">
          {run ? <RunView run={run} /> : <div className="text-[13px] text-muted">실행 기록을 찾을 수 없어요.</div>}
        </DialogContent>
      </Dialog>
      {a.signal && <SignalDialog a={a} open={dlg === "signal"} onOpenChange={(o) => !o && setDlg(null)} />}
    </>
  );
}
