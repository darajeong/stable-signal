import type { Decision } from "@/types";
import { JOBS, correctLgPosting } from "@/mocks/jobs";
import { FIXTURE_CLOCK } from "@/lib/schedule";
import { approve as approveAt, type EngineState, makeEvent as createEvent, processEvent as processAt, reject as rejectAt } from "./engine";
import { emptyEngineState } from "./seed";

export interface ScenarioSnapshot { approvals: number; pending: number; outbox: number; notifications: number; runs: number; detail: string[] }
export interface ScenarioResult {
  id: string;
  input: string;
  expected: string;
  actual: string;
  pass: boolean;
  runIds: string[];
  before: ScenarioSnapshot;
  after: ScenarioSnapshot;
  decisions: Decision[];
  state: EngineState;
  executedAt: string;
}

export interface ScenarioDef { id: string; title: string; input: string; expected: string; user: string; run: () => Omit<ScenarioResult, "id" | "input" | "expected" | "executedAt"> }

const snap = (s: EngineState): ScenarioSnapshot => ({
  approvals: s.approvals.length,
  pending: s.approvals.filter((a) => a.status === "대기").length,
  outbox: s.outbox.length,
  notifications: s.notifications.length,
  runs: s.runs.length,
  detail: s.approvals.map((a) => `${a.title} · v${a.jobVersion} · ${a.status}`),
});

const makeEvent: typeof createEvent = (...args) => ({ ...createEvent(...args), receivedAt: FIXTURE_CLOCK });
const processEvent: typeof processAt = (state, event) => processAt(state, event, FIXTURE_CLOCK);
const approve: typeof approveAt = (state, id) => approveAt(state, id, FIXTURE_CLOCK);
const reject: typeof rejectAt = (state, id) => rejectAt(state, id, FIXTURE_CLOCK);

const jobV = (id: string) => JOBS.find((j) => j.id === id)!.currentVersion;

/** 신규 수신 검증은 마감 연장 전의 공고만 보이도록 한다. */
export function samsungInitialState() {
  const s = emptyEngineState("dara");
  const id = "samsung-gbs";
  const [first] = s.jobVersions[id];
  s.knownVersions[id] = first.version;
  s.jobVersions[id] = [first];
  const app = s.applications.find(a => a.jobId === id)!;
  app.deadline = first.deadline;
  app.jobVersion = first.version;
  return s;
}

