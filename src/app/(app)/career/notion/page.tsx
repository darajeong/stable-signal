"use client";
/**
 * 내 노션 자료 (R1, 로컬 전용).
 * backend/scripts/import_notion.py로 가져온 실제 경력기술서·면접 기록·프로젝트를 보고, 그 안에서 질문한다.
 * 배포 사이트에서는 백엔드와 중계가 모두 막혀 있어 "로컬 전용" 안내만 보인다.
 */
import * as React from "react";
import { BookUser, Eye, EyeOff, ExternalLink, Lock, MessageSquareText, Search } from "lucide-react";
import { Badge, Callout, Card, Chip, Empty, Input, PageHeader, Skeleton } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { api, BackendError, wakeBackend } from "@/features/backend/client";
import { cn } from "@/lib/utils";

type Kind = "resume" | "interview" | "project";
const KIND_LABEL: Record<Kind, string> = { resume: "경력기술서", interview: "면접 기록", project: "프로젝트" };

interface NoteDoc {
  id: string; kind: Kind; title: string; edited: string; company: string; role: string;
  interview_1: string; interview_2: string; url: string; paragraphs: number; hidden: boolean;
}
interface NoteHit { ref: string; title: string; text: string; score: number; kind: Kind; doc_id: string }
interface AskResult { answer: string | null; refs: string[]; evidence: NoteHit[]; ai: boolean }

const EXAMPLES = ["SQL을 실제로 쓴 경험은?", "면접에서 아쉬웠던 답변은?", "광고 성과를 수치로 보여 준 사례", "지원 동기를 어떻게 말했지?"];

