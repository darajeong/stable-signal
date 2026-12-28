"use client";
/**
 * 기능 안내의 그림. 따로 그리지 않고 실제 화면이 쓰는 부품을 그대로 가져와 예시 자료로 채운다(12/28 다라: 실제 화면과 똑같이).
 * 부품이 화면 안에 박혀 있는 곳(알림, 자료 넣기, 모의 면접)만 같은 글과 모양으로 옮겨 적었다. 실제 화면의 글이 바뀌면 tour.test.ts가 알려 준다.
 * 크기가 커서 안내 창을 열 때만 내려받는다(feature-tour.tsx). 휴대폰에서는 아래 설명이 바로 보이게 덜 중요한 곳을 뺀다.
 */
import * as React from "react";
import { Bell, ChevronDown, ChevronRight, Download, ExternalLink, GitBranch as Github, Mail, Menu, MessageSquare, Mic, NotebookPen, Pause, Play, Search, Send, Square, UploadCloud } from "lucide-react";
import { Column } from "@/components/applications/board";
import { Sig } from "@/components/brand/sig";
import { CompanyCards } from "@/components/companies/company-cards";
import { FilterChips, Filters, plain, RecoChip } from "@/components/jobs/filters";
import { RealJobCard } from "@/components/jobs/real-job-card";
import { AiBadge } from "@/components/jobs/sections";
import { useAccountMenu } from "@/components/layout/sidebar";
import { Line } from "@/components/settings/connections";
import { PostingBar } from "@/components/studio/posting-bar";
import { STATUS_TONE } from "@/components/studio/sheet-outline";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/overlay";
import { Avatar, Badge, Card, CompanyMark, Input, Label, NativeSelect, PageHeader, Textarea } from "@/components/ui/primitives";
import { ALERT_KINDS } from "@/features/alert-kinds";
import { EMPTY_PLAN } from "@/features/career-sheet";
import { companyCards } from "@/features/dart/cards";
import type { RealJob } from "@/features/real-jobs/boards";
import { JOB_GROUPS } from "@/features/real-jobs/groups";
import { co, job } from "@/lib/lookup";
import { cn, fromNow } from "@/lib/utils";
import { useMe } from "@/stores/data";
import type { Application } from "@/types";
import { Shot, type Mark } from "./shot";

const noop = () => {};
/** 단추를 눌러야 나오는 화면을 이어 붙일 때, 그 사이에 적는 말 */
const Then = ({ children }: { children: React.ReactNode }) => <p className="mt-4 mb-2.5 pl-7 text-[13px] text-muted">{children}</p>;
const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

/** 환경설정 › 연동과 알림 */
function Alerts() {
  return (
    <div className="space-y-4">
      <Card className="px-6 py-2">
        <div className="py-4 text-[16px] font-semibold">연동</div>
        <Line icon={<MessageSquare />} title="Slack" desc="메일에서 고른 공고, 저절로 오는 알림, 예약한 알림을 내 슬랙으로 받아요."><Button size="xs">내 슬랙 연결</Button></Line>
      </Card>
      <Card className="px-6 py-2">
        <div className="border-b border-border py-4">
          <div className="text-[16px] font-semibold">채용 사이트 소식</div>
          <p className="mt-1 text-[13px] text-fg-2">채용 사이트가 보낸 메일을 찾아, 메일 속 공고를 모두 홈에 보여 줘요. 마감이 가깝거나 바뀐 공고도 알려 줘요.</p>
        </div>
        <Line icon={<Mail />} title="Gmail" desc="켜면 구글 동의 화면이 열려요. 거기서 메일 읽기에 체크해 주세요."><span data-mark="gmail" className="block"><Switch checked onCheckedChange={noop} /></span></Line>
      </Card>
      <Card className="px-6 py-2">
        <div className="flex items-center justify-between gap-3 py-4">
          <div className="text-[16px] font-semibold">저절로 오는 알림</div>
          <span data-mark="slack-on" className="flex items-center gap-2 text-[13px] text-muted">슬랙으로 받기<Switch checked onCheckedChange={noop} /></span>
        </div>
        <Line title={ALERT_KINDS[0].label} desc={ALERT_KINDS[0].desc}><Switch checked onCheckedChange={noop} /></Line>
      </Card>
    </div>
  );
}

