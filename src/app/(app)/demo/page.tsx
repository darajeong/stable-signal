"use client";
import * as React from "react";
import Link from "next/link";
import { CheckCircle2, CircleDashed, Play, PlayCircle, RotateCcw, XCircle, Zap } from "lucide-react";
import { SCENARIOS, runScenario, type ScenarioResult } from "@/features/agent/scenarios";
import { makeEvent, latestVersion, DECISION_COPY } from "@/features/agent/engine";
import { useData, useUserData } from "@/stores/data";
import { USERS } from "@/mocks/users";
import { JOBS, correctLgPosting, extendSamsungDeadline } from "@/mocks/jobs";
import { APP_STAGES, type AgentRun, type AppStage, type JobVersion } from "@/types";
import { Avatar, Badge, Callout, Card, CardHeader, Label, NativeSelect, PageHeader, SimBadge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { RunView, DecisionBadge } from "@/components/agents/run-view";
import { UserComparison } from "@/components/agents/user-comparison";
import { SignalDemo } from "@/components/agents/signal-demo";
import { DeadlineCard } from "@/components/dashboard/deadline-card";
import { EveCard } from "@/components/dashboard/eve-card";
import { BackendPanel } from "@/components/agents/backend-panel";
import { co } from "@/lib/lookup";
import { fmtDateTime } from "@/lib/utils";
import { seoulDay, shiftDemoDate } from "@/lib/schedule";
import { toast } from "sonner";

const EVENT_KINDS = ["신규 공고", "공고 변경(현재 버전 재전송)", "공고 정정(새 버전)", "과거 버전 재전송", "필수 서류 누락 정정", "지원 상태 변경", "마감 D-3 시간 이동"] as const;
type EventKind = (typeof EVENT_KINDS)[number];

type Stored = Omit<ScenarioResult, "state"> & { runs: AgentRun[] };

export default function DemoPage() {
  const { d, user } = useUserData();
  const update = useData((s) => s.update);
  const switchUser = useData((s) => s.switchUser);
  const resetUser = useData((s) => s.resetUser);
  const ingest = useData((s) => s.ingest);
  const results = d.demoResults as unknown as Record<string, Stored>;
  const [view, setView] = React.useState<{ kind: "before" | "after" | "runs" | "output"; r: Stored } | null>(null);
  const [showPreparationDemo, setShowPreparationDemo] = React.useState(false);
  const [liveRun, setLiveRun] = React.useState<AgentRun | null>(null);

  const exec = (id: string) => {
    const def = SCENARIOS.find((s) => s.id === id)!;
    const r = runScenario(def);
    const stored: Stored = { ...r, runs: r.state.runs.filter((x) => r.runIds.includes(x.id)) } as Stored;
    delete (stored as Partial<ScenarioResult>).state;
    update((dd) => ({ demoResults: { ...dd.demoResults, [id]: stored as unknown as ScenarioResult } }));
    return r.pass;
  };
  const runAll = () => { const passed = SCENARIOS.map((s) => exec(s.id)).filter(Boolean).length; toast[passed === SCENARIOS.length ? "success" : "error"](`7개 시나리오 중 ${passed}개 통과`, { description: "결과는 처리 로직에서 계산된 값이에요." }); };

  // 자유 이벤트 생성기 (현재 사용자 실제 상태에 반영)
  const [jobId, setJobId] = React.useState("lg-tvod");
  const [kind, setKind] = React.useState<EventKind>("공고 정정(새 버전)");
  const [stage, setStage] = React.useState<AppStage>("서류 합격");
  const fire = (jobId: string, kind: EventKind, preset = false) => {
    const v = latestVersion(d, jobId);
    const application = d.applications.find((a) => a.jobId === jobId);
    if (kind === "지원 상태 변경" && !application) {
      toast.error("이 공고에 대한 지원 건이 없어요.", { description: "지원 관리에서 먼저 지원 건을 추가하세요." });
      return;
    }
    let ev;
    if (kind === "신규 공고") ev = makeEvent(user.id, "JOB_CREATED", jobId, v.version);
    else if (kind === "공고 변경(현재 버전 재전송)") ev = makeEvent(user.id, "JOB_UPDATED", jobId, v.version);
    else if (kind === "과거 버전 재전송") ev = makeEvent(user.id, "JOB_UPDATED", jobId, Math.max(1, v.version - 1));
    else if (kind === "지원 상태 변경") ev = makeEvent(user.id, "APPLICATION_STATUS_CHANGED", jobId, v.version, { toStage: stage, applicationId: application?.id });
    else if (kind === "마감 D-3 시간 이동") {
      ev = makeEvent(user.id, "DEADLINE_CHECK", jobId, v.version, { deadlineAsOf: shiftDemoDate(seoulDay(v.deadline), -3) });
    }
    else if (preset && jobId === "lg-tvod" && v.version >= 3) {
      ev = makeEvent(user.id, "JOB_UPDATED", jobId, v.version);
    }
    else if (preset && jobId === "lg-tvod" && v.version === 1) {
      const version = JOBS.find((j) => j.id === jobId)!.versions.find((candidate) => candidate.version === 2)!;
      ev = makeEvent(user.id, "JOB_UPDATED", jobId, version.version, { version });
    }
    else if (jobId === "samsung-gbs" && kind === "공고 정정(새 버전)") {
      const version = extendSamsungDeadline({
        ...v, id: `${jobId}-v${v.version + 1}`, version: v.version + 1, publishedAt: new Date().toISOString(),
      });
      ev = makeEvent(user.id, "JOB_UPDATED", jobId, version.version, { version });
    }
    else {
      const missingDocuments = kind === "필수 서류 누락 정정";
      const deadline = missingDocuments ? v.deadline : new Date(Date.parse(v.deadline) + 3 * 86400000).toISOString();
      const nv: JobVersion = jobId === "lg-tvod" && v.version === 2 && kind === "공고 정정(새 버전)"
        ? correctLgPosting(v)
        : { ...v, id: `${jobId}-v${v.version + 1}`, version: v.version + 1, publishedAt: new Date().toISOString(), documents: missingDocuments ? undefined : v.documents, changeNote: missingDocuments ? "[정정] 제출 서류 항목이 원문에서 삭제되었습니다." : `[정정] 마감일이 ${seoulDay(deadline)}로 변경되었습니다.`, deadline };
      ev = makeEvent(user.id, "JOB_UPDATED", jobId, nv.version, { version: nv });
    }
    const r = ingest(ev);
    setLiveRun(r.run);
    (r.decision === "ACTION" ? toast.success : r.decision === "HOLD" ? toast.warning : toast)(DECISION_COPY[r.decision], { description: `${r.run.reason}${r.invalidated.length ? ` · 이전 승인 요청 ${r.invalidated.length}건 무효화` : ""}` });
  };

  return (
    <div className="space-y-8">
      <PageHeader title="시그 데모" desc="사용자를 선택한 뒤 서버 실행, 공고 시뮬레이션, 고정 시나리오 검증을 체험해요." />

      <nav aria-label="데모 영역" className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-primary">
        <a href="#backend-execution">실제 백엔드 실행</a>
        <a href="#quick-simulation">빠른 시뮬레이션</a>
        <a href="#user-comparison">4명 비교</a>
        <a href="#verification-records">검증 기록</a>
      </nav>

      <section id="demo-user" aria-labelledby="demo-user-title" className="scroll-mt-24">
        <h2 id="demo-user-title" className="text-[16px] font-semibold">데모 사용자</h2>
        <p className="mb-3 mt-1 text-[13px] text-muted">LG전자 TVOD 공고 v2 기준 예상 결과예요. 초기화하면 해당 사용자의 브라우저 시뮬레이션만 처음으로 돌아가요.</p>
        {!d.workspaceId && <p className="mb-3 text-[13px] text-muted">이전에 저장한 {user.name}의 자료를 유지하고 있어요. 새 예시로 시작하려면 필요한 자료를 보관한 뒤 이 사용자만 초기화해 주세요.</p>}
        <Card className="grid items-start gap-4 p-4 md:grid-cols-[minmax(0,16rem)_1fr_auto]">
          <NativeSelect aria-labelledby="demo-user-title" value={user.id} onChange={(event) => {
            switchUser(event.target.value);
            setLiveRun(null);
            setView(null);
          }}>
            {USERS.map((profile) => <option key={profile.id} value={profile.id}>{profile.name} · {profile.backendId}</option>)}
          </NativeSelect>
          <div className="flex min-w-0 items-start gap-3">
            <Avatar name={user.name} color={user.avatarColor} size={36} />
            <div className="min-w-0 break-keep text-[13px]">
              <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{user.persona}</span><DecisionBadge d={user.expectedDecision} /></div>
              <p className="mt-1 text-muted">{user.demoNote}</p>
            </div>
          </div>
          <Button size="sm" variant="ghost" onClick={() => {
            if (!window.confirm(user.name + "의 브라우저 작업 공간을 초기화할까요? 이 사용자가 수정한 자료와 처리·검증 기록이 사라져요.")) return;
            resetUser(user.id);
            setLiveRun(null);
            setView(null);
            toast.success(user.name + "의 작업 공간을 초기화했어요.");
          }}><RotateCcw />이 사용자 작업 공간 초기화</Button>
        </Card>
      </section>

      <BackendPanel />
      <details id="preparation-demo" className="scroll-mt-24 rounded-xl border border-border p-4"
        onToggle={event => setShowPreparationDemo(event.currentTarget.open)}>
        <summary className="cursor-pointer font-semibold">마감 체크리스트·면접 전날 브리핑 시연</summary>
        {showPreparationDemo && <div className="mt-4 space-y-4"><DeadlineCard /><EveCard /></div>}
      </details>

      <section id="quick-simulation" aria-labelledby="quick-simulation-title" className="space-y-4 scroll-mt-24">
        <div>
          <div className="flex flex-wrap items-center gap-2"><h2 id="quick-simulation-title" className="text-lg font-semibold">빠른 시뮬레이션</h2><SimBadge label="브라우저 시뮬레이션" /></div>
          <p className="mt-1 text-sm text-muted">현재 사용자 작업 공간에서 공고 변경을 재생하고 판단과 결과를 확인해요.</p>
        </div>
        <div id="live-run" className="grid scroll-mt-32 gap-5 lg:grid-cols-[380px_1fr]">
        <Card className="h-fit p-5">
          <div className="flex items-center gap-2 text-[15px] font-semibold"><Zap className="size-4 text-primary" />자유 이벤트 발생기</div>
          <p className="mt-1 text-[12px] text-muted">현재 사용자({user.name})의 브라우저 작업 공간에 이벤트를 보내요. 결과는 홈·승인 요청·처리 기록에 반영돼요.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => { setJobId("lg-tvod"); setKind("공고 정정(새 버전)"); fire("lg-tvod", "공고 정정(새 버전)", true); }}>LG전자 요건 정정</Button>
            <Button size="sm" variant="secondary" onClick={() => { setJobId("samsung-gbs"); setKind("공고 정정(새 버전)"); fire("samsung-gbs", "공고 정정(새 버전)"); }}>삼성전자 마감 7일 연장</Button>
          </div>
          <div className="mt-4 space-y-3">
            <div><Label>공고</Label><NativeSelect aria-label="공고" value={jobId} onChange={(e) => setJobId(e.target.value)}>{JOBS.map((j) => <option key={j.id} value={j.id}>{co(j.companyId).name} · {j.title} (v{d.knownVersions[j.id]})</option>)}</NativeSelect></div>
            <div><Label>이벤트 유형</Label><NativeSelect aria-label="이벤트 유형" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>{EVENT_KINDS.map((k) => <option key={k}>{k}</option>)}</NativeSelect></div>
            {kind === "지원 상태 변경" && <div><Label>변경할 단계</Label><NativeSelect value={stage} onChange={(e) => setStage(e.target.value as AppStage)}>{APP_STAGES.map((s) => <option key={s}>{s}</option>)}</NativeSelect></div>}
            <Button className="w-full" onClick={() => fire(jobId, kind)}><Zap />이벤트 보내기</Button>
          </div>
          <Callout tone="info" className="mt-4">팁: 같은 이벤트를 두 번 보내면 SILENT(중복), 승인 대기 중 &lsquo;공고 정정&rsquo;을 보내면 이전 요청이 무효화돼요.</Callout>
        </Card>
        <div id="simulation-result" className="scroll-mt-32">
          <div role="status" className="sr-only">{liveRun ? `${DECISION_COPY[liveRun.decision]} · ${liveRun.reason}` : ""}</div>
          {liveRun ? <RunView key={liveRun.id} run={liveRun} live speed={1.6} /> : <Card className="flex h-full min-h-[300px] items-center justify-center p-8 text-center text-[13px] text-muted">이벤트를 보내면 에이전트 실행 과정이 여기에 표시돼요.<br />SILENT 결과는 알림 없이 기록만 남겨요.</Card>}
          <div className="mt-3 flex gap-2 text-[13px]"><Link href="/inbox?tab=approvals" className="text-primary">승인 요청 ({d.approvals.filter((a) => a.status === "대기").length})</Link><span className="text-muted">·</span><Link href="/inbox?tab=activity" className="text-primary">처리 기록 ({d.runs.length})</Link><span className="text-muted">·</span><Link href="/inbox?tab=outbox" className="text-primary">모의 발송함 ({d.outbox.length})</Link></div>
        </div>
        </div>
        <div id="career-trend-demo" className="scroll-mt-24"><SignalDemo onRun={(run) => { setLiveRun(run); document.getElementById("simulation-result")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} /></div>
      </section>

      <UserComparison />

      <section id="verification-records" aria-labelledby="verification-title" className="scroll-mt-24">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="verification-title" className="text-lg font-semibold">검증 기록</h2>
          <Button size="sm" onClick={runAll}><PlayCircle />S01–S07 전체 검증 실행</Button>
        </div>
        <Card className="overflow-hidden">
          <CardHeader title="필수 검증 시나리오" desc="검증 기준 시각은 2026년 12월 14일 오전 8시(KST)예요. 각 시나리오는 고정 공고와 별도 상태에서 실행되며 결과는 이 사용자의 검증 기록에 저장돼요." />
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[1100px] text-[13px]">
              <thead><tr className="border-y border-border bg-surface-2/60 text-left text-[12px] text-muted">{["ID", "입력 또는 조작", "기대 결과", "실제 결과", "실행 ID", "성공 여부", ""].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr></thead>
              <tbody>{SCENARIOS.map((s) => { const r = results[s.id]; return (
                <tr key={s.id} className="border-b border-border align-top last:border-0">
                  <td className="px-4 py-3.5"><div className="font-mono font-semibold">{s.id}</div><div className="mt-0.5 text-[12px] text-muted">{s.title}</div></td>
                  <td className="max-w-[220px] px-4 py-3.5">{s.input}</td>
                  <td className="max-w-[220px] px-4 py-3.5 text-fg-2">{s.expected}</td>
                  <td className="max-w-[260px] px-4 py-3.5">{r ? r.actual : <span className="text-muted">미실행</span>}</td>
                  <td className="px-4 py-3.5 font-mono text-[11px] text-muted">{r ? r.runIds.map((x) => <div key={x}>{x}</div>) : "-"}{r && <div className="mt-1 font-sans">{fmtDateTime(r.executedAt)}</div>}</td>
                  <td className="px-4 py-3.5">{r ? (r.pass ? <Badge tone="success"><CheckCircle2 />성공</Badge> : <Badge tone="error"><XCircle />실패</Badge>) : <Badge tone="outline"><CircleDashed />대기</Badge>}</td>
                  <td className="px-4 py-3.5"><div className="flex flex-wrap justify-end gap-1.5">
                    <Button size="xs" onClick={() => { const ok = exec(s.id); (ok ? toast.success : toast.error)(`${s.id} ${ok ? "성공" : "실패"}`); }}><Play />이벤트 실행</Button>
                    <Button size="xs" variant="secondary" disabled={!r} onClick={() => setView({ kind: "before", r })}>이전 상태</Button>
                    <Button size="xs" variant="secondary" disabled={!r} onClick={() => setView({ kind: "after", r })}>변경된 상태</Button>
                    <Button size="xs" variant="secondary" disabled={!r} onClick={() => setView({ kind: "runs", r })}>실행 기록</Button>
                    <Button size="xs" variant="secondary" disabled={!r} onClick={() => setView({ kind: "output", r })}>결과물</Button>
                    <Button size="xs" variant="ghost" disabled={!r} onClick={() => update((dd) => { const n = { ...dd.demoResults }; delete n[s.id]; return { demoResults: n }; })}><RotateCcw />초기화</Button>
                  </div></td>
                </tr>
              ); })}</tbody>
            </table>
          </div>
        </Card>
      </section>

      <Dialog open={!!view} onOpenChange={(o) => !o && setView(null)}>
        {view && <DialogContent size="lg" title={`${view.r.id} · ${{ before: "이전 상태", after: "변경된 상태", runs: "실행 기록", output: "결과물" }[view.kind]}`}>
          {(view.kind === "before" || view.kind === "after") && (() => { const sn = view.kind === "before" ? view.r.before : view.r.after; return (
            <div className="space-y-4"><div className="grid grid-cols-5 gap-2">{[["승인 요청", sn.approvals], ["대기", sn.pending], ["모의 발송", sn.outbox], ["알림", sn.notifications], ["실행 기록", sn.runs]].map(([k, v]) => <div key={k as string} className="rounded-[10px] bg-surface-2 p-3 text-center"><div className="num text-[20px] font-bold">{v}</div><div className="text-[11px] text-muted">{k}</div></div>)}</div><ul className="space-y-1 text-[13px]">{sn.detail.map((x, i) => <li key={i} className="rounded-[8px] border border-border px-3 py-2">{x}</li>)}{!sn.detail.length && <li className="text-muted">승인 요청 없음</li>}</ul></div>
          ); })()}
          {view.kind === "runs" && <div className="space-y-4">{view.r.runs.map((r) => <RunView key={r.id} run={r} />)}</div>}
          {view.kind === "output" && <div className="space-y-3">{view.r.runs.flatMap((r) => r.steps.filter((s) => s.artifact)).map((s) => <div key={s.id}><div className="mb-1 font-mono text-[12px] text-primary">{s.artifact!.name}</div><pre className="rounded-[10px] border border-border bg-surface-2 p-3 font-mono text-[12px] whitespace-pre-wrap">{s.artifact!.content}</pre></div>)}</div>}
        </DialogContent>}
      </Dialog>
    </div>
  );
}
