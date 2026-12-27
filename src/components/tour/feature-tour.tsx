"use client";
/**
 * 기능 안내 창 (12/28 다라가 정함). 가입할 때 이름과 상황만 묻고, 나머지 질문 대신 무엇을 할 수 있고 어디를 켜 두어야 하는지 보여 준다.
 * 가입을 마치면 저절로 열리고, 사용자 메뉴의 '기능 안내'에서 언제든 다시 연다. 화면을 옮겨 다니지 않고 창 안에서 넘긴다.
 */
import * as React from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BellRing, ChevronRight, FileUp, Target } from "lucide-react";
import { Sig } from "@/components/brand/sig";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { useUI } from "@/stores/ui";
import { cn } from "@/lib/utils";
import { AlertsPicture, ApplicationsPicture, CompanyPicture, InterviewPicture, JobsPicture, MaterialsPicture, ResumePicture } from "./pictures";

interface Step { where: string; title: string; how: React.ReactNode[]; note?: string; Picture: () => React.ReactNode }
export const TOUR: Step[] = [
  { where: "환경설정 › 알림", title: "메일 속 공고와 면접 소식을 슬랙으로 알려 드려요", Picture: AlertsPicture,
    how: [<>Slack에서 <b>내 슬랙 연결</b>을 눌러요.</>, <>채용 사이트 소식의 <b>Gmail</b>을 켜요. 네이버 메일도 돼요.</>, <>맨 위 <b>슬랙으로 받기</b>가 켜져 있는지 봐요. 마감, 새 공고, 면접 전날 소식이 저절로 와요.</>],
    note: "미리 켜 두어야 알림이 와요. 온 알림은 시그 레이더에 모여요." },
  { where: "MY 커리어 › 내 경험", title: "가진 자료를 넣으면 경험을 대신 정리해요", Picture: MaterialsPicture,
    how: ["이력서나 포트폴리오를 PDF나 Word로 올려요.", "노션과 깃허브는 링크만 붙여넣어요. 노션은 처음에 한 번 연결해요.", "프로젝트마다 기간, 핵심성과, 담당 역할, 기술로 저절로 나뉘어요."] },
  { where: "직무 탐색 › 공고 검색", title: "나에게 맞는 공고만 골라 봐요", Picture: JobsPicture,
    how: [<><b>내 추천 직무만</b>을 누르면 내 경험과 어울리는 공고만 남아요.</>, "공고를 2개부터 나란히 비교해요.", "종을 켜 두면 공고가 바뀌거나 마감될 때 알려 드려요."] },
  { where: "기업 분석", title: "가고 싶은 회사를 미리 살펴봐요", Picture: CompanyPicture,
    how: ["목록에 없는 회사도 이름으로 찾아요.", "5년 매출과 이익을 한눈에 봐요. 금융감독원 DART의 숫자예요.", "강점, 약점, 최근 공시, 면접에서 꺼낼 이야기를 정리해 드려요."] },
  { where: "지원서 작성 › 경력기술서", title: "내 경험으로 경력기술서를 써요", Picture: ResumePicture,
    how: ["낼 공고를 골라요. 고르지 않아도 쓸 수 있어요.", "공고가 찾는 경험이 먼저 보이게 AI가 다듬어요. 하지 않은 일은 넣지 않아요.", "글을 누르면 바로 고치고, PDF·Word·노션으로 내보내요."] },
  { where: "면접 준비 › AI 모의 면접", title: "AI 면접관과 실전처럼 연습해요", Picture: InterviewPicture,
    how: ["면접관과 난이도를 골라요.", "말이나 글로 답해요.", "답을 듣고 꼬리 질문과 피드백을 드려요."] },
  { where: "지원 관리 › 지원 현황", title: "지원한 곳을 한곳에서 챙겨요", Picture: ApplicationsPicture,
    how: ["지원 준비부터 합격까지, 카드를 끌어서 옮겨요.", "공고별 지원 준비에는 시그가 메일에서 고른 공고와 쓰고 있는 공고가 모여요."] },
];
const TODO = [
  { href: "/career/experience", icon: FileUp, title: "자료 넣기", desc: "PDF, 깃허브, 노션. 하나만 넣어도 시작할 수 있어요." },
  { href: "/settings#slack", icon: BellRing, title: "슬랙과 메일 연결하기", desc: "켜 두어야 공고와 면접 알림이 와요." },
  { href: "/career/profile#prefs", icon: Target, title: "희망 조건 적기", desc: "희망 직무와 지역을 적으면 공고를 더 잘 골라요." },
];

