"use client";
/** 메일 속 공고 고르기 켜기. 경력은 이 브라우저에만 있어서, 무엇을 맡기는지 보여 주고 동의를 받은 뒤에 켠다. 홈과 환경설정이 같은 창을 쓴다 */
import * as React from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { canPick, pickProfile, startPicking } from "@/features/backend/mail-pick";
import { mailsKey } from "@/features/backend/mails";
import { useUserData } from "@/stores/data";

export function PickConsent({ account, slack, open, onOpenChange }: { account: string; /** 내 슬랙을 연결했는지 */ slack: boolean; open: boolean; onOpenChange: (v: boolean) => void }) {
  const client = useQueryClient();
  const { d } = useUserData();
  const [busy, setBusy] = React.useState(false);
  const profile = pickProfile(d);
  const enough = canPick(profile);
  const start = async () => {
    setBusy(true);
    try {
      client.setQueryData(mailsKey(account), await startPicking(account, profile));
      onOpenChange(false);
      toast.success("공고 고르기를 켰어요.", { description: `이미 온 메일부터 비교하고 있어요. 1~2분쯤 걸려요.${slack ? " 가장 최근에 고른 공고 하나를 내 슬랙으로 보내 드려요." : ""}` });
    } catch (e) {
      toast.error("켜지 못했어요.", { description: e instanceof Error ? e.message : undefined });
    } finally { setBusy(false); }
  };
  const counts = ([["경험", profile.experiences.length], ["보유 기술", profile.skills.length], ["희망 직무", profile.roles.length], ["희망 지역·근무 형태", profile.places.length + profile.styles.length]] as const).filter(([, n]) => n > 0);
  const missing = [!profile.roles.length && "희망 직무", profile.years === null && "총 경력"].filter(Boolean).join("와 ");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {!enough ? (
        <DialogContent size="sm" title="먼저 내 경험을 넣어 주세요" desc="메일 속 공고를 ‘내 경험’에 저장한 프로젝트와 비교해요."
          footer={<><Button variant="ghost" onClick={() => onOpenChange(false)}>나중에</Button><Link href="/career/experience" className={buttonVariants()}>내 경험으로 가기</Link></>}>
          <div className="space-y-2 text-[13px] leading-relaxed text-fg-2">
            <p>{d.projects.length ? "저장한 프로젝트를 모두 숨겨 두었어요. 내 경험에서 비교에 쓸 프로젝트의 체크를 풀어 주세요." : "이 계정에는 아직 저장한 경험이 없어요. 이력서나 포트폴리오를 PDF나 Word로 올리면 AI가 프로젝트로 정리해요."}</p>
            <p>채용 사이트에 설정해 둔 조건은 다시 적지 않아도 돼요. 희망 직무는 적어 두면 더 잘 골라요.</p>
            {!d.projects.length && <p className="text-muted">경험은 넣은 브라우저에만 저장돼요. 다른 기기에 있으면 그 기기의 내 경험에서 ‘계정에 저장하기’를 눌러 주세요.</p>}
          </div>
        </DialogContent>
      ) : (
        <DialogContent title="경력 요약을 맡기고 켤까요?" desc="메일은 이 사이트를 닫아 둔 사이에도 와요. 그때 비교하려면 경력 요약이 서버에 있어야 해요."
          footer={<><Button variant="ghost" onClick={() => onOpenChange(false)}>취소</Button><Button disabled={busy} loading={busy} onClick={() => void start()}>동의하고 켜기</Button></>}>
          <dl className="space-y-4 text-[13px] leading-relaxed">
            <div><dt className="font-semibold">맡기는 것</dt>
              <dd className="mt-1.5 flex flex-wrap gap-1.5">{counts.map(([name, n]) => <span key={name} className="rounded-full bg-surface-2 px-2.5 py-1">{name} <b className="num font-semibold">{n}</b></span>)}{profile.years !== null && <span className="rounded-full bg-surface-2 px-2.5 py-1">총 경력 <b className="num font-semibold">{profile.years}년</b></span>}</dd>
              <dd className="mt-1.5 text-fg-2">경험은 이름과 한 일, 성과만 800자까지 보내요.</dd>
              {missing && <dd className="mt-1 text-fg-2">{missing}도 적어 두면 안 맞는 공고를 더 잘 걸러요. 안 적어도 켤 수 있어요. <Link href="/career/profile" className="font-medium text-primary hover:underline">적으러 가기</Link></dd>}</div>
            <div><dt className="font-semibold">맡기지 않는 것</dt><dd className="mt-1 text-fg-2">이름, 연락처, 연봉, 다닌 회사 이름 칸, 올린 파일은 보내지 않아요. 경험 글 안에 직접 적은 회사 이름은 함께 가요.</dd></div>
            <div><dt className="font-semibold">어떻게 쓰나요</dt><dd className="mt-1 text-fg-2">잠가서 저장하고, 메일이 오면 메일 속 공고와 함께 AI(OpenAI)가 비교하는 데만 써요. 내용을 고치면 이 브라우저가 다시 맡겨요.</dd></div>
            <div><dt className="font-semibold">어디로 알려 주나요</dt><dd className="mt-1 text-fg-2">{slack ? "메일 한 통마다 고른 공고 하나를 내 슬랙과 ‘공고별 지원 준비’에서 볼 수 있어요." : "아직 슬랙을 연결하지 않아서 ‘공고별 지원 준비’에서만 볼 수 있어요. 환경설정 › 알림에서 내 슬랙을 연결하면 슬랙으로도 와요."}</dd></div>
            <div><dt className="font-semibold">언제 지우나요</dt><dd className="mt-1 text-fg-2">환경설정 › 알림에서 끄거나, 메일 읽기를 모두 끄거나, 계정을 지우면 바로 지워요.</dd></div>
          </dl>
          {!profile.experiences.length && <p role="status" className="mt-4 text-[13px] text-warning">저장한 경험이 없어서 희망 조건만으로 비교해요. <Link href="/career/experience" className="font-medium underline">내 경험 넣기</Link></p>}
        </DialogContent>
      )}
    </Dialog>
  );
}
