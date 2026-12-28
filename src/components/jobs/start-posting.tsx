"use client";
/**
 * 메일로 온 공고 하나로 준비를 시작하는 두 가지 방법. 홈의 창과 메일에서 고른 공고 화면(mail-pick-screen.tsx)이 같이 쓴다.
 * - 공고 글 넣기: 어느 공고인지 이미 알고 있어서, 글만 붙여 넣으면 바로 분석된 화면이 열린다
 * - 경력기술서부터 쓰기: 공고 글이 없어도 메일에 적힌 것과 내 경험으로 맞는 프로젝트를 골라 둔다
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, PenLine } from "lucide-react";
import { AnalyzeInput } from "@/components/dashboard/analyze-input";
import { MailAnchor } from "@/components/jobs/mail-anchor";
import { PostingStages } from "@/components/journey/my-posting";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { mailLabel, nameOf, type MailPick, type MailPosting } from "@/features/backend/mails";
import { briefRecord, myPostingFor, postingLabel, putRecord, recordOf, withRecord } from "@/features/my-posting";
import { cn } from "@/lib/utils";
import { useData, useUserData } from "@/stores/data";

/** source: 메일을 보낸 채용 사이트, mail: 그 메일을 여는 주소 */
export interface MailJob { posting: MailPosting; source: string; mail: string }

/** reasons: 메일과 비교할 때 맞았던 점. 거기 나온 내 프로젝트를 맨 앞에 넣어 둔다 */
export function StartSheet({ job, reasons, variant = "primary" }: { job: MailJob; reasons?: MailPick["reasons"]; variant?: "primary" | "secondary" }) {
  const router = useRouter(), { d } = useUserData(), update = useData((s) => s.update);
  const old = recordOf(d.jobHistory, job.posting);
  const start = () => {
    const rec = old ?? briefRecord(d, job.posting, job.source, reasons);
    // 나중에 메뉴에서 경력기술서를 열어도 이 공고가 이어지게 고른 공고로 기억한다
    update((dd) => ({ ...(old ? {} : putRecord(dd, rec)), careerTarget: `record:${rec.id}` }));
    router.push(withRecord("/studio/resume/write", rec.id));
  };
  return <Button size={variant === "primary" ? "md" : "sm"} variant={variant} onClick={start}><PenLine />{old ? "경력기술서 이어 쓰기" : "경력기술서 쓰기"}</Button>;
}

export function PostingSteps({ job: { posting, source, mail } }: { job: MailJob }) {
  return (
    <ol className="space-y-4 text-[14px]">
      <li className="flex gap-3"><Num n={1} /><div className="min-w-0 flex-1">
        <p>공고를 열고 공고 글을 복사하세요. 글이 그림으로 되어 있으면 화면을 캡처하거나 PDF로 저장해도 돼요.</p>
        <MailAnchor href={posting.link ?? mail} className={cn(buttonVariants({ size: "sm", variant: "secondary" }), "mt-2")}><ExternalLink />{posting.link ? `${source}에서 공고 열기` : mailLabel(mail)}</MailAnchor>
      </div></li>
      <li className="flex gap-3"><Num n={2} /><div className="min-w-0 flex-1">
        <p className="mb-2">여기에 붙여넣고 화살표를 누르세요. 바로 분석된 화면이 열려요.</p>
        <AnalyzeInput about={{ label: postingLabel(posting), source: posting.link ? { source, url: posting.link, company: posting.company } : undefined }} />
      </div></li>
    </ol>
  );
}
const Num = ({ n }: { n: number }) => <span className="num flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-surface text-[12px] font-semibold text-primary">{n}</span>;

/** 홈의 '공고 글 넣기'. 이미 글을 넣은 공고면 이어서 할 단계를 보여 준다 */
export function AddPostingDialog({ job, onClose }: { job: MailJob | null; onClose: () => void }) {
  const { d } = useUserData();
  const record = job ? recordOf(d.jobHistory, job.posting) : undefined;
  const my = record && !record.brief ? myPostingFor(d, record.id) : undefined;
  return (
    <Dialog open={!!job} onOpenChange={(open) => { if (!open) onClose(); }}>
      {job && (
        <DialogContent size="lg" title={nameOf(job.posting)} desc={my ? "이 공고는 이미 분석했어요. 하던 단계부터 이어 가세요." : `${job.source}의 공고 글은 저절로 가져올 수 없어요. 한 번만 넣어 주시면 요건 하나하나를 내 경력과 비교해 드려요.`}>
          {my ? <PostingStages my={my} /> : (
            <>
              <PostingSteps job={job} />
              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-4 text-[13px]">
                <span className="min-w-0 flex-1 basis-[240px] text-fg-2">공고 글은 나중에 넣어도 돼요. 메일에 적힌 것만 보고 맞는 내 프로젝트를 골라 둘게요.</span>
                <StartSheet job={job} variant="secondary" />
              </div>
            </>
          )}
        </DialogContent>
      )}
    </Dialog>
  );
}
