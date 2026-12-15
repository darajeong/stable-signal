"use client";
import * as React from "react";
import { CheckCircle2, CircleDashed, PlayCircle, Server, ThumbsDown, ThumbsUp, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge, Callout, Card, CardHeader, Label, NativeSelect } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { agentServer, agentServerEnabled, demoKey, serverEvent, type ServerApproval, type ServerRun } from "@/services/agent-server/client";
import { SERVER_SCENARIOS, runServerScenario, type ServerScenarioResult } from "@/services/agent-server/scenarios";

/** 경력 청크 ID 앞의 게스트 ID는 화면에 보여 줄 필요가 없어 '내 경력:'으로 바꾼다. */
const prettyId = (id: string) => id.replace(/[0-9a-f]{32}:[a-z]+:/g, "내 경력:");
const TONE = { ACTION: "primary", SILENT: "neutral", HOLD: "warning" } as const;
const PERSONAS = [
  { id: "dara", label: "정다라(가상) · 제휴마케팅, 데이터 분석 경험 있음" },
  { id: "minho", label: "박민호(가상) · v2에 이미 지원 완료" },
  { id: "sora", label: "이소라(가상) · 데이터 사이언스 희망" },
  { id: "jun", label: "최준(가상) · 관련 경력 없음" },
];

