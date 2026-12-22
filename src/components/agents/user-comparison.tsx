"use client";

import { useMemo, useState } from "react";
import { compareDemoUsers, COMPARISON_JOBS } from "@/features/agent/user-comparison";
import { Avatar, Badge, Card, NativeSelect, SimBadge } from "@/components/ui/primitives";
import { decisionTone } from "./run-view";

/** 판단을 짧은 말로. ACTION 같은 원래 이름은 올려 두면 보인다 */
const SHORT = { ACTION: "할 일 준비", SILENT: "조용히 넘김", HOLD: "확인 필요" } as const;

export function UserComparison() {
  const [jobId, setJobId] = useState<(typeof COMPARISON_JOBS)[number]["id"]>("lg-tvod");
  const { before, after, deadlineDay, rows } = useMemo(() => compareDemoUsers(jobId), [jobId]);

  return (
    <section id="user-comparison" aria-labelledby="user-comparison-title" className="space-y-4 scroll-mt-32">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="user-comparison-title" className="text-lg font-semibold">데모 사용자 4명 비교</h2>
            <SimBadge label="고정 예제 비교" />
          </div>
          <p className="mt-1 text-sm text-muted">같은 사건을 가상 프로필 4명에게 재생해요. 결과는 이 화면에서만 확인할 수 있어요.</p>
        </div>
        <label className="w-full max-w-xs text-sm font-medium">
          비교할 공고
          <NativeSelect className="mt-1" value={jobId} onChange={(event) => setJobId(event.target.value as typeof jobId)}>
            {COMPARISON_JOBS.map((job) => <option key={job.id} value={job.id}>{job.label}</option>)}
          </NativeSelect>
        </label>
      </div>

      <div aria-live="polite" className="rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm">
        <div className="flex flex-wrap items-center gap-2 font-semibold"><Badge tone="outline">v{before.version} → v{after.version}</Badge>{after.changeNote}</div>
        <p className="mt-1.5 text-muted">공고 변경을 처리한 뒤 {deadlineDay}로 이동해 별도의 마감 D-3 알림도 확인해요.</p>
      </div>

      <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
        {rows.map(({ user, application, run, deadlineRun, approval, evidence }) => (
          <Card key={user.id} className="flex min-w-0 flex-col gap-4 p-4 break-keep">
            <div className="flex items-start gap-3">
              <Avatar name={user.name} color={user.avatarColor} size={36} />
              <div>
                <h3 className="font-semibold">{user.name}</h3>
                <p className="text-xs text-muted">{application?.stage ?? "지원 이력 없음"}{application?.stage === "지원 완료" && ` · 제출 v${application.jobVersion}`}</p>
              </div>
            </div>

            <div className="space-y-2 text-sm">
              <div className="flex flex-wrap items-center gap-2"><h4 className="font-semibold">공고 변경 판단</h4><Badge tone={decisionTone[run.decision]} size="sm" title={`${run.decision} · ${run.reasonCode}`}>{SHORT[run.decision]}</Badge></div>
              <p>{run.reason}</p>
              {evidence.length > 0 && <ul className="space-y-2 text-xs text-muted">
                {evidence.map((source) => <li key={`${source.projectId}-${source.requirement}`}>
                  <span className="font-medium text-fg-2">{source.project}</span> · {source.requirement}
                  {!!source.documents.length && <div className="break-all">{source.documents.join(" · ")}</div>}
                </li>)}
              </ul>}
              {run.evidenceRetries > 0 && <p className="text-xs text-muted">근거 재검색 {run.evidenceRetries}회 · 역할과 성과를 확인할 자료 필요</p>}
              <p className="text-xs text-fg-2">
                {approval ? `${approval.kind} · 승인 대기` : run.decision === "HOLD" ? "추가 자료 확인 · 승인 요청 없음" : "결과물 없음"} · {run.notified ? "알림 대상" : "알림 없음"}
              </p>
              {approval?.diff?.length ? <details className="text-xs">
                <summary className="cursor-pointer font-medium text-primary">결과물 변경 전후 보기</summary>
                <dl className="mt-2 space-y-2">
                  {approval.diff.map(({ field, before, after }, index) => <div key={`${field}-${index}`}><dt className="font-medium">{field}</dt><dd className="text-muted">{before} → {after}</dd></div>)}
                </dl>
              </details> : null}
            </div>

            <div className="mt-auto space-y-1.5 border-t border-border pt-3 text-sm">
              <div className="flex flex-wrap items-center gap-2"><h4 className="font-semibold">마감 D-3 확인</h4><Badge tone={deadlineRun.notified ? "primary" : "neutral"} size="sm">{deadlineRun.notified ? "마감 알림 대상" : "마감 알림 없음"}</Badge></div>
              <p className="text-xs text-muted">{application?.stage === "지원 완료" ? "이미 제출한 지원 건이라 접수 마감 알림 대상에서 제외돼요." : application?.stage === "지원 철회" ? "철회한 지원 건이라 접수 마감 알림 대상에서 제외돼요." : deadlineRun.reason}</p>
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
