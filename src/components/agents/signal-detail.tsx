"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUp, Check, FileCheck2, FileSearch, History, Minus, RotateCcw, ScrollText, Sparkles, TrendingUp } from "lucide-react";
import { callName } from "@/lib/my-workspace";
import type { ApprovalRequest, ConsistencySignal, DisclosureSignal, MarketSignal, RetrySignal } from "@/types";
import { Badge, Callout, CompanyMark, MockBadge, Progress } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { useData, useUserData } from "@/stores/data";
import { useApprovalActions } from "./approval-actions-core";
import { co, job as getJob } from "@/lib/lookup";
import { cn, fmtDate } from "@/lib/utils";

/* ─────────────────────────────────────────────
   사건 2·3·4·6 결과물 화면
   재도전 비교 · 공시 면접 포인트 · 일관성 경보 비교표 · 숨은 강점 순서 변경
   ───────────────────────────────────────────── */

const toneBadge = {
  better: { tone: "success" as const, icon: <ArrowDown />, label: "부담 줄어듦" },
  harder: { tone: "warning" as const, icon: <ArrowUp />, label: "더 중요해짐" },
  same: { tone: "neutral" as const, icon: <Minus />, label: "같음" },
  info: { tone: "outline" as const, icon: null, label: "" },
};

export const SIGNAL_LABEL: Record<NonNullable<ApprovalRequest["signal"]>["type"], string> = {
  retry: "재도전",
  disclosure: "새 공시",
  consistency: "일관성 경보",
  market: "숨은 강점",
};

/** 문서 단위 결과물(일관성 경보·숨은 강점)은 회사 로고 대신 아이콘으로 표시 */
export const isDocSignal = (a: ApprovalRequest) => a.signal?.type === "consistency" || a.signal?.type === "market";
export function ApprovalMark({ a, size = 40 }: { a: ApprovalRequest; size?: number }) {
  if (isDocSignal(a)) {
    const Icon = a.signal?.type === "market" ? TrendingUp : FileCheck2;
    return <span className="inline-flex shrink-0 items-center justify-center rounded-[10px] bg-primary-surface text-primary" style={{ width: size, height: size }} aria-hidden><Icon style={{ width: size * 0.45, height: size * 0.45 }} /></span>;
  }
  const c = co(a.companyId);
  return <CompanyMark name={c.name} color={c.color} size={size} />;
}

export function SignalTypeBadge({ a, className }: { a: ApprovalRequest; className?: string }) {
  if (!a.signal) return null;
  return <Badge tone="primary" size="sm" className={className}><Sparkles />{SIGNAL_LABEL[a.signal.type]}</Badge>;
}

/* ═════════════ 2. 재도전 ═════════════ */
export function RetryView({ s, compact }: { s: RetrySignal; compact?: boolean }) {
  const prev = getJob(s.prevJobId);
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <div className="rounded-[12px] border border-border bg-surface-2/60 p-4">
          <div className="flex items-center gap-2 text-[12px] text-muted"><History className="size-3.5" />지난 지원</div>
          <div className="mt-1 font-semibold">{s.prevTitle}</div>
          <Badge size="sm" tone={s.prevStage === "불합격" ? "error" : "neutral"} className="mt-2">{s.prevStage}</Badge>
        </div>
        <ArrowRight className="mx-auto hidden size-5 text-muted sm:block" />
        <div className="rounded-[12px] border border-primary/40 bg-primary-surface/40 p-4">
          <div className="flex items-center gap-2 text-[12px] text-primary"><RotateCcw className="size-3.5" />이번 공고</div>
          <div className="mt-1 font-semibold">{s.rows[0]?.now ?? ""} 직무</div>
          <div className="mt-2 text-[12px] text-muted">{prev ? `${co(prev.companyId).name}에 새로 열린 자리` : ""}</div>
        </div>
      </div>
      {s.prevReason && <Callout tone="warning" title="지난번 아쉬웠던 점 (기록 기준)">{s.prevReason}</Callout>}
      <div className="overflow-x-auto rounded-[12px] border border-border scroll-thin">
        <table className="w-full min-w-[520px] text-[13px]">
          <thead><tr className="bg-surface-2/60 text-left text-[12px] text-muted"><th className="px-4 py-2.5 font-medium">비교 항목</th><th className="px-3 py-2.5 font-medium">지난 지원</th><th className="px-3 py-2.5 font-medium">이번 공고</th><th className="px-4 py-2.5 text-right font-medium">변화</th></tr></thead>
          <tbody>{s.rows.map((r) => { const t = r.label === "필수요건 근거" && r.tone !== "info" ? { ...toneBadge[r.tone], label: r.tone === "better" ? "더 잘 맞음" : r.tone === "harder" ? "근거 더 필요" : "같음", tone: r.tone === "better" ? "success" as const : r.tone === "harder" ? "warning" as const : "neutral" as const } : toneBadge[r.tone]; return (
            <tr key={r.label} className="border-t border-border"><td className="px-4 py-2.5 font-medium">{r.label}</td><td className="px-3 py-2.5 text-fg-2">{r.prev}</td><td className="px-3 py-2.5 font-medium">{r.now}</td><td className="px-4 py-2.5 text-right">{t.label ? <Badge size="sm" tone={t.tone}>{t.icon}{t.label}</Badge> : <span className="text-muted">-</span>}</td></tr>
          ); })}</tbody>
        </table>
      </div>
      <div>
        <div className="mb-2 text-[13px] font-semibold">이번 전략</div>
        <ol className="space-y-2.5">{s.strategy.map((x, i) => <li key={i} className="flex gap-3 text-[14px]"><span className="num flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-surface text-[12px] font-bold text-primary">{i + 1}</span><span className="pt-0.5">{x}</span></li>)}</ol>
      </div>
      {!compact && s.evidence.length > 0 && (
        <div>
          <div className="mb-2 text-[13px] font-semibold">근거로 쓸 경력</div>
          <ul className="space-y-2">{s.evidence.map((e) => <li key={e.label} className="rounded-[10px] border border-border px-3 py-2.5 text-[13px]"><div className="font-medium">{e.label}</div><div className="mt-0.5 text-fg-2">{e.text}</div></li>)}</ul>
        </div>
      )}
    </div>
  );
}

