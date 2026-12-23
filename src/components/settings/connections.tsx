"use client";
import * as React from "react";
import { AlarmClock, CalendarDays, Mail, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { cancelReminder, CHANNELS, disconnectGoogle, listReminders, readConnections, startGoogle, whenText, type Connections, type ServerReminder } from "@/features/backend/reminders";
import { useData, useMe } from "@/stores/data";
import { Badge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";

const reason = (e: unknown) => ({ description: e instanceof Error ? e.message : undefined });

function Line({ icon, title, desc, children }: { icon: React.ReactNode; title: string; desc: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-b border-border py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3 [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-muted">
        {icon}
        <div><div className="text-[14px] font-medium">{title}</div><div className="mt-0.5 text-[12px] text-muted">{desc}</div></div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

/** 환경설정 › 연동: Gmail·구글 캘린더·슬랙 연결과 예약한 알림 */
export function ConnectionSettings() {
  const { data } = useMe();
  const update = useData((s) => s.update);
  const [links, setLinks] = React.useState<Connections | null>(null);
  const [rows, setRows] = React.useState<ServerReminder[]>([]);
  const [error, setError] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      const c = await readConnections(); // 처음이면 여기서 세션이 만들어진다. 목록은 그 다음에
      const r = await listReminders();
      setLinks(c); setRows(r); setError(false);
    } catch { setError(true); }
  }, []);
  React.useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const run = async (work: () => Promise<unknown>, fail: string) => {
    setBusy(true);
    try { await work(); } catch (e) { toast.error(fail, reason(e)); } finally { setBusy(false); }
  };
  const connect = () => run(() => startGoogle(), "구글 연결을 시작하지 못했어요.");
  const disconnect = () => {
    if (!window.confirm("구글 연결을 끊을까요? 예약해 둔 Gmail 알림은 보내지 못해요.")) return;
    void run(async () => { await disconnectGoogle(); await load(); toast("구글 연결을 끊었어요."); }, "연결을 끊지 못했어요.");
  };

  const g = links?.google;
  const state = error ? "확인 못함" : !links ? "확인 중…" : "";
  const google = (on?: boolean) => {
    if (state) return <Badge tone="outline">{state}</Badge>;
    if (on) return <Badge tone="success">연결됨</Badge>;
    return g?.ready ? <Button size="xs" onClick={connect} disabled={busy}>연결</Button> : <Badge tone="outline">서버 키 필요</Badge>;
  };

  // 서버에 맡긴 것과 이 브라우저에만 있는 것을 한 목록으로
  const local = (data?.reminders ?? []).filter((r) => !r.serverId && !r.shown).map((r) => ({ id: r.id, title: r.title, at: r.at, status: "예약됨", where: "사이트", server: false, detail: "" }));
  const all = [...rows.filter((r) => r.status !== "취소함").map((r) => ({
    id: r.id, title: r.title, at: r.at, status: r.status, server: true,
    where: CHANNELS.filter((c) => r.channels.includes(c.id)).map((c) => c.label).join(", "),
    detail: Object.values(r.results).filter((x) => x.startsWith("보내지")).join(", "),
  })), ...local].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 15);

  const cancel = (id: string, server: boolean) => run(async () => {
    const note = server ? (await cancelReminder(id)).note : null;
    update((d) => ({ reminders: (d.reminders ?? []).filter((r) => (server ? r.serverId !== id : r.id !== id)) }));
    if (server) await load();
    toast(note ?? "알림을 취소했어요.");
  }, "취소하지 못했어요.");

  return (
    <>
      <Line icon={<Mail />} title="Gmail" desc={g?.gmail ? `${g.email} · 예약한 알림을 내 메일로 보내요.` : "예약한 알림을 내 메일로 받아요. 메일을 읽는 권한은 받지 않아요."}>{google(g?.gmail)}</Line>
      <Line icon={<CalendarDays />} title="Google Calendar" desc={g?.calendar ? `${g.email} · 내 일정이 홈 캘린더에 보이고, 예약하면 일정이 바로 들어가고 휴대폰으로 알려요.` : "내 일정을 홈 캘린더에서 함께 봐요. 예약하면 내 캘린더에 일정이 들어가고, 그 시각에 휴대폰으로 알려요."}>{google(g?.calendar)}</Line>
      {g?.email && <div className="border-b border-border py-2 text-right"><Button size="xs" variant="ghost" onClick={disconnect} disabled={busy}>구글 연결 끊기</Button></div>}
      <Line icon={<MessageSquare />} title="Slack" desc={links?.slack ? "팀 슬랙 채널로 보내요." : "팀 시연 키가 있는 브라우저에서만 팀 채널로 보낼 수 있어요."}>
        <Badge tone={links?.slack ? "success" : "outline"}>{state || (links?.slack ? "연결됨" : "연결 안 됨")}</Badge>
      </Line>
      {error && <p className="py-2 text-right text-[12px] text-warning">연결 상태를 불러오지 못했어요. <button type="button" className="font-medium underline" onClick={() => void load()}>다시 확인</button></p>}
      <div className="border-b border-border py-4">
        <div className="flex items-center gap-2 text-[14px] font-medium"><AlarmClock className="size-4 text-muted" />예약한 알림</div>
        {all.length === 0 ? <p className="mt-1 text-[12px] text-muted">아직 없어요. AI 매니저 시그에게 &lsquo;내일 오후 1시에 자소서 제출 알려줘&rsquo;라고 말해 보세요.</p> : (
          <ul className="mt-2 divide-y divide-border">
            {all.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
                <div className="min-w-0">
                  <div className="truncate font-medium">{r.title}</div>
                  <div className="text-[12px] text-muted">{whenText(r.at)} · {r.where}</div>
                  {r.detail && <div className="text-[12px] text-error">{r.detail}</div>}
                </div>
                {r.status === "예약됨"
                  ? <Button size="xs" variant="secondary" disabled={busy} onClick={() => void cancel(r.id, r.server)}>취소</Button>
                  : <Badge size="sm" tone={r.status === "보냄" ? "success" : "warning"}>{r.status}</Badge>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