/** MY 커리어 › 내 경험. 점선 세 개의 양끝이 맞고 글에 닿지 않게, 자리마다 같은 폭(ROW)을 준다 */
const ROW = "-mx-1.5 px-1.5";
function Materials() {
  const link = (name: string, icon: React.ReactNode, hint: string, note: string) => (
    <li className="px-4 py-2.5"><div data-mark={name} className={ROW}>
      <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
        <span className="flex flex-1 shrink-0 basis-[40%] items-center gap-2 text-[13px] font-medium sm:w-[116px] sm:flex-none sm:basis-auto [&_svg]:size-4 [&_svg]:text-muted">{icon}{name}</span>
        <Input readOnly placeholder={hint} className="order-2 h-9 min-w-0 flex-1 basis-[65%] sm:order-none sm:basis-0" />
        <Button variant="secondary" size="sm" className="order-2 sm:order-none">추가</Button>
        <Button variant="ghost" size="sm" className="sm:w-[128px]">{name} 열기<ExternalLink /></Button>
      </div>
      <p className="mt-1.5 text-[12px] text-muted sm:pl-[124px]">{note}</p>
    </div></li>
  );
  return (
    <div className="overflow-hidden rounded-[14px] border border-border bg-surface">
      <div className="p-4 pb-3">
        <div data-mark="files" className={ROW}><div className="flex items-center gap-4 rounded-[12px] border-2 border-dashed border-border px-5 py-5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-primary-surface text-primary"><UploadCloud className="size-5" /></span>
          <div className="min-w-0">
            <div className="text-[15px] font-semibold">경력기술서·이력서·포트폴리오를 끌어 놓거나 클릭하세요</div>
            <div className="mt-0.5 text-[12.5px] text-muted">PDF·Word(.docx)·TXT·MD를 여러 개 한꺼번에 올려도 돼요. 한글(HWP) 파일과 포트폴리오 사이트는 PDF로 저장해서 올려 주세요.</div>
          </div>
        </div></div>
      </div>
      <ul className="divide-y divide-border border-t border-border">
        {link("노션", <NotebookPen />, "노션 페이지 링크", "노션 글을 읽으려면 로그인한 뒤 한 번 연결해야 해요. PDF로 내보내서 올려도 돼요.")}
        {link("깃허브", <Github />, "https://github.com/내아이디", "공개 저장소의 코드, 문서, 내가 올린 작업 기록을 읽어요. 내 프로필 주소를 넣으면 최근 저장소 10개까지, 저장소 주소를 넣으면 그 하나만 읽어요.")}
      </ul>
      <div className="border-t border-border bg-primary-surface/40 px-4 py-3.5"><div data-mark="made" className={ROW}>
        <div className="text-[14px] font-semibold">자료를 넣으면 바로 분석해요</div>
        <div className="mt-0.5 text-[12.5px] text-fg-2">프로젝트만 골라 기간·핵심성과·담당 역할·기술로 정리하고, 아래 ‘내 프로젝트’에 저절로 만들어요.</div>
      </div></div>
    </div>
  );
}

/** 직무 탐색 › 공고 검색. 가상 회사의 예시 공고다 */
const POSTS: RealJob[] = [
  { id: "tour-1", company: "가상스튜디오", slug: "tour", industry: "IT·플랫폼", color: "#4F46E5", title: "서비스 기획자", url: "", importUrl: "", place: "서울", remote: "하이브리드", type: "정규직", years: 3, role: "service-planner", summary: "문의가 많은 화면을 찾아 고치고, 새 기능을 기획해요.", on: ago(1), source: "Greenhouse" },
  { id: "tour-2", company: "예시마켓", slug: "tour", industry: "이커머스", color: "#0F6B63", title: "데이터 분석가", url: "", importUrl: "", place: "경기", type: "정규직", years: 2, role: "data-analyst", summary: "구매 데이터를 보고 손님이 떠나는 까닭을 찾아요.", on: ago(3), source: "Lever" },
];
function Jobs() {
  return (
    <div>
      <Filters active={1} onReset={noop} note="연봉, 학력, 마감일은 회사가 거의 적지 않아서 필터에 없어요. 원문 보기에서 확인해 주세요.">
        <FilterChips label="직무" options={plain(JOB_GROUPS.slice(0, 5))} picked={[]} onFlip={noop} first={<RecoChip on roles={[]} onClick={noop} />} />
      </Filters>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <RealJobCard job={POSTS[0]} reco saved={false} compared={false} watched={false} />
        <div className="max-md:hidden [&>div]:h-full"><RealJobCard job={POSTS[1]} reco saved={false} compared={false} watched={false} /></div>
      </div>
    </div>
  );
}