/* ═════════════ 4. 새 공시 ═════════════ */
export function DisclosureView({ s, companyId }: { s: DisclosureSignal; companyId: string }) {
  return (
    <div className="space-y-5">
      <div className="rounded-[12px] border border-border p-4">
        <div className="flex flex-wrap items-center gap-2"><Badge size="sm" tone={s.disclosureType === "정정공시" ? "warning" : "neutral"}>{s.disclosureType}</Badge><MockBadge label="가상 공시 예시" /><span className="num text-[12px] text-muted">{fmtDate(s.date)}</span></div>
        <div className="mt-2 text-[15px] font-semibold">{s.title}</div>
        <div className="mt-1 text-[12px] text-muted">원문 위치: {s.location}</div>
        <p className="mt-3 text-[14px] leading-relaxed text-fg-2">{s.summary}</p>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-[13px]"><span className="text-muted">지원 직무와 겹치는 사업 영역</span>{s.matchedTokens.map((t) => <span key={t} className="rounded-[6px] bg-primary-surface px-2 py-0.5 text-[12px] font-medium text-primary">{t}</span>)}<span className="text-muted">→ {s.link}</span></div>
      <div>
        <div className="mb-2 text-[13px] font-semibold">면접에서 쓸 포인트</div>
        <ul className="space-y-2">{s.points.map((p, i) => <li key={i} className="rounded-[10px] border border-border px-4 py-3"><div className="flex gap-2 text-[14px]"><span className="text-primary">✦</span><span>{p.text}</span></div><div className="mt-1 pl-5 text-[12px] text-muted">출처 · {p.source}</div></li>)}</ul>
      </div>
      <Link href={`/companies/${companyId}/disclosures?id=${s.disclosureId}`} className="inline-flex items-center gap-1 text-[13px] text-primary"><ScrollText className="size-3.5" />공시 원문 보기</Link>
    </div>
  );
}

/* ═════════════ 6. 일관성 경보 ═════════════ */
function Highlight({ line, values }: { line: string; values: string[] }) {
  if (!values.length) return <>{line}</>;
  const re = new RegExp(`(${values.map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/만명/, "만\\s?명")).join("|")})`, "g");
  const parts = line.split(re);
  return <>{parts.map((p, i) => (i % 2 === 1 ? <mark key={i} className="rounded-[4px] bg-warning-surface px-0.5 font-semibold text-warning">{p}</mark> : <React.Fragment key={i}>{p}</React.Fragment>))}</>;
}

