/**
 * 홈의 '오늘 할 일'. 캘린더·지원 마감·검토할 작업·새 소식을 모아 급한 순서로 늘어놓는다.
 * 하루에 한 번, 그날 처음 홈을 열 때 AI(backend/app/site_ai.py today)가 순서와 한마디를 정한다. AI가 없으면 이 순서 그대로 쓴다.
 */
import { latestVersion } from "@/features/agent/engine";
import { briefingItems } from "@/features/agent/briefing";
import { notificationHref } from "@/features/agent/inbox";
import { upcomingDeadlines } from "@/features/agent/preparation";
import { approvalReviewHref, holdReviewHref } from "@/features/agent/review";
import { applicationDeadline } from "@/features/application-status";
import { appInfo } from "@/lib/lookup";
import { seoulDay, seoulDaysBetween } from "@/lib/schedule";
import type { UserData } from "@/stores/data";

export interface TodayItem {
  id: string; kind: "면접" | "마감" | "일정" | "검토" | "확인" | "소식";
  /** "오늘 15:00", "내일", "D-3". 때가 없으면 빈 글 */
  when: string; title: string; todo: string; href: string;
  /** 오늘까지 해야 하는 일 */
  due: boolean;
}
/** 그날의 정리. 날이 바뀌면 새로 만든다 */
export interface TodayState {
  day: string; at: string;
  /** 지난번에 연 날에 있던 일. 처음이면 없다 */
  before?: string[];
  ids: string[]; done: string[];
  /** AI에게 물어볼 일(그날 처음 열었을 때의 목록) */
  ask: TodayItem[];
  plan?: { order: string[]; line: string };
}

const ENDED = ["불합격", "지원 철회", "입사 확정"];
const dayLabel = (days: number) => (days === 0 ? "오늘" : days === 1 ? "내일" : `D-${days}`);
const TODO: Record<string, string> = { 과제: "과제 마무리해서 내기", 처우: "조건 정리해서 회신하기", 입사: "입사 준비 확인하기" };

type Source = Pick<UserData, "userId" | "applications" | "calendar" | "approvals" | "runs" | "notifications" | "knownVersions" | "watchRules" | "jobVersions">;

