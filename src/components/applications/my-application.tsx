"use client";
/**
 * 로그인한 사람의 지원 상세. 실제 공고 하나를 두고 공고 글, 지원서, 면접 일정, 인사팀 메일, 처우, 이력을 모은다.
 * 예시 공고로 꾸민 화면(applications/[id]/page.tsx)은 게스트만 본다.
 */
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Bookmark, BookmarkCheck, Building2, CalendarPlus, Check, CircleHelp, ExternalLink, Inbox, ListChecks, Mic, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ApplicationForm } from "@/components/applications/application-form";
import { MailComposer } from "@/components/applications/mail-composer";
import { AddMail, OutcomeForm } from "@/components/applications/parts";
import { useMoveMine } from "@/components/applications/use-move";
import { AnalyzeInput } from "@/components/dashboard/analyze-input";
import { useOpenRecord } from "@/components/jobs/job-records";
import { PostingStages } from "@/components/journey/my-posting";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/overlay";
import { Badge, Callout, Card, CardHeader, CompanyMark, Input, Label, NativeSelect, Textarea } from "@/components/ui/primitives";
import { applicationDeadline, canCompareOffers } from "@/features/application-status";
import { companyPage, dropApplication, recordFor } from "@/features/my-application";
import { myPostingFor, postingLabel, withRecord } from "@/features/my-posting";
import { judgeText } from "@/features/real-jobs/record";
import { appInfo } from "@/lib/lookup";
import { seoulDay } from "@/lib/schedule";
import { cn, dday, fmtDate, fmtDateTime, fromNow, uid } from "@/lib/utils";
import { useData, useUserData } from "@/stores/data";
import { APP_STAGES, type Application, type AppStage } from "@/types";

const TABS = [["strategy", "지원 준비"], ["interview", "면접"], ["hr", "인사팀 연락"], ["offer", "처우 협의"], ["history", "이력과 메모"]] as const;

