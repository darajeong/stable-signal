"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, BellRing, CheckCheck, Sparkles } from "lucide-react";
import { approvalForDisplay, notificationHref, outboxHref } from "@/features/agent/inbox";
import { approvalReviewHref } from "@/features/agent/review";
import { useApprovalClock } from "./use-approval-clock";
import { unreadNotificationCount } from "@/features/agent/briefing";
import type { Notification } from "@/types";
import { useData, useUserData } from "@/stores/data";
import { Badge, Card, Chip, Empty, SectionTitle, SimBadge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Sig } from "@/components/brand/sig";
import { ApprovalStatusBadge, DiffTable } from "@/components/agents/approval-actions";
import { ApprovalMark, SignalSummary, SignalTypeBadge } from "@/components/agents/signal-detail";
import { RunView } from "@/components/agents/run-view";
import { cn, fmtDateTime, fromNow } from "@/lib/utils";

/** 알림이 가리키는 대상 (예전 주소와 새 주소 모두 해석) */
function target(href = "") {
  const focus = href.match(/[?&]focus=([^&]+)/)?.[1];
  const run = href.match(/[?&]run=([^&]+)/)?.[1];
  if (focus) return { kind: "approval" as const, id: focus };
  if (run) return { kind: "run" as const, id: run };
  return { kind: "link" as const, href };
}

type Filter = "전체" | "안 읽음" | "ACTION" | "HOLD";

