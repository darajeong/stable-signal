"use client";
import Link from "next/link";
import { approvalReviewHref } from "@/features/agent/review";
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { BellOff, Search } from "lucide-react";
import { useUserData } from "@/stores/data";
import { isSilentRun, silentReasonCounts, silentReasonOf, silentReasons, type SilentReason } from "@/features/agent/silent-activity";
import { briefingItems } from "@/features/agent/briefing";
import { DECISION_SHORT } from "@/features/backend/demo-events";
import type { Decision } from "@/types";
import { Card, Chip, Empty, Input, SectionTitle, SimBadge, Stat } from "@/components/ui/primitives";
import { RunView, DecisionBadge } from "@/components/agents/run-view";
import { Sig } from "@/components/brand/sig";
import { cn, fmtDateTime } from "@/lib/utils";

export function ActivityPanel() {
  const sp = useSearchParams();
  const { d } = useUserData();
  const filter = sp.get("filter");
  const [f, setF] = React.useState<"전체" | Decision | "추가 확인">(
    filter === "attention" ? "추가 확인" : filter === "silent" ? "SILENT" : "전체",
  );
  const [reason, setReason] = React.useState<SilentReason | "all">(
    silentReasons.find(item => item.id === sp.get("reason"))?.id ?? "all",
  );
  const silentRuns = d.runs.filter(isSilentRun);
  const counts = silentReasonCounts(silentRuns);
  const attentionIds = new Set(briefingItems(d).needsAttention.map(run => run.id));
  const [q, setQ] = React.useState("");
  const [sel, setSel] = React.useState<string | null>(sp.get("run"));
  const list = d.runs.filter(r => {
    const matches = f === "전체" || (f === "추가 확인" ? attentionIds.has(r.id) : f === "SILENT" ? isSilentRun(r) : r.decision === f);
    const category = silentReasonOf(r);
    const label = silentReasons.find(item => item.id === category)?.label ?? "";
    return matches && (f !== "SILENT" || reason === "all" || category === reason)
      && (!q.trim() || `${r.title} ${r.reasonCode} ${r.reason} ${label}`.toLowerCase().includes(q.trim().toLowerCase()));
  });
  const run = list.find(r => r.id === sel) ?? (f === "SILENT" ? undefined : list[0]);
  const selectedSilent = run && isSilentRun(run);
  const origin = sp.get("from") === "review" ? d.runs.find(item => item.id === sp.get("run")) : undefined;
  const approval = d.approvals.find(item => item.id === origin?.approvalId);
  return (
    <div>
      {approval && <Link href={approvalReviewHref(approval.id, sp.get("returnHome") === "1") + "&process=1#work-trace"} className="mb-4 inline-block text-sm font-medium text-primary hover:underline">검토 패널의 작업 과정으로 돌아가기</Link>}
      <SectionTitle desc="시그가 예시 공고를 보고 판단한 기록이에요. 조용히 넘긴 일도 이유와 함께 남아요.">
        <span className="inline-flex items-center gap-2">예시 처리 기록<SimBadge label="예시" /></span>
      </SectionTitle>
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["전체 처리", d.runs.length], [DECISION_SHORT.ACTION, d.runs.filter((r) => r.decision === "ACTION").length], [DECISION_SHORT.SILENT, silentRuns.length], [DECISION_SHORT.HOLD, d.runs.filter((r) => r.decision === "HOLD").length]].map(([l, v]) => <Card key={l as string} className="p-4"><Stat label={l} value={`${v}건`} /></Card>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card className="h-fit overflow-hidden">
          <div className="space-y-3 border-b border-border p-3">
            <div className="relative"><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" /><Input value={q} onChange={(e) => setQ(e.target.value)} aria-label="활동 기록 검색" placeholder="기업 이름이나 이유로 찾기" className="h-9 pl-9 text-[13px]" /></div>
            <div className="flex flex-wrap gap-1.5">{(["전체", "ACTION", "SILENT", "HOLD", "추가 확인"] as const).filter((x) => x !== "추가 확인" || f === x).map((x) => <Chip key={x} active={f === x} onClick={() => { setF(x); setReason("all"); setSel(null); }}>{x === "전체" ? x : x === "추가 확인" ? "아직 확인할 것" : DECISION_SHORT[x]}</Chip>)}</div>
            {f === "SILENT" && <div role="group" aria-label="조용히 넘긴 이유" className="flex flex-wrap gap-1.5 border-t border-border pt-3">
              <Chip active={reason === "all"} onClick={() => { setReason("all"); setSel(null); }}>모든 이유 {silentRuns.length}</Chip>
              {silentReasons.map(item => <Chip key={item.id} active={reason === item.id}
                onClick={() => { setReason(item.id); setSel(null); }}>{item.label} {counts[item.id]}</Chip>)}
            </div>}
          </div>
          <ul className="max-h-[70vh] divide-y divide-border overflow-y-auto scroll-thin">
            {list.map((r) => (
              <li key={r.id}><button onClick={() => setSel(r.id)} className={cn("w-full px-4 py-3 text-left hover:bg-surface-2/50", run?.id === r.id && "bg-primary-surface/40")}>
                <div className="flex items-center gap-2"><DecisionBadge d={r.decision} code={r.reasonCode} />{!r.notified && <BellOff className="size-3.5 text-muted" aria-label="알림 없음" />}<span className="ml-auto text-[11px] text-muted">{fmtDateTime(r.createdAt)}</span></div>
                <div className="mt-1 truncate text-[13px] font-medium">{r.title}</div>
                <div className="mt-0.5 truncate text-[11px] text-muted">{silentReasons.find(item => item.id === silentReasonOf(r))?.label ?? r.reason}</div>
              </button></li>
            ))}
            {!list.length && <li><Empty title={f === "SILENT" ? "이 이유로 넘긴 기록이 없어요." : "기록이 없어요."} /></li>}
          </ul>
        </Card>
        <div id="run-record" className="min-w-0 scroll-mt-24">
          {run && selectedSilent && <Card className="mb-3 p-4"><p className="font-semibold">{silentReasons.find(item => item.id === silentReasonOf(run))?.label} · 추가 알림 0건</p><p className="mt-1 break-words text-sm text-fg-2">{run.reason}</p></Card>}
          {run ? <RunView key={run.id} run={run} /> : <Card><Empty icon={<Sig mood="calm" size={56} />} title={f === "SILENT" ? "기록을 고르면 넘긴 이유가 나와요." : "기록을 선택하세요."} /></Card>}
          {run && <Card className="mt-4 p-5 text-[13px]"><details><summary className="cursor-pointer font-semibold">개발자용 상세</summary><dl className="mt-3 grid grid-cols-[90px_minmax(0,1fr)] [&_dd]:break-words gap-y-1.5"><dt className="text-muted">판정</dt><dd>{run.decision}</dd><dt className="text-muted">사유 코드</dt><dd className="font-mono">{run.reasonCode}</dd><dt className="text-muted">이벤트 ID</dt><dd className="font-mono">{run.eventId}</dd><dt className="text-muted">공고</dt><dd>{run.jobId}</dd><dt className="text-muted">근거 재검색</dt><dd>{run.evidenceRetries}/2</dd><dt className="text-muted">알림</dt><dd>{run.notified ? "발송(앱 내)" : "없음 (SILENT)"}</dd><dt className="text-muted">상태</dt><dd>{run.status}</dd></dl></details></Card>}
        </div>
      </div>
    </div>
  );
}
