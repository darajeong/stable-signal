"use client";
/** 내 경험을 계정에 저장하기. 내 경험 맨 위의 한 줄(CareerSaveLine)과 환경설정의 한 줄(CareerSaveRow)이 같은 동의 창을 쓴다 */
import * as React from "react";
import Link from "next/link";
import { CloudCheck, Smartphone, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { boxOf } from "@/features/backend/career-box";
import { resumeCareer, startCareer, stopCareer, useCareerSave } from "@/features/backend/career-sync";
import { useAccountId } from "@/features/backend/use-backend";
import { useUserData } from "@/stores/data";
import { fmtDateTime } from "@/lib/utils";

/** 한 줄 안내를 닫았는지. 환경설정에서는 언제든 켤 수 있다 */
const HIDE_KEY = "ss-career-save-hidden";

/** 이 계정에 저장해 두었는지. 다른 계정의 답이 남아 있으면 쓰지 않는다 */
export function useSaved() {
  const account = useAccountId(), save = useCareerSave();
  return { ...save, account, known: save.known && save.account === account, on: save.on && save.account === account };
}

/** 무엇을 저장하고 무엇을 저장하지 않는지 보여 주고 동의를 받는다 */
function CareerSaveConsent({ account, open, onOpenChange }: { account: string; open: boolean; onOpenChange: (v: boolean) => void }) {
  const { d } = useUserData();
  const [busy, setBusy] = React.useState(false);
  const box = React.useMemo(() => (open ? boxOf(d) : null), [open, d]);
  const start = async () => {
    setBusy(true);
    try {
      await startCareer(account);
      onOpenChange(false);
      toast.success("계정에 저장했어요.", { description: "휴대폰에서 같은 계정으로 로그인하면 내 경험이 그대로 보여요." });
    } catch (error) {
      toast.error("저장하지 못했어요.", { description: error instanceof Error ? error.message : undefined });
    } finally { setBusy(false); }
  };
  const counts = [["프로젝트", box?.projects.length ?? 0], ["올린 자료의 이름", box?.documents.length ?? 0]] as const;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="내 경험을 계정에 저장할까요?" desc="지금은 이 브라우저에만 있어요. 저장하면 같은 계정으로 로그인한 휴대폰과 컴퓨터에서 똑같이 보여요."
        footer={<><Button variant="ghost" onClick={() => onOpenChange(false)}>취소</Button><Button disabled={busy} loading={busy} onClick={() => void start()}>동의하고 저장하기</Button></>}>
        <dl className="space-y-4 text-[13px] leading-relaxed">
          <div><dt className="font-semibold">저장하는 것</dt>
            <dd className="mt-1.5 flex flex-wrap gap-1.5">{counts.filter(([, n]) => n > 0).map(([name, n]) => <span key={name} className="rounded-full bg-surface-2 px-2.5 py-1">{name} <b className="num font-semibold">{n}</b></span>)}{["내 프로필", "경력기술서"].map((x) => <span key={x} className="rounded-full bg-surface-2 px-2.5 py-1">{x}</span>)}</dd>
            <dd className="mt-1.5 text-fg-2">프로젝트 내용, 이름, 다닌 회사, 학력, 자격증이 들어가요. 숨긴 프로젝트도 함께 저장해요.</dd></div>
          <div><dt className="font-semibold">저장하지 않는 것</dt><dd className="mt-1 text-fg-2">생년월일, 성별, 연봉, 전화번호, 올린 파일과 그 본문은 이 브라우저에만 둬요.</dd></div>
          <div><dt className="font-semibold">어떻게 쓰나요</dt><dd className="mt-1 text-fg-2">우리 서버(싱가포르)에 잠가서 두고, 내 기기에 다시 보여 주는 데만 써요. 한 기기에서 고치거나 지우면 다른 기기에서도 바뀌어요.</dd></div>
          <div><dt className="font-semibold">언제 지우나요</dt><dd className="mt-1 text-fg-2">환경설정 › 개인정보에서 끄거나 계정을 지우면 바로 지워요. 기기에 있는 내 경험은 끄더라도 그대로예요.</dd></div>
        </dl>
      </DialogContent>
    </Dialog>
  );
}

