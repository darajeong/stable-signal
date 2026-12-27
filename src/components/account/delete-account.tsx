"use client";
/** 환경설정 › 개인정보의 '계정 전체 삭제' (튜터 피드백 12/24). 로그인한 사람에게만 보인다. */
import * as React from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { Input } from "@/components/ui/primitives";
import { eraseAccount, type Leftover } from "@/features/backend/erase-account";
import { useAccountId } from "@/features/backend/use-backend";
import { PROJECT_CONTACT_EMAIL } from "@/lib/contact";

const CONFIRM = "삭제";
const NAMES: Record<Leftover, string> = { login: "로그인 계정(이메일·이름)", traces: "개발용 실행 기록(LangSmith)" };

export function DeleteAccount() {
  const accountId = useAccountId();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [typed, setTyped] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  if (!accountId && !busy) return null;

  const change = (next: boolean) => { if (busy) return; setTyped(""); setOpen(next); };
  const erase = async () => {
    if (typed.trim() !== CONFIRM || busy) return;
    setBusy(true);
    try {
      const left = await eraseAccount();
      if (left.length) {
        toast.warning("내 자료를 지웠어요. 확인이 필요한 것이 남았어요.", {
          duration: Infinity, closeButton: true,
          description: `${left.map((x) => NAMES[x]).join(", ")}: 자동으로 지우지 못했을 수 있어요. ${PROJECT_CONTACT_EMAIL}로 알려 주시면 팀이 지워 드려요.`,
        });
      } else toast.success("계정과 자료를 모두 지웠어요.", { description: "그동안 써 주셔서 고마워요." });
      router.push("/");
    } catch (e) {
      toast.error("지우지 못했어요. 잠시 뒤 다시 눌러 주세요.", { description: e instanceof Error ? e.message : String(e) });
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 border-b border-border py-4 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <div className="text-[14px] font-medium">계정 전체 삭제</div>
        <div className="mt-0.5 text-[12px] text-muted">서버와 이 브라우저의 내 자료, 로그인 계정을 모두 지우고 모든 기기에서 로그아웃해요.</div>
      </div>
      <Button size="xs" variant="danger-soft" className="shrink-0" onClick={() => change(true)}><Trash2 />계정 삭제</Button>
      <Dialog open={open} onOpenChange={change}>
        <DialogContent
          size="sm" title="계정을 모두 지울까요?" desc="되돌릴 수 없어요. 필요하면 먼저 '개인정보 내보내기'로 받아 두세요." hideClose={busy}
          footer={<>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => change(false)}>취소</Button>
            <Button size="sm" variant="danger" disabled={busy || typed.trim() !== CONFIRM} onClick={erase}>{busy ? "지우는 중…" : "모두 지우기"}</Button>
          </>}
        >
          <div className="space-y-4 text-[13px] leading-relaxed text-fg-2">
            <div>
              <div className="font-semibold text-fg">지우는 것</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                <li>서버의 경력 문서, 계정에 저장한 내 경험, 지원 현황, 시그의 판단과 결과물, 시그의 기억, 예약한 알림, 구글 연결</li>
                <li>로그인 계정과 개발용 실행 기록(실행 기록은 몇 시간 뒤에 지워져요)</li>
                <li>이 브라우저에 저장된 내 작업 공간과 올린 파일</li>
              </ul>
            </div>
            <div>
              <div className="font-semibold text-fg">남는 것</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                <li>이미 받은 메일과 내 구글 캘린더에 넣은 일정</li>
                <li>다른 기기의 브라우저에 저장된 자료. 그 기기에서 먼저 &lsquo;이 브라우저 자료만 삭제&rsquo;를 눌러 주세요.</li>
              </ul>
            </div>
            <label className="block">
              <span className="font-medium text-fg">지우려면 &lsquo;{CONFIRM}&rsquo;라고 적어 주세요.</span>
              <Input className="mt-2" value={typed} disabled={busy} placeholder={CONFIRM} onChange={(e) => setTyped(e.target.value)} />
            </label>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
