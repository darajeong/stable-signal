"use client";
/** 기능 안내 창의 그림. 진짜 화면을 줄여 그리고, 눌러야 할 곳에 번호를 붙인 점선을 두른다. 누를 수 없는 그림이라 화면 읽기에서는 뺀다 */
import * as React from "react";
import { Bell, Building2, Check, GitBranch as Github, GitCompareArrows, Inbox, Mail, MessageSquare, Mic, NotebookPen, Search, Sparkles, UploadCloud } from "lucide-react";
import { cn } from "@/lib/utils";

/** 눌러야 할 곳: 점선과 번호 */
function Mark({ n, className, children }: { n: number; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("relative block rounded-[10px] p-1 outline-2 outline-offset-1 outline-primary outline-dashed", className)}>
      <span className="num absolute -top-2.5 -left-2.5 z-10 flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-white">{n}</span>
      {children}
    </span>
  );
}
const Panel = ({ className, children }: { className?: string; children: React.ReactNode }) => <div className={cn("rounded-[10px] border border-border bg-surface px-3 py-2.5", className)}>{children}</div>;
const Btn = ({ soft, children }: { soft?: boolean; children: React.ReactNode }) => <span className={cn("inline-flex h-7 items-center gap-1 rounded-[8px] px-2.5 text-[11.5px] font-medium whitespace-nowrap [&_svg]:size-3.5", soft ? "border border-border bg-surface text-fg" : "bg-primary text-white")}>{children}</span>;
const On = () => <span className="flex h-[18px] w-8 items-center justify-end rounded-full bg-primary p-0.5"><span className="size-3.5 rounded-full bg-white" /></span>;
const Row = ({ icon, name, children }: { icon?: React.ReactNode; name: string; children: React.ReactNode }) => (
  <div className="flex min-h-8 items-center justify-between gap-3"><span className="flex min-w-0 items-center gap-2 text-[12.5px] font-medium [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:text-muted">{icon}<span className="truncate">{name}</span></span>{children}</div>
);
const Bars = ({ values }: { values: number[] }) => <span className="flex h-9 items-end gap-1">{values.map((v, i) => <span key={i} className="w-2 rounded-t-[2px] bg-primary" style={{ height: `${v}%`, opacity: 0.45 + i * 0.13 }} />)}</span>;

export const AlertsPicture = () => (
  <div className="space-y-2.5">
    <Panel><Row name="저절로 오는 알림"><Mark n={3}><span className="flex items-center gap-1.5 px-1 text-[11.5px] text-muted">슬랙으로 받기<On /></span></Mark></Row></Panel>
    <Panel><Row icon={<MessageSquare />} name="Slack"><Mark n={1}><Btn>내 슬랙 연결</Btn></Mark></Row></Panel>
    <Panel><Row icon={<Mail />} name="채용 사이트 소식 · Gmail"><Mark n={2}><On /></Mark></Row></Panel>
  </div>
);

