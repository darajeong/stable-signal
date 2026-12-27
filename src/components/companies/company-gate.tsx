"use client";
/** 기업 분석 네 화면이 함께 쓰는 것: 자료를 기다리는 화면과, 갖춰 두지 않은 회사의 보고서를 AI로 읽는 칸 */
import Link from "next/link";
import { ArrowLeft, LoaderCircle } from "lucide-react";
import { AiStatus } from "@/components/ai/ai-status";
import { Sig } from "@/components/brand/sig";
import { CompanyHeader } from "@/components/companies/company-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, Empty, Skeleton } from "@/components/ui/primitives";
import { isCorpCode, isSaved, type DartCompany } from "@/features/dart/data";
import type { CompanyState } from "@/features/dart/use-dart";
import { cn } from "@/lib/utils";

/** 없는 회사 · 불러오지 못함 · 받는 중 */
export function CompanyWait({ state }: { state: CompanyState }) {
  const { c, missing, failed, why, retry } = state;
  if (missing) return <Empty icon={<Sig mood="concerned" size={56} />} title="기업을 찾을 수 없어요." action={<Link href="/companies" className={buttonVariants({ variant: "secondary", size: "sm" })}>기업 검색으로 가기</Link>} />;
  return (
    <div>
      {c ? <CompanyHeader c={c} live={state.live} /> : <Link href="/companies" className="mb-5 inline-flex items-center gap-1 text-[13px] text-muted hover:text-fg"><ArrowLeft className="size-3.5" />기업 검색</Link>}
      {failed ? <Empty title="기업 자료를 불러오지 못했어요." desc={why} action={<Button size="sm" onClick={retry}>다시 시도</Button>} /> : (
        <>
          {(!c || (isCorpCode(c.id) && !isSaved(c.id))) && <p role="status" className="mb-4 flex items-center gap-2 text-[13px] text-fg-2"><LoaderCircle className="size-4 shrink-0 animate-spin text-primary" aria-hidden />DART에서 5년치 재무제표와 공시를 받고 있어요. 처음 여는 회사는 10~20초쯤 걸려요.</p>}
          <div className="grid gap-4 lg:grid-cols-2">{[0, 1].map((i) => <Card key={i} className="p-6"><Skeleton className="mb-4 w-40" /><Skeleton className="h-[220px]" /></Card>)}</div>
        </>
      )}
    </div>
  );
}

/** 아직 정리하지 않은 회사: 여는 대로 AI가 가장 최근 보고서를 읽고 강점·약점·전략을 근거와 함께 정리한다. 그동안 보이는 한 줄 */
export function ReadReport({ state, dart, className }: { state: CompanyState; dart: DartCompany; className?: string }) {
  if (!dart.report) return <p className={cn("rounded-[12px] bg-surface-2 px-4 py-3 text-[14px] text-fg-2", className)}>이 회사는 최근에 올린 사업보고서나 감사보고서가 없어서, 읽고 정리할 자료가 없어요.</p>;
  return <AiStatus ai={state.ai} doing={`ChatGPT가 ${dart.report.title}를 읽고 사업 내용, 강점과 약점, 전략을 정리하고 있어요.`} wait="30초~1분쯤 걸려요. 재무 숫자와 공시는 먼저 볼 수 있어요." fallback="잠시 뒤에 다시 눌러 주세요." className={className} />;
}