export function MyApplication({ app, tab, setTab }: { app: Application; tab: string | null; setTab: (tab: string) => void }) {
  const { d, user } = useUserData();
  const update = useData((s) => s.update), move = useMoveMine(), router = useRouter();
  const [editing, setEditing] = React.useState(false);
  const info = appInfo(app), record = recordFor(d.jobHistory, app), company = companyPage(app.companyId);
  const patch = (p: Partial<Application>) => update((dd) => ({ applications: dd.applications.map((a) => (a.id === app.id ? { ...a, ...p } : a)) }));
  const remove = () => {
    if (!window.confirm(`${info.label} 지원 건을 지울까요?\n메모, 이력, 주고받은 메일, 처우 기록도 함께 지워져요. 관심 공고와 써 둔 지원서는 남아요.`)) return;
    router.push("/applications");
    update((dd) => dropApplication(dd, app.id));
    toast("지원 건을 지웠어요.");
  };
  const Star = app.starred ? BookmarkCheck : Bookmark;
  return (
    <div>
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <CompanyMark name={info.name} color={info.color} size={60} className="rounded-[16px]" />
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-medium text-fg-2">{company ? <Link href={company} className="hover:text-primary">{info.name}</Link> : info.name}</div>
          <h1 className="mt-1 text-[26px] font-bold tracking-[-0.03em] [overflow-wrap:anywhere] md:text-[30px]">{info.title}<button type="button" onClick={() => patch({ starred: !app.starred })} aria-pressed={app.starred} aria-label="즐겨찾기" className="ml-2 align-middle"><Star className={cn("size-6", app.starred ? "text-primary" : "text-muted")} /></button></h1>
          <div className="mt-3 grid grid-cols-2 gap-4 rounded-[14px] border border-border bg-surface p-4 sm:grid-cols-4">
            <Fact label="지원 상태"><NativeSelect value={app.stage} onChange={(e) => move(app, e.target.value as AppStage)} className="mt-1 h-8 text-[13px]" aria-label="지원 상태">{APP_STAGES.map((s) => <option key={s}>{s}</option>)}</NativeSelect></Fact>
            <Fact label="마감일">{app.deadline ? <>{fmtDate(app.deadline)} <span className="text-xs font-normal text-muted">{applicationDeadline(app)}</span></> : <button type="button" onClick={() => setEditing(true)} className="font-medium text-primary hover:underline">마감일 넣기</button>}</Fact>
            <Fact label="필수요건 근거">{record && !record.brief && record.requiredTotal ? <span className="num">{judgeText(d, { company: record.companyName, title: record.title, text: record.text! }).match.requiredMet}/{record.requiredTotal}</span> : <span className="font-normal text-muted">공고 글을 넣으면 보여요</span>}</Fact>
            <Fact label="마지막 업데이트">{fromNow(app.updatedAt)}</Fact>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {app.posting?.url && <a href={app.posting.url} target="_blank" rel="noreferrer" className={buttonVariants({ size: "xs", variant: "secondary" })}><ExternalLink />공고 원문</a>}
            {company && <Link href={company} className={buttonVariants({ size: "xs", variant: "secondary" })}><Building2 />기업 분석</Link>}
            <Button size="xs" variant="secondary" onClick={() => setEditing(true)}><Pencil />공고 정보 고치기</Button>
            <Button size="xs" variant="ghost" onClick={remove}><Trash2 />지우기</Button>
          </div>
        </div>
      </div>
      {!app.posting && <Callout tone="warning" className="mt-4">예전에 예시 공고로 만든 지원 건이에요. 실제로 지원할 공고라면 &lsquo;공고 정보 고치기&rsquo;로 바꾸고, 아니면 지워 주세요.</Callout>}

      <Tabs value={TABS.some(([key]) => key === tab) ? tab! : "strategy"} onValueChange={setTab} className="mt-6">
        <TabsList>{TABS.map(([key, label]) => <TabsTrigger key={key} value={key}>{label}</TabsTrigger>)}</TabsList>
        <div className="pt-6">
          <TabsContent value="strategy"><Prepare app={app} /></TabsContent>
          <TabsContent value="interview"><Interviews app={app} /></TabsContent>
          <TabsContent value="hr">
            <div className="grid items-start gap-4 lg:grid-cols-[1fr_1.1fr]">
              <Card>
                <CardHeader icon={<Inbox className="size-4" />} title="주고받은 메일" desc="받은 메일을 붙여넣어 두면 답장과 처우 비교에 쓸 수 있어요." />
                <ul className="divide-y divide-border border-t border-border">{app.hrMails.map((m) => <li key={m.id} className="px-5 py-3.5"><div className="flex items-center gap-2 text-[12px] text-muted"><Badge size="sm" tone={m.direction === "수신" ? "info" : "success"}>{m.direction === "수신" ? "받은 메일" : "보낸 메일"}</Badge><span className="truncate">{m.from}</span><span className="ml-auto shrink-0">{fmtDateTime(m.at)}</span></div><div className="mt-1 text-[14px] font-medium">{m.subject}</div><p className="mt-1 text-[13px] [overflow-wrap:anywhere] whitespace-pre-wrap text-fg-2">{m.body}</p></li>)}{!app.hrMails.length && <li className="px-5 py-6 text-[13px] text-muted">아직 주고받은 메일이 없어요.</li>}</ul>
                <div className="border-t border-border p-4"><AddMail appId={app.id} /></div>
              </Card>
              <MailComposer app={app} templates={templates(user.name)} />
            </div>
          </TabsContent>
          <TabsContent value="offer"><Card className="p-6"><div className="text-[15px] font-semibold">처우 협의</div><p className="mt-1 text-[13px] text-fg-2">{canCompareOffers(app.stage) ? "받은 조건을 넣으면 지금 회사나 다른 오퍼와 나란히 비교하고, 협상 메일도 쓸 수 있어요." : `지금은 '${app.stage}' 단계예요. 최종 합격으로 바꾸면 받은 조건을 비교할 수 있어요.`}</p>{canCompareOffers(app.stage) && <Link href={`/applications/offers?app=${app.id}`} className={cn(buttonVariants({ size: "sm" }), "mt-4")}>처우 비교 열기<ArrowRight /></Link>}</Card></TabsContent>
          <TabsContent value="history">
            <div className="grid items-start gap-4 lg:grid-cols-[1fr_360px]">
              <Card className="p-6"><ol className="relative space-y-5 border-l border-border pl-6">{[...app.history].reverse().map((h, i) => <li key={i} className="relative"><span className="absolute top-1 -left-[29px] size-2.5 rounded-full border-2 border-primary bg-surface" /><div className="text-[14px] font-medium">{h.from ? `${h.from} → ${h.to}` : `${h.to}(으)로 넣음`}</div><div className="text-[12px] text-muted">{fmtDateTime(h.at)}</div></li>)}</ol></Card>
              <div className="space-y-4">
                {(app.stage === "불합격" || app.stage === "지원 철회") && <OutcomeForm appId={app.id} />}
                <Card className="p-5"><Label htmlFor="notes">메모</Label><Textarea id="notes" rows={8} defaultValue={app.notes} onBlur={(e) => { if (e.target.value === app.notes) return; patch({ notes: e.target.value }); toast("메모를 저장했어요."); }} placeholder="이 지원 건에 대한 메모" /></Card>
              </div>
            </div>
          </TabsContent>
        </div>
      </Tabs>
      <ApplicationForm open={editing} onClose={() => setEditing(false)} app={app} />
    </div>
  );
}

