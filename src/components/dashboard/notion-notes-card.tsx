"use client";
/**
 * 대시보드의 '내 노션 자료' 카드 (R1, 로컬 전용).
 * 로컬에서 PRIVATE_NOTES가 켜져 있고 화면 사용자가 다라일 때만 보인다. 적용 안 한 자료는 세지 않는다.
 * 배포 사이트에서는 중계가 백엔드에 닿기 전에 404를 돌려주므로 아무것도 그리지 않는다(서버도 깨우지 않는다).
 */
import * as React from "react";
import Link from "next/link";
import { ArrowRight, Lock } from "lucide-react";
import { Badge, Card } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { api } from "@/features/backend/client";

interface NoteDoc { id: string; kind: "resume" | "interview" | "project"; title: string; interview_1: string; interview_2: string; edited: string; hidden: boolean }

export function NotionNotesCard() {
  const [docs, setDocs] = React.useState<NoteDoc[] | null>(null);

  React.useEffect(() => {
    if (process.env.NODE_ENV !== "development" || !["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname)) return;
    api<{ documents: NoteDoc[] }>("private/notes").then((body) => setDocs(body.documents.filter((doc) => !doc.hidden)), () => setDocs(null));
  }, []);

  if (!docs?.length) return null;
  const count = (kind: NoteDoc["kind"]) => docs.filter((doc) => doc.kind === kind).length;
  const interviews = docs
    .filter((doc) => doc.kind === "interview")
    .map((doc) => ({ ...doc, date: doc.interview_2 || doc.interview_1 }))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3);

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-[15px] font-semibold">내 노션 자료 <Badge tone="warning" size="sm"><Lock />로컬 전용</Badge></div>
          <p className="mt-1 text-[13px] text-fg-2">경력기술서 <b>{count("resume")}</b>개 · 면접 기록 <b>{count("interview")}</b>개 · 프로젝트 <b>{count("project")}</b>개를 노션에서 가져왔어요.</p>
        </div>
        <Link href="/career/notion"><Button size="sm" variant="secondary">내 경력 물어보기<ArrowRight /></Button></Link>
      </div>
      {interviews.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2 text-[12px] text-muted">
          최근 면접:
          {interviews.map((doc) => <span key={doc.id} className="rounded-md bg-surface-2 px-2 py-0.5 text-fg-2">{doc.title}{doc.date && ` · ${doc.date.slice(0, 10)}`}</span>)}
        </div>
      )}
    </Card>
  );
}