/** 기업 분석: 기업 검색 화면과, 회사를 눌렀을 때 나오는 강점·약점. 숫자와 글은 DART에서 받아 둔 그대로다 */
export const TOUR_COMPANY = {
  id: "naver",
  strength: { text: "창작자와 작품을 모으고 콘텐츠 사업화를 추진해요.", quote: "전세계 약 2,600만명의 크리에이터가 약 6,000만여편 이상의 작품을 선보이고 있습니다." },
  weakness: { text: "이커머스 성장세가 둔화해 성장 동력 유지가 과제예요.", quote: "엔데믹 이후 성장세가 둔화하고 있으며" },
};
function Company() {
  const cards = companyCards({ favoriteCompanies: [] }).filter((c) => c.id === TOUR_COMPANY.id || c.id === "lg").sort((a) => (a.id === TOUR_COMPANY.id ? -1 : 1));
  const point = (name: string, tone: string, x: { text: string; quote: string }) => (
    <Card className="p-5"><div className={cn("text-[13px] font-semibold", tone)}>{name}</div><ul className="mt-2 text-[14px]"><li>• {x.text}<div className="mt-0.5 line-clamp-2 pl-3 text-[12px] leading-relaxed text-muted">&ldquo;{x.quote}&rdquo;</div></li></ul></Card>
  );
  return (
    <div>
      <div data-mark="search" className="relative mb-4"><Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" /><Input readOnly placeholder="회사 이름으로 찾기 (예: CJ올리브영, 직방)" className="pl-10" /></div>
      <div data-mark="money" className="[&>div]:xl:grid-cols-2! max-md:[&>div>*:nth-child(2)]:hidden"><CompanyCards items={cards} view="card" /></div>
      <Then>네이버를 누르면</Then>
      <div data-mark="points" className="grid gap-4 md:grid-cols-2">{point("강점", "text-success", TOUR_COMPANY.strength)}{point("약점", "text-error", TOUR_COMPANY.weakness)}</div>
    </div>
  );
}

/** 지원서 작성 › 경력기술서. 종이에 적힌 프로젝트는 예시다(studio/sheet-paper.tsx) */
function Resume() {
  return (
    <div>
      <PageHeader className="mb-5" title="경력기술서" desc="내 경험에 넣은 자료로 써요. 글을 누르면 바로 고칠 수 있고, 다른 곳을 누르면 저장돼요." actions={<Button><Download />내보내기<ChevronDown /></Button>} />
      <PostingBar targets={[]} sheet={{ plan: EMPTY_PLAN, matching: false, run: null, noMatch: "", here: false, match: async () => {} }} left={["1", "2", "3"]} shown={3} made={0} onPick={noop} onRefine={noop} />
      <div className="force-light mt-5 rounded-[14px] border border-border bg-white px-7 py-4 text-fg max-sm:hidden">
        <div data-mark="paper" className="relative rounded-[12px] px-3 py-2">
          <div className="ss-prose break-words [&>:first-child]:mt-0!">
            <h3 className="pr-24">문의 화면 다시 만들기</h3>
            <p>1. 기간: 2025.03 ~ 2025.08 (6개월)</p>
            <p>2. 핵심성과</p>
            <ul><li>하루 문의 40건에서 25건으로 감소</li></ul>
          </div>
          <Badge size="sm" tone={STATUS_TONE["작성 전"]} className="absolute top-2.5 right-3">적은 그대로</Badge>
        </div>
      </div>
    </div>
  );
}