export function ConsistencyView({ a, s, onApproved }: { a: ApprovalRequest; s: ConsistencySignal; onApproved?: () => void }) {
  const act = useApprovalActions();
  const pending = a.status === "대기" || a.status === "나중에";
  const [choice, setChoice] = React.useState<Record<string, string>>(() => Object.fromEntries(s.items.map((it) => [it.id, it.chosenLine ?? it.recommendedLine ?? it.entries[0].line])));
  return (
    <div className="space-y-5">
      <Callout tone="info">같은 프로젝트가 지원서마다 다르게 적혀 있으면 면접에서 질문받기 쉬워요. 원본 자료(내 경험)와 일치하는 문장을 추천해 두었어요. 다른 문장으로 통일하려면 직접 고르세요.</Callout>
      {s.items.map((it) => (
        <div key={it.id} className="overflow-hidden rounded-[12px] border border-border">
          <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface-2/60 px-4 py-2.5"><span className="text-[14px] font-semibold">{it.projectName}</span><Badge size="sm" tone="warning">수치 불일치</Badge></div>
          <ul className="divide-y divide-border">
            {it.entries.map((e) => {
              const isRec = e.line === it.recommendedLine;
              const checked = choice[it.id] === e.line;
              return (
                <li key={e.resumeId}>
                  <label className={cn("flex cursor-pointer items-start gap-3 px-4 py-3 transition", checked && pending ? "bg-primary-surface/40" : "hover:bg-surface-2/40", !pending && "cursor-default")}>
                    <input type="radio" name={it.id} className="mt-1 accent-[var(--primary)]" checked={checked} disabled={!pending} onChange={() => setChoice((c) => ({ ...c, [it.id]: e.line }))} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 text-[12px] text-muted">{e.resumeTitle}{e.resumeId === s.savedResumeId && <Badge size="sm" tone="outline">방금 저장</Badge>}{isRec && <Badge size="sm" tone="success"><Check />원본 일치</Badge>}</span>
                      <span className="mt-1 block text-[14px] leading-relaxed whitespace-pre-line"><Highlight line={e.line} values={e.values} /></span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <div className="flex gap-2 border-t border-border bg-surface-2/40 px-4 py-2.5 text-[12px] text-fg-2"><FileSearch className="mt-0.5 size-3.5 shrink-0 text-muted" /><span><b className="font-medium text-fg">원본 자료</b> · {it.sourceLine}</span></div>
        </div>
      ))}
      {pending ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="mr-auto text-[12px] text-muted">승인하면 고른 문장으로 {new Set(s.items.flatMap((i) => i.entries.map((e) => e.resumeId))).size}개 문서를 고치고 새 버전으로 저장해요.</span>
          <Button size="sm" variant="secondary" onClick={() => { act.reject(a); onApproved?.(); }}>거절</Button>
          <Button size="sm" onClick={() => { act.approve(a, { choices: choice }); onApproved?.(); }}><Check />이 문장으로 통일</Button>
        </div>
      ) : <div className="text-right text-[12px] text-muted">이 요청은 {a.status} 상태예요.</div>}
    </div>
  );
}

/* ═════════════ 3. 숨은 강점 ═════════════ */
export function MarketView({ s }: { s: MarketSignal }) {
  const { user } = useUserData();
  const pct = Math.round((s.hits / Math.max(1, s.window)) * 100);
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-[12px] border border-border p-4">
          <div className="flex items-center gap-2 text-[12px] text-muted"><TrendingUp className="size-3.5" />요즘 공고가 찾는 경험</div>
          <div className="mt-1 text-[18px] font-bold tracking-tight">{s.label}</div>
          <div className="mt-3 flex items-center gap-3"><Progress value={pct} className="h-2" /><span className="num shrink-0 text-[13px] font-semibold">{s.hits}/{s.window}건</span></div>
          <div className="mt-1 text-[12px] text-muted">최근 관심 직무 공고 {s.window}건 중 {s.hits}건이 필수요건으로 요구</div>
        </div>
        <div className="rounded-[12px] border border-primary/40 bg-primary-surface/40 p-4">
          <div className="flex items-center gap-2 text-[12px] text-primary"><Sparkles className="size-3.5" />{callName(user.name)}님 경력 속 숨은 강점</div>
          <div className="mt-1 text-[15px] font-semibold">{s.projectName}</div>
          <div className="mt-1.5 text-[13px] text-fg-2">{s.projectProof || "성과 수치 미기재"}</div>
          <div className="mt-2 text-[12px] text-muted">{s.resumeTitle}에서 {s.fromIndex < 0 ? "빠져 있어요" : `${s.fromIndex + 1}번째에 있어요`}</div>
        </div>
      </div>
      <div>
        <div className="mb-2 text-[13px] font-semibold">공고 원문</div>
        <ul className="space-y-1.5">{s.quotes.map((q) => { const j = getJob(q.jobId); return <li key={q.jobId} className="flex gap-2 rounded-[10px] border border-border px-3 py-2 text-[13px]"><span className="shrink-0 font-medium">{j ? co(j.companyId).name : ""}</span><span className="text-fg-2">&ldquo;{q.text}&rdquo;</span></li>; })}</ul>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {([["지금 순서", s.beforeOrder, false], ["수정안", s.afterOrder, true]] as const).map(([label, list, after]) => (
          <div key={label} className={cn("rounded-[12px] border p-4", after ? "border-primary/40" : "border-border")}>
            <div className={cn("mb-2 text-[12px] font-semibold", after ? "text-primary" : "text-muted")}>{label}</div>
            <ol className="space-y-1.5">{list.map((t, i) => { const hit = t.startsWith(s.projectName); return <li key={t} className={cn("flex gap-2 rounded-[8px] px-2 py-1.5 text-[13px]", hit && (after ? "bg-success-surface font-medium text-success" : "bg-warning-surface text-warning"))}><span className="num w-4 shrink-0 text-muted">{i + 1}</span><span className="min-w-0 flex-1 truncate">{t}</span></li>; })}{!after && s.fromIndex < 0 && <li className="flex gap-2 rounded-[8px] bg-warning-surface px-2 py-1.5 text-[13px] text-warning"><span className="w-4" /><span>{s.projectName} (경력기술서에 없음)</span></li>}</ol>
          </div>
        ))}
      </div>
      <Link href={`/studio/resume?doc=${s.resumeId}&mode=edit`} className="inline-flex items-center gap-1 text-[13px] text-primary">경력기술서 열기<ArrowRight className="size-3.5" /></Link>
    </div>
  );
}

/** 결과물 전체 보기 (사건 종류별) */
export function SignalDetail({ a, onDone }: { a: ApprovalRequest; onDone?: () => void }) {
  const s = a.signal;
  if (!s) return null;
  if (s.type === "retry") return <RetryView s={s} />;
  if (s.type === "disclosure") return <DisclosureView s={s} companyId={a.companyId} />;
  if (s.type === "consistency") return <ConsistencyView a={a} s={s} onApproved={onDone} />;
  return <MarketView s={s} />;
}

/** 목록에서 쓰는 한 줄 요약 */
export function SignalSummary({ a }: { a: ApprovalRequest }) {
  const s = a.signal;
  if (!s) return null;
  const box = "mt-3 max-w-2xl rounded-[12px] border border-border p-3 text-[13px]";
  if (s.type === "retry") return <div className={box}><div className="text-muted">지난 지원 · {s.prevTitle} ({s.prevStage})</div><div className="mt-1 flex flex-wrap gap-1.5">{s.rows.slice(1).map((r) => <Badge key={r.label} size="sm" tone={toneBadge[r.tone].tone}>{r.label}: {r.prev} → {r.now}</Badge>)}</div></div>;
  if (s.type === "disclosure") return <div className={box}><div className="font-medium">{s.title}</div><div className="mt-1 text-fg-2">{s.points[0]?.text}</div></div>;
  if (s.type === "consistency") return <div className={box}>{s.items.map((it) => <div key={it.id} className="flex flex-wrap items-center gap-1.5"><span className="font-medium">{it.projectName}</span>{it.entries.map((e) => <Badge key={e.resumeId} size="sm" tone={e.line === it.recommendedLine ? "success" : "warning"}>{e.resumeTitle.replace(" 경력기술서", "")}: {e.values.join(", ") || "-"}</Badge>)}</div>)}</div>;
  return <div className={box}><div className="flex flex-wrap items-center gap-1.5"><Badge size="sm" tone="primary">{s.label} {s.hits}/{s.window}건</Badge><span className="font-medium">{s.projectName}</span><span className="text-muted">{s.fromIndex < 0 ? "추가" : `${s.fromIndex + 1}번째`} → 1번째</span></div></div>;
}

/** 결과물 대화 상자 */
export function SignalDialog({ a, open, onOpenChange }: { a: ApprovalRequest; open: boolean; onOpenChange: (o: boolean) => void }) {
  const act = useApprovalActions();
  const live = useData((st) => st.byUser[st.currentUserId]?.approvals.find((x) => x.id === a.id)) ?? a;
  const pending = live.status === "대기" || live.status === "나중에";
  const s = live.signal;
  if (!s) return null;
  const titles = { retry: "재도전 전략서", disclosure: "공시 기반 면접 포인트", consistency: "일관성 경보 · 지원서 수치 비교", market: "숨은 강점 · 경력기술서 순서 제안" };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" title={titles[s.type]} desc={`${live.title} · ${live.change}`}
        footer={pending && s.type !== "consistency" ? <><Button variant="secondary" size="sm" onClick={() => { act.reject(live); onOpenChange(false); }}>거절</Button><Button size="sm" onClick={() => { act.approve(live); onOpenChange(false); }}><Check />승인</Button></> : undefined}>
        <SignalDetail a={live} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
