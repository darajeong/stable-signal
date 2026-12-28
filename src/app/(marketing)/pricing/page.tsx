"use client";
import { Check, Minus } from "lucide-react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/primitives";
import { WorkspaceReturn } from "@/components/layout/workspace-return";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const ROWS: [string, "제공" | "제한", "제공"][] = [
  ["채용공고 검색", "제공", "제공"], ["직무 해석", "제공", "제공"], ["하루 업무 체험", "제공", "제공"], ["프로젝트 추천 TOP 5", "제공", "제공"], ["제외 프로젝트 분석", "제공", "제공"], ["보완 체크리스트", "제공", "제공"], ["기본 기업 재무정보", "제공", "제공"],
  ["기업 심층 리서치", "제한", "제공"], ["경력기술서 생성", "제한", "제공"], ["자기소개서 작성", "제한", "제공"], ["Notion 내보내기", "제한", "제공"], ["면접 준비", "제한", "제공"], ["AI 모의 면접", "제한", "제공"], ["자동 공고 모니터링 (예정)", "제한", "제공"], ["처우 협의", "제한", "제공"], ["가치관 탐색", "제공", "제공"], ["오늘의 운세", "제공", "제공"],
];
const PLANS = [
  { name: "Free", price: "0원", per: "", desc: "공고 분석과 입사 후 미리보기를 무료로", cta: "무료로 쓰기", hl: false },
  { name: "기업 1곳 지원 패키지", price: "4,900원", per: "/ 1회", desc: "한 기업 지원에 필요한 모든 문서와 면접 준비", cta: "패키지 안내", hl: false },
  { name: "Pro 월 구독", price: "19,900원", per: "/ 월", desc: "자동 모니터링과 무제한 문서·면접 준비", cta: "Pro 안내", hl: true },
  { name: "취업 집중 3개월", price: "49,900원", per: "/ 3개월", desc: "이직 시즌을 위한 집중 플랜", cta: "3개월 플랜 안내", hl: false },
];

export default function PricingPage() {
  return (
    <div className="mx-auto max-w-[1120px] px-5 py-16 md:py-20">
      <div className="text-center"><h1 className="text-[36px] font-bold tracking-[-0.04em] md:text-[44px]">필요한 만큼만, 지원하는 만큼만.</h1><p className="mt-3 text-sm text-muted">지금은 모든 기능을 무료로 쓸 수 있어요. 아래 유료 요금제는 아직 열지 않았고, 결제도 받지 않아요.</p></div>
      <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {PLANS.map((p) => (
          <Card key={p.name} className={cn("flex flex-col p-6", p.hl && "border-primary ring-2 ring-[var(--ring)]")}>
            <div className="text-[15px] font-semibold">{p.name}</div>
            <div className="mt-3 flex items-baseline gap-1"><span className="num text-[30px] font-bold tracking-tight">{p.price}</span><span className="text-[13px] text-muted">{p.per}</span></div>
            <p className="mt-2 flex-1 text-[13px] text-fg-2">{p.desc}</p>
            {p.name === "Free"
              ? <Link href="/dashboard" className={buttonVariants({ variant: "secondary", className: "mt-6" })}>{p.cta}</Link>
              : <Button className="mt-6" variant={p.hl ? "primary" : "secondary"} onClick={() => toast("아직 열지 않은 요금제예요.", { description: "지금은 모든 기능을 무료로 쓸 수 있어요." })}>{p.cta}</Button>}
          </Card>
        ))}
      </div>
      <Card className="mt-10 overflow-x-auto">
        <table className="w-full min-w-[560px] text-[14px]">
          <thead><tr className="border-b border-border text-left text-[13px] text-muted"><th className="px-6 py-3 font-medium">기능</th><th className="px-6 py-3 text-center font-medium">Free</th><th className="px-6 py-3 text-center font-medium">Pro</th></tr></thead>
          <tbody>{ROWS.map(([f, a, b]) => <tr key={f} className="border-b border-border last:border-0"><td className="px-6 py-3">{f}</td>{[a, b].map((x, i) => <td key={i} className="px-6 py-3 text-center">{x === "제공" ? <Check className="mx-auto size-4 text-success" aria-label="제공" /> : <span className="inline-flex items-center gap-1 text-[12px] text-muted"><Minus className="size-3.5" />제한</span>}</td>)}</tr>)}</tbody>
        </table>
      </Card>
      <p className="mt-8 text-sm"><WorkspaceReturn /></p>
    </div>
  );
}
