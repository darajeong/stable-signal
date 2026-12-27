"use client";
/** 지원한 회사가 보낸 메일(결과, 면접, 답장·제출할 것, 입사 안내, 제안)도 읽을지 묻는 창 (backend/app/apply_mails.py). 홈과 환경설정이 같은 창을 쓴다 */
import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { mailsKey, startApply } from "@/features/backend/mails";

export function ApplyConsent({ account, slack, open, onOpenChange }: { account: string; /** 내 슬랙을 연결했는지 */ slack: boolean; open: boolean; onOpenChange: (v: boolean) => void }) {
  const client = useQueryClient();
  const [busy, setBusy] = React.useState(false);
  const start = async () => {
    setBusy(true);
    try {
      client.setQueryData(mailsKey(account), await startApply());
      onOpenChange(false);
      toast.success("지원한 회사가 보낸 메일도 읽을게요.", { description: "최근 7일에 온 메일부터 찾고 있어요. 1~2분쯤 걸려요." });
    } catch (e) {
      toast.error("켜지 못했어요.", { description: e instanceof Error ? e.message : undefined });
    } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="지원한 회사가 보낸 메일도 읽을까요?" desc="회사마다 보내는 주소가 달라서, 채용 사이트 메일과는 찾는 방법이 달라요."
        footer={<><Button variant="ghost" onClick={() => onOpenChange(false)}>취소</Button><Button disabled={busy} loading={busy} onClick={() => void start()}>동의하고 켜기</Button></>}>
        <dl className="space-y-4 text-[13px] leading-relaxed">
          <div><dt className="font-semibold">알려 드리는 것</dt><dd className="mt-1 text-fg-2">지원 결과, 면접 안내, 답장이나 서류를 기다리는 메일, 입사 안내, 회사의 제안. {slack ? "메일 한 통마다 내 슬랙으로 한 번 보내고, 홈에도 모아 둬요." : "지금은 홈에 모아 두고, 내 슬랙을 연결하면 슬랙으로도 보내요."}</dd></div>
          <div><dt className="font-semibold">어떻게 찾나요</dt><dd className="mt-1 text-fg-2">새로 온 모든 메일의 <b className="font-semibold text-fg">보낸 사람과 제목</b>을 봐요. 제목에 면접, 전형, 입사 같은 말이 있는 메일만 본문을 열고, 나머지는 열지 않아요.</dd></div>
          <div><dt className="font-semibold">AI가 읽는 것</dt><dd className="mt-1 text-fg-2">연 메일의 제목과 본문을 AI(OpenAI)가 읽어요. 그 전에 전화번호, 이메일, 링크, 비밀번호, 금액, &lsquo;○○○님&rsquo;이나 담당자 이름을 가려요. 글 사이에 이름만 적혀 있으면 못 가릴 수 있어요.</dd></div>
          <div><dt className="font-semibold">적지 않는 것</dt><dd className="mt-1 text-fg-2">결과는 나왔다는 것만 알려요. 붙었는지 아닌지, 연봉, 면접 링크와 비밀번호는 저장하지도 슬랙으로 보내지도 않아요.</dd></div>
          <div><dt className="font-semibold">저장하는 것</dt><dd className="mt-1 text-fg-2">회사, 직무, 날짜, 장소, 준비물만 잠가서 60일 동안 둬요. 메일 제목과 본문은 저장하지 않아요. 끄거나 메일 연결을 끊거나 계정을 지우면 바로 지워요.</dd></div>
        </dl>
      </DialogContent>
    </Dialog>
  );
}
