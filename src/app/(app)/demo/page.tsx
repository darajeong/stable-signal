"use client";
import * as React from "react";
import Link from "next/link";
import { CheckCircle2, CircleDashed, Play, PlayCircle, RotateCcw, XCircle, Zap } from "lucide-react";
import { SCENARIOS, runScenario, type ScenarioResult } from "@/features/agent/scenarios";
import { makeEvent, latestVersion, DECISION_COPY } from "@/features/agent/engine";
import { useData, useUserData } from "@/stores/data";
import { USERS } from "@/mocks/users";
import { JOBS } from "@/mocks/jobs";
import { APP_STAGES, type AgentRun, type AppStage, type JobVersion } from "@/types";
import { Avatar, Badge, Callout, Card, CardHeader, Label, NativeSelect, PageHeader, SimBadge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { RunView, DecisionBadge } from "@/components/agents/run-view";
import { SignalDemo } from "@/components/agents/signal-demo";
import { BackendPanel } from "@/components/agents/backend-panel";
import { co } from "@/lib/lookup";
import { cn, fmtDateTime } from "@/lib/utils";
import { toast } from "sonner";

type Stored = Omit<ScenarioResult, "state"> & { runs: AgentRun[] };

export default function DemoPage() {
  const { d, user } = useUserData();
  const update = useData((s) => s.update);
  const switchUser = useData((s) => s.switchUser);
  const resetUser = useData((s) => s.resetUser);
  const ingest = useData((s) => s.ingest);
  const results = d.demoResults as unknown as Record<string, Stored>;
  const [view, setView] = React.useState<{ kind: "before" | "after" | "runs" | "output"; r: Stored } | null>(null);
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
  const [kind, setKind] = React.useState<"신규 공고" | "공고 변경(현재 버전 재전송)" | "공고 정정(새 버전)" | "과거 버전 재전송" | "필수 서류 누락 정정" | "지원 상태 변경">("공고 정정(새 버전)");
  const [stage, setStage] = React.useState<AppStage>("서류 합격");
  const fire = () => {
    const v = latestVersion(d, jobId);
    let ev;
    if (kind === "신규 공고") ev = makeEvent(user.id, "JOB_CREATED", jobId, v.version);
    else if (kind === "공고 변경(현재 버전 재전송)") ev = makeEvent(user.id, "JOB_UPDATED", jobId, v.version);
    else if (kind === "과거 버전 재전송") ev = makeEvent(user.id, "JOB_UPDATED", jobId, Math.max(1, v.version - 1));
    else if (kind === "지원 상태 변경") ev = makeEvent(user.id, "APPLICATION_STATUS_CHANGED", jobId, v.version, { toStage: stage });
    else {
      const nv: JobVersion = { ...v, id: `${jobId}-v${v.version + 1}`, version: v.version + 1, publishedAt: new Date().toISOString(), documents: kind === "필수 서류 누락 정정" ? undefined : v.documents, changeNote: kind === "필수 서류 누락 정정" ? "[정정] 제출 서류 항목이 원문에서 삭제되었습니다." : `[정정] 마감일이 ${new Date(new Date(v.deadline).getTime() + 3 * 86400000).toISOString().slice(0, 10)}로 변경되고 요건 문구가 정정되었습니다.`, deadline: new Date(new Date(v.deadline).getTime() + 3 * 86400000).toISOString() };
      ev = makeEvent(user.id, "JOB_UPDATED", jobId, nv.version, { version: nv });
    }
    if (kind === "지원 상태 변경" && !d.applications.some((a) => a.jobId === jobId)) { toast.error("이 공고에 대한 지원 건이 없어요.", { description: "지원 관리에서 먼저 지원 건을 추가하세요." }); return; }
    const r = ingest(ev);
    setLiveRun(r.run);
    (r.decision === "ACTION" ? toast.success : r.decision === "HOLD" ? toast.warning : toast)(DECISION_COPY[r.decision], { description: `${r.run.reason}${r.invalidated.length ? ` · 이전 승인 요청 ${r.invalidated.length}건 무효화` : ""}` });
  };

  return (
    <div className="space-y-8">
      <PageHeader title="이벤트 시뮬레이터" desc="공고 이벤트를 발생시켜 ACTION · SILENT · HOLD 판단과 중복 방지, 승인 무효화, 멱등 발송을 직접 검증해요." eyebrow={<SimBadge label="데모 컨트롤 패널" />} actions={<Button onClick={runAll}><PlayCircle />필수 시나리오 전체 실행</Button>} />

      <section>
        <div className="mb-3 text-[16px] font-semibold">데모 사용자</div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {USERS.map((u) => (
            <Card key={u.id} className={cn("p-5", u.id === user.id && "border-primary ring-2 ring-[var(--ring)]")}>
              <div className="flex items-start gap-3"><Avatar name={u.name} color={u.avatarColor} size={40} /><div className="min-w-0 flex-1 break-keep"><div className="font-semibold">{u.name} <span className="whitespace-nowrap text-[12px] font-normal text-muted">가상 프로필</span></div><div className="text-[12px] text-muted">{u.persona}</div></div></div>
              {/* 배지를 이름 옆에 두면 좁은 카드에서 이름이 한 글자씩 세로로 눌린다 */}
              <div className="mt-3"><DecisionBadge d={u.expectedDecision} /></div>
              <p className="mt-2 break-keep text-[13px] text-fg-2">{u.demoNote}</p>
              <div className="mt-4 flex flex-wrap gap-2">{u.id === user.id ? <Badge tone="primary">현재 사용자</Badge> : <Button size="xs" variant="secondary" onClick={() => { switchUser(u.id); toast(`${u.name}(으)로 전환했어요.`, { description: "사용자별 작업 공간과 자료는 분리돼요." }); }}>이 사용자로 전환</Button>}<Button size="xs" variant="ghost" onClick={() => { resetUser(u.id); toast(`${u.name} 데이터를 초기화했어요.`); }}><RotateCcw />초기화</Button></div>
            </Card>
          ))}
        </div>
      </section>

      <BackendPanel />

      <section>
        <Card className="overflow-hidden">
          <CardHeader title="필수 검증 시나리오" desc="각 시나리오는 독립된 샌드박스 상태에서 엔진을 실제로 실행하고, 결과를 기대값과 비교해 성공 여부를 계산해요." />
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

      <SignalDemo onRun={(r) => { setLiveRun(r); if (typeof window !== "undefined") document.getElementById("live-run")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} />

      <section id="live-run" className="grid scroll-mt-32 gap-5 lg:grid-cols-[380px_1fr]">
        <Card className="h-fit p-5">
          <div className="flex items-center gap-2 text-[15px] font-semibold"><Zap className="size-4 text-primary" />자유 이벤트 발생기</div>
          <p className="mt-1 text-[12px] text-muted">현재 사용자({user.name})의 실제 작업 공간에 이벤트를 보내요. 결과는 홈·승인 요청·처리 기록에 반영돼요.</p>
          <div className="mt-4 space-y-3">
            <div><Label>공고</Label><NativeSelect value={jobId} onChange={(e) => setJobId(e.target.value)}>{JOBS.map((j) => <option key={j.id} value={j.id}>{co(j.companyId).name} · {j.title} (v{d.knownVersions[j.id]})</option>)}</NativeSelect></div>
            <div><Label>이벤트 유형</Label><NativeSelect value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>{["신규 공고", "공고 변경(현재 버전 재전송)", "공고 정정(새 버전)", "과거 버전 재전송", "필수 서류 누락 정정", "지원 상태 변경"].map((k) => <option key={k}>{k}</option>)}</NativeSelect></div>
            {kind === "지원 상태 변경" && <div><Label>변경할 단계</Label><NativeSelect value={stage} onChange={(e) => setStage(e.target.value as AppStage)}>{APP_STAGES.map((s) => <option key={s}>{s}</option>)}</NativeSelect></div>}
            <Button className="w-full" onClick={fire}><Zap />이벤트 보내기</Button>
          </div>
          <Callout tone="info" className="mt-4">팁: 같은 이벤트를 두 번 보내면 SILENT(중복), 승인 대기 중 &lsquo;공고 정정&rsquo;을 보내면 이전 요청이 무효화돼요.</Callout>
        </Card>
        <div>{liveRun ? <RunView key={liveRun.id} run={liveRun} live speed={1.6} /> : <Card className="flex h-full min-h-[300px] items-center justify-center p-8 text-center text-[13px] text-muted">이벤트를 보내면 에이전트 실행 과정이 여기에 표시돼요.<br />SILENT 결과는 알림 없이 기록만 남겨요.</Card>}
          <div className="mt-3 flex gap-2 text-[13px]"><Link href="/inbox?tab=approvals" className="text-primary">승인 요청 ({d.approvals.filter((a) => a.status === "대기").length})</Link><span className="text-muted">·</span><Link href="/inbox?tab=activity" className="text-primary">처리 기록 ({d.runs.length})</Link><span className="text-muted">·</span><Link href="/inbox?tab=outbox" className="text-primary">모의 발송함 ({d.outbox.length})</Link></div>
        </div>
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
