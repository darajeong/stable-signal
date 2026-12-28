"use client";
/**
 * 기능 안내 창 (12/28 다라가 정함). 가입할 때 이름과 상황만 묻고, 나머지 질문 대신 무엇을 할 수 있고 어디를 켜 두어야 하는지 보여 준다.
 * 가입을 마치면 저절로 열리고, 사용자 메뉴의 '기능 안내'에서 언제든 다시 연다. 이 순서대로 보라고 제목에 번호를 붙였다.
 * 위의 자리 이름(환경설정 › 연동과 알림)이나 그림을 누르면 그 화면으로 간다. 그렇게 나갔다가 다시 열면 보던 장부터 이어진다.
 */
import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BellRing, ChevronRight, FileUp, Target } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { useUI } from "@/stores/ui";
import { cn } from "@/lib/utils";
import type { PictureName } from "./pictures";

const Picture = dynamic(() => import("./pictures").then((m) => m.Picture), { ssr: false });

interface Step { where: string; href: string; title: string; how: React.ReactNode[]; note?: string; picture: PictureName }
export const TOUR: Step[] = [
  { where: "환경설정 › 연동과 알림", href: "/settings#channels", title: "메일 속 공고와 면접 소식을 슬랙으로 알려 드려요", picture: "alerts",
    how: [<>Slack에서 <b>내 슬랙 연결</b>을 눌러요.</>, <>채용 사이트 소식의 <b>Gmail</b>을 켜요. 네이버 메일도 돼요.</>, <>저절로 오는 알림의 <b>슬랙으로 받기</b>가 켜져 있는지 봐요. 마감, 새 공고, 면접 전날 소식이 저절로 와요.</>],
    note: "미리 켜 두어야 알림이 와요. 온 알림은 오른쪽 위 종을 누르면 모여 있어요." },
  { where: "MY 커리어 › 내 경험", href: "/career/experience", title: "가진 자료를 넣으면 경험을 대신 정리해요", picture: "materials",
    how: ["이력서나 포트폴리오를 PDF나 Word로 올려요.", "노션과 깃허브는 링크만 붙여넣어요. 노션은 처음에 한 번 연결해요.", "프로젝트마다 기간, 핵심성과, 담당 역할, 기술로 저절로 나뉘어요."] },
  { where: "직무 탐색 › 공고 검색", href: "/jobs", title: "나에게 맞는 공고만 골라 봐요", picture: "jobs",
    how: [<><b>내 추천 직무만</b>을 누르면 내 경험과 어울리는 공고만 남아요.</>, "공고를 2개부터 나란히 비교해요.", "종을 켜 두면 공고가 바뀌거나 마감될 때 알려 드려요."] },
  { where: "기업 분석 › 기업 검색", href: "/companies", title: "가고 싶은 회사를 미리 살펴봐요", picture: "company",
    how: ["목록에 없는 회사도 이름으로 찾아요.", "5년 매출과 이익을 한눈에 봐요. 금융감독원 DART의 숫자예요.", "회사를 누르면 강점, 약점, 최근 공시, 면접에서 꺼낼 이야기를 정리해 드려요."] },
  { where: "지원서 작성 › 경력기술서", href: "/studio/resume/write", title: "내 경험으로 경력기술서를 써요", picture: "resume",
    how: ["낼 공고를 골라요. 고르지 않아도 쓸 수 있어요.", "공고가 찾는 경험이 먼저 보이게 AI가 다듬어요. 하지 않은 일은 넣지 않아요.", "글을 누르면 바로 고치고, PDF·Word·노션으로 내보내요."] },
  { where: "면접 준비 › AI 모의 면접", href: "/interview/practice", title: "AI 면접관과 실전처럼 연습해요", picture: "interview",
    how: ["면접관과 난이도를 고르고 시작해요.", "질문이 나오면 말이나 글로 답해요.", "답하면 AI가 꼬리 질문을 이어서 하고, 면접이 끝나면 질문마다 점수와 피드백을 드려요."] },
  { where: "지원 관리 › 지원 현황", href: "/applications", title: "지원한 곳을 한곳에서 챙겨요", picture: "applications",
    how: ["지원 준비부터 합격까지, 카드를 끌어서 옮겨요.", "공고별 지원 준비에는 시그가 메일에서 고른 공고와 쓰고 있는 공고가 모여요."] },
];
/** 여러 기능 가운데 핵심만 골랐다는 것을 장마다 알린다 (12/28 다라) */
export const TOUR_TITLE = `Stable Signal 핵심 기능 ${TOUR.length}가지`;
const TODO = [
  { href: "/career/experience", icon: FileUp, title: "자료 넣기", desc: "PDF, 깃허브, 노션. 하나만 넣어도 시작할 수 있어요." },
  { href: "/settings#slack", icon: BellRing, title: "슬랙과 메일 연결하기", desc: "켜 두어야 공고와 면접 알림이 와요." },
  { href: "/career/profile#prefs", icon: Target, title: "희망 조건 적기", desc: "희망 직무와 지역을 적으면 공고를 더 잘 골라요." },
];
const AGAIN = ["오른쪽 위 내 사진을 눌러요.", <><b>기능 안내</b>를 눌러요.</>];

