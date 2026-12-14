"use client";
import { Check, Minus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, Callout, Card } from "@/components/ui/primitives";
import { useGuestStart } from "@/components/layout/marketing";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const ROWS: [string, "제공" | "제한", "제공"][] = [
  ["채용공고 검색", "제공", "제공"], ["직무 해석", "제공", "제공"], ["하루 업무 체험", "제공", "제공"], ["프로젝트 추천 TOP 5", "제공", "제공"], ["제외 프로젝트 분석", "제공", "제공"], ["보완 체크리스트", "제공", "제공"], ["기본 기업 재무정보", "제공", "제공"],
  ["기업 심층 리서치", "제한", "제공"], ["경력기술서 생성", "제한", "제공"], ["자기소개서 작성", "제한", "제공"], ["Notion 내보내기", "제한", "제공"], ["면접 준비", "제한", "제공"], ["AI 모의 면접", "제한", "제공"], ["자동 공고 모니터링", "제한", "제공"], ["처우 협의", "제한", "제공"], ["가치관 탐색", "제공", "제공"], ["오늘의 운세", "제공", "제공"],
];
const PLANS = [
  { name: "Free", price: "0원", per: "", desc: "공고 분석과 직무 체험을 무료로", cta: "무료로 시작", hl: false },
  { name: "기업 1곳 지원 패키지", price: "4,900원", per: "/ 1회", desc: "한 기업 지원에 필요한 모든 문서와 면접 준비", cta: "패키지 선택", hl: false },
  { name: "Pro 월 구독", price: "19,900원", per: "/ 월", desc: "자동 모니터링과 무제한 문서·면접 준비", cta: "Pro 시작", hl: true },
  { name: "취업 집중 3개월", price: "49,900원", per: "/ 3개월", desc: "이직 시즌을 위한 집중 플랜", cta: "3개월 플랜 선택", hl: false },
];

export default function PricingPage() {
  const start = useGuestStart();
  return (
    <div className="mx-auto max-w-[1120px] px-5 py-16 md:py-20">
      <div className="text-center"><Badge tone="warning">초기 사업 가설 가격</Badge><h1 className="mt-4 text-[36px] font-bold tracking-[-0.04em] md:text-[44px]">필요한 만큼만, 지원하는 만큼만.</h1><p className="mt-3 text-[16px] text-fg-2">공개 게스트 데모에서는 모든 유료 기능을 제한 없이 체험할 수 있어요. 실제 결제는 연결되어 있지 않아요.</p></div>
      <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {PLANS.map((p) => (
          <Card key={p.name} className={cn("flex flex-col p-6", p.hl && "border-primary ring-2 ring-[var(--ring)]")}>
            {p.hl && <Badge tone="primary" size="sm" className="mb-3 w-fit">가장 많이 선택할 플랜(가설)</Badge>}
            <div className="text-[15px] font-semibold">{p.name}</div>
            <div className="mt-3 flex items-baseline gap-1"><span className="num text-[30px] font-bold tracking-tight">{p.price}</span><span className="text-[13px] text-muted">{p.per}</span></div>
            <p className="mt-2 flex-1 text-[13px] text-fg-2">{p.desc}</p>
            <Button className="mt-6" variant={p.hl ? "primary" : "secondary"} onClick={() => { if (p.name === "Free") start(); else toast("결제는 연결되어 있지 않아요.", { description: "게스트 데모에서 모든 유료 기능을 체험할 수 있어요." }); }}>{p.cta}</Button>
          </Card>
        ))}
      </div>
      <Card className="mt-10 overflow-x-auto">
        <table className="w-full min-w-[560px] text-[14px]">
          <thead><tr className="border-b border-border text-left text-[13px] text-muted"><th className="px-6 py-3 font-medium">기능</th><th className="px-6 py-3 text-center font-medium">Free</th><th className="px-6 py-3 text-center font-medium">Pro</th></tr></thead>
          <tbody>{ROWS.map(([f, a, b]) => <tr key={f} className="border-b border-border last:border-0"><td className="px-6 py-3">{f}</td>{[a, b].map((x, i) => <td key={i} className="px-6 py-3 text-center">{x === "제공" ? <Check className="mx-auto size-4 text-success" aria-label="제공" /> : <span className="inline-flex items-center gap-1 text-[12px] text-muted"><Minus className="size-3.5" />제한</span>}</td>)}</tr>)}</tbody>
        </table>
      </Card>
      <Callout tone="info" className="mt-6">가격과 제공 범위는 초기 사업 가설이며 확정되지 않았습니다. 허위 할인·가입자 수 표시는 하지 않아요.</Callout>
    </div>
  );
}
