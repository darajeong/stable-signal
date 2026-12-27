"use client";
/**
 * 환경설정 › 개인정보의 로그인 계정 줄: 실행 기록(LangSmith) 저장 동의 바꾸기, 예전에 넣은 경력 문서 지우기.
 * 경력 문서는 이제 받지 않으므로(12/23 다라) 남아 있는 사람에게만 보인다. 게스트에게는 아무것도 보이지 않는다.
 */
import * as React from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAccountId } from "@/features/backend/use-backend";
import { deleteCareer, listCareers, readAccount, setTraceConsent } from "@/features/backend/account";

const row = "flex flex-col gap-3 border-b border-border py-4 sm:flex-row sm:items-center sm:justify-between";
const why = (e: unknown) => ({ description: e instanceof Error ? e.message : String(e) });

export function AccountPrivacy() {
  const accountId = useAccountId();
  return accountId ? <Signed key={accountId} /> : null;
}

function Signed() {
  const [consent, setConsent] = React.useState<boolean | null>(null);
  const [docs, setDocs] = React.useState<string[]>([]);
  const [failed, setFailed] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    let alive = true;
    Promise.all([readAccount(), listCareers()])
      .then(([me, rows]) => { if (alive) { setConsent(me.trace_consent); setDocs(rows.map((x) => x.doc_id)); } })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, []);

  const change = async () => {
    setBusy(true);
    try {
      setConsent((await setTraceConsent(!consent)).trace_consent);
      toast.success(consent ? "이제 내용은 가리고 남겨요." : "이제 실행 내용까지 남겨요.");
    } catch (e) { toast.error("바꾸지 못했어요.", why(e)); } finally { setBusy(false); }
  };
  const clear = async () => {
    if (!window.confirm(`서버에 저장된 경력 문서 ${docs.length}건을 지울까요? 되돌릴 수 없어요.`)) return;
    setBusy(true);
    try {
      for (const id of docs) { await deleteCareer(id); setDocs((left) => left.filter((x) => x !== id)); }
      toast.success("경력 문서를 지웠어요.");
    } catch (e) { toast.error("모두 지우지는 못했어요. 다시 눌러 주세요.", why(e)); } finally { setBusy(false); }
  };

  return (
    <>
      <div className={row}>
        <div>
          <div className="text-[14px] font-medium">실행 기록 저장 (LangSmith)</div>
          <div className="mt-0.5 text-[12px] text-muted">
            {failed ? "서버에서 설정을 읽지 못했어요. 새로고침해 주세요."
              : consent === null ? "설정을 읽고 있어요…"
              : consent ? "동의함: 입력한 내용과 결과물까지 개발용 기록 도구(LangSmith, 미국 서버)에 남고, 팀원(개발자 2명)이 서비스를 고칠 때만 봐요."
              : "동의 안 함: 입력·결과·오류 문장은 가리고 계정 id와 실행 단계·걸린 시간·토큰 수만 남아요."}
          </div>
        </div>
        <Button size="xs" variant="secondary" className="shrink-0" disabled={busy || consent === null} onClick={change}>{consent ? "동의 철회" : "동의하기"}</Button>
      </div>
      {docs.length > 0 && (
        <div className={row}>
          <div><div className="text-[14px] font-medium">예전에 저장한 경력 문서 {docs.length}건</div><div className="mt-0.5 text-[12px] text-muted">이제 경력은 프로젝트에만 넣어요. 서버에 남은 문서는 여기서 지울 수 있어요.</div></div>
          <Button size="xs" variant="danger-soft" className="shrink-0" disabled={busy} onClick={clear}><Trash2 />모두 지우기</Button>
        </div>
      )}
    </>
  );
}
