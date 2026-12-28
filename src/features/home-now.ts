/**
 * 홈 브리핑 아래의 네 칸 (12/28 다라): 가까운 마감, 다음 면접, 준비하는 공고, 내 경험.
 * 전에는 시그가 처리한 건수를 세었는데, 늘 0건이라 볼 것이 없었다. 비어 있으면 건수 대신 지금 할 수 있는 일을 보여 준다.
 */
import { acceptsNewSubmission } from "@/features/application-status";
import { startedPostings } from "@/features/my-posting";
import { recordFor } from "@/features/my-application";
import { appInfo } from "@/lib/lookup";
import { seoulDay, seoulDaysBetween } from "@/lib/schedule";
import type { UserData } from "@/stores/data";

export interface HomeTile {
  id: "due" | "interview" | "preparing" | "career"; label: string;
  /** 크게 보이는 글. 비어 있으면 할 일이 들어간다 */
  main: string; sub: string; href: string; empty: boolean;
}
type Source = Pick<UserData, "applications" | "calendar" | "projects" | "documents" | "jobHistory" | "careerSheets" | "coverLetters" | "resumes">;

const ENDED = ["불합격", "지원 철회", "입사 확정"];
const dayLabel = (days: number) => (days === 0 ? "오늘" : days === 1 ? "내일" : `D-${days}`);
const dateText = (day: string) => `${Number(day.slice(5, 7))}월 ${Number(day.slice(8, 10))}일`;
const others = (n: number) => (n > 1 ? ` 외 ${n - 1}곳` : "");

export function homeTiles(d: Source, now = new Date()): HomeTile[] {
  const today = seoulDay(now), clock = new Date(now.getTime() + 9 * 3_600_000).toISOString().slice(11, 16);
  const nameOf = (a: UserData["applications"][number]) => appInfo(a).label;

  // 지원 건의 마감과, 캘린더에 직접 적은 마감 가운데 가장 가까운 것
  const [due] = [
    ...d.applications.filter((a) => acceptsNewSubmission(a.stage)).map((a) => ({ day: seoulDay(a.deadline), title: nameOf(a), href: `/applications/${a.id}` })),
    ...d.calendar.filter((c) => c.kind === "마감" && !c.applicationId).map((c) => ({ day: c.date, title: c.title, href: "/applications?view=calendar" })),
  ].filter((x) => x.day >= today).sort((a, b) => a.day.localeCompare(b.day));

  const [next] = d.calendar.flatMap((c) => {
    const app = d.applications.find((a) => a.id === c.applicationId);
    const past = c.date < today || (c.date === today && !!c.time && c.time < clock);
    return c.kind !== "면접" || past || (app && ENDED.includes(app.stage)) ? [] : [{ c, app }];
  }).sort((a, b) => `${a.c.date} ${a.c.time ?? "99:99"}`.localeCompare(`${b.c.date} ${b.c.time ?? "99:99"}`));
  const nextDays = next ? seoulDaysBetween(today, next.c.date) : 0;

  const started = startedPostings(d);
  const preparing = [
    ...started.map((r) => [r.companyName, r.title].filter(Boolean).join(" · ")),
    ...d.applications.filter((a) => a.stage === "지원 준비" && !started.includes(recordFor(d.jobHistory, a)!)).map(nameOf),
  ];
  const projects = d.projects.filter((p) => !p.archived).length;

  return [
    { id: "due", label: "가까운 마감", ...(due
      ? { main: dayLabel(seoulDaysBetween(today, due.day)), sub: due.title, href: due.href, empty: false }
      : { main: "마감일 적어 두기", sub: "캘린더에 적으면 남은 날을 세어 드려요.", href: "/applications?view=calendar", empty: true }) },
    { id: "interview", label: "다음 면접", ...(next
      ? { main: `${dayLabel(nextDays)}${next.c.time && nextDays < 2 ? ` ${next.c.time}` : ""}`, sub: `${next.c.title}${nextDays > 1 ? ` · ${dateText(next.c.date)}` : ""}`, empty: false,
        href: next.app ? `/interview?${next.app.posting ? "app" : "job"}=${encodeURIComponent(next.app.posting ? next.app.id : next.app.jobId)}&event=${encodeURIComponent(next.c.id)}` : "/interview/questions" }
      : { main: "미리 연습하기", sub: "AI 면접관의 질문에 답해 봐요.", href: "/interview/practice", empty: true }) },
    { id: "preparing", label: "준비하는 공고", ...(preparing.length
      ? { main: `${preparing.length}곳`, sub: `${preparing[0]}${others(preparing.length)}`, href: "/applications/prepare", empty: false }
      : { main: "공고 찾기", sub: "내 경험과 어울리는 공고를 골라 봐요.", href: "/jobs", empty: true }) },
    { id: "career", label: "내 경험", ...(projects || d.documents.length
      ? { main: projects ? `프로젝트 ${projects}개` : "프로젝트 확인하기", sub: d.documents.length ? `넣은 자료 ${d.documents.length}개` : "자료를 넣으면 더 정리해 드려요.", href: "/career/experience", empty: false }
      : { main: "자료 넣기", sub: "이력서나 깃허브 링크 하나면 돼요.", href: "/career/experience", empty: true }) },
  ];
}