export function FeatureTour() {
  const open = useUI((s) => s.tourOpen), setOpen = useUI((s) => s.setTour);
  return <Dialog open={open} onOpenChange={setOpen}>{open && <Tour onClose={() => setOpen(false)} />}</Dialog>;
}

function Tour({ onClose }: { onClose: () => void }) {
  const [at, setAt] = React.useState(0);
  const step = TOUR[at] as Step | undefined, count = TOUR.length + 1; // 마지막 장은 지금 해 둘 일
  return (
    <DialogContent
      title={step ? step.title : "먼저 이것부터 해 두면 좋아요"}
      desc={step ? step.where : "하나씩 해도 되고, 나중에 해도 돼요."}
      footer={
        <div className="flex w-full items-center gap-2">
          <span className="flex items-center gap-1.5" role="img" aria-label={`${count}장 가운데 ${at + 1}장`}>{Array.from({ length: count }, (_, i) => <span key={i} className={cn("h-1.5 rounded-full transition-all", i === at ? "w-4 bg-primary" : "w-1.5 bg-border-strong")} />)}</span>
          <span className="ml-auto flex gap-2">
            {at > 0 && <Button variant="secondary" onClick={() => setAt(at - 1)}><ArrowLeft />이전</Button>}
            {step ? <Button onClick={() => setAt(at + 1)}>다음<ArrowRight /></Button> : <Button onClick={onClose}>시작하기</Button>}
          </span>
        </div>
      }>
      {/* 장마다 높이가 달라도 단추 자리가 움직이지 않게 한다 */}
      <div key={at} className="animate-fade-in sm:min-h-[388px]">
        {step ? <>
          <div aria-hidden className="flex min-h-[196px] items-center rounded-[12px] bg-surface-2 px-6 py-5 select-none"><div className="mx-auto w-full max-w-[400px]"><step.Picture /></div></div>
          <ol className="mt-4 space-y-2.5">
            {step.how.map((text, i) => <li key={i} className="flex gap-2.5 text-[14px] leading-relaxed"><span className="num mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-white">{i + 1}</span><span className="min-w-0 [&_b]:font-semibold">{text}</span></li>)}
          </ol>
          {step.note && <p className="mt-3 text-[13px] text-fg-2">{step.note}</p>}
        </> : <>
          <div className="flex justify-center py-3"><Sig size={72} mood="cheer" animate /></div>
          <ul className="mt-2 space-y-2">
            {TODO.map(({ href, icon: Icon, title, desc }) => (
              <li key={href}><Link href={href} onClick={onClose} className="flex items-center gap-3 rounded-[12px] border border-border p-4 transition hover:border-primary hover:bg-primary-surface">
                <Icon className="size-5 shrink-0 text-primary" aria-hidden /><span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold">{title}</span><span className="mt-0.5 block text-[13px] text-muted">{desc}</span></span><ChevronRight className="size-[18px] shrink-0 text-muted" aria-hidden />
              </Link></li>
            ))}
          </ul>
          <p className="mt-4 text-center text-[12.5px] text-muted">이 안내는 오른쪽 위 내 사진 › 기능 안내에서 다시 볼 수 있어요.</p>
        </>}
      </div>
    </DialogContent>
  );
}