/** 실제 AI 서버(LangGraph + Deep Agents)로 판단을 돌리는 패널. NEXT_PUBLIC_AGENT_API_URL이 없으면 안내만 보인다. */
export function AgentServerPanel() {
  const [health, setHealth] = React.useState<{ mode: string; retrieval_mode: string } | null>(null);
  const [healthErr, setHealthErr] = React.useState<string | null>(null);
  const [results, setResults] = React.useState<Record<string, ServerScenarioResult>>({});
  const [busy, setBusy] = React.useState<string | null>(null);

  const [persona, setPersona] = React.useState("dara");
  const [version, setVersion] = React.useState(1);
  const [lastRun, setLastRun] = React.useState<ServerRun | null>(null);
  const [approvals, setApprovals] = React.useState<ServerApproval[]>([]);
  const [hasDemoKey, setHasDemoKey] = React.useState(false);

  const enabled = agentServerEnabled();

  React.useEffect(() => {
    if (!enabled) return;
    agentServer.health().then((h) => { setHealth(h); setHasDemoKey(!!demoKey.get()); }).catch((e) => setHealthErr(e instanceof Error ? e.message : String(e)));
  }, [enabled]);

  const refreshApprovals = React.useCallback(async (p = persona) => {
    const g = await agentServer.persistentGuest();
    setApprovals(await agentServer.approvals(g, p));
  }, [persona]);

  if (!enabled) {
    return (
      <Callout tone="info" title="AI 서버 연결 (선택)" icon={<Server className="size-4" />}>
        <code>NEXT_PUBLIC_AGENT_API_URL</code>을 설정하면 아래 시나리오를 실제 AI 서버(LangGraph + Deep Agents)로도 돌릴 수 있어요. 지금은 화면 안의 모의 엔진만 쓰고 있어요.
      </Callout>
    );
  }

  const runOne = async (id: string) => {
    setBusy(id);
    const r = await runServerScenario(SERVER_SCENARIOS.find((s) => s.id === id)!);
    setResults((x) => ({ ...x, [id]: r }));
    setBusy(null);
    return r.pass;
  };
  const runAll = async () => {
    let req = 0, extra = 0;
    for (const s of SERVER_SCENARIOS) if (await runOne(s.id)) { if (s.extra) extra++; else req++; }
    const nReq = SERVER_SCENARIOS.filter((s) => !s.extra).length, nExtra = SERVER_SCENARIOS.length - nReq;
    toast[req === nReq ? "success" : "error"](`필수 S01~S07 ${nReq}개 중 ${req}개 통과`, { description: `추가 검증 ${nExtra}개 중 ${extra}개 통과` });
  };

  const send = async () => {
    setBusy("event");
    try {
      const g = await agentServer.persistentGuest();
      const r = await agentServer.sendEvent(g, serverEvent(persona, version));
      setLastRun(r.duplicate ? { ...r, reason: "이미 처리한 공고 버전이라 새 실행을 만들지 않았어요." } : r);
      await refreshApprovals();
      toast(`${r.decision} · ${r.reason_code}`, { description: r.reason });
    } catch (e) {
      toast.error("AI 서버 요청 실패", { description: e instanceof Error ? e.message : String(e) });
    } finally { setBusy(null); }
  };

  const decide = async (a: ServerApproval, approve: boolean) => {
    const g = await agentServer.persistentGuest();
    const r = approve ? await agentServer.approve(g, persona, a.approval_id) : await agentServer.reject(g, persona, a.approval_id);
    (r.ok ? toast.success : toast.warning)(`${r.code}${r.outbox_created ? " · 모의 발송함에 1건 기록" : ""}${r.slack_sent ? " · 슬랙 시연 채널에 1건" : ""}`);
    await refreshApprovals();
  };

  const resetMine = async () => {
    const g = await agentServer.persistentGuest();
    await agentServer.reset(g);
    setLastRun(null); setApprovals([]);
    toast("내 AI 서버 데이터를 초기화했어요.");
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader
        icon={<Server className="size-4" />}
        title="AI 서버로 실행 (LangGraph · Deep Agents)"
        desc={healthErr ? `서버에 연결하지 못했어요: ${healthErr}` : health ? `연결됨 · ${health.mode === "live" ? "Live(실제 모델)" : "오프라인(대본 모드, 비용 0)"} · 검색 ${health.retrieval_mode}` : "연결 확인 중…"}
        action={<Button size="sm" onClick={runAll} disabled={!!busy || !health}><PlayCircle />서버로 전체 시나리오 실행</Button>}
      />
      <div className="overflow-x-auto scroll-thin">
        <table className="w-full min-w-[900px] text-[13px]">
          <thead><tr className="border-y border-border bg-surface-2/60 text-left text-[12px] text-muted">{["ID", "입력", "기대 결과", "서버 결과", "성공 여부", ""].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr></thead>
          <tbody>{SERVER_SCENARIOS.map((s) => { const r = results[s.id]; return (
            <tr key={s.id} className="border-b border-border align-top last:border-0">
              <td className="px-4 py-3"><div className="font-mono font-semibold">{s.id}</div><div className="mt-0.5 text-[12px] text-muted">{s.title}</div>{s.extra && <Badge tone="outline" size="sm" className="mt-1">추가 검증</Badge>}</td>
              <td className="max-w-[240px] px-4 py-3">{s.input}</td>
              <td className="max-w-[220px] px-4 py-3 text-fg-2">{s.expected}</td>
              <td className="max-w-[260px] px-4 py-3">{r ? <>{r.actual}{r.error && <div className="text-[12px] text-error">{r.error}</div>}<div className="mt-1 font-mono text-[11px] text-muted">{r.runs.map((x) => x.run_id).join(" ")}</div></> : <span className="text-muted">미실행</span>}</td>
              <td className="px-4 py-3">{busy === s.id ? <Badge tone="info">실행 중</Badge> : r ? (r.pass ? <Badge tone="success"><CheckCircle2 />성공</Badge> : <Badge tone="error"><XCircle />실패</Badge>) : <Badge tone="outline"><CircleDashed />대기</Badge>}</td>
              <td className="px-4 py-3 text-right"><Button size="xs" variant="secondary" disabled={!!busy || !health} onClick={() => runOne(s.id)}>실행</Button></td>
            </tr>
          ); })}</tbody>
        </table>
      </div>

      <div className="grid gap-5 border-t border-border p-5 lg:grid-cols-[340px_1fr]">
        <div className="space-y-3">
          <div className="text-[14px] font-semibold">직접 이벤트 보내기</div>
          <div><Label>가상 사용자</Label><NativeSelect value={persona} onChange={(e) => { setPersona(e.target.value); setLastRun(null); refreshApprovals(e.target.value).catch(() => {}); }}>{PERSONAS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</NativeSelect></div>
          <div><Label>노바스크린(가상) 제휴마케팅 공고 버전</Label><NativeSelect value={version} onChange={(e) => setVersion(Number(e.target.value))}>
            <option value={1}>v1 · 최초 공고</option><option value={2}>v2 · 데이터 분석 요건 추가</option><option value={3}>v3 · 제출 서류 항목 누락</option>
          </NativeSelect></div>
          <div className="flex gap-2"><Button className="flex-1" onClick={send} loading={busy === "event"} disabled={!health}>이벤트 보내기</Button><Button variant="ghost" onClick={resetMine} disabled={!health}>초기화</Button></div>
          <p className="text-[12px] text-muted">같은 버전을 두 번 보내면 중복, 높은 버전을 먼저 보내고 낮은 버전을 보내면 옛 버전으로 처리돼요.</p>
          <details className="rounded-[10px] border border-border p-3 text-[12px]">
            <summary className="cursor-pointer text-muted">발표자용 · 슬랙 시연 알림 {hasDemoKey ? "(켜짐)" : "(꺼짐)"}</summary>
            <p className="mt-2 text-muted">시연 키를 넣으면 이 탭에서 승인할 때만 슬랙 시연 채널에 1건이 가요. 키는 이 탭에만 저장되고 탭을 닫으면 사라져요.</p>
            <div className="mt-2 flex gap-2">
              <input type="password" autoComplete="off" placeholder="시연 키" className="h-8 flex-1 rounded-[8px] border border-border bg-surface px-2"
                onKeyDown={(e) => { if (e.key === "Enter") { demoKey.set((e.target as HTMLInputElement).value.trim()); (e.target as HTMLInputElement).value = ""; setHasDemoKey(!!demoKey.get()); } }} />
              <Button size="xs" variant="ghost" onClick={() => { demoKey.set(""); setHasDemoKey(false); }}>지우기</Button>
            </div>
          </details>
        </div>

        <div className="space-y-4">
          {lastRun ? (
            <div className="rounded-[12px] border border-border p-4">
              <div className="flex flex-wrap items-center gap-2"><Badge tone={TONE[lastRun.decision]}>{lastRun.decision}</Badge><span className="font-mono text-[12px]">{lastRun.reason_code}</span>{lastRun.status && <Badge tone="outline">{lastRun.status}</Badge>}<span className="ml-auto font-mono text-[11px] text-muted">{lastRun.run_id}</span></div>
              {lastRun.reason && <p className="mt-2 text-[13px]">{lastRun.reason}</p>}
              {!!lastRun.todos?.length && <div className="mt-3"><div className="text-[12px] font-medium text-muted">에이전트 계획(todos)</div><ul className="mt-1 space-y-0.5 text-[13px]">{lastRun.todos.map((t, i) => <li key={i}>{t.status === "completed" ? "✓" : "·"} {t.content}</li>)}</ul></div>}
              {lastRun.files && Object.entries(lastRun.files).map(([name, body]) => <div key={name} className="mt-3"><div className="font-mono text-[12px] text-primary">{name}</div><pre className="mt-1 max-h-48 overflow-auto rounded-[8px] bg-surface-2 p-3 font-mono text-[12px] whitespace-pre-wrap">{prettyId(body)}</pre></div>)}
            </div>
          ) : <div className="rounded-[12px] border border-dashed border-border p-6 text-center text-[13px] text-muted">이벤트를 보내면 서버 판단 결과가 여기에 나와요.</div>}

          <div>
            <div className="text-[14px] font-semibold">승인 요청 ({approvals.filter((a) => a.status === "PENDING").length} 대기)</div>
            <div className="mt-2 space-y-3">{approvals.map((a) => (
              <div key={a.approval_id} className="rounded-[12px] border border-border p-4">
                <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{a.job_id} v{a.version}</span><Badge tone={a.status === "PENDING" ? "primary" : a.status === "APPROVED" ? "success" : "neutral"}>{a.status}</Badge><span className="text-[12px] text-muted">{a.draft.summary}</span>
                  {a.status === "PENDING" && <span className="ml-auto flex gap-1.5"><Button size="xs" onClick={() => decide(a, true)}><ThumbsUp />승인</Button><Button size="xs" variant="secondary" onClick={() => decide(a, false)}><ThumbsDown />거절</Button></span>}</div>
                <ul className="mt-2 space-y-2 text-[13px]">{a.draft.changes.map((c, i) => (
                  <li key={`${c.sentence_id}-${i}`} className="rounded-[8px] bg-surface-2 p-2.5"><div className="text-muted line-through">{c.before}</div><div>{c.after}</div><div className="mt-1 font-mono text-[11px] text-primary">근거: {c.evidence_ids.map(prettyId).join(", ")}</div></li>
                ))}</ul>
              </div>
            ))}{!approvals.length && <div className="text-[13px] text-muted">승인 요청이 없어요.</div>}</div>
          </div>
        </div>
      </div>
    </Card>
  );
}
