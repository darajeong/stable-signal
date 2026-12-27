"use client";
import * as React from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { useMe } from "@/stores/data";
import { ALERT_KINDS } from "@/features/alert-kinds";
import { useAlertWay } from "@/features/backend/alert-way";
import { checkAlerts, readAlerts, type AlertRow } from "@/features/backend/alerts";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/primitives";

const when = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Seoul" });
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** 무엇을 알린 것인지. 환경설정 › 알림의 이름과 같게 부른다 */
const NAMES: Partial<Record<AlertRow["kind"], string>> = { ...Object.fromEntries(ALERT_KINDS.map((k) => [k.id, k.label])), mail: "공고 소식", pick: "메일에서 고른 공고", apply: "지원 결과·면접 메일", reminder: "예약한 알림" };
const FEW = 5;

/** 슬랙으로 보낸 알림을 모두 모은다: 저절로 오는 알림, 메일에서 고른 공고, 지원 결과·면접 메일, 예약한 알림. 슬랙을 연결하지 않았으면 연결하는 곳을 알려 준다 */
export function AutoAlerts() {
  const { user, mine } = useMe();
  const { to, on } = useAlertWay();
  const [rows, setRows] = React.useState<AlertRow[] | null>(null);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [all, setAll] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      const r = await readAlerts();
      setRows(r.alerts);
      setNote(r.slack ? "" : to === "mine" ? "슬랙이 알림을 받지 않고 있어요. 알림 설정에서 내 슬랙을 다시 연결해 주세요." : "서버의 슬랙 설정이 꺼져 있어서 지금은 알림이 가지 않아요.");
      return r.alerts;
    } catch {
      setNote("알림 기록을 불러오지 못했어요.");
      return null;
    }
  }, [to]);
  // 고른 공고와 예약한 알림은 '슬랙으로 받기'를 꺼도 오므로, 슬랙이 연결돼 있으면 불러온다
  const shown = to === "mine" || on;
  React.useEffect(() => { if (shown) void Promise.resolve().then(load); }, [shown, load]);

  if (to === "none") return mine ? (
    <Card className="mb-5 flex flex-wrap items-center justify-between gap-3 p-5">
      <div className="min-w-0 flex-1 basis-64"><div className="text-[15px] font-semibold">슬랙으로 보낸 알림</div><p className="mt-1 text-[13px] text-muted">내 슬랙을 연결하면 메일에서 고른 공고, 지원 결과와 면접 소식, 마감 알림을 슬랙으로 보내고 여기에도 모아 둬요.</p></div>
      <Link href="/settings#slack" className={buttonVariants({ size: "sm", variant: "secondary" })}>내 슬랙 연결하기</Link>
    </Card>
  ) : null;

  const check = async () => {
    setBusy(true);
    try {
      const before = new Set((rows ?? []).filter((r) => r.status === "보냄").map((r) => r.id));
      await checkAlerts(user.name);
      let found = 0;
      for (let i = 0; i < 12; i++) { // 새 공고를 읽고 재도전 전략을 쓰는 데 1분쯤 걸린다
        await wait(5000);
        found = ((await load()) ?? []).filter((r) => r.status === "보냄" && !before.has(r.id)).length;
      }
      toast(found ? `새 소식 ${found}건을 슬랙으로 보냈어요.` : "지금은 새로 알릴 소식이 없어요.");
    } catch {
      toast.error("확인하지 못했어요. 잠시 뒤 다시 눌러 주세요.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mb-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[15px] font-semibold">슬랙으로 보낸 알림{!on && <Badge size="sm" tone="outline">저절로 오는 알림 꺼짐</Badge>}</div>
          <p className="mt-1 text-[13px] text-muted">{to === "mine" ? "내 슬랙으로 간 알림이 모두 여기에 모여요. 메일에서 고른 공고, 지원 결과와 면접 메일, 마감과 새 공고, 예약한 알림이에요." : "실제 채용 공고와 내 일정을 매일 아침 확인해서 슬랙으로 보내요. 서류 합격과 지원 준비 완료는 바로 알려요."}</p>
        </div>
        <div className="flex gap-2">
          {on && <Button size="sm" variant="secondary" disabled={busy} onClick={check}>{busy ? "확인 중…" : "지금 확인하기"}</Button>}
          <Link href="/settings#notify" className={buttonVariants({ size: "sm", variant: "ghost" })}>알림 설정</Link>
        </div>
      </div>
      {note && <p className="mt-3 text-[13px] text-warning">{note}</p>}
      {shown && rows?.length === 0 && <p className="mt-4 border-t border-border pt-4 text-[13px] text-muted">아직 보낸 알림이 없어요. 새 소식이 있으면 슬랙으로 보내고 여기에도 남겨요.</p>}
      {shown && rows && rows.length > 0 && (
        <ul className="mt-4 divide-y divide-border border-t border-border">
          {(all ? rows : rows.slice(0, FEW)).map((r) => (
            <li key={r.id} className="py-3 text-[13px]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 basis-64">{NAMES[r.kind] && <div className="mb-0.5 text-[12px] text-muted">{NAMES[r.kind]}</div>}<p className="whitespace-pre-line [overflow-wrap:anywhere]"><span className="font-medium">{r.text.split("\n")[0]}</span>{r.text.includes("\n") && <span className="text-fg-2">{r.text.slice(r.text.indexOf("\n"))}</span>}</p></div>
                <span className="text-[12px] text-muted">{when.format(new Date(r.created_at))}{r.status !== "보냄" && ` · ${r.status}`}</span>
              </div>
              {r.detail.url && (r.detail.url.startsWith("/") ? <Link href={r.detail.url} className="mt-1 inline-block text-primary hover:underline">{r.detail.title}</Link>
                : <a href={r.detail.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-primary hover:underline">{r.detail.title}<ExternalLink className="size-3" /></a>)}
              {r.detail.strategy && (
                <details className="mt-2 rounded-[10px] bg-surface-2 px-3 py-2">
                  <summary className="cursor-pointer font-medium">재도전 전략 보기 <Badge size="sm" tone="primary">AI</Badge></summary>
                  <p className="mt-2">{r.detail.strategy.summary}</p>
                  <p className="mt-2 text-muted">지난번 사유: {r.detail.strategy.reason}</p>
                  <ol className="mt-2 list-decimal space-y-2 pl-5">
                    {r.detail.strategy.points.map((p) => <li key={p.quote}>{p.prepare}<div className="text-[12px] text-muted">공고: “{p.quote}”</div></li>)}
                  </ol>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
      {shown && rows && rows.length > FEW && <Button size="sm" variant="ghost" className="mt-1 w-full" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "접기" : `${rows.length - FEW}개 더 보기`}</Button>}
    </Card>
  );
}