export const MaterialsPicture = () => (
  <div className="space-y-3">
    <Mark n={1}><div className="flex items-center gap-3 rounded-[8px] bg-surface px-3 py-2.5"><span className="flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-primary-surface text-primary"><UploadCloud className="size-4" /></span><span className="text-[12.5px] font-semibold">PDF·Word 파일을 끌어 놓거나 클릭하세요</span></div></Mark>
    <Mark n={2}><div className="divide-y divide-border rounded-[8px] bg-surface px-3">
      <Row icon={<NotebookPen />} name="노션"><Btn soft>추가</Btn></Row>
      <Row icon={<Github />} name="깃허브"><Btn soft>추가</Btn></Row>
    </div></Mark>
    <Mark n={3}><div className="rounded-[8px] bg-surface px-3 py-2"><div className="text-[12.5px] font-semibold">가입 화면 개편</div><div className="mt-1.5 flex flex-wrap gap-1">{["기간", "핵심성과", "담당 역할", "기술"].map((x) => <span key={x} className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-fg-2">{x}</span>)}</div></div></Mark>
  </div>
);

export const JobsPicture = () => (
  <div className="space-y-3">
    <div className="flex items-center gap-2"><Mark n={1} className="rounded-full"><span className="inline-flex h-7 items-center gap-1 rounded-full bg-fg px-3 text-[11.5px] font-medium text-bg"><Check className="size-3.5" />내 추천 직무만</span></Mark>{["기획", "데이터"].map((x) => <span key={x} className="inline-flex h-7 items-center rounded-full border border-border bg-surface px-3 text-[11.5px] text-fg-2">{x}</span>)}</div>
    <Panel className="py-3">
      <div className="text-[11.5px] text-muted">가상스튜디오 · IT·플랫폼</div>
      <div className="mt-0.5 text-[13.5px] font-semibold">서비스 기획자</div>
      <div className="mt-3 flex items-center gap-3"><Btn>공고 분석</Btn><Mark n={2} className="ml-auto"><Btn soft><GitCompareArrows />비교</Btn></Mark><Mark n={3}><Btn soft><Bell />알림</Btn></Mark></div>
    </Panel>
  </div>
);

export const CompanyPicture = () => (
  <div className="space-y-3">
    <Mark n={1}><div className="flex h-9 items-center gap-2 rounded-[8px] bg-surface px-3 text-[12.5px] text-muted"><Search className="size-3.5" />회사 이름으로 찾기</div></Mark>
    <Mark n={2}><div className="flex items-end justify-between gap-3 rounded-[8px] bg-surface px-3 py-2.5"><span className="flex items-center gap-2"><Building2 className="size-4 text-primary" /><span><span className="block text-[12.5px] font-semibold">가상스튜디오</span><span className="text-[11px] text-muted">5년 매출과 이익</span></span></span><Bars values={[35, 48, 60, 82, 100]} /></div></Mark>
    <Mark n={3}><div className="flex flex-wrap gap-1.5 rounded-[8px] bg-surface px-3 py-2">{["강점", "약점", "전략", "최근 공시", "면접 이야기"].map((x) => <span key={x} className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-fg-2">{x}</span>)}</div></Mark>
  </div>
);

export const ResumePicture = () => (
  <div className="space-y-3">
    <Panel><div className="text-[12.5px] font-semibold">어느 공고에 낼 경력기술서인가요?</div><div className="mt-2.5 flex flex-wrap gap-3"><Mark n={1}><Btn soft><Search />공고 검색</Btn></Mark><Mark n={2}><Btn><Sparkles />이 공고에 맞춰 다듬기</Btn></Mark></div></Panel>
    <Panel>
      <Mark n={3}><div className="space-y-1.5 px-1.5 py-1"><div className="text-[12px] font-semibold">핵심성과</div><div className="h-1.5 w-11/12 rounded-full bg-surface-3" /><div className="h-1.5 w-8/12 rounded-full bg-surface-3" /></div></Mark>
      <div className="mt-2.5 flex justify-end gap-1.5">{["PDF", "Word", "노션"].map((x) => <Btn key={x} soft>{x}</Btn>)}</div>
    </Panel>
  </div>
);

export const InterviewPicture = () => (
  <div className="space-y-3">
    <Mark n={1}><div className="flex gap-2 rounded-[8px] bg-surface px-3 py-2">{["면접관 · 실무 담당자", "난이도 · 보통"].map((x) => <span key={x} className="flex h-7 flex-1 items-center rounded-[8px] border border-border px-2 text-[11.5px]">{x}</span>)}</div></Mark>
    <Panel className="space-y-2.5">
      <div className="text-[12.5px] font-medium">Q1. 반복 문의를 어떻게 줄이셨나요?</div>
      <Mark n={2}><div className="flex items-center gap-2 px-1.5 py-1 text-[11.5px] text-muted"><Mic className="size-4 text-primary" />말하거나 글로 답하기</div></Mark>
    </Panel>
    <Mark n={3}><div className="rounded-[8px] bg-primary-surface px-3 py-2 text-[11.5px] text-fg-2"><b className="font-semibold text-primary">꼬리 질문</b> 그 숫자는 어떻게 재셨나요?</div></Mark>
  </div>
);

export const ApplicationsPicture = () => (
  <div className="space-y-3">
    <Mark n={1}><div className="grid grid-cols-3 gap-2 rounded-[8px] bg-surface p-2">{([["지원 준비", 2], ["지원 완료", 1], ["면접 진행", 1]] as const).map(([x, n]) => <div key={x} className="rounded-[8px] bg-surface-2 p-1.5"><div className="text-[11px] font-medium text-fg-2">{x} <b className="num text-primary">{n}</b></div>{Array.from({ length: n }, (_, i) => <div key={i} className="mt-1.5 h-5 rounded-[6px] border border-border bg-surface" />)}</div>)}</div></Mark>
    <Mark n={2}><div className="flex items-center gap-2 rounded-[8px] bg-surface px-3 py-2 text-[12.5px] font-medium"><Inbox className="size-3.5 text-muted" />공고별 지원 준비</div></Mark>
  </div>
);