/** 면접 준비 › AI 모의 면접: 시작하기 전, 첫 질문에 답하는 화면, 답한 뒤에 나오는 꼬리 질문과 끝난 뒤의 피드백. 실제로 나오는 순서다 */
const QUESTION = "가장 크게 고친 화면과 그 결과를 말씀해 주세요.";
function Interview() {
  return (
    <div>
      <Card data-mark="setup" className="p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label>면접관</Label><NativeSelect defaultValue="20년 차 팀장"><option>20년 차 팀장</option></NativeSelect></div>
          <div><Label>난이도</Label><NativeSelect defaultValue="보통"><option>보통</option></NativeSelect></div>
        </div>
        <div className="mt-4 grid gap-4 max-sm:hidden sm:grid-cols-2">
          <div><Label>질문 개수</Label><NativeSelect defaultValue="4개"><option>4개</option></NativeSelect></div>
          <div className="flex items-end"><Button className="w-full"><Play />면접 시작</Button></div>
        </div>
      </Card>
      <Then>시작하면</Then>
      <Card data-mark="answer" className="p-6">
        <div className="flex items-start gap-4"><Sig size={52} mood="calm" /><div className="flex-1">
          <div className="flex items-center gap-2 text-[12px] text-muted"><Badge size="sm">직무</Badge>20년 차 팀장</div>
          <div className="mt-2 text-[19px] leading-snug font-semibold">{QUESTION}</div>
        </div></div>
        <div className="mt-4">
          <Textarea readOnly rows={2} className="text-[15px]" placeholder="답변을 입력하세요. 결론 → 근거(수치) → 배운 점 순서를 추천해요." />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm"><Mic />마이크 입력</Button>
            <Button variant="ghost" size="sm"><Pause />일시정지</Button>
            <div className="ml-auto flex gap-2"><Button variant="secondary" size="sm"><Square />답변 종료</Button><Button size="sm"><Send />답변 제출</Button></div>
          </div>
        </div>
      </Card>
      <Then>답하면 꼬리 질문, 면접이 끝나면 피드백</Then>
      <div data-mark="follow" className="grid gap-4 sm:grid-cols-2">
        <Card className="p-5"><div className="flex items-start gap-3"><Sig size={44} mood="thinking" /><div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[12px] text-muted">20년 차 팀장<Badge tone="warning" size="sm">꼬리 질문</Badge></div>
          <div className="mt-2 text-[16px] leading-snug font-semibold break-keep">문의가 줄었다고 하셨는데, 그 숫자는 어떻게 재셨나요?</div>
        </div></div></Card>
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3"><div className="min-w-0 truncate text-[15px] font-semibold">Q1. {QUESTION}</div><Badge tone="success">78점</Badge></div>
          <div className="mt-3"><AiBadge label="AI 피드백" /></div>
          <ul className="mt-2 text-[13px]"><li>• 줄어든 문의 수를 숫자로 말해서 좋아요.</li></ul>
        </Card>
      </div>
    </div>
  );
}

/** 지원 관리 › 지원 현황과 공고별 지원 준비. 예시 지원 건이다 */
const app = (n: number, jobId: string, companyId: string, stage: Application["stage"], days: number, more: Partial<Application> = {}): Application => ({
  id: `tour-${n}`, userId: "tour", jobId, companyId, stage, jobVersion: 1, createdAt: ago(9), updatedAt: ago(n), deadline: ago(-days).slice(0, 10), starred: false, notes: "", history: [], aiStatus: "최신", hrMails: [], ...more,
});
const APPS = [app(1, "lg-tvod", "lg", "지원 준비", 5, { starred: true, aiStatus: "검토 대기" }), app(2, "toss-pm", "toss", "지원 완료", 12), app(3, "naver-ai-svc", "naver", "서류 합격", 9)];
function Applications() {
  return (
    <div>
      <div data-mark="board" className="flex gap-3 overflow-hidden md:grid md:grid-cols-3">{APPS.map((a) => <Column key={a.id} stage={a.stage} apps={[a]} onMove={noop} />)}</div>
      <Then>메뉴에서 공고별 지원 준비를 누르면</Then>
      <div data-mark="prepare">
        <PageHeader className="mb-4" title="공고별 지원 준비" desc="지원서를 쓰고 있는 공고와, 시그가 메일에서 고른 공고를 모았어요." />
        <Card><ul className="divide-y divide-border">{APPS.slice(0, 2).map((a) => { const c = co(a.companyId); return (
          <li key={a.id} className="flex items-center gap-3 px-5 py-3.5">
            <CompanyMark name={c.name} color={c.color} size={32} />
            <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{c.name} · {job(a.jobId).title}</span><span className="block text-[12px] text-muted">{fromNow(a.updatedAt)}</span></span>
            <Badge size="sm" tone="outline">{a.stage}</Badge><ChevronRight className="size-4 shrink-0 text-muted" />
          </li>); })}</ul></Card>
      </div>
    </div>
  );
}

