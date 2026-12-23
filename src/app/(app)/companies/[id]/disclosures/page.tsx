"use client";
import * as React from "react";
import { useParams, useSearchParams } from "next/navigation";
import { ExternalLink, Sparkles } from "lucide-react";
import { COMPANIES } from "@/mocks/companies";
import { filingUrl, quoteText, type DartCompany, type DartFiling, type FilingKind, type FilingNote } from "@/features/dart/data";
import { useDart } from "@/features/dart/use-dart";
import { useSiteAi } from "@/features/site-ai/use-site-ai";
import { AiStatus } from "@/components/ai/ai-status";
import { DemoDisclosures } from "@/components/companies/demo-disclosures";
import { CompanyHeader } from "@/components/companies/company-header";
import { CompanyNextStepFor } from "@/components/journey/journey";
import { Badge, Card, Chip, Empty, InferBadge, Skeleton, SourceBadge } from "@/components/ui/primitives";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sig } from "@/components/brand/sig";
import { cn, fmtDate } from "@/lib/utils";

type Filter = FilingKind | "정정";
const KINDS: Filter[] = ["정기보고서", "주요사항", "거래소 공시", "감사보고서", "정정"];
const matches = (x: DartFiling, kind: Filter | null) => !kind || (kind === "정정" ? x.fixed : x.kind === kind);

export default function DisclosuresPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}
function Inner() {
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const c = COMPANIES.find((x) => x.id === id);
  const { data: dart, failed, live, retry } = useDart(id, !!c);
  const [kind, setKind] = React.useState<Filter | null>(null);
  const [count, setCount] = React.useState(20);
  const [selection, setSelection] = React.useState<{ entry: string | null; no: string }>();
  const entry = sp.get("id");
  const demoEntry = entry?.startsWith("dis-") ? entry : null; // 알림·승인 화면에서 넘어온 예시 공시
  if (!c) return <Empty icon={<Sig mood="concerned" size={56} />} title="기업을 찾을 수 없어요." />;
  const all = dart?.disclosures ?? [];
  const list = all.filter((x) => matches(x, kind));
  const sel = selection?.entry === entry ? selection.no : entry;
  // 처음에는 ChatGPT가 정리해 둔 공시를 보여 준다
  const cur = list.find((x) => x.no === sel) ?? list.find((x) => dart?.filings[x.no]) ?? list[0];
  const demo = (
    <details key="demo" className="mt-6 rounded-[14px] border border-dashed border-border px-5 py-4" open={!!demoEntry}>
      <summary className="cursor-pointer text-sm font-medium text-fg-2">시연용 · 예시 공시로 시그의 알림 흐름 보기 <span className="font-normal text-muted">(실제 공시가 아니에요)</span></summary>
      <div className="mt-4"><DemoDisclosures id={id} entry={demoEntry} /></div>
    </details>
  );
  return (
    <div>
      <CompanyHeader c={c} at={dart?.fetchedAt} live={live} />
      {demoEntry && <div className="mb-6">{demo}</div>}
      {failed ? <Empty title="공시를 불러오지 못했어요." action={<Button size="sm" onClick={retry}>다시 시도</Button>} /> : (
        <>
          <div className="mb-4 flex flex-wrap gap-1.5"><Chip active={!kind} onClick={() => setKind(null)}>전체{dart && ` ${all.length}`}</Chip>{KINDS.filter((k) => all.some((x) => matches(x, k))).map((k) => <Chip key={k} active={kind === k} onClick={() => { setKind(k); setCount(20); }}>{k}</Chip>)}</div>
          <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
            <Card className="h-fit overflow-hidden">
              {!dart ? <div className="space-y-3 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div> : list.length === 0 ? <Empty title="최근 2년 안에 올라온 공시가 없어요." /> : (
                <ul className="max-h-[720px] divide-y divide-border overflow-y-auto scroll-thin">{list.slice(0, count).map((x) => (
                  <li key={x.no}><button onClick={() => setSelection({ entry, no: x.no })} aria-current={cur?.no === x.no || undefined} className={cn("w-full px-4 py-3 text-left transition hover:bg-surface-2/60", cur?.no === x.no && "bg-primary-surface/50")}><div className="flex items-center gap-2"><Badge size="sm" tone={x.fixed ? "warning" : "neutral"}>{x.kind}</Badge>{dart.filings[x.no] && <Badge size="sm" tone="primary"><Sparkles />AI 정리</Badge>}<span className="num text-[12px] text-muted">{fmtDate(x.date)}</span></div><div className="mt-1 text-[14px] font-medium">{x.title}</div></button></li>
                ))}{list.length > count && <li><button onClick={() => setCount(count + 30)} className="w-full px-4 py-3 text-[13px] text-primary hover:bg-surface-2/60">더 보기 ({list.length - count}건)</button></li>}</ul>
              )}
            </Card>
            {dart && cur && <Filing key={cur.no} dart={dart} name={c.name} filing={cur} live={live} />}
          </div>
        </>
      )}
      {!demoEntry && demo}
      <CompanyNextStepFor companyId={c.id} />
    </div>
  );
}

