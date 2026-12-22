import { lgRevision } from "@/features/lg-tvod";
import { samsungStrategy } from "@/features/samsung-gbs";
import { FIXTURE_CLOCK, seoulDay, shiftDemoDate } from "@/lib/schedule";
import { JOBS } from "@/mocks/jobs";
import { DOCUMENTS, USERS } from "@/mocks/users";
import { makeEvent, processEvent } from "./engine";
import { emptyEngineState } from "./seed";

export const COMPARISON_JOBS = [
  { id: "lg-tvod", label: "LG전자 TVOD 제휴마케팅" },
  { id: "samsung-gbs", label: "삼성전자 글로벌 사업 전략" },
] as const;

export function compareDemoUsers(jobId: (typeof COMPARISON_JOBS)[number]["id"]) {
  const job = JOBS.find((posting) => posting.id === jobId)!;
  const [before, after] = job.versions;
  const deadlineDay = shiftDemoDate(seoulDay(after.deadline), -3);
  const deadlineClock = `${deadlineDay}T09:00:00+09:00`;

  const rows = USERS.map((user) => {
    const initial = emptyEngineState(user.id);
    const application = initial.applications.find((item) => item.jobId === jobId);
    initial.knownVersions[jobId] = before.version;
    initial.jobVersions[jobId] = [before];
    const event = makeEvent(user.id, "JOB_UPDATED", jobId, after.version, { version: after });
    const { state, run, approval } = processEvent(initial, { ...event, receivedAt: FIXTURE_CLOCK }, FIXTURE_CLOCK);
    const deadlineEvent = makeEvent(user.id, "DEADLINE_CHECK", jobId, after.version, { deadlineAsOf: deadlineDay });
    const deadlineRun = processEvent(state, { ...deadlineEvent, receivedAt: deadlineClock }, deadlineClock).run;

    const lg = approval && jobId === "lg-tvod" ? lgRevision(after, state.projects, user.id) : undefined;
    const sources = lg
      ? [{ projectId: lg.project.id, requirement: lg.requirement.text, documentIds: lg.project.evidence }]
      : approval && jobId === "samsung-gbs" ? samsungStrategy(after, before, state.projects, user.id).sources : [];
    const evidence = sources.map((source) => ({
      projectId: source.projectId,
      requirement: source.requirement,
      project: state.projects.find((project) => project.id === source.projectId)?.name ?? source.projectId,
      documents: DOCUMENTS.filter((document) => document.userId === user.id && source.documentIds.includes(document.id)).map((document) => document.name),
    }));

    return { user, application, run, deadlineRun, approval, evidence };
  });

  return { before, after, deadlineDay, rows };
}
