"use client";
/** 결과물 본문(맨 아래 서버가 만든 '## 출처' 절 포함)과 Markdown 다운로드 버튼 (다라 12/18, 강의 S4-4). */
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { downloadText, markdownName } from "@/lib/download";

export function DraftText({ draft, className }: { draft: { subject?: string; body: string }; className: string }) {
  return (
    <div className="relative">
      <pre className={className}>{draft.body}</pre>
      <Button type="button" size="xs" variant="secondary" className="absolute right-2 top-2 shadow-sm" aria-label="Markdown으로 내려받기"
        onClick={() => downloadText(markdownName(draft.subject), draft.body.endsWith("\n") ? draft.body : `${draft.body}\n`)}>
        <Download />.md
      </Button>
    </div>
  );
}