/** 내 경험 맨 위의 한 줄. 켜기 전에는 권하고, 켠 뒤에는 저장했는지만 작게 알린다 */
export function CareerSaveLine() {
  const { d, mine } = useUserData();
  const { account, known, ready, on, paused, at, error, busy } = useSaved();
  const [asking, setAsking] = React.useState(false);
  const [hidden, setHidden] = React.useState(() => typeof window !== "undefined" && window.localStorage.getItem(HIDE_KEY) === "1");
  if (!mine || !account || !known || !ready) return null;
  if (on && !paused) return (
    <p className="flex items-start gap-1.5 text-[12.5px] leading-relaxed text-muted" aria-live="polite">
      <CloudCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
      <span>{error || (busy ? "계정에 저장하고 있어요…" : <>계정에 저장했어요{at && <span className="num"> · {fmtDateTime(at)}</span>}<span className="hidden sm:inline"> · 로그인한 기기마다 똑같이 보여요</span></>)}
        {" · "}<Link href="/settings#career-save" className="whitespace-nowrap underline-offset-2 hover:text-fg hover:underline">관리</Link></span>
    </p>
  );
  const any = d.projects.length > 0;
  if (!paused && any && hidden) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 rounded-[12px] bg-surface-2 px-4 py-3 text-[13px]">
      <Smartphone className="size-4 shrink-0 text-primary" aria-hidden />
      <span className="min-w-0 flex-1 basis-[200px] leading-relaxed">{paused ? "계정에 저장해 둔 내 경험이 있어요. 이 기기에서는 자료를 지워서 불러오지 않았어요."
        : any ? "내 경험은 지금 이 브라우저에만 있어요. 계정에 저장하면 휴대폰에서도 볼 수 있어요."
        : "다른 기기에 넣은 내 경험이 안 보이나요? 그 기기에서 내 경험을 열고 ‘계정에 저장하기’를 누르면 여기에도 나와요."}</span>
      {paused ? <Button size="xs" onClick={() => void resumeCareer(account)}>불러오기</Button>
        : any && <span className="flex shrink-0 items-center gap-1">
          <Button size="xs" onClick={() => setAsking(true)}>계정에 저장하기</Button>
          <button type="button" onClick={() => { window.localStorage.setItem(HIDE_KEY, "1"); setHidden(true); }} aria-label="이 안내 닫기" className="rounded-[8px] p-1.5 text-muted hover:bg-surface-3 hover:text-fg"><X className="size-4" /></button>
        </span>}
      <CareerSaveConsent account={account} open={asking} onOpenChange={setAsking} />
    </div>
  );
}

/** 환경설정 › 개인정보의 단추. 켜고 끄는 곳은 여기 하나다 */
export function CareerSaveButton() {
  const { account, known, ready, on, paused } = useSaved();
  const [asking, setAsking] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  if (!account) return null;
  const stop = async () => {
    if (!window.confirm("계정에 저장한 내 경험을 지울까요? 기기에 있는 것은 그대로 있고, 앞으로는 기기마다 따로 저장돼요.")) return;
    setBusy(true);
    try { await stopCareer(account); toast("계정에 저장한 내 경험을 지웠어요.", { description: "이 기기의 내 경험은 그대로예요." }); }
    catch (error) { toast.error("끄지 못했어요.", { description: error instanceof Error ? error.message : undefined }); }
    finally { setBusy(false); }
  };
  if (!known) return <span className="text-[13px] text-muted">확인하는 중…</span>;
  if (!ready) return <span className="text-[13px] text-muted">준비 중</span>;
  return (
    <span className="flex gap-2">
      {paused && <Button size="xs" variant="secondary" onClick={() => void resumeCareer(account)}>이 기기에 불러오기</Button>}
      {on ? <Button size="xs" variant="secondary" loading={busy} disabled={busy} onClick={() => void stop()}>끄고 지우기</Button> : <Button size="xs" onClick={() => setAsking(true)}>저장하기</Button>}
      <CareerSaveConsent account={account} open={asking} onOpenChange={setAsking} />
    </span>
  );
}
