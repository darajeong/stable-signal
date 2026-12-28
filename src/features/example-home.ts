"use client";
/**
 * 로그인하지 않고 둘러볼 때 홈에 채우는 예시 (12/28 다라): 시그가 지켜보는 공고, 지원한 회사에서 온 메일, 메일로 온 공고.
 * 로그인한 사람의 홈과 같은 칸을 쓰고, 내용은 이 사이트의 가상 공고와 그 예시 사용자의 지원 현황·일정에서 만든다.
 * 서버를 부르지 않고, 실제로 온 메일이 아니라서 mail은 빈 글이다. 공고 주소는 이 사이트 안의 화면(/jobs/…)이다.
 */
import { briefingItems } from "@/features/agent/briefing";
import { latestVersion } from "@/features/agent/engine";
import type { ApplyMail, MailGroup, MailPick, MailPosting, Mails } from "@/features/backend/mails";
import type { Watched } from "@/features/backend/real-postings";
import { useAccountId } from "@/features/backend/use-backend";
import { recommendJobs, requirementGap } from "@/features/job-recommendations";
import { co, job as jobOf } from "@/lib/lookup";
import { seoulDay, shiftDemoDate } from "@/lib/schedule";
import { JOBS } from "@/mocks/jobs";
import { useMe, type UserData } from "@/stores/data";
import type { JobPosting } from "@/types";

const HOUR = 3_600_000;
/** 예시 메일 다섯 통: 보낸 곳, 온 때(몇 시간 전), 든 공고 수. 마지막 한 통은 맞는 공고가 없어 조용히 넘긴 메일 */
const LETTERS = [["링크드인", 1, 1], ["원티드", 7, 5], ["사람인", 9, 2], ["링크드인", 27, 3], ["잡코리아", 51, 3]] as const;
const PICK = "ex-";

const dateText = (day: string) => `${Number(day.slice(5, 7))}월 ${Number(day.slice(8, 10))}일`;
function timeText(day: string, time?: string) {
  if (!time) return dateText(day);
  const [h, m] = time.split(":").map(Number);
  return `${dateText(day)} ${h < 12 ? "오전" : "오후"} ${h % 12 || 12}시${m ? ` ${m}분` : ""}`;
}

function makeMails(d: UserData, now: Date): Mails {
  const today = seoulDay(now), at = (hours: number) => new Date(Math.floor(now.getTime() / HOUR) * HOUR - hours * HOUR + 9 * 60_000).toISOString();
  const posting = (job: JobPosting, why?: string): MailPosting => {
    const version = latestVersion(d, job.id) ?? job.versions.at(-1)!, day = seoulDay(version.deadline), open = day >= today;
    return {
      company: co(job.companyId).name, title: version.title, place: job.location.split(" ")[0], career: job.careerMin ? `경력 ${job.careerMin}년 이상` : "",
      deadline: open ? `${dateText(day)} 마감` : "", day: open ? day : null, link: `/jobs/${job.id}?tab=match&instant=1`, found: null, ...(why && { why }),
    };
  };
  const fits = recommendJobs(d, now.getTime(), JOBS.length), mine = new Set([...fits.map((x) => x.job.id), ...d.applications.map((a) => a.jobId)]);
  const best = fits.slice(0, LETTERS.length - 1), other = JOBS.filter((job) => !mine.has(job.id));
  // 고른 공고가 아닌 자리는 희망 조건에 맞지 않는 공고로 채우고, 모자라면 덜 맞는 추천 공고로 채운다
  const rest = [...other.map((job) => ({ job, why: "희망 조건과 달라요." })), ...fits.slice(best.length).map(({ job }) => ({ job, why: "내 경험과 이어지는 점이 더 적어요." }))];
  const quietJobs = rest.splice(0, LETTERS.at(-1)![2]);
  const mails: MailGroup[] = [], picks: MailPick[] = [], quiet: MailPick[] = [];
  LETTERS.forEach(([source, hours, total], i) => {
    const top = best[i], last = i === LETTERS.length - 1, from = { source, received_at: at(hours), mail: "" };
    const others = (last ? quietJobs : rest.splice(0, total - (top ? 1 : 0))).map(({ job, why }) => posting(job, why));
    const postings = [...(top ? [posting(top.job)] : []), ...others];
    if (!postings.length) return;
    mails.push({ ...from, postings });
    const kept = { id: `${PICK}${i}`, ...from, total: postings.length, others, checks: [] };
    if (!top) { quiet.push({ ...kept, decision: "조용히", slack: null, best: null, reasons: [], why: "희망 조건에 맞는 공고가 없어서 알리지 않았어요." }); return; }
    const linked = top.match.required.flatMap((row) => { const p = d.projects.find((x) => x.id === row.evidence[0]?.projectId); return p ? [{ from: p.name, text: `'${row.req.text}' 요건과 이어지는 경험이에요.` }] : []; });
    const gap = top.match.required.map((row) => ({ row, text: requirementGap(row, d.projects) })).find((x) => x.text);
    picks.push({
      ...kept, decision: "고름", slack: "보냄", best: postings[0], why: "",
      reasons: linked.length ? linked.slice(0, 2) : [{ from: null, text: "희망 조건에 맞는 공고예요." }], checks: gap ? [`'${gap.row.req.text}': ${gap.text}`] : [],
    });
  });
  const role = d.profile.desiredRoles[0] ?? "서비스 기획";
  return {
    ready: true, on: true, example: true, checked_at: at(0), error: null, mails, read: mails.length,
    // 가상 공고는 마감이 넉넉해서, 마감 임박은 지어낸 공고 하나로 보여 준다
    items: [{ kind: "마감 임박", company: "가상상점", title: `${role} 담당자`, change: "", day: shiftDemoDate(today, 2), link: null, found: null, source: "사람인", received_at: at(26), mail: "" }],
    pick: { ready: true, on: true, saved_at: null, working: false, slack: true, picks, quiet, empty: 2 },
    apply: { ready: true, on: true, slack: true, items: applyMails(d, today, at, best[0]?.job) },
  };
}