/** 공시 하나: 정리해 둔 글이 있으면 바로, 없으면 버튼을 눌러 ChatGPT가 원문을 읽는다(서버에 DART 키가 있을 때) */
function Filing({ dart, name, filing, live }: { dart: DartCompany; name: string; filing: DartFiling; live: boolean }) {
  const saved = dart.filings[filing.no];
  const [asked, setAsked] = React.useState(false);
  const ai = useSiteAi<FilingNote>("filing", !saved && asked ? { company: dart.id, name, no: filing.no } : null);
  const note = saved ?? ai.data;
  return (
    <Card className="h-fit min-w-0 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><Badge size="sm" tone={filing.fixed ? "warning" : "neutral"}>{filing.kind}</Badge><SourceBadge label="금융감독원 DART" /></div><h2 className="mt-2 text-[20px] font-semibold tracking-tight">{filing.title}</h2><div className="mt-1 text-[13px] text-muted">공시일 {fmtDate(filing.date)} · 제출 {filing.filer} · 접수번호 <span className="num">{filing.no}</span></div></div>
        <a href={filingUrl(filing.no)} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "secondary", size: "sm" })}><ExternalLink />DART 원문 보기</a>
      </div>
      {note ? (
        <div className="mt-5 grid gap-5">
          <div className="rounded-[12px] bg-surface-2 p-4"><div className="flex items-center gap-2 text-[12px] font-semibold text-muted">핵심 요약<InferBadge /></div><p className="mt-1.5 text-[14px] leading-relaxed">{note.summary}</p></div>
          {note.points.length > 0 && <div><div className="text-[12px] font-semibold text-muted">주요 내용과 근거</div><ul className="mt-2 space-y-3 text-[14px]">{note.points.map((x) => <li key={x.text}>• {x.text}<div className="mt-0.5 pl-3 text-[12px] leading-relaxed text-muted">원문 &ldquo;{quoteText(x.quote)}&rdquo;</div></li>)}</ul></div>}
          {note.job && <div><div className="text-[12px] font-semibold text-muted">지원 직무와의 연관성</div><p className="mt-1.5 text-[14px] leading-relaxed">{note.job}</p></div>}
          {note.interview.length > 0 && <div><div className="text-[12px] font-semibold text-muted">면접에서 활용할 포인트</div><ul className="mt-1.5 space-y-1 text-[14px]">{note.interview.map((x) => <li key={x} className="flex gap-2"><span className="text-primary">✦</span>{x}</li>)}</ul></div>}
          <p className="text-[12px] text-muted">ChatGPT가 이 공시의 원문을 읽고 정리했어요. 중요한 숫자는 원문에서 한 번 더 확인해 주세요.</p>
        </div>
      ) : asked ? (
        <AiStatus ai={ai} doing="ChatGPT가 공시 원문을 읽고 있어요." fallback="내용은 DART 원문에서 볼 수 있어요." className="mt-5" />
      ) : live ? (
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-[12px] bg-surface-2 p-4"><p className="min-w-0 flex-1 text-[14px]">원문을 읽고 핵심과 면접 포인트를 정리해 드릴까요?</p><Button size="sm" onClick={() => setAsked(true)}><Sparkles />ChatGPT로 정리하기</Button></div>
      ) : (
        <p className="mt-5 rounded-[12px] bg-surface-2 p-4 text-[14px] text-fg-2">이 공시는 아직 정리하지 않았어요. 내용은 DART 원문에서 볼 수 있어요.</p>
      )}
    </Card>
  );
}
