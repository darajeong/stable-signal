"use client";
import Link from "next/link";
import { PostingComparison } from "@/components/career/posting-comparison";
import * as React from "react";
import { Lightbulb, MessageCircleQuestion, ShieldAlert, Sparkles, Sprout, ThumbsUp } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { analyzePersonality, type PersonalityResult } from "@/features/personality";
import { Badge, Callout, Card, Empty, PageHeader, Textarea } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Sig } from "@/components/brand/sig";
import { charCount } from "@/lib/utils";

const EXAMPLE = "나는 일을 시작하면 끝까지 하는 편이고 사람들과 친해지는 걸 좋아해. 그런데 너무 완벽하게 하려다 시간이 오래 걸리기도 하고, 관심 있는 일이 생기면 여러 개를 한꺼번에 벌이는 편이야.";

export default function PersonalityPage() {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const [text, setText] = React.useState(d.personalityInput || "");
  const [res, setRes] = React.useState<PersonalityResult | null>(null);
  const [busy, setBusy] = React.useState(false);
  const run = () => { if (text.trim().length < 10) return; setBusy(true); update(() => ({ personalityInput: text })); setTimeout(() => { setRes(analyzePersonality(text, d.projects)); setBusy(false); }, 900); };
  return (
    <div>
      <PageHeader title="강점과 약점 분석" desc="공고별 요구사항과 내 경험을 비교하고, 자기소개와 면접에서 보완할 점을 정리해요." actions={<Link className="text-sm font-medium text-primary hover:underline" href="/career/experience?tab=recommend">추천 직무 보기</Link>} />
      <PostingComparison />
      <h2 className="mb-3 text-lg font-semibold">자기소개·면접 표현 점검</h2>
      <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        <Card className="h-fit p-5">
          <Textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder={EXAMPLE} aria-label="자유 입력" className="text-[15px]" />
          <div className="mt-2 flex items-center justify-between text-[12px] text-muted"><span>{charCount(text).withSpace}자</span><button onClick={() => setText(EXAMPLE)} className="text-primary">예시 입력 불러오기</button></div>
          <Button className="mt-4 w-full" onClick={run} loading={busy} disabled={text.trim().length < 10}><Sparkles />분석하기</Button>
          <Callout tone="info" className="mt-4">단점을 좋아 보이게 하려고 사실을 바꾸지 않아요. 실제 경험과 앞으로 실천할 개선 계획을 구분해서 보여드려요.</Callout>
        </Card>
        <div className="space-y-4">
          {!res ? <Card><Empty icon={<Sig mood="thinking" size={64} />} title="왼쪽에 생각을 적고 분석해 보세요." desc="말하듯이 써도 괜찮아요." /></Card> : (res.strengths.length + res.weaknesses.length === 0) ? <Card><Empty icon={<Sig mood="concerned" size={60} />} title="판단할 단서가 부족해요." desc={res.questions[0]} /></Card> : (<>
            {res.strengths.map((t) => (
              <Card key={t.key} className="p-5">
                <div className="flex items-center gap-2"><ThumbsUp className="size-4 text-success" /><span className="text-[16px] font-semibold">{t.key}</span><Badge tone="success" size="sm">핵심 강점</Badge></div>
                <dl className="mt-3 grid gap-3 text-[13px] sm:grid-cols-2">
                  <div><dt className="text-muted">업무에서 활용할 수 있는 역량</dt><dd className="mt-0.5">{t.work}</dd></div>
                  <div><dt className="text-muted">관련 프로젝트 (실제 경험)</dt><dd className="mt-0.5">{res.projects[t.key]?.map((p) => p.name).join(", ") || "연결된 경험 없음"}</dd></div>
                  <div><dt className="text-muted">자기소개서 표현</dt><dd className="mt-0.5">&ldquo;{t.letter}&rdquo;</dd></div>
                  <div><dt className="text-muted">면접 답변 표현</dt><dd className="mt-0.5">{t.interview}</dd></div>
                </dl>
              </Card>
            ))}
            {res.weaknesses.map((t) => (
              <Card key={t.key} className="p-5">
                <div className="flex items-center gap-2"><ShieldAlert className="size-4 text-warning" /><span className="text-[16px] font-semibold">{t.key}</span><Badge tone="warning" size="sm">보완 포인트</Badge></div>
                <dl className="mt-3 grid gap-3 text-[13px] sm:grid-cols-2">
                  <div><dt className="text-muted">업무상 발생할 수 있는 리스크</dt><dd className="mt-0.5">{t.risk}</dd></div>
                  <div><dt className="flex items-center gap-1 text-muted"><Sprout className="size-3.5" />개선 방법 <Badge size="sm" tone="outline">앞으로의 계획</Badge></dt><dd className="mt-0.5">{t.improve}</dd></div>
                  <div><dt className="text-muted">오히려 강점이 되는 업무</dt><dd className="mt-0.5">{t.work}</dd></div>
                  <div><dt className="text-muted">면접 답변 표현</dt><dd className="mt-0.5">{t.interview}</dd></div>
                  <div className="sm:col-span-2"><dt className="text-muted">자기소개서 표현</dt><dd className="mt-0.5">&ldquo;{t.letter}&rdquo;</dd></div>
                </dl>
              </Card>
            ))}
            <Card className="p-5"><div className="flex items-center gap-2 text-[15px] font-semibold"><MessageCircleQuestion className="size-4 text-primary" />추가 확인 질문</div><ul className="mt-2 space-y-1.5 text-[14px]">{res.questions.map((q) => <li key={q} className="flex gap-2"><Lightbulb className="mt-0.5 size-4 shrink-0 text-warning" />{q}</li>)}</ul></Card>
          </>)}
        </div>
      </div>
    </div>
  );
}
