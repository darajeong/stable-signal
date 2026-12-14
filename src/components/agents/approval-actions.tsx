"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Clock3, FileDiff, FileText, MoreHorizontal, PenLine, ScrollText, Workflow, X } from "lucide-react";
import type { ApprovalRequest } from "@/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import { Dialog, DialogContent, Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from "@/components/ui/overlay";
import { useData, useUserData } from "@/stores/data";
import { RunView } from "./run-view";
import { toast } from "sonner";
import { cn, fmtDateTime } from "@/lib/utils";
import { jobToText } from "@/mocks/jobs";
import { JOBS } from "@/mocks/jobs";

export const approvalTone: Record<ApprovalRequest["status"], "primary" | "success" | "error" | "neutral" | "warning"> = { 대기: "primary", 승인: "success", 거절: "error", 무효화: "neutral", 만료: "neutral", 나중에: "warning" };

export function ApprovalStatusBadge({ a }: { a: ApprovalRequest }) {
  const label = a.status === "대기" ? "검토 대기" : a.status === "무효화" ? "최신 변경으로 무효화" : a.status === "나중에" ? "나중에 확인" : a.status;
  return <Badge tone={approvalTone[a.status]} size="sm">{label}</Badge>;
}

export function useApprovalActions() {
  const approve = useData((s) => s.approveRequest);
  const reject = useData((s) => s.rejectRequest);
  const snooze = useData((s) => s.snoozeRequest);
  const busy = React.useRef<Set<string>>(new Set());
  return {
    approve: (a: ApprovalRequest) => {
      const r = approve(a.id);
      const map: Record<string, [string, string]> = {
        APPROVED: ["승인했어요.", r.outboxCreated ? "모의 발송함에 1건 기록됐어요. 실제로 발송되지는 않아요." : "이미 발송 기록이 있어 중복 기록하지 않았어요."],
        ALREADY_DECIDED: ["이미 처리된 요청이에요.", "중복 발송은 기록하지 않았어요."],
        REJECTED_FINAL: ["거절된 요청은 다시 승인할 수 없어요.", ""],
        INVALIDATED_BY_NEW_VERSION: ["최신 공고 버전이 도착해 이 요청은 무효화됐어요.", "최신 수정안을 확인해 주세요."],
        EXPIRED: ["승인 기한이 지났어요.", ""],
        NOT_FOUND: ["요청을 찾을 수 없어요.", ""],
        FORBIDDEN: ["권한이 없어요.", ""],
      };
      const [t, d] = map[r.code];
      (r.ok ? toast.success : toast.error)(t, { description: d || undefined });
      busy.current.delete(a.id);
    },
    reject: (a: ApprovalRequest) => { if (reject(a.id)) toast("거절했어요. 이 요청은 다시 진행되지 않아요."); },
    snooze: (a: ApprovalRequest) => { snooze(a.id); toast("나중에 확인할 목록으로 옮겼어요."); },
  };
}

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
  const [dlg, setDlg] = React.useState<null | "diff" | "source" | "run">(null);
  const run = d.runs.find((r) => r.id === a.runId);
  const versions = d.jobVersions[a.jobId] ?? [];
  const cur = versions.find((v) => v.version === a.jobVersion);
  const prev = versions.find((v) => v.version === a.jobVersion - 1);
  const job = JOBS.find((j) => j.id === a.jobId)!;
  const pending = a.status === "대기" || a.status === "나중에";
  const resultHref = a.kind === "경력기술서 수정안" ? `/studio/resume?doc=resume-${d.userId}-lg&mode=compare&job=${a.jobId}` : a.kind === "면접 준비 자료" ? `/interview?company=${a.companyId}` : a.applicationId ? `/applications/${a.applicationId}` : `/jobs/${a.jobId}/match`;
  return (
    <>
      <div className={cn("flex flex-wrap items-center gap-1.5", compact && "justify-end")}>
        {!compact && <Button size="xs" variant="secondary" onClick={() => setDlg("diff")}><FileDiff />변경 전후</Button>}
        {!compact && <Button size="xs" variant="secondary" onClick={() => setDlg("source")}><ScrollText />원문 보기</Button>}
        <Button size="xs" variant="secondary" onClick={() => router.push(resultHref)}><FileText />결과물 열기</Button>
        {pending && <Button size="xs" variant="primary" onClick={() => act.approve(a)}><Check />승인</Button>}
        {pending && <Button size="xs" variant="danger-soft" onClick={() => act.reject(a)}><X />거절</Button>}
        <Dropdown>
          <DropdownTrigger asChild><Button size="icon-sm" variant="ghost" aria-label="더 보기"><MoreHorizontal /></Button></DropdownTrigger>
          <DropdownContent>
            {compact && <DropdownItem icon={<FileDiff />} onSelect={() => setDlg("diff")}>변경 전후 확인</DropdownItem>}
            {compact && <DropdownItem icon={<ScrollText />} onSelect={() => setDlg("source")}>원문 보기</DropdownItem>}
            <DropdownItem icon={<PenLine />} onSelect={() => router.push(resultHref.includes("studio") ? resultHref.replace("compare", "edit") : resultHref)}>편집</DropdownItem>
            {a.status === "대기" && <DropdownItem icon={<Clock3 />} onSelect={() => act.snooze(a)}>나중에 확인</DropdownItem>}
            <DropdownItem icon={<Workflow />} onSelect={() => setDlg("run")}>AI 처리 과정 보기</DropdownItem>
          </DropdownContent>
        </Dropdown>
      </div>
      <Dialog open={dlg === "diff"} onOpenChange={(o) => !o && setDlg(null)}>
        <DialogContent title="변경 전후 확인" desc={`${a.title} · 공고 v${a.jobVersion}`} size="lg" footer={pending ? <><Button variant="secondary" size="sm" onClick={() => { act.reject(a); setDlg(null); }}>거절</Button><Button size="sm" onClick={() => { act.approve(a); setDlg(null); }}>승인</Button></> : undefined}>
          <div className="space-y-5">
            <div className="rounded-[12px] bg-primary-surface p-4 text-[14px]"><div className="text-[12px] font-semibold text-primary">감지된 변경</div><div className="mt-1 text-fg">{a.change}</div></div>
            <DiffTable a={a} />
            {prev && cur && (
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
        <DialogContent title="채용공고 원문 (가상)" desc="실제 기업명을 사용한 가상 공고 · Mock Adapter" size="lg" footer={<Link href={`/jobs/${a.jobId}/preview`} className="text-[13px] text-primary">직무 분석 열기 →</Link>}>
          <pre className="font-sans text-[14px] leading-relaxed whitespace-pre-wrap text-fg">{jobToText({ ...job, versions, currentVersion: a.jobVersion })}</pre>
        </DialogContent>
      </Dialog>
      <Dialog open={dlg === "run"} onOpenChange={(o) => !o && setDlg(null)}>
        <DialogContent title="AI 처리 과정" desc="에이전트별 작업 상태 · 사용 자료 · 도구 호출 · 중간 결과물" size="lg">
          {run ? <RunView run={run} /> : <div className="text-[13px] text-muted">실행 기록을 찾을 수 없어요.</div>}
        </DialogContent>
      </Dialog>
    </>
  );
}
