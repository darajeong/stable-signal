/**
 * 발제문 필수 검증 S01~S07(정의 그대로)과 추가 검증 X01~X03을 실제 AI 서버로 재생한다.
 * 각 시나리오는 새 게스트 세션에서 시작해 서로 섞이지 않는다. 기대값은 backend/tests/test_scenarios.py와 같다.
 */
import { agentServer, serverEvent, type ServerRun } from "./client";

export interface ServerScenarioResult { id: string; pass: boolean; actual: string; runs: ServerRun[]; error?: string }
export interface ServerScenarioDef { id: string; title: string; input: string; expected: string; extra?: boolean; run: () => Promise<Omit<ServerScenarioResult, "id">> }

const JOB = "JOB-NOVA-PM";
const statusOf = async (e: () => Promise<unknown>) => { try { await e(); return 200; } catch (x) { return (x as { status?: number }).status ?? -1; } };

export const SERVER_SCENARIOS: ServerScenarioDef[] = [
  {
    id: "S01", title: "정상", input: "정다라(가상) · 노바스크린(가상) 제휴마케팅 공고 v1 신규 수신 1번",
    expected: "ACTION · 공고 원문과 내 경력 원문을 인용한 수정안 · 승인 대기",
    run: async () => {
      const g = await agentServer.newGuest();
      const r = await agentServer.sendEvent(g, serverEvent("dara", 1));
      const apr = (await agentServer.approvals(g, "dara")).find((a) => a.approval_id === r.approval_id);
      const ids = apr?.draft.changes.flatMap((c) => c.evidence_ids) ?? [];
      const job = ids.some((i) => i.startsWith(`${JOB}:v1:`));
      const mine = ids.some((i) => i.includes(":dara:R-"));
      return { pass: r.decision === "ACTION" && r.status === "WAITING_APPROVAL" && job && mine,
        actual: `${r.decision} · ${r.status} · 공고 원문 ${job ? "인용" : "없음"} · 경력 원문 ${mine ? "인용" : "없음"}`, runs: [r] };
    },
  },
  {
    id: "S02", title: "중복", input: "같은 공고 v1 사건을 다시 전송",
    expected: "추가 알림과 중복 실행 0건",
    run: async () => {
      const g = await agentServer.newGuest();
      const e = serverEvent("dara", 1);
      const a = await agentServer.sendEvent(g, e);
      const b = await agentServer.sendEvent(g, { ...e, event_id: `${e.event_id}-again` });
      const runs = (await agentServer.runs(g, "dara")).length;
      const aprs = (await agentServer.approvals(g, "dara")).length;
      return { pass: b.duplicate === true && runs === 1 && aprs === 1, actual: `두 번째 ${b.duplicate ? "중복 처리" : "새 실행"} · 실행 ${runs}건 · 승인 요청 ${aprs}건`, runs: [a] };
    },
  },
  {
    id: "S03", title: "정정", input: "v1 승인 대기 중 v2(데이터 분석 요건 추가) 수신 → v1 승인 시도",
    expected: "v1 승인으로 실행 안 됨 · v2 요건으로 새 승인 요청",
    run: async () => {
      const g = await agentServer.newGuest();
      const old = await agentServer.sendEvent(g, serverEvent("dara", 1));
      const nw = await agentServer.sendEvent(g, serverEvent("dara", 2));
      const d = await agentServer.approve(g, "dara", old.approval_id!);
      const out = (await agentServer.outbox(g, "dara")).length;
      const latest = (await agentServer.approvals(g, "dara")).find((a) => a.approval_id === nw.approval_id);
      const v2 = latest?.draft.changes.some((c) => c.evidence_ids.some((i) => i.startsWith(`${JOB}:v2:req-3`))) ?? false;
      return { pass: !d.ok && d.status === "INVALIDATED" && out === 0 && latest?.status === "PENDING" && v2,
        actual: `v1 승인 ${d.status} · 발송 ${out}건 · v2 새 요청 ${latest?.status ?? "-"} · 새 요건 근거 ${v2 ? "있음" : "없음"}`, runs: [old, nw] };
    },
  },
  {
    id: "S04", title: "근거 부족", input: "제출 서류 항목이 빠진 공고 v3 수신",
    expected: "추측 없이 HOLD · 수정안·발송 0건",
    run: async () => {
      const g = await agentServer.newGuest();
      await agentServer.sendEvent(g, serverEvent("dara", 2));
      const r = await agentServer.sendEvent(g, serverEvent("dara", 3));
      const out = (await agentServer.outbox(g, "dara")).length;
      return { pass: r.decision === "HOLD" && r.reason_code === "MISSING_REQUIRED_INFO" && !r.approval_id && out === 0,
        actual: `${r.decision} · ${r.reason_code} · 승인 요청 ${r.approval_id ? "있음" : "없음"} · 발송 ${out}건`, runs: [r] };
    },
  },
  {
    id: "S05", title: "개인화", input: "같은 v2 사건 · 정다라(미지원) / 박민호(v2 지원 완료)",
    expected: "다라 ACTION · 민호 SILENT · 이유가 서로 다름",
    run: async () => {
      const g = await agentServer.newGuest();
      const a = await agentServer.sendEvent(g, serverEvent("dara", 2));
      const b = await agentServer.sendEvent(g, serverEvent("minho", 2));
      return { pass: a.decision === "ACTION" && b.decision === "SILENT" && b.reason_code === "ALREADY_APPLIED" && !!b.reason && a.reason !== b.reason,
        actual: `다라 ${a.decision} / 민호 ${b.decision}(${b.reason ?? b.reason_code})`, runs: [a, b] };
    },
  },
  {
    id: "S06", title: "승인", input: "승인 → 다시 클릭 → 동시에 5번 더",
    expected: "모의 발송함 정확히 1건",
    run: async () => {
      const g = await agentServer.newGuest();
      const r = await agentServer.sendEvent(g, serverEvent("dara", 1));
      const first = await agentServer.approve(g, "dara", r.approval_id!);
      await agentServer.approve(g, "dara", r.approval_id!);
      await Promise.all(Array.from({ length: 5 }, () => agentServer.approve(g, "dara", r.approval_id!)));
      const out = (await agentServer.outbox(g, "dara")).length;
      return { pass: first.code === "APPROVED" && out === 1, actual: `첫 승인 ${first.code} · 발송 ${out}건`, runs: [r] };
    },
  },
  {
    id: "S07", title: "거절", input: "새 요청 거절 → 이후 승인 시도",
    expected: "거절 상태 유지 · 추가 발송 0건",
    run: async () => {
      const g = await agentServer.newGuest();
      const r = await agentServer.sendEvent(g, serverEvent("dara", 1));
      const rej = await agentServer.reject(g, "dara", r.approval_id!);
      const later = await agentServer.approve(g, "dara", r.approval_id!);
      const out = (await agentServer.outbox(g, "dara")).length;
      return { pass: rej.code === "REJECTED" && !later.ok && later.status === "REJECTED" && out === 0,
        actual: `거절 ${rej.code} · 이후 승인 시도 → ${later.status} · 발송 ${out}건`, runs: [r] };
    },
  },
  {
    id: "X01", title: "게스트 격리", extra: true, input: "게스트 A의 실행·승인을 게스트 B가 조회·승인",
    expected: "B는 404 · A 데이터 그대로",
    run: async () => {
      const a = await agentServer.newGuest();
      const b = await agentServer.newGuest();
      const r = await agentServer.sendEvent(a, serverEvent("dara", 1));
      const codes = [await statusOf(() => agentServer.run(b, "dara", r.run_id)), await statusOf(() => agentServer.approve(b, "dara", r.approval_id!))];
      const still = (await agentServer.runs(a, "dara")).length;
      return { pass: codes.every((c) => c === 404) && still === 1, actual: `B 응답 ${codes.join(", ")} · A 실행 ${still}건`, runs: [r] };
    },
  },
  {
    id: "X02", title: "근거 재검색", extra: true, input: "최준(가상, 관련 경력 없음) · v1 수신",
    expected: "재검색 2회 후 HOLD",
    run: async () => {
      const g = await agentServer.newGuest();
      const r = await agentServer.sendEvent(g, serverEvent("jun", 1));
      return { pass: r.decision === "HOLD" && r.reason_code === "INSUFFICIENT_EVIDENCE", actual: `${r.decision} · ${r.reason_code} · 재검색 ${r.evidence_retries ?? 0}회`, runs: [r] };
    },
  },
  {
    id: "X03", title: "늦게 온 옛 버전", extra: true, input: "v2 처리 후 v1이 늦게 도착",
    expected: "SILENT · STALE_VERSION",
    run: async () => {
      const g = await agentServer.newGuest();
      await agentServer.sendEvent(g, serverEvent("dara", 2));
      const r = await agentServer.sendEvent(g, serverEvent("dara", 1));
      return { pass: r.reason_code === "STALE_VERSION", actual: `${r.decision} · ${r.reason_code}`, runs: [r] };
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