/** 앞으로 있을 면접·과제·처우 일정이 있으면 그 안내 메일로, 없으면 추천 공고의 제안 메일 한 통으로 */
function applyMails(d: UserData, today: string, at: (hours: number) => string, top?: JobPosting): ApplyMail[] {
  const KIND = { 면접: "면접", 과제: "제출 필요", 처우: "답장 필요" } as const;
  const blank = { when: "", place: "", bring: [], due: "", when_day: null, due_day: null, note: "", slack: "보냄", mail: "" };
  const items = d.calendar.filter((c) => c.kind in KIND && c.date.slice(0, 10) >= today).sort((a, b) => a.date.localeCompare(b.date)).flatMap((c, i): ApplyMail[] => {
    const app = d.applications.find((a) => a.id === c.applicationId);
    if (!app) return [];
    const kind = KIND[c.kind as keyof typeof KIND], day = c.date.slice(0, 10), when = timeText(day, c.time);
    return [{ ...blank, id: `ex-${c.id}`, kind, company: co(app.companyId).name, role: jobOf(app.jobId).title, received_at: at(3 + i * 19),
      ...(kind === "면접" ? { when, when_day: day, place: "화상 면접" } : { due: `${when}까지`, due_day: day }) }];
  });
  if (items.length || !top) return items.slice(0, 4);
  return [{ ...blank, id: "ex-offer", kind: "제안", company: co(top.companyId).name, role: top.title, received_at: at(20) }];
}

let kept: { of: unknown[]; mails: Mails } | null = null;
/** 같은 날 같은 사용자에게는 같은 메일을 보여 준다. 지원 단계나 일정을 고쳐도 온 메일은 바뀌지 않는다 */
export function exampleMails(d: UserData, now = new Date()): Mails {
  const of = [d.workspaceId, d.userId, seoulDay(now), d.projects, d.profile];
  if (!kept || of.some((x, i) => x !== kept!.of[i])) kept = { of, mails: makeMails(d, now) };
  return kept.mails;
}

export interface WatchedRow { id: string; company: string; title: string; href: string; now: Watched }
/** 예시 사용자가 지켜보는 공고. 검토를 기다리는 작업이 있으면 시그 레이더의 그 작업으로 이어진다 */
export function exampleWatched(d: UserData): WatchedRow[] {
  const { awaitingReview, needsAttention } = briefingItems(d);
  const ids = d.monitoredJobs.length ? d.monitoredJobs : recommendJobs(d, Date.now(), 2).map((x) => x.job.id);
  return ids.map((id) => {
    const job = jobOf(id), version = latestVersion(d, id) ?? job.versions.at(-1)!, note = version.changeNote ?? "";
    const now: Watched = awaitingReview.some((a) => a.jobId === id) ? { label: "바뀜", tone: "warning", note: note || "준비한 수정안이 있어요.", waiting: true }
      : needsAttention.some((r) => r.jobId === id) ? { label: "확인 필요", tone: "warning", note: note || "시그 레이더에서 확인해 주세요." }
      : { label: "그대로", tone: "outline", note: "바뀐 곳이 없어요." };
    return { id, company: co(job.companyId).name, title: version.title, href: `/jobs/${id}`, now };
  });
}

/** 예시를 보여 줄 때의 예시 사용자. 로그인했거나 내 작업 공간이면 null */
export function useExampleUser(): UserData | null {
  const { data, mine } = useMe();
  const account = useAccountId();
  return !mine && !account && data ? data : null;
}