export default function NotionNotesPage() {
  const [docs, setDocs] = React.useState<NoteDoc[] | null>(null);
  const [hasModel, setHasModel] = React.useState(false);
  const [blocked, setBlocked] = React.useState<string>("");
  const [kind, setKind] = React.useState<Kind | "all">("all");
  const [openId, setOpenId] = React.useState<string>("");
  const [openText, setOpenText] = React.useState<string>("");
  const [question, setQuestion] = React.useState("");
  const [asking, setAsking] = React.useState(false);
  const [result, setResult] = React.useState<AskResult | null>(null);
  const [error, setError] = React.useState("");
  const [showHidden, setShowHidden] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    (async () => {
      try {
        await wakeBackend();
        const body = await api<{ documents: NoteDoc[]; has_model: boolean }>("private/notes");
        setDocs(body.documents);
        setHasModel(body.has_model);
      } catch (e) {
        setBlocked(e instanceof BackendError && e.status === 404 ? "local" : e instanceof Error ? e.message : "불러오지 못했어요.");
      }
    })();
  }, []);

  async function open(id: string) {
    if (openId === id) { setOpenId(""); return; }
    setOpenId(id);
    setOpenText("");
    try {
      const doc = await api<{ text: string }>(`private/notes/${id}`);
      setOpenText(doc.text.replace(/^---[\s\S]*?---\s*/, ""));
    } catch {
      setOpenText("자료를 열지 못했어요.");
    }
  }

  /** 숨기기·보이기. 숨긴 자료는 검색·질문·대시보드에 쓰지 않는다(발표 때 보여 줄 것만 고르기). */
  async function setHidden(ids: string[], hidden: boolean) {
    if (!ids.length || saving) return;
    setSaving(true);
    try {
      const body = await api<{ hidden: string[] }>("private/hidden", { method: "POST", body: { ids, hidden } });
      const off = new Set(body.hidden);
      setDocs((current) => current?.map((doc) => ({ ...doc, hidden: off.has(doc.id) })) ?? null);
      setResult(null);
      if (hidden && ids.includes(openId)) setOpenId("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "저장하지 못했어요.");
    } finally {
      setSaving(false);
    }
  }

  async function ask(text: string) {
    const q = text.trim();
    if (!q || asking) return;
    setQuestion(q);
    setAsking(true);
    setError("");
    try {
      setResult(await api<AskResult>("private/ask", { method: "POST", body: { question: q, kinds: kind === "all" ? [] : [kind] } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "답을 만들지 못했어요.");
    } finally {
      setAsking(false);
    }
  }

  const header = (
    <PageHeader
      eyebrow={<Badge tone="warning"><Lock /> 로컬 전용 · 실제 자료</Badge>}
      title="내 노션 자료"
      desc="노션의 실제 경력기술서·면접 기록·프로젝트를 모아 보고, 그 안에서 물어볼 수 있어요. 이 자료는 내 컴퓨터에만 있고 배포 사이트·GitHub에는 올라가지 않아요."
    />
  );

  if (blocked) {
    return (
      <div className="space-y-6">
        {header}
        {blocked === "local" ? (
          <Empty
            icon={<Lock />}
            title="내 노션 자료는 로컬에서만 볼 수 있어요"
            desc="실제 경력 자료는 튜터 규칙에 따라 배포 사이트에 올리지 않아요. 로컬에서 보려면 아래 순서대로 켜 주세요."
          >
            <ol className="mx-auto mt-4 max-w-md list-decimal space-y-1 pl-5 text-left text-[13px] text-muted">
              <li>backend 폴더에서 <code>.venv\Scripts\python scripts\import_notion.py</code></li>
              <li><code>backend/.env</code>에 <code>PRIVATE_NOTES=true</code> 추가</li>
              <li>백엔드와 <code>npm run dev</code>를 다시 켜고 이 화면 새로고침</li>
            </ol>
          </Empty>
        ) : (
          <Callout tone="error" title="불러오지 못했어요">{blocked}</Callout>
        )}
      </div>
    );
  }

  const visible = (docs ?? []).filter((doc) => !doc.hidden);
  const hiddenCount = (docs?.length ?? 0) - visible.length;
  const counts = visible.reduce<Record<string, number>>((acc, doc) => ({ ...acc, [doc.kind]: (acc[doc.kind] ?? 0) + 1 }), {});
  const inKind = (docs ?? []).filter((doc) => kind === "all" || doc.kind === kind);
  const shown = inKind.filter((doc) => showHidden || !doc.hidden);
  const titleOf = (docId: string) => docs?.find((doc) => doc.id === docId)?.title ?? docId;

  return (
    <div className="space-y-6">
      {header}

      <Card className="p-5">
        <div className="flex items-center gap-2 text-[15px] font-semibold"><MessageSquareText className="size-4 text-primary" /> 내 경력 물어보기</div>
        <p className="mt-1 text-[12px] text-muted">
          {docs && (hasModel ? "AI가 내 자료에서 찾은 문단만 보고 답해요. 없는 경력은 지어내지 않아요. " : "지금은 모델이 꺼져 있어 관련 문단만 찾아 보여 줘요. backend/.env에 MODEL을 넣으면 AI가 답을 정리해요. ")}
          LangSmith에는 기록하지 않아요.
        </p>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(question); }}>
          <Input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={300} placeholder="예: 면접에서 아쉬웠던 답변은?" aria-label="질문" />
          <Button type="submit" loading={asking} disabled={!question.trim()}><Search className="size-4" /> 찾기</Button>
        </form>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {EXAMPLES.map((q) => <Chip key={q} onClick={() => ask(q)}>{q}</Chip>)}
        </div>
        {error && <Callout tone="error" className="mt-3">{error}</Callout>}
        {result && (
          <div className="mt-4 space-y-3">
            {result.answer ? (
              <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-[14px] leading-6 whitespace-pre-line">{result.answer}</div>
            ) : (
              <p className="text-[13px] text-muted">{result.evidence.length ? "관련 문단을 찾았어요." : "자료에서 찾지 못했어요. 다른 낱말로 물어보세요."}</p>
            )}
            {result.evidence.map((hit) => (
              <button key={hit.ref} onClick={() => open(hit.doc_id)} className={cn("block w-full rounded-lg border p-3 text-left text-[13px] hover:bg-surface-2", result.refs.includes(hit.ref) ? "border-primary/40" : "border-border")}>
                <div className="mb-1 flex items-center gap-2 text-[12px] text-muted">
                  <Badge tone={hit.kind === "interview" ? "warning" : hit.kind === "project" ? "info" : "primary"}>{KIND_LABEL[hit.kind]}</Badge>
                  <span className="truncate">{titleOf(hit.doc_id)}</span>
                  {result.refs.includes(hit.ref) && <span className="ml-auto shrink-0 text-primary">답에 사용</span>}
                </div>
                <div className="line-clamp-3 leading-5">{hit.text}</div>
              </button>
            ))}
          </div>
        )}
      </Card>

      <div className="flex flex-wrap items-center gap-1.5">
        <Chip active={kind === "all"} onClick={() => setKind("all")}>전체 {docs ? visible.length : ""}</Chip>
        {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
          <Chip key={k} active={kind === k} onClick={() => setKind(k)}>{KIND_LABEL[k]} {counts[k] ?? 0}</Chip>
        ))}
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <Button size="xs" variant="secondary" onClick={() => setShowHidden((v) => !v)} aria-pressed={showHidden}>
            {showHidden ? <EyeOff /> : <Eye />}{showHidden ? "숨긴 자료 감추기" : `숨긴 자료 보기 ${hiddenCount}`}
          </Button>
          <Button size="xs" variant="secondary" disabled={saving || inKind.every((doc) => doc.hidden)} onClick={() => setHidden(inKind.map((doc) => doc.id), true)}><EyeOff />이 목록 모두 숨기기</Button>
          <Button size="xs" variant="secondary" disabled={saving || inKind.every((doc) => !doc.hidden)} onClick={() => setHidden(inKind.map((doc) => doc.id), false)}><Eye />모두 보이기</Button>
        </div>
      </div>
      {hiddenCount > 0 && <p className="-mt-3 text-[12px] text-muted">숨긴 자료 {hiddenCount}개는 검색·질문·대시보드에 쓰지 않아요. 노션에서 다시 가져와도 숨김은 그대로예요.</p>}

      {!docs ? (
        <div className="grid gap-3 md:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
      ) : shown.length === 0 ? (
        <Empty icon={<BookUser />} title={inKind.length ? "모두 숨겨 두었어요" : "가져온 자료가 없어요"} desc={inKind.length ? "'숨긴 자료 보기'를 눌러 다시 보이게 할 수 있어요." : "scripts/import_notion.py를 실행해 노션 자료를 가져와 주세요."} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {shown.map((doc) => (
            <Card key={doc.id} className={cn("relative p-4", openId === doc.id && "md:col-span-2", doc.hidden && "border-dashed opacity-55")}>
              <button
                onClick={() => setHidden([doc.id], !doc.hidden)}
                disabled={saving}
                className="absolute top-3 right-3 rounded-md p-1.5 text-muted hover:bg-surface-2 hover:text-fg"
                aria-label={doc.hidden ? `${doc.title} 보이기` : `${doc.title} 숨기기`}
                title={doc.hidden ? "다시 보이기" : "숨기기 (검색·질문·대시보드에서 빠져요)"}
              >
                {doc.hidden ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
              <button onClick={() => open(doc.id)} className="flex w-full items-start gap-3 pr-8 text-left" aria-expanded={openId === doc.id}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Badge tone={doc.kind === "interview" ? "warning" : doc.kind === "project" ? "info" : "primary"}>{KIND_LABEL[doc.kind]}</Badge>
                    <span className="truncate text-[14px] font-semibold">{doc.title}</span>
                    {doc.hidden && <Badge size="sm">숨김</Badge>}
                  </div>
                  <div className="mt-1 text-[12px] text-muted">
                    {[doc.role, doc.interview_1 && `1차 면접 ${doc.interview_1}`, doc.interview_2 && `2차 면접 ${doc.interview_2}`, `수정 ${doc.edited}`, `조각 ${doc.paragraphs}개`].filter(Boolean).join(" · ")}
                  </div>
                </div>
              </button>
              {openId === doc.id && (
                <div className="mt-3 border-t border-border pt-3">
                  {doc.url && <a href={doc.url} target="_blank" rel="noreferrer" className="mb-2 inline-flex items-center gap-1 text-[12px] text-primary hover:underline">노션에서 열기 <ExternalLink className="size-3" /></a>}
                  {openText ? <pre className="max-h-[480px] overflow-auto text-[13px] leading-6 whitespace-pre-wrap font-sans">{openText}</pre> : <Skeleton className="h-32" />}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
