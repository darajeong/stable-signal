import type { JobEvent } from "@/types";
import { APPLICATIONS, CALENDAR, PROFILES, PROJECTS } from "@/mocks/users";
import { emptyProfile, isMyWorkspace } from "@/lib/my-workspace";
import { FIXTURE_CLOCK, FIXTURE_DAY, seoulDaysBetween, shiftDemoDate } from "@/lib/schedule";
import { JOBS, scheduledJobs } from "@/mocks/jobs";
import { type EngineState, initialJobState, makeEvent, processEvent } from "./engine";

export function emptyEngineState(userId: string, day = FIXTURE_DAY): EngineState {
  const { knownVersions, jobVersions } = initialJobState(scheduledJobs(day));
  const offset = seoulDaysBetween(FIXTURE_DAY, day);
  return {
    userId,
    profile: isMyWorkspace(userId) ? emptyProfile(userId) : structuredClone(PROFILES[userId]),
    projects: structuredClone(PROJECTS.filter((p) => p.userId === userId)),
    applications: structuredClone(APPLICATIONS.filter(a => a.userId === userId).map(a => ({
      ...a,
      createdAt: shiftDemoDate(a.createdAt, offset),
      updatedAt: shiftDemoDate(a.updatedAt, offset),
      history: a.history.map(item => ({ ...item, at: shiftDemoDate(item.at, offset) })),
      deadline: (jobVersions[a.jobId].find(v => v.version === a.jobVersion) ?? jobVersions[a.jobId].at(-1)!).deadline,
      hrMails: a.hrMails.map(mail => {
        const meeting = CALENDAR.find(c => c.applicationId === a.id && c.kind === "면접");
        const start = CALENDAR.find(c => c.applicationId === a.id && c.kind === "입사");
        const label = (date: string, year = false) => new Intl.DateTimeFormat("ko-KR", {
          timeZone: "Asia/Seoul", ...(year ? { year: "numeric" } : {}), month: "long", day: "numeric",
        }).format(new Date(shiftDemoDate(date, offset)));
        let body = mail.body;
        if (meeting) body = body.replace("12월 19일(목)", label(meeting.date));
        if (start) body = body.replace("2027년 2월 2일", label(start.date, true));
        return { ...mail, body, at: shiftDemoDate(mail.at, offset) };
      }),
    }))),
    approvals: [], outbox: [], runs: [], activities: [], notifications: [], processedKeys: [],
    knownVersions, jobVersions,
  };
}

/** 과거 이벤트 처리 이력을 엔진으로 실제 재생해 시드를 만든다 (하드코딩된 결과 없음) */
export function buildSeedState(userId: string, day = FIXTURE_DAY, now?: string): EngineState {
  let s = emptyEngineState(userId, day);
  if (isMyWorkspace(userId)) return s; // 로그인한 사람은 지난 기록 없이 시작한다
  const evs: { e: JobEvent; at: string }[] = [];
  const base = now ? Date.parse(now) : Date.parse(FIXTURE_CLOCK) + seoulDaysBetween(FIXTURE_DAY, day) * 86_400_000;
  const push = (type: JobEvent["type"], jobId: string, hoursAgo: number, payload?: JobEvent["payload"]) => {
    const j = JOBS.find((x) => x.id === jobId)!;
    evs.push({ e: makeEvent(userId, type, jobId, j.currentVersion, payload, "사람인·잡코리아 Mock Adapter"), at: new Date(base - hoursAgo * 3600_000).toISOString() });
  };
  if (userId === "dara") {
    // 오래된 이벤트부터 (비관련·중복 포함)
    // 쿠팡·현대차는 지난 지원이 불합격·철회라 '재도전' 데모용으로 남겨 둔다 (시드에서 미리 처리하지 않음)
    const silentJobs = ["baemin-ax-consulting", "skhynix-data-analyst", "cjenm-digital-mkt", "baemin-ax-consulting", "musinsa-crm-mkt", "cjenm-digital-mkt", "musinsa-crm-mkt", "skhynix-ai-strategy", "daangn-customer-insight", "cjenm-global-mkt", "coupang-pm", "musinsa-global-mkt", "baemin-customer-insight", "toss-digital-mkt", "kakao-ai-strategy"];
    silentJobs.forEach((id, i) => push("JOB_CREATED", id, 200 - i * 9));
    push("JOB_CREATED", "naver-pm", 96);
    push("JOB_CREATED", "naver-pm", 95); // 재전송 → 중복
    push("JOB_CREATED", "toss-pm", 90);
    push("JOB_CREATED", "toss-pm", 89.5); // 중복
    push("JOB_CREATED", "kakao-crm-mkt", 60);
    push("JOB_CREATED", "kakao-ai-strategy", 58);
    push("JOB_CREATED", "samsung-ai-strategy", 52);
    push("JOB_CREATED", "samsung-global-mkt", 50);
    push("JOB_UPDATED", "naver-ai-svc", 30);
    push("JOB_UPDATED", "naver-ai-svc", 29); // 중복
    push("JOB_UPDATED", "samsung-gbs", 20);
    push("APPLICATION_STATUS_CHANGED", "kakao-dmkt", 12, { toStage: "서류 합격" });
    push("JOB_UPDATED", "lg-tvod", 3);
    push("JOB_UPDATED", "lg-tvod", 2.5); // 중복
    push("JOB_CREATED", "cjenm-global-mkt", 2);
    push("JOB_CREATED", "naver-customer-insight", 1.5);
    push("JOB_CREATED", "toss-digital-mkt", 1);
  } else {
    if (userId === "hyungjun") push("JOB_CREATED", "cjenm-partner-mkt", 40);
    push("JOB_UPDATED", "samsung-gbs", 20);
    push("JOB_UPDATED", "lg-tvod", 3);
  }
  for (const { e, at } of evs.sort((a, b) => a.at.localeCompare(b.at))) {
    s = processEvent(s, { ...e, receivedAt: at }, at).state;
  }
  // 일부 결과물은 이미 처리된 상태로 (실제 사용 흐름 재현)
  s = { ...s, notifications: s.notifications.map((n, i) => (i > 3 ? { ...n, read: true } : n)) };
  return s;
}
