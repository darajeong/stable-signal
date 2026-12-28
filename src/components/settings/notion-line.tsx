"use client";
/** 환경설정 › 연동의 Notion 줄. 내 경험, 경력기술서의 '노션에 넣기'와 같은 연결이라 어디서 잇고 끊어도 함께 바뀐다 */
import * as React from "react";
import { NotebookPen } from "lucide-react";
import { NotionDialog, useNotionLink } from "@/components/career/notion-link";
import { Badge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Line } from "./connections";

export function NotionLine() {
  const notion = useNotionLink();
  const [open, setOpen] = React.useState(false);
  const state = !notion.signedIn ? "연결 안 됨" : notion.failed ? "확인 못함" : !notion.known ? "확인 중…" : !notion.ready ? "서버 키 필요" : "";
  return (
    <>
      <Line icon={<NotebookPen />} title="Notion"
        desc={notion.on ? `${notion.name || "내 노션"} · 허락한 페이지만 읽고, ‘노션에 넣기’를 누르면 경력기술서나 기업 리서치를 새 페이지로 만들어요.` : "내 경험에 넣은 노션 링크를 읽고, 경력기술서와 기업 리서치를 내 노션에 새 페이지로 넣어요."}
        extra={<>
          {!notion.signedIn && <p className="mt-1 text-[12px] text-muted">로그인하면 내 노션을 연결할 수 있어요.</p>}
          {notion.failed && <p role="status" className="mt-1 text-[12px] text-warning">연결 상태를 불러오지 못했어요. <button type="button" className="font-medium underline" onClick={() => void notion.refresh()}>다시 확인</button></p>}
          {notion.on && (
            <div className="mt-2 flex items-center gap-1.5">
              <Button size="xs" variant="secondary" onClick={() => setOpen(true)}>다시 연결</Button>
              <Button size="xs" variant="ghost" onClick={() => void notion.disconnect()}>연결 끊기</Button>
            </div>
          )}
        </>}>
        {notion.on ? <Badge tone="success">연결됨</Badge> : state ? <Badge tone="outline">{state}</Badge> : <Button size="xs" onClick={() => setOpen(true)}>연결</Button>}
      </Line>
      <NotionDialog open={open} onOpenChange={setOpen} onConnected={notion.connected} />
    </>
  );
}
