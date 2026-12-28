"use client";
/** 내 경험을 계정에 저절로 저장하기: 한 번 알리는 창(CareerSaveNotice), 내 경험 맨 위의 한 줄(CareerSaveLine), 환경설정에서 끄고 켜기(CareerSaveButton) */
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CloudCheck, CloudOff, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { boxOf } from "@/features/backend/career-box";
import { agreeCareer, resumeCareer, startCareer, stopCareer, useCareerSave } from "@/features/backend/career-sync";
import { useAccountId } from "@/features/backend/use-backend";
import { useUserData } from "@/stores/data";
import { fmtDateTime } from "@/lib/utils";

/** 이 계정에 저장해 두었는지. 다른 계정의 답이 남아 있으면 쓰지 않는다 */
export function useSaved() {
  const account = useAccountId(), save = useCareerSave(), here = save.account === account;
  return { ...save, account, known: save.known && here, on: save.on && here, ask: save.ask && here };
}

/** 무엇을 저장하고 무엇을 저장하지 않는지 */
function WhatIsSaved() {
  const { d } = useUserData();
  const box = React.useMemo(() => boxOf(d), [d]);
  const counts = ([["프로젝트", box.projects.length], ["올린 자료의 이름", box.documents.length]] as const).filter(([, n]) => n > 0);
  const chip = "rounded-full bg-surface-2 px-2.5 py-1";
  return (
    <dl className="space-y-4 text-[13px] leading-relaxed">
      <div><dt className="font-semibold">저장하는 것</dt>
        <dd className="mt-1.5 flex flex-wrap gap-1.5">{counts.map(([name, n]) => <span key={name} className={chip}>{name} <b className="num font-semibold">{n}</b></span>)}{["내 프로필", "경력기술서"].map((x) => <span key={x} className={chip}>{x}</span>)}</dd>
        <dd className="mt-1.5 text-fg-2">프로젝트 내용, 이름, 다닌 회사, 학력, 자격증이 들어가요. 숨긴 프로젝트도 함께 저장해요.</dd></div>
      <div><dt className="font-semibold">저장하지 않는 것</dt><dd className="mt-1 text-fg-2">생년월일, 성별, 연봉, 전화번호, 올린 파일과 그 본문은 이 브라우저에만 둬요.</dd></div>
      <div><dt className="font-semibold">어떻게 쓰나요</dt><dd className="mt-1 text-fg-2">우리 서버(싱가포르)에 잠가서 두고, 내 기기에 다시 보여 주는 데만 써요. 한 기기에서 고치거나 지우면 다른 기기에서도 바뀌어요.</dd></div>
      <div><dt className="font-semibold">그만 저장하려면</dt><dd className="mt-1 text-fg-2">환경설정 › 개인정보에서 끄거나 계정을 지우면 바로 지워요. 기기에 있는 내 경험은 끄더라도 그대로예요.</dd></div>
    </dl>
  );
}

const why = (error: unknown) => ({ description: error instanceof Error ? error.message : undefined });

/**
 * 전부터 쓰던 사람에게 한 번 알리는 창. 전에는 '이 브라우저에만 있다'고 안내했으니, 알리기 전에는 저장하지 않는다.
 * 한 기기에서 고르면 다른 기기에서는 묻지 않는다. 처음 온 사람은 가입 안내(/onboarding)에서 알리므로 이 창을 보지 않는다.
 */
export function CareerSaveNotice() {
  const path = usePathname();
  const { mine } = useUserData();
  const { account, ask } = useSaved();
  const [later, setLater] = React.useState(false); // 고르지 않고 닫았다. 다음에 열 때 다시 알린다
  const [busy, setBusy] = React.useState(false);
  if (!mine || !account || !ask || later || !/^\/(dashboard|career)(\/|$)/.test(path)) return null;
  const onlyHere = async () => {
    setBusy(true);
    try { await stopCareer(account); toast("이 기기에만 저장할게요.", { description: "환경설정 › 개인정보에서 언제든 켤 수 있어요." }); }
    catch (error) { toast.error("고른 것을 저장하지 못했어요.", why(error)); }
    finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(open) => { if (!open) setLater(true); }}>
      <DialogContent title="이제 내 경험이 계정에 저장돼요" desc="따로 누르지 않아도 휴대폰과 컴퓨터에서 똑같이 보여요."
        footer={<><Button variant="ghost" loading={busy} disabled={busy} onClick={() => void onlyHere()}>이 기기에만 저장</Button><Button disabled={busy} onClick={() => void agreeCareer(account)}>계정에 저장</Button></>}>
        <WhatIsSaved />
      </DialogContent>
    </Dialog>
  );
}

