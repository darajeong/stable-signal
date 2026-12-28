"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, FileText, FolderOpen, Heading, PenLine } from "lucide-react";
import { useUserData } from "@/stores/data";
import { Badge, Card, PageHeader } from "@/components/ui/primitives";
import { Sig } from "@/components/brand/sig";
import { coverLetterHref } from "@/features/cover-letter";
import { withJob } from "@/features/job-journey";
import { fromNow } from "@/lib/utils";
import { ApplicationKit, JobPicker, JourneyBar, useJourney } from "@/components/journey/journey";

/** 공고를 골랐으면(?job=) 그 공고의 지원서 묶음, 아니면 공고 고르기 */
function JourneyKit() {
  const j = useJourney();
  return j ? <><JourneyBar j={j} current="docs" /><ApplicationKit j={j} /></> : <JobPicker />;
}

export default function StudioHome() {
  const { d } = useUserData();
  const pending = d.approvals.filter((a) => a.status === "대기" && a.kind === "경력기술서 수정안");
  const tools = [
    { href: "/studio/resume/write", icon: FileText, t: "경력기술서", desc: "지원할 공고를 넣으면 맞는 프로젝트를 골라 써요. PDF·Word로 받거나 노션에 바로 넣어요", badge: `${d.resumes.filter((r) => r.kind === "경력기술서").length}개 문서` },
    { href: "/studio/cover-letter", icon: PenLine, t: "자기소개서", desc: "문항·글자 수·문체를 정하고, 실제 경험으로 초안을 만들어요", badge: `${d.coverLetters.length}개 문항` },
    { href: "/studio/cover-letter?headlines=1", icon: Heading, t: "소제목 만들기", desc: "자기소개서 화면에서 '문단마다 소제목 넣기'를 켜면 문단 내용에 맞춘 소제목이 함께 들어가요", badge: "자기소개서 안 · 7가지 스타일" },
    { href: "/studio/documents", icon: FolderOpen, t: "문서 보관함", desc: "모든 지원 문서와 버전을 한곳에서 관리", badge: "다운로드 지원" },
  ];
  return (
    <div>
      <PageHeader title="지원서 작성" desc="지원 기업의 JD와 실제 경력 자료를 기준으로 문서를 만들어요. 하지 않은 일·없는 수치는 추가하지 않아요." />
      <React.Suspense fallback={null}><JourneyKit /></React.Suspense>
      {pending.length > 0 && <Link href={`/studio/resume?mode=compare&job=${pending[0].jobId}`}><Card className="mb-5 flex items-center gap-4 border-primary/40 bg-primary-surface/40 p-5"><Sig size={44} mood="working" /><div className="flex-1"><div className="text-[15px] font-semibold">검토할 경력기술서 수정안이 {pending.length}건 있어요</div><div className="text-[13px] text-fg-2">{pending[0].title} · {pending[0].change}</div></div><ArrowRight className="size-5 text-primary" /></Card></Link>}
      <div className="grid gap-4 md:grid-cols-2">
        {tools.map((t) => <Link key={t.href} href={t.href}><Card className="group h-full p-6 transition hover:border-border-strong hover:shadow-[var(--shadow-md)]"><div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-[10px] bg-primary-surface text-primary"><t.icon className="size-5" /></span><div className="flex-1 text-[17px] font-semibold group-hover:text-primary">{t.t}</div><Badge size="sm">{t.badge}</Badge></div><p className="mt-3 text-[14px] text-fg-2">{t.desc}</p></Card></Link>)}
      </div>
      <div className="mt-8 mb-3 text-[16px] font-semibold">최근 문서</div>
      <Card><ul className="divide-y divide-border">{[...d.resumes.map((r) => ({ id: r.id, t: r.title, k: r.kind, at: r.updatedAt, href: withJob(`/studio/resume?doc=${encodeURIComponent(r.id)}&mode=edit`, r.jobId) })), ...d.coverLetters.map((c) => ({ id: c.id, t: c.title ?? (c.question || "문항을 적지 않은 자기소개서"), k: "자기소개서", at: c.updatedAt, href: coverLetterHref(c) }))].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6).map((x) => <li key={x.id}><Link href={x.href} className="flex items-center gap-3 px-5 py-3.5 hover:bg-surface-2/50"><FileText className="size-4 text-muted" /><span className="flex-1 truncate text-[14px]">{x.t}</span><Badge size="sm" tone="outline">{x.k}</Badge><span className="text-[12px] text-muted">{fromNow(x.at)}</span></Link></li>)}</ul>{!d.resumes.length && !d.coverLetters.length && <p className="px-5 py-6 text-center text-[13px] text-muted">아직 만든 문서가 없어요.</p>}</Card>
    </div>
  );
}
