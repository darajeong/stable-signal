"use client";
/**
 * 공고(JD) 직접 넣기: 채용 페이지 URL 또는 본문. 자기소개서·경력기술서 화면이 함께 쓴다.
 */
import * as React from "react";
import { CloudDownload, Link2, Link2Off } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { Textarea } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { isUrlOnly } from "@/components/dashboard/analyze-input";
import { parseJD } from "@/features/analysis";
import { parseJobUrl, type ImportedJob } from "@/features/job-import/parse";
import { cn } from "@/lib/utils";
import { compLabel } from "@/mocks/competencies";
import { ROLES } from "@/mocks/roles";
import { toast } from "sonner";

/** '퍼포먼스 마케터 (경력 5년 이상)'처럼 괄호 속 조건은 직무 이름에서 뺀다. 직무를 못 찾았으면 undefined */
export const cleanJdTitle = (title: string) => title === "직접 입력한 채용공고" ? undefined : title.replace(/\s*[(\[（][^)\]）]*[)\]）]\s*/g, " ").trim() || title;

export function JdDialog({ open, onOpenChange, initial, onApply }: { open: boolean; onOpenChange: (v: boolean) => void; initial: string; onApply: (text: string) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <JdBody initial={initial} onClose={() => onOpenChange(false)} onApply={onApply} />}
    </Dialog>
  );
}
function JdBody({ initial, onClose, onApply }: { initial: string; onClose: () => void; onApply: (text: string) => void }) {
  const [text, setText] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);
  const [source, setSource] = React.useState<string | null>(null);
  // 공고 직접 분석과 같은 규칙: Greenhouse·Lever·Ashby·SmartRecruiters 채용 페이지 URL은 본문을 불러오고, 그 밖의 URL은 본문을 붙여넣어 달라고 한다
  const urlOnly = !!text.trim() && isUrlOnly(text);
  const importable = urlOnly && !/\s/.test(text.trim()) && !!parseJobUrl(text);
  const pj = !urlOnly && text.trim().length > 20 ? parseJD(text) : null;
  const onImport = async () => {
    if (busy || !importable) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/job-import?url=${encodeURIComponent(text.trim())}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(data.detail ?? "공고를 불러오지 못했어요.", { description: "링크를 열어 공고 본문을 복사해 붙여넣어 주세요." }); return; }
      const job = data as ImportedJob;
      setText(job.text);
      setSource(`${job.source} · ${job.company}`);
      toast.success(`${job.company} · ${job.title}`, { description: `${job.source} 공개 API에서 실제 공고를 불러왔어요.` });
    } catch {
      toast.error("공고를 불러오지 못했어요.", { description: "링크를 열어 공고 본문을 복사해 붙여넣어 주세요." });
    } finally { setBusy(false); }
  };
  return (
    <DialogContent title="공고(JD) 넣기" desc="채용 페이지 URL이나 공고 본문을 붙여넣으면 회사·직무·자격 요건을 알아내서 경험 추천과 초안에 써요." size="lg"
      footer={<><Button variant="ghost" size="sm" onClick={onClose}>취소</Button>
        {importable ? <Button size="sm" loading={busy} onClick={() => void onImport()}><CloudDownload />공고 불러오기</Button>
          : <Button size="sm" disabled={!pj} onClick={() => { onApply(text); onClose(); }}>이 공고로 쓰기</Button>}</>}>
      <div className="space-y-3">
        <p className={cn("flex items-start gap-1.5 text-[13px]", importable || source ? "text-primary" : urlOnly ? "text-warning" : "text-fg-2")} aria-live="polite">
          {importable || source ? <Link2 className="mt-0.5 size-4 shrink-0" /> : <Link2Off className="mt-0.5 size-4 shrink-0" />}
          {source ? `${source} 공개 API에서 불러온 실제 공고예요. 내용을 확인하고 '이 공고로 쓰기'를 눌러 주세요.`
            : importable ? "Greenhouse·Lever·Ashby·SmartRecruiters 채용 페이지예요. '공고 불러오기'를 누르면 본문을 가져와요."
              : urlOnly ? "이 사이트는 아직 URL로 불러올 수 없어요. 링크를 열어 공고 본문을 복사해 붙여넣어 주세요."
                : "URL은 Greenhouse·Lever·Ashby·SmartRecruiters 채용 페이지만 불러올 수 있어요. 그 밖의 공고는 본문을 붙여넣어 주세요."}
        </p>
        <Textarea rows={12} value={text} onChange={(e) => { setText(e.target.value); if (!e.target.value.trim()) setSource(null); }} autoFocus aria-label="공고 URL 또는 본문" className="resize-none" disabled={busy}
          placeholder={"채용 페이지 URL이나 공고 본문을 붙여넣어 주세요.\n\n예:\n[회사] 가나다전자\n[포지션] 플랫폼 제휴마케팅\n주요 업무\n- 콘텐츠 제휴 프로모션 기획\n자격 요건\n- 제휴마케팅 경력 5년 이상"} />
        {pj && (
          <div className="rounded-[10px] bg-surface-2 p-3 text-[13px]">
            <div className="font-semibold">이렇게 알아들었어요</div>
            <div className="mt-1 grid gap-0.5 text-fg-2">
              <span>회사: {pj.companyName ?? <span className="text-muted">찾지 못함 (직접 적어 주세요)</span>}</span>
              <span>직무: {pj.title !== "직접 입력한 채용공고" ? pj.title : <span className="text-muted">찾지 못함</span>} · {ROLES[pj.roleKey].name}</span>
              <span>필수 요건 {pj.required.length}개 · 우대 {pj.preferred.length}개{pj.detected.length ? ` · ${pj.detected.slice(0, 3).map((c) => compLabel(c.key)).join(", ")}` : ""}</span>
            </div>
          </div>
        )}
      </div>
    </DialogContent>
  );
}