/** 내 경험 맨 위의 작은 한 줄. 저절로 저장하므로 누를 것이 없고, 저장했는지만 알린다 */
export function CareerSaveLine() {
  const { d, mine } = useUserData();
  const { account, known, ready, on, ask, paused, at, error, busy } = useSaved();
  if (!mine || !account || !known || !ready || ask) return null;
  if (paused) return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 rounded-[12px] bg-surface-2 px-4 py-3 text-[13px]">
      <Smartphone className="size-4 shrink-0 text-primary" aria-hidden />
      <span className="min-w-0 flex-1 basis-[200px] leading-relaxed">계정에 저장해 둔 내 경험이 있어요. 이 기기에서는 자료를 지워서 불러오지 않았어요.</span>
      <Button size="xs" onClick={() => void resumeCareer(account)}>불러오기</Button>
    </div>
  );
  const empty = !d.projects.length;
  return (
    <p className="flex items-start gap-1.5 text-[12.5px] leading-relaxed text-muted" aria-live="polite">
      {on ? <CloudCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden /> : <CloudOff className="mt-0.5 size-4 shrink-0" aria-hidden />}
      <span>{!on ? "이 기기에만 저장하고 있어요"
        : error || (busy ? "계정에 저장하고 있어요…"
          : empty ? "넣으면 계정에 저절로 저장돼요 · 다른 기기에 넣은 것이 있으면 그 기기에서 이 사이트를 한 번 열어 주세요"
          : <>계정에 저절로 저장됐어요{at && <span className="num"> · {fmtDateTime(at)}</span>}<span className="hidden sm:inline"> · 로그인한 기기마다 똑같이 보여요</span></>)}
        {" · "}<Link href="/settings#career-save" className="whitespace-nowrap underline-offset-2 hover:text-fg hover:underline">{on ? "관리" : "바꾸기"}</Link></span>
    </p>
  );
}

/** 환경설정 › 개인정보의 단추. 켜고 끄는 곳은 여기 하나다 */
export function CareerSaveButton() {
  const { account, known, ready, on, paused } = useSaved();
  const [asking, setAsking] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  if (!account) return null;
  const run = async (work: () => Promise<void>, failed: string) => {
    setBusy(true);
    try { await work(); } catch (error) { toast.error(failed, why(error)); } finally { setBusy(false); }
  };
  const stop = () => {
    if (!window.confirm("계정에 저장한 내 경험을 지울까요? 기기에 있는 것은 그대로 있고, 앞으로는 기기마다 따로 저장돼요.")) return;
    void run(async () => { await stopCareer(account); toast("계정에 저장한 내 경험을 지웠어요.", { description: "이 기기의 내 경험은 그대로예요." }); }, "끄지 못했어요.");
  };
  const start = () => void run(async () => {
    await startCareer(account);
    setAsking(false);
    toast.success("계정에 저장했어요.", { description: "휴대폰에서 같은 계정으로 로그인하면 내 경험이 그대로 보여요." });
  }, "저장하지 못했어요.");
  if (!known) return <span className="text-[13px] text-muted">확인하는 중…</span>;
  if (!ready) return <span className="text-[13px] text-muted">준비 중</span>;
  return (
    <span className="flex gap-2">
      {paused && <Button size="xs" variant="secondary" onClick={() => void resumeCareer(account)}>이 기기에 불러오기</Button>}
      {on ? <Button size="xs" variant="secondary" loading={busy} disabled={busy} onClick={stop}>끄고 지우기</Button> : <Button size="xs" onClick={() => setAsking(true)}>켜기</Button>}
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent title="내 경험을 계정에 저장할까요?" desc="지금은 이 기기에만 있어요. 켜면 로그인한 휴대폰과 컴퓨터에서 똑같이 보이고, 그 뒤로는 저절로 저장돼요."
          footer={<><Button variant="ghost" onClick={() => setAsking(false)}>취소</Button><Button disabled={busy} loading={busy} onClick={start}>저장하기</Button></>}>
          <WhatIsSaved />
        </DialogContent>
      </Dialog>
    </span>
  );
}
