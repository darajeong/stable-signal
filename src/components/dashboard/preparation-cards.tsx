"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlarmClock, CalendarClock } from "lucide-react";
import { Badge, Card, CardHeader, Empty } from "@/components/ui/primitives";
import { useUserData } from "@/stores/data";
import { upcomingDeadlines, tomorrowInterviews } from "@/features/agent/preparation";
import { defaultWatchRules } from "@/features/agent/watch-rules";
import { approvalForDisplay } from "@/features/agent/inbox";
import { useApprovalClock } from "@/components/inbox/use-approval-clock";
import { latestVersion } from "@/features/agent/engine";
import { seoulDay, shiftDemoDate } from "@/lib/schedule";
import { fmtDate, fmtDateTime } from "@/lib/utils";
import { applicationDeadline } from "@/features/application-status";
import { co, job } from "@/lib/lookup";

function useSeoulToday() {
  const [today, setToday] = useState(() => seoulDay());
  useEffect(() => {
    const refresh = () => setToday(seoulDay());
    const next = Date.parse(`${shiftDemoDate(today, 1)}T00:00:00+09:00`);
    const timer = window.setTimeout(refresh, Math.max(0, next - Date.now()) + 10);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [today]);
  return today;
}

export function PreparationCards() {
  const { d } = useUserData();
  const today = useSeoulToday();
  const now = useApprovalClock(d.approvals);
  const tomorrow = shiftDemoDate(today, 1);
  const rules = d.watchRules ?? defaultWatchRules;
  const deadlines = upcomingDeadlines(d.applications, d.userId, today, rules).filter(({ application }) => applicationDeadline(application) !== "접수 마감");
  const interviews = tomorrowInterviews(d.calendar, d.applications, d.userId, today, rules);

  return (
    <div id="preparation" className="grid scroll-mt-24 items-start gap-5 xl:grid-cols-2">
      <Card>
        <CardHeader icon={<AlarmClock className="size-[18px] text-primary" />} title="마감 준비"
          desc={rules.deadlineDays ? `${fmtDate(today, "M월 d일")} 기준 · ${rules.deadlineDays}일 이내 마감하는 지원 건` : "마감 알림이 꺼져 있어요."}
          action={<Link href="/inbox?tab=watch" className="whitespace-nowrap text-sm text-primary hover:underline">마감 조건 관리</Link>} />
        {deadlines.length === 0 ? (
          <Empty title={rules.deadlineDays ? "다가오는 지원 마감이 없어요." : "마감 기간을 설정하면 여기에 표시돼요."} />
        ) : (
          <ul className="divide-y divide-border px-5 pb-4">
            {deadlines.slice(0, 3).map(({ application, days }) => {
              const documents = latestVersion(d, application.jobId)?.documents;
              const pending = d.approvals.filter(item => {
                const status = approvalForDisplay(item, d.knownVersions, now).status;
                return item.jobId === application.jobId && (status === "대기" || status === "나중에");
              }).length;
              return (
                <li key={application.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={days <= 1 ? "error" : "warning"}>{days === 0 ? "D-Day" : `D-${days}`}</Badge>
                    <Link href={`/applications/${application.id}`} className="text-sm font-semibold hover:text-primary">{co(application.companyId).name} · {job(application.jobId).title}</Link>
                  </div>
                  <p className="mt-1 text-xs text-muted">{fmtDateTime(application.deadline)} 마감 · {application.stage}</p>
                  <p className="mt-1 text-sm text-fg-2">{documents?.length ? `제출 서류 확인 · ${documents.join(", ")}` : "제출 서류는 공고 원문에서 확인해 주세요."}{pending > 0 && ` · 검토할 요청 ${pending}건`}</p>
                </li>
              );
            })}
          </ul>
        )}
        {deadlines.length > 3 && <Link href="/applications" className="inline-block px-5 pb-4 text-sm text-primary hover:underline">나머지 지원 건 보기</Link>}
      </Card>
      <Card>
        <CardHeader icon={<CalendarClock className="size-[18px] text-primary" />} title="내일 면접"
          desc={`${fmtDate(tomorrow, "M월 d일 EEEE")} · 내 캘린더 기준`}
          action={<Link href="/interview" className="whitespace-nowrap text-sm text-primary hover:underline">면접 준비</Link>} />
        {interviews.length === 0 ? (
          <Empty title="내일 예정된 면접이 없어요." desc="현재 캘린더에 등록된 면접 일정을 기준으로 보여줘요." />
        ) : (
          <ul className="divide-y divide-border px-5 pb-4">
            {interviews.slice(0, 3).map(item => {
              const application = d.applications.find(app => app.id === item.applicationId);
              return (
                <li key={item.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-2"><Badge tone={item.time ? "primary" : "warning"}>{item.time || "시간 확인 필요"}</Badge><span className="text-sm font-semibold">{item.title}</span></div>
                  {item.memo && <p className="mt-1 whitespace-pre-wrap text-sm text-fg-2">{item.memo}</p>}
                  <Link href={application ? `/interview?job=${encodeURIComponent(application.jobId)}&event=${encodeURIComponent(item.id)}` : "#calendar"}
                    className="mt-2 inline-block text-sm text-primary hover:underline">{application ? "기업별 면접 준비 보기" : "일정 확인"}</Link>
                </li>
              );
            })}
          </ul>
        )}
        {interviews.length > 3 && <Link href="#calendar" className="inline-block px-5 pb-4 text-sm text-primary hover:underline">캘린더에서 전체 보기</Link>}
      </Card>
    </div>
  );
}
