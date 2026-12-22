"use client";
import * as React from "react";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { useMe } from "@/stores/data";
import { hasDemoKey } from "@/features/backend/client";
import { alertsOn, checkAlerts, readAlerts, setAlerts, type AlertRow } from "@/features/backend/alerts";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/primitives";

const when = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Seoul" });
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** 매일 아침 자동 슬랙 알림: 켜고 끄기, 보낸 소식, 재도전 전략. 팀 시연 키가 있는 브라우저에서만 보인다. */
export function AutoAlerts() {
  const { user } = useMe();
  const [on, setOn] = React.useState(alertsOn);
  const [rows, setRows] = React.useState<AlertRow[] | null>(null);
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      const r = await readAlerts();
      setRows(r.alerts);
      setNote(r.slack ? "" : "서버의 슬랙 설정이 꺼져 있어서 지금은 알림이 가지 않아요.");
      return r.alerts;
    } catch {
      setNote("알림 기록을 불러오지 못했어요.");
      return null;
    }
  }, []);
  React.useEffect(() => { if (alertsOn()) void Promise.resolve().then(load); }, [load]);

  if (!hasDemoKey()) return null;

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
  const toggle = async () => {
    setBusy(true);
    try {
      await setAlerts(!on, user.name);
      setOn(!on);
      if (!on) await load();
    } catch {
      toast.error("바꾸지 못했어요. 잠시 뒤 다시 눌러 주세요.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mb-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[15px] font-semibold">실제 슬랙 알림<Badge size="sm" tone={on ? "success" : "outline"}>{on ? "켜짐" : "꺼짐"}</Badge></div>
          <p className="mt-1 text-[13px] text-muted">실제 채용 공고와 내 일정을 매일 아침 확인해서 슬랙으로 보내요. 서류 합격과 지원 준비 완료는 바로 알려요.</p>
        </div>
        <div className="flex gap-2">
          {on && <Button size="sm" variant="secondary" disabled={busy} onClick={check}>{busy ? "확인 중…" : "지금 확인하기"}</Button>}
          <Button size="sm" variant="ghost" disabled={busy} onClick={toggle}>{on ? "끄기" : "켜기"}</Button>
        </div>
      </div>
      {note && <p className="mt-3 text-[13px] text-warning">{note}</p>}
      {on && rows && rows.length > 0 && (
        <ul className="mt-4 divide-y divide-border border-t border-border">
          {rows.map((r) => (
            <li key={r.id} className="py-3 text-[13px]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="whitespace-pre-line font-medium">{r.text}</p>
                <span className="text-[12px] text-muted">{when.format(new Date(r.created_at))}{r.status !== "보냄" && ` · ${r.status}`}</span>
              </div>
              {r.detail.url && <a href={r.detail.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-primary hover:underline">{r.detail.title}<ExternalLink className="size-3" /></a>}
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
    </Card>
  );
}
