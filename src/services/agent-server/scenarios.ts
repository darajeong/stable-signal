/**
 * 발제문 S01~S07을 실제 AI 서버로 재생한다. 각 시나리오는 새 게스트 세션에서 시작해 서로 섞이지 않는다.
 * 기대값은 backend/tests/test_scenarios.py와 같다.
 */
import { agentServer, serverEvent, type ServerRun } from "./client";

export interface ServerScenarioResult { id: string; pass: boolean; actual: string; runs: ServerRun[]; error?: string }
export interface ServerScenarioDef { id: string; title: string; input: string; expected: string; run: () => Promise<Omit<ServerScenarioResult, "id">> }

const JOB = "JOB-NOVA-PM";

export const SERVER_SCENARIOS: ServerScenarioDef[] = [
  {
    id: "S01", title: "의미 있는 공고 변경", input: "정다라(가상) · 노바스크린 공고 v1 → v2(데이터 분석 요건 추가)",
    expected: "ACTION · MATERIAL_CHANGE · 새 요건 원문 인용 · 승인 대기",
    run: async () => {
      const g = await agentServer.newGuest();
      await agentServer.sendEvent(g, serverEvent("dara", 1));
      const r = await agentServer.sendEvent(g, serverEvent("dara", 2));
      const apr = (await agentServer.approvals(g, "dara")).find((a) => a.approval_id === r.approval_id);
      const cited = apr?.draft.changes.flatMap((c) => c.evidence_ids) ?? [];
      const newReq = cited.some((id) => id.startsWith(`${JOB}:v2:req-3`));
      return { pass: r.decision === "ACTION" && r.reason_code === "MATERIAL_CHANGE" && r.status === "WAITING_APPROVAL" && newReq,
        actual: `${r.decision} · ${r.reason_code} · ${r.status} · 새 요건 인용 ${newReq ? "있음" : "없음"}`, runs: [r] };
    },
  },
  {
    id: "S02", title: "같은 사건 재수신", input: "같은 공고 v1 이벤트를 두 번 전송",
    expected: "두 번째는 새 실행 없음(중복)",
    run: async () => {
      const g = await agentServer.newGuest();
      const e = serverEvent("dara", 1);
      const a = await agentServer.sendEvent(g, e);
      const b = await agentServer.sendEvent(g, { ...e, event_id: `${e.event_id}-again` });
      const n = (await agentServer.runs(g, "dara")).length;
      return { pass: b.duplicate === true && b.new_run_created === false && n === 1, actual: `두 번째 ${b.duplicate ? "중복 처리" : "새 실행"} · 실행 기록 ${n}건`, runs: [a] };
    },
  },
  {
    id: "S03", title: "새 버전이 옛 승인을 무효화", input: "v1 승인 대기 중 v2 도착 → v1 승인 시도",
    expected: "v1 승인 무효 · 발송 0건",
    run: async () => {
      const g = await agentServer.newGuest();
      const old = await agentServer.sendEvent(g, serverEvent("dara", 1));
      const nw = await agentServer.sendEvent(g, serverEvent("dara", 2));
      const d = await agentServer.approve(g, "dara", old.approval_id!);
      const out = (await agentServer.outbox(g, "dara")).length;
      const inv = nw.invalidated?.includes(old.approval_id!) ?? false;
      return { pass: inv && !d.ok && d.status === "INVALIDATED" && out === 0, actual: `옛 승인 ${d.status} · 발송 ${out}건`, runs: [old, nw] };
    },
  },
  {
    id: "S04", title: "근거 부족", input: "최준(가상, 관련 경력 없음) · 노바스크린 공고 v1",
    expected: "최대 2회 재검색 후 HOLD · 승인 요청 없음",
    run: async () => {
      const g = await agentServer.newGuest();
      const r = await agentServer.sendEvent(g, serverEvent("jun", 1));
      return { pass: r.decision === "HOLD" && r.reason_code === "INSUFFICIENT_EVIDENCE" && !r.approval_id,
        actual: `${r.decision} · ${r.reason_code} · 재검색 ${r.evidence_retries ?? 0}회`, runs: [r] };
    },
  },
  {
    id: "S05", title: "이미 지원 완료·무관 직무", input: "박민호(v2 지원 완료) v2 수신 / 이소라(데이터 직무) 마케팅 공고 수신",
    expected: "둘 다 SILENT(LLM 호출 없음)",
    run: async () => {
      const g = await agentServer.newGuest();
      const a = await agentServer.sendEvent(g, serverEvent("minho", 2));
      const b = await agentServer.sendEvent(g, serverEvent("sora", 1));
      return { pass: a.reason_code === "ALREADY_APPLIED" && b.reason_code === "NOT_RELEVANT",
        actual: `${a.decision}·${a.reason_code} / ${b.decision}·${b.reason_code}`, runs: [a, b] };
    },
  },
  {
    id: "S06", title: "승인 버튼 연타", input: "같은 승인을 동시에 5번 요청",
    expected: "승인 1회 · 모의 발송 1건",
    run: async () => {
      const g = await agentServer.newGuest();
      const r = await agentServer.sendEvent(g, serverEvent("dara", 1));
      const res = await Promise.all(Array.from({ length: 5 }, () => agentServer.approve(g, "dara", r.approval_id!)));
      const approved = res.filter((x) => x.code === "APPROVED").length;
      const out = (await agentServer.outbox(g, "dara")).length;
      return { pass: approved === 1 && out === 1, actual: `승인 처리 ${approved}회 · 발송 ${out}건`, runs: [r] };
    },
  },
  {
    id: "S07", title: "다른 사용자 접근 차단", input: "게스트 A의 실행·승인을 게스트 B가 조회·승인",
    expected: "B는 404 · A 데이터 그대로",
    run: async () => {
      const a = await agentServer.newGuest();
      const b = await agentServer.newGuest();
      const r = await agentServer.sendEvent(a, serverEvent("dara", 1));
      const codes: number[] = [];
      for (const f of [() => agentServer.run(b, "dara", r.run_id), () => agentServer.approve(b, "dara", r.approval_id!)]) {
        try { await f(); codes.push(200); } catch (e) { codes.push((e as { status?: number }).status ?? -1); }
      }
      const still = (await agentServer.runs(a, "dara")).length;
      return { pass: codes.every((c) => c === 404) && still === 1, actual: `B 응답 ${codes.join(", ")} · A 실행 ${still}건`, runs: [r] };
    },
  },
];

export async function runServerScenario(def: ServerScenarioDef): Promise<ServerScenarioResult> {
  try {
    return { id: def.id, ...(await def.run()) };
  } catch (e) {
    return { id: def.id, pass: false, actual: "오류", runs: [], error: e instanceof Error ? e.message : String(e) };
  }
}
