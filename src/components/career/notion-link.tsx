"use client";
/** 내 노션 연결 (backend/app/my_notion.py). 토큰은 비밀번호처럼 다룬다: 서버에 잠가 두고 화면에 다시 보여 주지 않는다. 단추 이름은 노션 공식 설명서(12/27)에서 옮겼다 */
import * as React from "react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Input, Label } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { Press, Step } from "@/components/settings/guide-steps";
import { connectNotion, disconnectNotion, docSource, notionStatus } from "@/features/read-link";
import { useAccountId } from "@/features/backend/use-backend";
import { wakeBackend } from "@/features/backend/client";
import { useData } from "@/stores/data";

export const PORTAL = "https://app.notion.com/developers/connections";
const key = (account: string | null | undefined) => ["notion-link", account];

/** 로그인한 사람의 노션 연결 상태 */
export function useNotionLink() {
  const account = useAccountId();
  const client = useQueryClient();
  const update = useData((s) => s.update);
  const { data, isError } = useQuery({ queryKey: key(account), queryFn: async () => { await wakeBackend(); return notionStatus(); }, enabled: !!account, staleTime: 5 * 60_000, retry: 1 });
  const refresh = () => client.invalidateQueries({ queryKey: key(account) });
  /** 막 연결했으면 막혀 있던 노션 링크를 다시 읽을 수 있게 한다 */
  const connected = () => {
    update((d) => ({ documents: d.documents.map((x) => (docSource(x) === "notion" && x.failed ? { ...x, failed: undefined } : x)) }));
    void refresh();
  };
  const disconnect = async () => {
    if (!window.confirm("노션 연결을 끊을까요? 이미 만든 프로젝트는 그대로 있어요.")) return;
    try { await disconnectNotion(); await refresh(); toast("노션 연결을 끊었어요."); } catch { toast.error("연결을 끊지 못했어요. 잠시 뒤 다시 해 주세요."); }
  };
  return { signedIn: !!account, on: !!data?.on, name: data?.name ?? "", known: !!data, failed: isError && !data, ready: data?.ready !== false, refresh, connected, disconnect };
}

export function NotionDialog({ open, onOpenChange, onConnected }: { open: boolean; onOpenChange: (v: boolean) => void; onConnected: () => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="내 노션 연결하기" desc="노션은 주인이 허락한 페이지만 열어 줘요. 한 번만 연결하면 그다음부터는 링크만 넣으면 돼요.">
        <Steps onConnected={() => { onOpenChange(false); onConnected(); }} />
      </DialogContent>
    </Dialog>
  );
}

function Steps({ onConnected }: { onConnected: () => void }) {
  const [token, setToken] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const id = React.useId();
  const connect = async () => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const made = await connectNotion(token);
      toast.success("노션을 연결했어요.", { description: made.name ?? undefined });
      onConnected();
    } catch (e) {
      setError(e instanceof Error ? e.message : "연결하지 못했어요. 잠시 뒤 다시 해 주세요.");
      setBusy(false);
    }
  };
  const blue = "bg-[#2383e2]";
  return (
    <>
      <ol className="space-y-5">
        <Step n={1} title="노션에서 연결 만들기">
          <p>이름은 아무거나 적어도 돼요. <b className="font-semibold text-fg">Authentication method</b>는 <b className="font-semibold text-fg">API token</b>을 고르세요. <a href={PORTAL} target="_blank" rel="noreferrer" className="font-medium whitespace-nowrap text-primary hover:underline">노션 연결 화면 열기</a></p>
          <Press tone={blue} items={[{ name: "New connection", go: true }, { name: "이름 적기" }, { name: "API token" }, { name: "Create connection", go: true }]} />
        </Step>
        <Step n={2} title="읽어도 되는 페이지 고르기">
          <p>경력기술서나 프로젝트가 있는 페이지만 고르세요. 고른 페이지 아래에 있는 페이지도 같이 읽을 수 있어요.</p>
          <Press tone={blue} items={[{ name: "Content access", note: "위쪽 탭" }, { name: "Edit access", go: true }, { name: "페이지 고르기" }]} />
        </Step>
        <Step n={3} title="토큰 복사하기">
          <p>같은 화면의 <b className="font-semibold text-fg">Capabilities</b>에서 <b className="font-semibold text-fg">Read content</b>를 켜 주세요. 경력기술서나 기업 리서치를 노션에 넣고 싶으면 <b className="font-semibold text-fg">Insert content</b>도 켜 주세요.</p>
          <Press tone={blue} items={[{ name: "Configuration", note: "위쪽 탭" }, { name: "API token 복사" }]} />
        </Step>
        <Step n={4} title="여기에 붙여넣기">
          <form onSubmit={(e) => { e.preventDefault(); void connect(); }} className="space-y-2">
            <Label htmlFor={id} className="sr-only">노션 토큰</Label>
            {/* 화면을 같이 보는 사람에게 보이지 않게 가린다. 비밀번호 칸으로 만들면 브라우저가 저장하려고 해서 모양만 가린다 */}
            <Input id={id} value={token} onChange={(e) => { setToken(e.target.value); setError(""); }} placeholder="복사한 API token" autoComplete="off" spellCheck={false} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} style={token ? { WebkitTextSecurity: "disc" } as React.CSSProperties : undefined} />
            {error && <p id={`${id}-error`} role="alert" className="text-[13px] text-error">{error}</p>}
            <Button type="submit" className="w-full" loading={busy} disabled={!token.trim() || busy}>{busy ? "확인하는 중" : "연결하기"}</Button>
          </form>
          <p className="text-[12px] text-muted">토큰은 비밀번호와 같으니 다른 사람에게 보내지 마세요. 잠가서 저장하고 다시 보여 드리지 않아요. 노션 글은 분석할 때만 읽고 서버에 저장하지 않아요. 노션에 있는 글을 고치거나 지우지도 않아요.</p>
        </Step>
      </ol>
      <details className="mt-5 border-t border-border pt-4 text-[13px]">
        <summary className="cursor-pointer font-medium text-fg-2">하다가 막혔나요?</summary>
        <dl className="mt-3 space-y-3 leading-relaxed [&_b]:font-semibold [&_b]:text-fg">
          <div><dt className="font-medium">&lsquo;허락하지 않았어요&rsquo;라고 나와요</dt><dd className="text-fg-2">그 노션 페이지 오른쪽 위 <b>•••</b> → <b>연결(Connections)</b> → <b>연결 추가</b>에서 방금 만든 이름을 골라 주세요.</dd></div>
          <div><dt className="font-medium">잘 되다가 갑자기 안 읽혀요</dt><dd className="text-fg-2">토큰에 끝나는 날이 정해져 있을 수 있어요. 같은 화면에서 토큰을 새로 만들어 다시 연결해 주세요.</dd></div>
          <div><dt className="font-medium">New connection이 안 보여요</dt><dd className="text-fg-2">워크스페이스 주인만 만들 수 있어요. 어려우면 노션에서 PDF로 내보내서 파일로 올려도 똑같이 분석해요.</dd></div>
        </dl>
      </details>
    </>
  );
}