export function todayItems(d: Source, now = new Date()): TodayItem[] {
  const today = seoulDay(now);
  const clock = new Date(now.getTime() + 9 * 3_600_000).toISOString().slice(11, 16);
  const found: (TodayItem & { rank: number })[] = [];

  for (const c of d.calendar) {
    const days = seoulDaysBetween(today, c.date);
    const app = d.applications.find((a) => a.id === c.applicationId);
    if (days < 0 || days > (c.kind === "면접" ? 1 : 2) || (app && ENDED.includes(app.stage))) continue;
    if (c.kind === "마감" && app) continue; // 아래 지원 마감에서 한 번만 보여 준다
    const past = days === 0 && !!c.time && c.time < clock;
    if (past && c.kind !== "면접") continue;
    const interview = c.kind === "면접";
    found.push({
      id: `cal:${c.id}:${c.date}`, kind: interview ? "면접" : c.kind === "마감" ? "마감" : "일정", when: `${dayLabel(days)}${c.time && days < 2 ? ` ${c.time}` : ""}`, title: c.title,
      todo: past ? "어땠는지 면접 기록 남기기" : interview ? (days === 0 ? "예상 질문 마지막으로 훑어보기" : "예상 질문으로 연습하기") : TODO[c.kind] ?? "일정 확인하기",
      href: past ? "/interview/history" : interview && app ? `/interview?${app.posting ? "app" : "job"}=${encodeURIComponent(app.posting ? app.id : app.jobId)}&event=${encodeURIComponent(c.id)}` : app ? `/applications/${app.id}` : "/applications?view=calendar",
      due: days === 0 && !past, rank: past ? 45 : days * 20 + (interview ? 0 : 2),
    });
  }
  for (const { application, days } of upcomingDeadlines(d.applications, d.userId, today, d.watchRules)) {
    if (days > 3 || applicationDeadline(application, now) === "접수 마감") continue;
    const documents = d.jobVersions && !application.posting ? latestVersion(d as UserData, application.jobId)?.documents : undefined;
    found.push({
      id: `due:${application.id}`, kind: "마감", when: days === 0 ? "오늘 마감" : `D-${days}`, title: appInfo(application).label,
      todo: application.stage === "관심 기업" ? "지원할지 정하기" : documents?.length ? `제출 서류 확인하기 (${documents.slice(0, 3).join(", ")})` : "지원서 마무리하기",
      href: `/applications/${application.id}`, due: days === 0, rank: days * 20 + 1,
    });
  }
  const { awaitingReview, needsAttention } = briefingItems(d, now.getTime());
  for (const a of awaitingReview) found.push({ id: `ok:${a.id}`, kind: "검토", when: "", title: a.title, todo: "시그가 준비한 결과물 검토하고 승인하기", href: approvalReviewHref(a.id, true), due: false, rank: 30 });
  for (const r of needsAttention) found.push({ id: `hold:${r.id}`, kind: "확인", when: "", title: r.title, todo: "빠진 정보 확인해 주기", href: holdReviewHref(r.id), due: false, rank: 50 });

  // 위에서 이미 보여 준 일의 알림은 다시 세지 않는다
  const shown = new Set(awaitingReview.map((a) => approvalReviewHref(a.id)));
  const news = d.notifications.filter((n) => !n.read && n.kind !== "HOLD" && !shown.has(notificationHref(n, d) ?? ""));
  if (news.length) found.push({ id: `news:${news[0].id}`, kind: "소식", when: "", title: news.length === 1 ? news[0].title : `${news[0].title} 외 ${news.length - 1}건`, todo: "안 읽은 소식 확인하기", href: "/inbox?tab=notifications&filter=unread", due: false, rank: 60 });

  return found.sort((a, b) => a.rank - b.rank || a.when.localeCompare(b.when)).map((x) => ({ id: x.id, kind: x.kind, when: x.when, title: x.title, todo: x.todo, href: x.href, due: x.due }));
}

/** 저장해 둔 그날의 정리를 지금 목록에 맞춘다. 바꿀 것이 없으면 null */
export function openToday(saved: TodayState | undefined, items: TodayItem[], now = new Date()): TodayState | null {
  const day = seoulDay(now), ids = items.map((x) => x.id);
  if (saved?.day !== day) return { day, at: now.toISOString(), before: saved?.ids, ids, done: [], ask: items.slice(0, 10) };
  const added = ids.filter((id) => !saved.ids.includes(id));
  return added.length ? { ...saved, ids: [...saved.ids, ...added] } : null;
}

/** AI가 정한 순서로. 순서에 없는 새 일은 원래 자리 규칙대로, 오늘까지인 일은 언제나 앞에, 챙긴 일은 맨 뒤에 */
export function arrange(items: TodayItem[], saved?: TodayState): TodayItem[] {
  const order = saved?.plan?.order ?? [];
  const place = (x: TodayItem, i: number) => (saved?.done.includes(x.id) ? 1000 : 0) + (x.due ? 0 : 100) + (order.includes(x.id) ? order.indexOf(x.id) : 50 + i);
  return items.map((x, i) => ({ x, p: place(x, i) })).sort((a, b) => a.p - b.p).map(({ x }) => x);
}

/** 지난번에 열었을 때는 없던 일 */
export const isNew = (item: TodayItem, saved?: TodayState) => !!saved?.before && !saved.before.includes(item.id);

/** 맨 위 한마디. AI의 말은 그 말이 가리킨 첫 일이 아직 남아 있을 때만 쓴다 */
export function todayLine(items: TodayItem[], saved?: TodayState): { text: string; ai: boolean } {
  const first = items.find((x) => !saved?.done.includes(x.id));
  if (!first) return { text: items.length ? "오늘 챙길 일을 모두 끝냈어요!" : "오늘 꼭 챙길 일은 없어요.", ai: false };
  if (saved?.plan?.line && saved.plan.order[0] === first.id) return { text: saved.plan.line, ai: true };
  return { text: `${first.when ? `${first.when} · ` : ""}${first.title}부터 챙겨 보세요.`, ai: false };
}
