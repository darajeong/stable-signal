"use client";
import * as React from "react";
import { CalendarDays, Mail, MessageSquare, Plus } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { forgetProfile } from "@/features/backend/mail-pick";
import { switchTeam } from "@/features/backend/alert-way";
import { setAlerts } from "@/features/backend/alerts";
import { boxesOf, mailsKey, type Mails } from "@/features/backend/mails";
import { bookedRows, cancelReminder, disconnectGoogle, disconnectSlack, listReminders, readConnections, splitRows, startGoogle, testSlack, whenText, type BookedRow, type Connections, type ServerReminder } from "@/features/backend/reminders";
import { useAccountId } from "@/features/backend/use-backend";
import { useMails } from "@/features/backend/use-mails";
import { useData, useMe } from "@/stores/data";
import { AddReminder, EditReminder } from "@/components/reminders/reminder-form";
import { Badge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { SlackDialog } from "./my-slack";

const reason = (e: unknown) => ({ description: e instanceof Error ? e.message : undefined });

/** 환경설정의 한 줄: 이름, 설명, 오른쪽에 스위치나 단추 */
export function Line({ icon, title, desc, extra, children }: { icon?: React.ReactNode; title: string; desc: string; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border py-4 last:border-0">
      <div className="flex min-w-0 items-start gap-3 [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-muted">
        {icon}
        <div className="min-w-0"><div className="text-[14px] font-medium">{title}</div><div className="mt-0.5 text-[12px] text-muted [overflow-wrap:anywhere]">{desc}</div>{extra}</div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

/** 연결 상태와 서버에 맡긴 예약 알림. 알림 추가, 목록, 받을 곳이 같이 쓴다 */
export function useConnections() {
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
  return { links, rows, error, busy, load, run };
}
type Shared = ReturnType<typeof useConnections>;

/** 알림을 받을 곳: Gmail·구글 캘린더·슬랙 */
export function ChannelLines({ links, error, busy, load, run }: Shared) {
  const client = useQueryClient();
  const account = useAccountId();
  const connect = () => run(() => startGoogle(), "구글 연결을 시작하지 못했어요.");
  // 구글이 끊은 연결을 새로 맺는다. 서버는 열쇠만 바꾸므로 예약한 알림과 공고 소식은 남는다. 켜 둔 메일 읽기 권한도 다시 묻는다
  const reconnect = () => run(() => startGoogle("/settings#channels", !!links?.google.mail), "구글 연결을 시작하지 못했어요.");
  const disconnect = () => {
    const mails = client.getQueryData<Mails>(mailsKey(account)), naver = !!mails && boxesOf(mails).naver.on;
    if (!window.confirm(`구글 연결을 끊을까요? 예약해 둔 Gmail 알림은 보내지 못해요.${links?.google.mail ? ` Gmail 읽기도 꺼지고, Gmail에서 찾은 공고 소식과 고른 공고${naver ? "" : ", 맡긴 경력 요약"}도 지워요.${naver ? " 네이버 메일은 계속 읽어요." : ""}` : ""}`)) return;
    void run(async () => { const { on } = await disconnectGoogle(); if (!on) forgetProfile(); await load(); void client.invalidateQueries({ queryKey: mailsKey(account) }); toast("구글 연결을 끊었어요."); }, "연결을 끊지 못했어요.");
  };

  const g = links?.google;
  const state = error ? "확인 못함" : !links ? "확인 중…" : "";
  const google = (on?: boolean) => {
    if (state) return <Badge tone="outline">{state}</Badge>;
    if (on) return <Badge tone="success">연결됨</Badge>;
    return g?.ready ? <Button size="xs" onClick={connect} disabled={busy}>연결</Button> : <Badge tone="outline">서버 키 필요</Badge>;
  };

  return (
    <>
      <Line icon={<Mail />} title="Gmail" desc={g?.gmail ? `${g.email} · 예약한 알림을 내 메일로 보내요.` : "예약한 알림을 내 메일로 받아요. 이 연결로는 메일을 읽지 않아요."}>{google(g?.gmail)}</Line>
      <Line icon={<CalendarDays />} title="Google Calendar" desc={g?.calendar ? `${g.email} · 내 일정이 홈 캘린더에 보이고, 예약하면 일정이 바로 들어가고 휴대폰으로 알려요.` : "내 일정을 홈 캘린더에서 함께 봐요. 예약하면 내 캘린더에 일정이 들어가고, 그 시각에 휴대폰으로 알려요."}>{google(g?.calendar)}</Line>
      {g?.email && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border py-3">
          <p className="min-w-0 flex-1 basis-64 text-[12px] text-muted">구글 비밀번호를 바꾸거나 6개월 동안 쓰지 않으면 구글이 연결을 끊어요. 알림이나 메일 소식이 오지 않으면 &lsquo;다시 연결&rsquo;을 눌러 주세요. 예약한 알림과 공고 소식은 지워지지 않아요.</p>
          <div className="flex shrink-0 gap-1.5">
            <Button size="xs" variant="secondary" onClick={reconnect} disabled={busy}>다시 연결</Button>
            <Button size="xs" variant="ghost" onClick={disconnect} disabled={busy}>구글 연결 끊기</Button>
          </div>
        </div>
      )}
      <SlackLine links={links} state={state} busy={busy} load={load} run={run} />
      {error && <p className="py-2 text-right text-[12px] text-warning">연결 상태를 불러오지 못했어요. <button type="button" className="font-medium underline" onClick={() => void load()}>다시 확인</button></p>}
    </>
  );
}

/** 메일 알림이 지금 슬랙으로 오는지. 슬랙만 연결하고 아래 스위치를 켜지 않으면 메일 알림은 오지 않는다 */
function WhatComes({ account }: { account: string }) {
  const { data } = useMails(account);
  if (!data?.pick?.ready) return null;
  const rows = [["메일에서 고른 공고", data.pick.on, "#mail-pick"], ["지원 결과·면접 메일", !!data.apply?.on, "#mail-apply"]] as const;
  return <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-muted">{rows.map(([name, on, href]) => <span key={name}>{name}: {on ? <b className="font-medium text-success">오고 있어요</b> : <>아직 안 와요 <a href={href} className="font-medium text-primary hover:underline">켜러 가기</a></>}</span>)}</p>;
}

/** 슬랙: 로그인한 사람은 자기 슬랙을 연결한다. 연결하지 않았고 팀 시연 키가 있는 브라우저면 팀 채널로 간다 */
function SlackLine({ links, state, busy, load, run }: Pick<Shared, "links" | "busy" | "load" | "run"> & { state: string }) {
  const client = useQueryClient();
  const account = useAccountId();
  const { user } = useMe();
  const [open, setOpen] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const loaded = !!links;
  React.useEffect(() => { // 이 줄의 길이가 서버 답에 따라 달라져서, #slack으로 들어왔으면 답이 온 뒤에 자리로 옮긴다
    if (loaded && window.location.hash === "#slack") document.getElementById("slack")?.scrollIntoView({ block: "center" });
  }, [loaded]);
  const mine = links?.my_slack;
  const changed = async () => { void client.invalidateQueries({ queryKey: mailsKey(account) }); await load(); };
  const connected = async () => {
    const first = !mine?.on;
    await changed(); // 내 슬랙이 받을 곳이 됐다는 서버 답을 먼저 받는다
    if (first) await run(() => setAlerts(true, user.name), "저절로 오는 알림을 켜지 못했어요. 위의 '슬랙으로 받기'를 눌러 주세요.");
  };
  const test = async () => {
    setTesting(true);
    try {
      await testSlack();
      toast.success("시험 알림을 보냈어요.", { description: "슬랙을 열어 확인해 주세요. 메일에서 고른 공고도 이 모양으로 와요." });
    } catch (e) {
      toast.error("시험 알림을 보내지 못했어요.", { description: e instanceof Error ? e.message : undefined });
      await load();
    } finally { setTesting(false); }
  };
  const disconnect = () => {
    if (!window.confirm("슬랙 연결을 끊을까요? 저장해 둔 주소와 알림에 맡긴 정보를 지우고, 앞으로 슬랙으로 알리지 않아요.")) return;
    void run(async () => { await disconnectSlack(); switchTeam(false); await changed(); toast("슬랙 연결을 끊었어요."); }, "연결을 끊지 못했어요.");
  };
  const team = links?.slack && !mine?.on;
  const desc = mine?.on ? "메일에서 고른 공고, 저절로 오는 알림, 예약한 알림을 내 슬랙으로만 보내요."
    : team ? "지금은 팀 슬랙 채널로 보내요. 내 슬랙을 연결하면 내 슬랙으로만 와요."
      : "메일에서 고른 공고, 저절로 오는 알림, 예약한 알림을 내 슬랙으로 받아요.";
  return (
    <div id="slack" className="scroll-mt-32 border-b border-border last:border-0">
      <Line icon={<MessageSquare />} title="Slack" desc={desc} extra={<>
        {mine?.error && <p role="status" className="mt-1 text-[12px] text-warning">{mine.error}</p>}
        {links && !account && <p className="mt-1 text-[12px] text-muted">로그인하면 내 슬랙을 연결할 수 있어요.</p>}
        {mine?.on && account && <WhatComes account={account} />}
        {mine?.on && !state && (
          <div className="mt-2 flex items-center gap-1.5">
            {!mine.error && <Button size="xs" variant="secondary" onClick={() => void test()} disabled={busy || testing}>{testing ? "보내는 중…" : "시험 알림 보내기"}</Button>}
            <Button size="xs" variant={mine.error ? "secondary" : "ghost"} onClick={() => setOpen(true)} disabled={busy}>{mine.error ? "다시 연결" : "바꾸기"}</Button>
            <Button size="xs" variant="ghost" onClick={disconnect} disabled={busy}>끊기</Button>
          </div>
        )}
      </>}>
        {state ? <Badge tone="outline">{state}</Badge> : mine?.on ? (
          <Badge tone={mine.error ? "warning" : "success"}>{mine.error ? "다시 연결 필요" : "연결됨"}</Badge>
        ) : account && mine?.ready ? <Button size="xs" onClick={() => setOpen(true)} disabled={busy}>내 슬랙 연결</Button>
          : <Badge tone={team ? "success" : "outline"}>{team ? "팀 채널" : "연결 안 됨"}</Badge>}
      </Line>
      <SlackDialog open={open} first={!mine?.on} onOpenChange={setOpen} onConnected={() => void connected()} />
    </div>
  );
}

/** 내가 예약한 알림: 추가, 수정, 취소. 시그에게 말로 한 것과 직접 추가한 것을 함께 보여 준다 */
export function BookedReminders({ links, error, rows, busy, load, run }: Shared) {
  const { data } = useMe();
  const update = useData((s) => s.update);
  const [adding, setAdding] = React.useState(false);
  const [editing, setEditing] = React.useState<string | null>(null);
  const { waiting, past } = splitRows(bookedRows(rows, data?.reminders));
  const failed = past.filter((r) => r.failed).length;
  const form = { links, failed: error && !links };

  const cancel = (id: string, server: boolean) => run(async () => {
    const note = server ? (await cancelReminder(id)).note : null;
    update((d) => ({ reminders: (d.reminders ?? []).filter((r) => (server ? r.serverId !== id : r.id !== id)) }));
    if (server) await load();
    toast(note ?? "알림을 취소했어요.");
  }, "취소하지 못했어요.");
  const row = (r: BookedRow, children: React.ReactNode) => (
    <li key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
      <div className="min-w-0">
        <div className="truncate font-medium">{r.title}</div>
        <div className="text-[12px] text-muted">{whenText(r.at)} · {r.where}</div>
        {r.failed && <div className="text-[12px] text-error">{r.failed}</div>}
      </div>
      <div className="flex shrink-0 gap-1.5">{children}</div>
    </li>
  );

  return (
    <div id="reminders" className="scroll-mt-32 border-b border-border py-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="text-[14px] font-medium">내가 예약한 알림</div>
          <div className="mt-0.5 text-[12px] text-muted">정한 시각에 한 번 와요. AI 매니저 시그에게 &lsquo;내일 오후 1시에 자소서 제출 알려줘&rsquo;라고 말해도 여기에 모여요.</div>
        </div>
        <Button size="xs" variant="secondary" className="shrink-0" aria-expanded={adding} onClick={() => setAdding(!adding)}>{adding ? "닫기" : <><Plus />알림 추가</>}</Button>
      </div>
      {adding && <div className="mt-3"><AddReminder {...form} onAdded={() => { setAdding(false); void load(); }} /></div>}
      {waiting.length > 0 && (
        <ul className="mt-2 divide-y divide-border">
          {waiting.map((r) => (editing === r.id
            ? <li key={r.id} className="py-2.5"><EditReminder row={r} {...form} onClose={() => setEditing(null)} onSaved={() => void load()} /></li>
            : row(r, <>
              <Button size="xs" variant="secondary" disabled={busy} aria-label={`${r.title} 수정`} onClick={() => setEditing(r.id)}>수정</Button>
              <Button size="xs" variant="secondary" disabled={busy} aria-label={`${r.title} 취소`} onClick={() => void cancel(r.id, r.server)}>취소</Button>
            </>)))}
        </ul>
      )}
      {past.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-[12px] text-muted">지난 알림 {past.length}건{failed > 0 && <span className="text-error"> · 못 보낸 알림 {failed}건</span>}</summary>
          <ul className="divide-y divide-border">{past.map((r) => row(r, <Badge size="sm" tone={r.status === "보냄" ? "success" : "warning"}>{r.status}</Badge>))}</ul>
        </details>
      )}
    </div>
  );
}
