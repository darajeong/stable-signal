"use client";
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { BellOff, Search } from "lucide-react";
import { useUserData } from "@/stores/data";
import type { Decision } from "@/types";
import { Card, Chip, Empty, Input, PageHeader, SimBadge, Stat } from "@/components/ui/primitives";
import { RunView, DecisionBadge } from "@/components/agents/run-view";
import { Sig } from "@/components/brand/sig";
import { cn, fmtDateTime } from "@/lib/utils";

export default function ActivityPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}
function Inner() {
  const sp = useSearchParams();
  const { d } = useUserData();
  const [f, setF] = React.useState<"전체" | Decision>("전체");
  const [q, setQ] = React.useState("");
  const [sel, setSel] = React.useState<string | null>(sp.get("run") ?? d.runs[0]?.id ?? null);
  const list = d.runs.filter((r) => (f === "전체" || r.decision === f) && (!q || (r.title + r.reasonCode + r.reason).toLowerCase().includes(q.toLowerCase())));
  const run = d.runs.find((r) => r.id === sel);
  return (
    <div>
      <PageHeader title="처리 기록" desc="모든 공고 이벤트의 판단 결과와 에이전트 실행 과정을 기록해요. 모델의 비공개 사고 과정은 노출하지 않고, 작업 상태·도구·근거·결과만 보여줘요." eyebrow={<SimBadge label="시뮬레이션 실행 기록" />} />
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["전체 처리", d.runs.length], ["검토할 작업 (ACTION)", d.runs.filter((r) => r.decision === "ACTION").length], ["무알림 종료 (SILENT)", d.runs.filter((r) => r.decision === "SILENT").length], ["보류 (HOLD)", d.runs.filter((r) => r.decision === "HOLD").length]].map(([l, v]) => <Card key={l as string} className="p-4"><Stat label={l} value={`${v}건`} /></Card>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-[420px_1fr]">
        <Card className="h-fit overflow-hidden">
          <div className="space-y-3 border-b border-border p-3">
            <div className="relative"><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="기업, 사유 코드 검색" className="h-9 pl-9 text-[13px]" /></div>
            <div className="flex flex-wrap gap-1.5">{(["전체", "ACTION", "SILENT", "HOLD"] as const).map((x) => <Chip key={x} active={f === x} onClick={() => setF(x)}>{x}</Chip>)}</div>
          </div>
          <ul className="max-h-[70vh] divide-y divide-border overflow-y-auto scroll-thin">
            {list.map((r) => (
              <li key={r.id}><button onClick={() => setSel(r.id)} className={cn("w-full px-4 py-3 text-left hover:bg-surface-2/50", sel === r.id && "bg-primary-surface/40")}>
                <div className="flex items-center gap-2"><DecisionBadge d={r.decision} code={r.reasonCode} />{!r.notified && <BellOff className="size-3.5 text-muted" aria-label="알림 없음" />}<span className="ml-auto text-[11px] text-muted">{fmtDateTime(r.createdAt)}</span></div>
                <div className="mt-1 truncate text-[13px] font-medium">{r.title}</div>
                <div className="mt-0.5 font-mono text-[11px] text-muted">{r.reasonCode}</div>
              </button></li>
            ))}
            {!list.length && <li><Empty title="기록이 없어요." /></li>}
          </ul>
        </Card>
        <div>{run ? <RunView run={run} /> : <Card><Empty icon={<Sig mood="calm" size={56} />} title="기록을 선택하세요." /></Card>}
          {run && <Card className="mt-4 p-5 text-[13px]"><div className="mb-2 font-semibold">기술 상세</div><dl className="grid grid-cols-[140px_1fr] gap-y-1.5"><dt className="text-muted">판정</dt><dd>{run.decision}</dd><dt className="text-muted">사유 코드</dt><dd className="font-mono">{run.reasonCode}</dd><dt className="text-muted">이벤트 ID</dt><dd className="font-mono">{run.eventId}</dd><dt className="text-muted">공고</dt><dd>{run.jobId}</dd><dt className="text-muted">근거 재검색</dt><dd>{run.evidenceRetries}/2</dd><dt className="text-muted">알림</dt><dd>{run.notified ? "발송(앱 내)" : "없음 (SILENT)"}</dd><dt className="text-muted">상태</dt><dd>{run.status}</dd></dl></Card>}
        </div>
      </div>
    </div>
  );
}