const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="min-w-0"><div className="text-[12px] text-muted">{label}</div><div className="mt-1 text-[14px] font-semibold">{children}</div></div>;

const templates = (name: string) => [
  { label: "일정 확인", subject: `[면접 일정 확인] ${name} 드림`, body: `안녕하세요, 채용 담당자님.\n안내해 주신 면접 일정 확인했습니다. 해당 일정에 참석하겠습니다.\n준비해야 할 자료가 있다면 알려주시면 감사하겠습니다.\n\n${name} 드림` },
  { label: "진행 문의", subject: `[지원 진행 상황 문의] ${name}`, body: `안녕하세요.\n지원한 포지션의 전형 진행 상황을 여쭙고자 연락드립니다.\n바쁘신 중에 확인 부탁드립니다.\n\n${name} 드림` },
  { label: "감사 인사", subject: `[면접 감사 인사] ${name}`, body: `안녕하세요.\n면접 기회를 주셔서 감사합니다.\n좋은 결과로 다시 인사드릴 수 있기를 바랍니다.\n\n${name} 드림` },
];

/** 공고 글이 있으면 요건과 지원서를, 없으면 공고 글을 넣는 칸을 보여 준다 */
function Prepare({ app }: { app: Application }) {
  const { d } = useUserData(), open = useOpenRecord();
  const record = recordFor(d.jobHistory, app), my = record && !record.brief ? myPostingFor(d, record.id) : undefined;
  if (!my) {
    const p = app.posting;
    return (
      <Card className="p-6">
        <div className="text-[16px] font-semibold">공고 글을 넣어 주세요</div>
        <p className="mt-1 mb-4 text-[13px] text-fg-2">요건을 내 경험과 하나씩 맞춰 보고, 이 공고에 맞는 지원서와 예상 질문을 만들어 드려요. 캡처한 그림이나 PDF도 돼요.</p>
        <AnalyzeInput about={p && { label: postingLabel(p), source: p.url ? { source: new URL(p.url).hostname.replace(/^www\./, ""), url: p.url, company: p.company } : undefined }} />
        {record?.brief && <Link href={withRecord("/studio/resume/write", record.id)} className="mt-4 inline-block text-[13px] font-medium text-primary hover:underline">쓰던 경력기술서 이어 쓰기</Link>}
      </Card>
    );
  }
  const { match } = judgeText(d, { company: my.record.companyName, title: my.record.title, text: my.record.text! });
  const met = match.required.filter((r) => r.status === "충족"), ask = match.required.filter((r) => r.status !== "충족");
  return (
    <div className="space-y-4">
      <Card className="p-5"><div className="mb-3 text-[15px] font-semibold">이 공고로 준비하기</div><PostingStages my={my} /></Card>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card className="p-6">
          <div className="flex items-center justify-between gap-3"><div className="text-[15px] font-semibold">요건과 내 경험</div><button type="button" onClick={() => open(my.record, "match")} className="text-[13px] text-primary hover:underline">자세히 보기</button></div>
          <ul className="mt-3 space-y-2 text-[13px]">
            {met.map(({ req }) => <li key={req.text} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-success" /><span>{req.text}</span></li>)}
            {ask.map(({ req, status }) => <li key={req.text} className="flex gap-2 text-fg-2"><CircleHelp className="mt-0.5 size-4 shrink-0 text-warning" /><span>{req.text} <span className="text-muted">· {status === "부분 충족" ? "일부만 확인했어요" : "근거를 아직 못 찾았어요"}</span></span></li>)}
            {!met.length && !ask.length && <li className="text-muted">공고에서 요건을 찾지 못했어요. 공고 분석에서 확인해 주세요.</li>}
          </ul>
        </Card>
        <div className="space-y-4">
          <Card className="p-6">
            <div className="text-[15px] font-semibold">이 지원에 쓸 내 프로젝트</div>
            {match.topProjects.length ? <ol className="mt-3 space-y-2.5">{match.topProjects.slice(0, 3).map((t) => <li key={t.project.id} className="text-[13px]"><div className="font-medium">{t.rank}. {t.project.name}</div><div className="line-clamp-2 text-muted">{t.outcome}</div></li>)}</ol> : <p className="mt-2 text-[13px] text-muted">아직 맞는 프로젝트를 찾지 못했어요. <Link href="/career/experience" className="text-primary hover:underline">내 경험 넣기</Link></p>}
          </Card>
          <Card className="p-6">
            <div className="text-[15px] font-semibold">지원서</div>
            <ul className="mt-3 space-y-2 text-[13px]">
              <Doc label="경력기술서" done={!!my.resume || !!d.careerSheets?.[`record:${my.record.id}`]} href={withRecord("/studio/resume/write", my.record.id)} />
              <Doc label="자기소개서" done={!!my.coverLetter} href={withRecord("/studio/cover-letter", my.record.id)} />
            </ul>
            <p className="mt-3 text-[12px] text-muted">지원은 회사 채용 사이트에서 직접 해 주세요. 냈으면 지원 상태를 &lsquo;지원 완료&rsquo;로 바꿔 두세요.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
const Doc = ({ label, done, href }: { label: string; done: boolean; href: string }) => <li className="flex items-center justify-between gap-3"><span>{label} <span className="text-muted">· {done ? "쓰고 있어요" : "아직 없어요"}</span></span><Link href={href} className="shrink-0 font-medium text-primary hover:underline">{done ? "이어 쓰기" : "쓰기"}</Link></li>;

function Interviews({ app }: { app: Application }) {
  const { d } = useUserData(), update = useData((s) => s.update);
  const record = recordFor(d.jobHistory, app), info = appInfo(app), today = seoulDay();
  const [f, setF] = React.useState({ title: "1차 면접", date: "", time: "" });
  const list = d.calendar.filter((c) => c.kind === "면접" && c.applicationId === app.id).sort((a, b) => `${a.date} ${a.time ?? ""}`.localeCompare(`${b.date} ${b.time ?? ""}`));
  const link = (path: string) => (record && !record.brief ? withRecord(path, record.id) : path);
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.date || !f.title.trim()) return;
    update((dd) => ({ calendar: [...dd.calendar, { id: uid("cal"), userId: dd.userId, title: `${info.name} ${f.title.trim()}`, date: f.date, time: f.time || undefined, durationMinutes: f.time ? 60 : undefined, kind: "면접" as const, applicationId: app.id }] }));
    setF({ ...f, date: "", time: "" });
    toast.success("면접 일정을 넣었어요.", { description: "홈 캘린더에도 보여요." });
  };
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Card className="p-6">
        <div className="text-[15px] font-semibold">면접 일정</div>
        <ul className="mt-3 space-y-2 text-[13px]">{list.map((c) => <li key={c.id} className="flex items-center justify-between gap-3"><span className={cn(c.date < today && "text-muted")}>{c.title}</span><span className="num shrink-0 text-muted">{fmtDate(c.date, "M/d")}{c.time && ` ${c.time}`} · {c.date < today ? "지남" : dday(c.date)}</span></li>)}{!list.length && <li className="text-muted">아직 넣은 면접 일정이 없어요.</li>}</ul>
        <form onSubmit={add} className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4">
          <div className="col-span-2"><Label htmlFor="iv-t">이름</Label><Input id="iv-t" required maxLength={80} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
          <div><Label htmlFor="iv-d">날짜</Label><Input id="iv-d" type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
          <div><Label htmlFor="iv-h">시간</Label><Input id="iv-h" type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></div>
          <div className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-2"><Button size="sm" type="submit"><CalendarPlus />일정 넣기</Button><Link href="/applications?view=calendar" className="text-[13px] text-primary hover:underline">캘린더에서 고치기</Link></div>
        </form>
      </Card>
      <Card className="p-6">
        <div className="text-[15px] font-semibold">면접 준비</div>
        <p className="mt-1 text-[13px] text-fg-2">{record && !record.brief ? "이 공고와 내 경험을 바탕으로 예상 질문을 만들고 답변을 연습해요." : "공고 글을 넣으면 이 공고에 맞는 질문이 나와요. 지금은 내 경험만으로 연습할 수 있어요."}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={link("/interview/questions")} className={buttonVariants({ size: "sm" })}><ListChecks />예상 질문</Link>
          <Link href={link("/interview/practice")} className={buttonVariants({ size: "sm", variant: "secondary" })}><Mic />AI 모의 면접</Link>
          <Link href={`/interview?app=${app.id}`} className={buttonVariants({ size: "sm", variant: "secondary" })}>면접 준비 한눈에 보기</Link>
        </div>
      </Card>
    </div>
  );
}