export const SCENARIOS: ScenarioDef[] = [
  {
    id: "S01", title: "신규 관심 공고 수신", user: "dara",
    input: "정다라 · 삼성전자 글로벌 사업 전략 신규 공고 수신", expected: "ACTION · 원문 근거가 포함된 지원 전략서 승인 요청 1건",
    run: () => {
      let s = samsungInitialState(); const before = snap(s);
      const r = processEvent(s, makeEvent("dara", "JOB_CREATED", "samsung-gbs", 1)); s = r.state;
      const hasSources = r.run.steps.some((st) => st.sources.some((x) => x.includes("원문")));
      const pass = r.decision === "ACTION" && r.approval?.kind === "지원 전략서" && hasSources && s.approvals.length === 1;
      return { pass, actual: `${r.decision} · ${r.approval?.kind ?? "-"} · 원문 근거 ${hasSources ? "포함" : "없음"} · 승인 요청 ${s.approvals.length}건`, runIds: [r.run.id], before, after: snap(s), decisions: [r.decision], state: s };
    },
  },
  {
    id: "S02", title: "동일 공고와 버전 재전송", user: "dara",
    input: "같은 공고(삼성전자 v1)를 두 번 전송", expected: "두 번째는 SILENT · 중복 생성 0건 · 알림 0건",
    run: () => {
      let s = samsungInitialState();
      const r1 = processEvent(s, makeEvent("dara", "JOB_CREATED", "samsung-gbs", 1)); s = r1.state;
      const before = snap(s);
      const r2 = processEvent(s, makeEvent("dara", "JOB_CREATED", "samsung-gbs", 1)); s = r2.state;
      const after = snap(s);
      const newApprovals = after.approvals - before.approvals; const newNoti = after.notifications - before.notifications;
      const pass = r2.decision === "SILENT" && r2.reasonCode === "DUPLICATE_EVENT" && newApprovals === 0 && newNoti === 0;
      return { pass, actual: `2회차 ${r2.decision}(${r2.reasonCode}) · 추가 승인 요청 ${newApprovals}건 · 추가 알림 ${newNoti}건`, runIds: [r1.run.id, r2.run.id], before, after, decisions: [r1.decision, r2.decision], state: s };
    },
  },
  {
    id: "S03", title: "승인 대기 중 공고 정정", user: "dara",
    input: "LG전자 TVOD v2 수정안 승인 대기 중 v3 정정 공고 도착", expected: "기존 승인 요청 무효화 · v3 기준 최신 수정안 1건 대기 · 이전 요청 승인 불가",
    run: () => {
      let s = emptyEngineState("dara");
      const r1 = processEvent(s, makeEvent("dara", "JOB_UPDATED", "lg-tvod", 2)); s = r1.state;
      const before = snap(s);
      const r2 = processEvent(s, makeEvent("dara", "JOB_UPDATED", "lg-tvod", 3, { version: { ...correctLgPosting(s.jobVersions["lg-tvod"].find(v => v.version === 2)!), publishedAt: FIXTURE_CLOCK } })); s = r2.state;
      const late = approve(s, r1.approval!.id); s = late.state;
      const a1 = s.approvals.find((a) => a.id === r1.approval!.id)!; const a2 = s.approvals.find((a) => a.id === r2.approval!.id)!;
      const pass = a1.status === "무효화" && a2.status === "대기" && a2.jobVersion === 3 && !late.ok && s.outbox.length === 0;
      return { pass, actual: `이전 요청 ${a1.status} · 최신 요청 v${a2.jobVersion} ${a2.status} · 이전 요청 승인 시도 ${late.code} · 발송 ${s.outbox.length}건`, runIds: [r1.run.id, r2.run.id], before, after: snap(s), decisions: [r1.decision, r2.decision], state: s };
    },
  },
  {
    id: "S04", title: "필수 제출 정보가 누락된 공고", user: "dara",
    input: "네이버 AI 서비스 기획 v2 (제출 서류 항목 비어 있음)", expected: "HOLD · 발송 0건 · 승인 요청 0건",
    run: () => {
      let s = emptyEngineState("dara"); const before = snap(s);
      const r = processEvent(s, makeEvent("dara", "JOB_UPDATED", "naver-ai-svc", jobV("naver-ai-svc"))); s = r.state;
      const pass = r.decision === "HOLD" && s.outbox.length === 0 && s.approvals.length === 0;
      return { pass, actual: `${r.decision}(${r.reasonCode}) · 승인 요청 ${s.approvals.length}건 · 발송 ${s.outbox.length}건`, runIds: [r.run.id], before, after: snap(s), decisions: [r.decision], state: s };
    },
  },
  {
    id: "S05", title: "같은 공고에 지원 이력만 변경", user: "dara·hyungjun",
    input: "LG전자 TVOD v2 이벤트를 지원 전(정다라)·지원 완료(안형준) 사용자에게 전달", expected: "정다라 ACTION · 안형준 SILENT",
    run: () => {
      let d = emptyEngineState("dara"); let h = emptyEngineState("hyungjun"); const before = snap(d);
      const r1 = processEvent(d, makeEvent("dara", "JOB_UPDATED", "lg-tvod", 2)); d = r1.state;
      const r2 = processEvent(h, makeEvent("hyungjun", "JOB_UPDATED", "lg-tvod", 2)); h = r2.state;
      const pass = r1.decision === "ACTION" && r2.decision === "SILENT" && r2.reasonCode === "ALREADY_APPLIED" && h.approvals.length === 0 && h.notifications.length === 0;
      return { pass, actual: `정다라 ${r1.decision}(${r1.reasonCode}) · 안형준 ${r2.decision}(${r2.reasonCode}) · 안형준 알림 ${h.notifications.length}건`, runIds: [r1.run.id, r2.run.id], before, after: snap(d), decisions: [r1.decision, r2.decision], state: d };
    },
  },
  {
    id: "S06", title: "승인 버튼 연속 두 번 클릭", user: "dara",
    input: "LG전자 TVOD 수정안 승인 버튼을 연속 2회 실행", expected: "모의 발송함 정확히 1건",
    run: () => {
      let s = emptyEngineState("dara");
      const r = processEvent(s, makeEvent("dara", "JOB_UPDATED", "lg-tvod", 2)); s = r.state;
      const before = snap(s);
      const a = approve(s, r.approval!.id); s = a.state;
      const b = approve(s, r.approval!.id); s = b.state;
      const pass = s.outbox.length === 1 && a.outboxCreated && !b.outboxCreated;
      return { pass, actual: `1회차 ${a.code} · 2회차 ${b.code} · 모의 발송함 ${s.outbox.length}건`, runIds: [r.run.id], before, after: snap(s), decisions: [r.decision], state: s };
    },
  },
  {
    id: "S07", title: "새로운 승인 요청 거절", user: "dara",
    input: "삼성전자 지원 전략서 승인 요청 거절 후 승인 재시도", expected: "거절 유지 · 발송 0건",
    run: () => {
      let s = samsungInitialState();
      const r = processEvent(s, makeEvent("dara", "JOB_CREATED", "samsung-gbs", 1)); s = r.state;
      const before = snap(s);
      s = reject(s, r.approval!.id).state;
      const retry = approve(s, r.approval!.id); s = retry.state;
      const st = s.approvals.find((x) => x.id === r.approval!.id)!.status;
      const pass = st === "거절" && s.outbox.length === 0 && retry.code === "REJECTED_FINAL";
      return { pass, actual: `상태 ${st} · 승인 재시도 ${retry.code} · 발송 ${s.outbox.length}건`, runIds: [r.run.id], before, after: snap(s), decisions: [r.decision], state: s };
    },
  },
];

export function runScenario(def: ScenarioDef): ScenarioResult {
  const r = def.run();
  return { id: def.id, input: def.input, expected: def.expected, executedAt: new Date().toISOString(), ...r };
}