/** 받은 알림 — 왼쪽 목록, 오른쪽에서 바로 확인·승인 */
export function NotificationsPanel({ unreadOnly = false }: { unreadOnly?: boolean }) {
  const { d, mine } = useUserData();
  const now = useApprovalClock(d.approvals);
  const markRead = useData((s) => s.markRead);
  const [f, setF] = React.useState<Filter>(unreadOnly ? "안 읽음" : "전체");
  const [sel, setSel] = React.useState<string | null>(null);
  const list = d.notifications.filter((n) => f === "전체" || (f === "안 읽음" ? !n.read : n.kind === f));
  const cur = d.notifications.find(n => n.id === sel) ?? list[0];
  const t = cur ? target(notificationHref(cur, d)) : undefined;
  const stored = t?.kind === "approval" ? d.approvals.find(a => a.id === t.id) : undefined;
  const approval = stored ? approvalForDisplay(stored, d.knownVersions, now) : undefined;
  const sent = approval && d.outbox.some(row => row.approvalId === approval.id);
  const run = t?.kind === "run" ? d.runs.find((r) => r.id === t.id) : approval ? d.runs.find((r) => r.id === approval.runId) : undefined;
  const unread = unreadNotificationCount(d.notifications);

  const pick = (n: Notification) => {
    setSel(n.id);
    if (!n.read) markRead(n.id);
  };

  // 로그인한 사람은 바로 위에 '슬랙으로 보낸 알림'이 있다. 사이트 알림이 없을 때 '받은 알림이 없어요'를 또 붙이지 않는다
  if (mine && !d.notifications.length) return null;

  return (
    <div>
      <SectionTitle desc={`${mine ? "시그에게 부탁한 알림과, 지원 상태가 바뀌었을 때 준비한 소식이에요." : "예시 공고로 만든 알림과 시그에게 부탁한 알림이에요."} 챙길 일이 없으면 알리지 않고 ‘전체 처리 기록’에만 남겨요.`}
        action={unread > 0 && <Button size="xs" variant="ghost" onClick={() => markRead()}><CheckCheck />모두 읽음</Button>}>
        <span className="inline-flex items-center gap-2">시그 알림{!mine && <SimBadge label="예시 포함" />}</span>
      </SectionTitle>
      <div className="mb-4 flex flex-wrap gap-1.5">{(["전체", "안 읽음", "ACTION", "HOLD"] as const).map((x) => <Chip key={x} active={f === x} onClick={() => { setF(x); setSel(null); }}>{x === "ACTION" ? "검토할 작업" : x === "HOLD" ? "확인 필요" : x}{x === "안 읽음" && <span className="num text-[11px] opacity-70">{unread}</span>}</Chip>)}</div>
      {d.notifications.length === 0 ? <Card><Empty icon={<Sig size={60} mood="calm" />} title="받은 알림이 없어요." desc="새 공고·공시·지원서 변화가 감지되면 여기로 알려 드릴게요." /></Card> : (
        <div className="grid gap-4 lg:grid-cols-[400px_1fr]">
          <Card className="h-fit overflow-hidden">
            <ul className="max-h-[70vh] divide-y divide-border overflow-y-auto scroll-thin">
              {list.map((n) => (
                <li key={n.id}>
                  <button onClick={() => pick(n)} className={cn("flex w-full gap-3 px-4 py-3 text-left transition hover:bg-surface-2/50", cur?.id === n.id ? "bg-primary-surface/50" : !n.read && "bg-primary-surface/20")}>
                    <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.kind === "ACTION" ? "bg-primary" : n.kind === "HOLD" ? "bg-warning" : "bg-muted", n.read && "opacity-30")} />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate text-[13px]", n.read ? "text-fg-2" : "font-semibold text-fg")}>{n.title}</span>
                      <span className="mt-0.5 line-clamp-2 block text-[12px] text-muted">{n.body}</span>
                      <span className="mt-1 block text-[11px] text-muted">{fromNow(n.at)}</span>
                    </span>
                  </button>
                </li>
              ))}
              {!list.length && <li><Empty title="해당하는 알림이 없어요." /></li>}
            </ul>
          </Card>
          <div className="min-w-0">
            {!cur ? <Card><Empty icon={<BellRing className="size-8 text-muted" />} title="알림을 선택하세요." /></Card> : (
              <div className="space-y-4">
                <Card className="p-5">
                  <div className="flex flex-wrap items-center gap-2"><Badge tone={cur.kind === "ACTION" ? "primary" : cur.kind === "HOLD" ? "warning" : "neutral"} size="sm">{cur.kind === "ACTION" ? "검토할 작업" : cur.kind === "HOLD" ? "확인 필요" : cur.kind}</Badge><span className="text-[12px] text-muted">{fmtDateTime(cur.at)}</span></div>
                  <h3 className="mt-2 text-[17px] font-semibold tracking-tight">{cur.title}</h3>
                  <p className="mt-1 text-[14px] text-fg-2">{cur.body}</p>
                </Card>
                {approval && (
                  <Card className="p-5">
                    <div className="flex items-start gap-3">
                      <ApprovalMark a={approval} size={40} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2"><span className="text-[15px] font-semibold">{approval.title}</span><ApprovalStatusBadge a={approval} /><SignalTypeBadge a={approval} /></div>
                        <div className="mt-1 flex items-center gap-1.5 text-[14px]"><Sparkles className="size-4 text-primary" /><b className="font-medium">{approval.kind}</b><span className="text-fg-2">· {approval.output}</span></div>
                        {approval.signal ? <SignalSummary a={approval} /> : approval.diff && <div className="mt-3 rounded-[12px] border border-border p-3"><DiffTable a={approval} /></div>}
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                      <Link href={approvalReviewHref(approval.id)} className="text-[13px] font-medium text-primary hover:underline">검토 패널 열기</Link>
                    </div>
                    {approval.status === "승인" && sent && <Link href={outboxHref(approval.id)} className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-success">이 요청의 보낸 기록 보기<ArrowRight className="size-3.5" /></Link>}
                  </Card>
                )}
                {!approval && t?.kind === "link" && t.href && <Card className="p-5 text-[13px]"><div className="text-fg-2">확인이 필요한 화면으로 이동해 정보를 채워 주세요.</div><Link href={t.href}><Button size="sm" className="mt-3">확인하러 가기<ArrowRight /></Button></Link></Card>}
                {run && <RunView run={run} />}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
