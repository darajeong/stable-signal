"use client";
/** 문서를 내 노션에 새 페이지로 넣기. 단추를 눌렀을 때만 넣고, 노션에 있던 글은 바꾸지 않는다 (backend/app/my_notion.py) */
import * as React from "react";
import Link from "next/link";
import { Check, ExternalLink, Loader2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Label, NativeSelect } from "@/components/ui/primitives";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { Press } from "@/components/settings/guide-steps";
import { NotionDialog, PORTAL, useNotionLink } from "@/components/career/notion-link";
import { notionPlaces, writeNotion, type NotionCode } from "@/features/read-link";

const LAST = "ss-notion-place";
const LINK = "font-medium text-primary hover:underline";
type Lines = { tag: string; text: string }[];

export function NotionSend({ open, onOpenChange, title, lines, instead = "전체 복사를 눌러 노션에 붙여넣어 주세요." }: { open: boolean; onOpenChange: (v: boolean) => void; title: string; lines: Lines; /** 노션을 쓸 수 없을 때 대신 할 일 */ instead?: string }) {
  const notion = useNotionLink();
  const [again, setAgain] = React.useState(false); // 토큰이 끝나서 다시 연결할 때
  if (open && notion.signedIn && notion.known && notion.ready && (!notion.on || again)) return <NotionDialog open onOpenChange={(v) => { if (!v) { setAgain(false); onOpenChange(false); } }} onConnected={() => { setAgain(false); void notion.refresh(); onOpenChange(true); }} />;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent title="노션에 넣기" desc="고른 페이지 아래에 새 페이지를 만들어요. 노션에 있던 글은 바뀌지 않아요.">
          {!notion.signedIn ? <div className="space-y-4 text-[14px]"><p>내 노션에 넣으려면 먼저 로그인해 주세요. 지금은 둘러보기라서 노션을 연결할 수 없어요.</p><Link href="/login" className={buttonVariants({ size: "sm" })}>로그인하기</Link></div>
            : !notion.known ? <Waiting text="노션 연결을 확인하고 있어요…" />
            : !notion.ready ? <p className="text-[14px]">지금은 노션을 쓸 수 없어요. {instead}</p>
            : <Send title={title} lines={lines} name={notion.name} onReconnect={() => setAgain(true)} />}
        </DialogContent>
      )}
    </Dialog>
  );
}

const Waiting = ({ text }: { text: string }) => <p className="flex items-center gap-2 py-4 text-[14px] text-fg-2" role="status"><Loader2 className="size-4 animate-spin" />{text}</p>;

function Send({ title, lines, name, onReconnect }: { title: string; lines: Lines; name: string; onReconnect: () => void }) {
  const { data, isFetching, isError, refetch } = useQuery({ queryKey: ["notion-places", name], queryFn: notionPlaces, staleTime: 0, retry: 1 });
  const [picked, setPicked] = React.useState(() => { try { return localStorage.getItem(LAST) ?? ""; } catch { return ""; } });
  const [busy, setBusy] = React.useState(false);
  const [problem, setProblem] = React.useState<{ code: NotionCode; reason: string } | null>(null);
  const [made, setMade] = React.useState<{ url: string; more: boolean } | null>(null);
  const id = React.useId();
  const pages = data?.ok ? data.pages : [], parent = pages.find((p) => p.id === picked)?.id ?? pages[0]?.id;
  const trouble = problem ?? (data && !data.ok ? data : null);
  const send = async () => {
    if (busy || !parent) return;
    setBusy(true); setProblem(null);
    try {
      const got = await writeNotion(parent, title, lines);
      if (got.ok) { setMade(got); try { localStorage.setItem(LAST, parent); } catch { /* 다음에 다시 고르면 된다 */ } }
      else setProblem(got);
    } catch { setProblem({ code: "failed", reason: "노션에 넣었는지 확인하지 못했어요. 노션을 열어 새 페이지가 없으면 다시 눌러 주세요." }); }
    setBusy(false);
  };
  if (made) return (
    <div className="space-y-4 text-[14px]">
      <p className="flex items-start gap-2"><Check className="mt-0.5 size-5 shrink-0 text-success" /><span>노션에 새 페이지로 넣었어요.{made.more && " 다만 노션이 중간에 멈춰서 앞부분만 들어갔어요. 노션에서 그 페이지를 지우고 잠시 뒤 다시 넣어 주세요."}</span></p>
      {made.url && <a href={made.url} target="_blank" rel="noreferrer" className={buttonVariants({ size: "sm" })}><ExternalLink />노션에서 열기</a>}
    </div>
  );
  if (!data && !isError) return <Waiting text="넣을 수 있는 노션 페이지를 찾고 있어요…" />;
  return (
    <div className="space-y-4 text-[14px]">
      {data?.ok && (pages.length ? (
        <div><Label htmlFor={id}>어느 페이지 아래에 넣을까요?</Label><NativeSelect id={id} value={parent} disabled={busy} onChange={(e) => setPicked(e.target.value)}>{pages.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</NativeSelect></div>
      ) : <p>노션에서 허락한 페이지가 아직 없어요. 넣고 싶은 노션 페이지 오른쪽 위 <b className="font-semibold">•••</b> → <b className="font-semibold">연결(Connections)</b>에서 만들어 둔 연결을 골라 주세요.</p>)}
      {(trouble || isError) && (
        <div role="alert" className="space-y-3 rounded-[12px] bg-warning-surface/60 px-4 py-3 text-[13px]">
          <p>{trouble?.reason ?? "노션 페이지를 가져오지 못했어요. 잠시 뒤 다시 해 주세요."}</p>
          {trouble?.code === "write" && <><p><a href={PORTAL} target="_blank" rel="noreferrer" className={LINK}>노션 연결 화면</a>을 열고 만들어 둔 연결에서 한 번만 켜면 돼요. 켠 뒤 아래 단추를 다시 눌러 주세요.</p><Press tone="bg-[#2383e2]" items={[{ name: "Configuration", note: "위쪽 탭" }, { name: "Insert content", note: "Capabilities에서 켜기" }, { name: "Save", go: true }]} /></>}
          {(trouble?.code === "token" || trouble?.code === "off") && <button type="button" className={LINK} onClick={onReconnect}>노션 다시 연결하기</button>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {parent && <Button size="sm" loading={busy} disabled={busy} onClick={() => void send()}>{busy ? "넣는 중" : "노션에 넣기"}</Button>}
        <Button size="sm" variant={parent ? "ghost" : "secondary"} loading={isFetching} disabled={busy || isFetching} onClick={() => { setProblem(null); void refetch(); }}>페이지 다시 찾기</Button>
      </div>
    </div>
  );
}
