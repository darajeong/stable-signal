"use client";
/**
 * 실제 백엔드 결과 카드 (노션 12/17 다라 '화면에 결과 표시'). GET /state의 가장 최근 결과물 실행을 보여 준다.
 * - match: /jobs/[id]/match → 적합도 + 앞에 둘 프로젝트 TOP5
 * - strategy: /applications/[id] → 지원 전략서(결과물 본문 + 공고에서 달라진 점)
 * - revision: /studio/resume → 경력기술서 수정안(결과물 본문)
 * 목업 공고와 예제 공고(JOB-001 등)는 서로 다른 데이터라, 어떤 예제 공고의 결과인지 카드에 적는다.
 * 백엔드가 꺼져 있거나 결과가 없으면 아무것도 그리지 않는다(목업 화면은 그대로).
 */
import * as React from "react";
import Link from "next/link";
import { ExternalLink, Server } from "lucide-react";
import { Badge, Card } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { latestWithDraft, traceUrl, useBackendState } from "@/features/backend/use-backend";
import { DraftText } from "@/components/agents/draft-text";

type View = "match" | "strategy" | "revision";

const TITLE: Record<View, string> = {
  match: "실제 백엔드 적합도 · TOP5",
  strategy: "실제 백엔드 지원 전략서",
  revision: "실제 백엔드 경력기술서 수정안",
};

/** requirements.md에서 '이전 버전과 달라진 점' 부분만 꺼낸다. */
function changes(requirements?: string): string | null {
  const match = requirements?.match(/##\s*이전 버전과 달라진 점\s*\n([\s\S]*?)(?=\n##\s|$)/);
  return match ? match[1].trim() : null;
}

export function BackendResultCard({ view, className, jobId }: { view: View; className?: string; jobId?: string }) {
  const { userId, state, error, waking, loading } = useBackendState();
  // 적합도 화면은 적합도 결과가 있는 가장 최근 실행을 쓴다 (가장 최근 실행이 다른 종류여도 사라지지 않게)
  const run = view === "match"
    ? state?.runs.find(r => (!jobId || r.job_id === jobId) && r.result.draft && r.result.matching)
    : latestWithDraft(state);
  // 적합도 화면에서는 카드가 갑자기 없어 보이지 않게, 불러오는 중·연결 실패·결과 없음도 알려 준다
  if (view === "match" && (!state || !run || !run.result.matching)) {
    const msg = loading || waking ? "실제 백엔드(Deep Agents)에서 적합도 결과를 불러오는 중이에요. 서버가 잠들어 있었다면 1~2분 걸릴 수 있어요."
      : error ? "실제 백엔드에 연결하지 못했어요. 아래는 목업 데이터로 계산한 결과예요."
      : "이 공고에 연결된 백엔드 적합도 실행 기록이 없어요. 아래에서 현재 프로필로 계산한 적합도를 볼 수 있어요.";
    return (
      <Card className={className ?? "mb-5 p-5"}>
        <div className="flex flex-wrap items-center gap-2 text-[14px] font-semibold"><Server className={cn("size-4", loading || waking ? "animate-pulse text-primary" : "text-muted")} />{TITLE.match}<Badge tone="primary" size="sm">Deep Agents</Badge>
          <Link href="/inbox?tab=activity" className="ml-auto text-[12px] font-normal text-primary hover:underline">실행 기록 →</Link></div>
        <p className="mt-1 text-[13px] text-muted">{msg}</p>
      </Card>
    );
  }
  if (!state || !run) return null;
  const draft = run.result.draft!;
  const matching = run.result.matching;
  const trace = traceUrl(state, run);
  const diff = changes(draft.files?.["/work/requirements.md"]);

  return (
    <Card className={className ?? "mb-5 p-5"}>
      <div className="flex flex-wrap items-center gap-2 text-[14px] font-semibold">
        <Server className="size-4 text-primary" />{TITLE[view]}
        <Badge tone="outline" size="sm">{run.event_id} · {userId}</Badge>
        <Badge tone={draft.made_by === "agent" ? "primary" : "outline"} size="sm">{draft.made_by === "agent" ? "Deep Agents" : "임시 초안 (모델 없음)"}</Badge>
        <Badge tone="neutral" size="sm">{run.status}</Badge>
        <span className="ml-auto flex items-center gap-3 text-[12px] font-normal">
          {trace && <a href={trace} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">Trace <ExternalLink className="size-3" /></a>}
          <Link href="/inbox?tab=activity" className="text-primary hover:underline">실행 기록 →</Link>
        </span>
      </div>
      <p className="mt-1 text-[12px] text-muted">아래 목업 화면과 별개로, 예제 공고 {run.job_id} v{run.version}를 파이썬 백엔드가 실제로 처리한 결과예요.</p>

      {view === "match" && matching && (
        <div className="mt-4 grid gap-4 md:grid-cols-[180px_1fr]">
          <div className="rounded-[12px] bg-surface-2 p-4 text-center">
            <div className="text-[12px] text-muted">적합도</div>
            <div className="text-[34px] font-bold tracking-tight">{matching.fit.score}<span className="text-[15px] font-medium text-muted">점</span></div>
            <div className="text-[12px] text-muted">필수 {matching.fit.required[0]}/{matching.fit.required[1]} · 우대 {matching.fit.preferred[0]}/{matching.fit.preferred[1]}</div>
          </div>
          <div>
            <div className="mb-2 text-[13px] font-semibold">앞에 둘 프로젝트 TOP{matching.top_projects.length}</div>
            {matching.top_projects.length === 0 ? <p className="text-[12px] text-muted">근거가 연결된 프로젝트가 없어요.</p> : (
              <ol className="space-y-1.5 text-[13px]">
                {matching.top_projects.map((p, i) => (
                  <li key={p.project} className="rounded-[8px] border border-border px-3 py-2">
                    <span className="mr-2 font-semibold text-primary">{i + 1}</span>{p.title}
                    <span className="ml-2 font-mono text-[11px] text-muted">{p.project}</span>
                    <div className="mt-0.5 text-[12px] text-fg-2">{p.requirements.join(" · ")}</div>
                  </li>
                ))}
              </ol>
            )}
            <div className="mt-3 text-[12px] text-muted">요건별 근거: {matching.requirements.map((r) => `${r.kind} "${r.requirement}" ${r.refs.length ? "✓" : "근거 없음"}`).join(" / ")}</div>
          </div>
        </div>
      )}

      {view !== "match" && (
        <div className="mt-4 space-y-3">
          {diff && (
            <div className="rounded-[10px] border border-primary/30 bg-primary/5 p-3 text-[13px]">
              <div className="mb-1 font-semibold">공고에서 달라진 점 (posting-analyst)</div>
              <div className="whitespace-pre-line text-fg-2">{diff}</div>
            </div>
          )}
          <div className="text-[12px] text-muted">{draft.subject} → {draft.recipient || "받는 곳 없음"}</div>
          <DraftText className="max-h-[360px] overflow-auto rounded-[10px] border border-border bg-surface-2 p-3 font-sans text-[13px] leading-6 whitespace-pre-wrap scroll-thin" draft={draft} />
        </div>
      )}
    </Card>
  );
}