export function FeatureTour() {
  const open = useUI((s) => s.tourOpen), setTour = useUI((s) => s.setTour), setAt = useUI((s) => s.setTourAt);
  const close = () => { setTour(false); setAt(0); };
  return <Dialog open={open} onOpenChange={(v) => { if (!v) close(); }}>{open && <Tour onClose={close} onLeave={() => setTour(false)} />}</Dialog>;
}

function Steps({ items }: { items: React.ReactNode[] }) {
  return <ol className="space-y-2.5">{items.map((text, i) => <li key={i} className="flex gap-2.5 text-[14px] leading-relaxed"><span className="num mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-fg">{i + 1}</span><span className="min-w-0 [&_b]:font-semibold">{text}</span></li>)}</ol>;
}
/** 장을 넘기면 맨 위부터 보이게 한다. 아래까지 내려 보고 다음을 누르면 새 장이 중간부터 보였다 */
const toTop = (el: HTMLDivElement | null) => { el?.parentElement?.scrollTo(0, 0); };
const FRAME = "relative overflow-hidden rounded-[12px] border border-border bg-bg p-4";

function Tour({ onClose, onLeave }: { onClose: () => void; onLeave: () => void }) {
  const at = useUI((s) => s.tourAt), setAt = useUI((s) => s.setTourAt);
  const step = TOUR[at] as Step | undefined, count = TOUR.length + 1; // 마지막 장은 지금 해 둘 일
  /** 안내에서 다른 화면으로 갈 때. 다시 여는 법을 알려 준다 */
  const leave = () => { onLeave(); toast("안내는 보던 곳부터 다시 볼 수 있어요.", { description: "오른쪽 위 내 사진 › 기능 안내를 눌러 주세요." }); };
  return (
    <DialogContent size="lg"
      title={<><span className="mb-1.5 block text-[16px] font-semibold tracking-normal text-primary">{step ? TOUR_TITLE : "시작하기 전에"}</span>{step ? `${at + 1}. ${step.title}` : "먼저 이것부터 해 두면 좋아요"}</>}
      desc={step ? <Link href={step.href} onClick={leave} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">{step.where} 바로 가기<ArrowRight className="size-3.5" aria-hidden /></Link> : "하나씩 해도 되고, 나중에 해도 돼요."}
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
      <div key={at} ref={toTop} className="animate-fade-in sm:min-h-[528px] [@media(max-height:839px)]:sm:min-h-[430px]">
        {step ? <>
          <div className={cn(FRAME, "min-h-[220px] transition hover:border-primary")}>
            <Picture name={step.picture} />
            <Link href={step.href} onClick={leave} tabIndex={-1} aria-hidden title={`${step.where} 바로 가기`} className="absolute inset-0" />
          </div>
          <div className="mt-4"><Steps items={step.how} /></div>
          {step.note && <p className="mt-3 text-[13px] text-fg-2">{step.note}</p>}
        </> : <>
          <ul className="space-y-2">
            {TODO.map(({ href, icon: Icon, title, desc }) => (
              <li key={href}><Link href={href} onClick={leave} className="flex items-center gap-3 rounded-[12px] border border-border px-4 py-3 transition hover:border-primary hover:bg-primary-surface">
                <Icon className="size-5 shrink-0 text-primary" aria-hidden /><span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold">{title}</span><span className="mt-0.5 block text-[13px] text-muted">{desc}</span></span><ChevronRight className="size-[18px] shrink-0 text-muted" aria-hidden />
              </Link></li>
            ))}
          </ul>
          {/* 글과 그림을 칸 하나에 담는다. 따로 두었을 때는 그림만 오른쪽에 떠 보였다 */}
          <section aria-labelledby="tour-again" className={cn(FRAME, "mt-4 grid items-center gap-x-6 gap-y-4 px-5 sm:grid-cols-[minmax(0,1fr)_300px]")}>
            <div>
              <h3 id="tour-again" className="mb-3 text-[15px] font-semibold">이 안내를 다시 보고 싶으면</h3>
              <Steps items={AGAIN} />
            </div>
            <Picture name="menu" />
          </section>
        </>}
      </div>
    </DialogContent>
  );
}