/** 오른쪽 위 내 사진을 눌렀을 때. 컴퓨터는 바로 아래로 펼쳐지고, 휴대폰은 아래에서 올라온다(layout/sidebar.tsx, account-sheet.tsx) */
function MyMenu() {
  const { user, isGuest, sections } = useAccountMenu(), { data } = useMe();
  const icon = "inline-flex size-9 items-center justify-center rounded-[9px] text-fg-2";
  const about = user.persona.split(" · ").slice(0, 2).join(" · "), guest = isGuest && <span className="ml-1.5 text-[11px] font-normal text-muted">게스트</span>;
  return (
    <div>
      <div className="flex h-14 items-center justify-end gap-1 border-b border-border">
        <span className={icon}><Search className="size-[18px]" /></span><span className={icon}><Bell className="size-[18px]" /></span>
        <span data-mark="me" className="-my-1.5 -mr-1.5 ml-0 inline-flex rounded-full p-1.5"><Avatar name={user.name} color={user.avatarColor} src={data?.settings.avatar} size={30} /></span>
        <span className={cn(icon, "lg:hidden")}><Menu className="size-5" /></span>
      </div>
      <div className="mt-2 ml-auto hidden w-64 rounded-[12px] border border-border bg-surface p-1 shadow-pop lg:block">
        <div className="px-2.5 pt-2 pb-2.5"><div className="truncate text-[13px] font-semibold text-fg">{user.name}{guest}</div><div className="truncate text-[11px] text-muted">{about}</div></div>
        {sections.map((items, i) => <React.Fragment key={i}><div className="my-1 h-px bg-border" />{items.map((it) => <div key={it.key} data-mark={it.key} className="flex items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[13px] text-fg [&_svg]:size-4"><span className="text-muted">{it.icon}</span>{it.label}</div>)}</React.Fragment>)}
      </div>
      <div className="mt-4 rounded-t-[24px] border border-b-0 border-border bg-surface px-3 pt-2.5 pb-3 shadow-pop lg:hidden">
        <span className="mx-auto block h-1 w-12 rounded-full bg-surface-3" />
        <div className="mt-4 flex items-center gap-3 px-2 pb-3"><Avatar name={user.name} color={user.avatarColor} src={data?.settings.avatar} size={40} /><div className="min-w-0"><div className="truncate text-[16px] font-semibold text-fg">{user.name}{guest}</div><div className="truncate text-[13px] text-muted">{about}</div></div></div>
        {sections.map((items, i) => <div key={i} className={i > 0 ? "mt-2 border-t border-border pt-2" : undefined}>{items.map((it) => <div key={it.key} data-mark={it.key} className="flex h-12 items-center gap-3 rounded-[12px] px-3 text-[15px] text-fg"><span className="flex w-6 shrink-0 justify-center text-fg-2 [&_svg]:size-5">{it.icon}</span>{it.label}</div>)}</div>)}
      </div>
    </div>
  );
}

/** marks: 설명의 1, 2, 3과 같은 순서 */
export const PICTURES = {
  alerts: { View: Alerts, marks: [["내 슬랙 연결"], ["gmail"], ["slack-on"]], scale: 0.71 },
  materials: { View: Materials, marks: [["files"], [["노션", "깃허브"]], ["made"]], scale: 0.8 },
  jobs: { View: Jobs, marks: [["내 추천 직무만"], ["비교함에 담기"], ["변경 알림 켜기"]], scale: 0.78 },
  company: { View: Company, marks: [["search"], ["money"], ["points"]], scale: 0.7 },
  resume: { View: Resume, marks: [[["공고 검색", "링크·본문 붙여 넣기", "PDF·그림 올리기"]], ["AI로 다듬기"], ["paper", "내보내기"]], scale: 0.78 },
  interview: { View: Interview, marks: [["setup"], ["answer"], ["follow"]], scale: 0.66 },
  applications: { View: Applications, marks: [["board"], ["prepare"]], scale: 0.8 },
  menu: { View: MyMenu, marks: [["me"], ["tour"]], scale: 0.78 },
} satisfies Record<string, { View: () => React.ReactNode; marks: Mark[]; scale: number }>;
export type PictureName = keyof typeof PICTURES;

export function Picture({ name }: { name: PictureName }) {
  const { View, marks, scale } = PICTURES[name];
  return <Shot key={name} marks={marks} scale={scale}><View /></Shot>;
}
