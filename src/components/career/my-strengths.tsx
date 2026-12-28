"use client";
/** 강점과 약점 분석 (로그인한 사람): 편하게 적은 글을 AI가 읽는다 (backend/app/site_ai.py traits). 게스트는 규칙으로 만든 예시(my/strengths/page.tsx)를 본다 */
import * as React from "react";
import { Lightbulb, MessageCircleQuestion, ShieldAlert, Sparkles, Sprout, ThumbsUp } from "lucide-react";
import { AiStatus } from "@/components/ai/ai-status";
import { Sig } from "@/components/brand/sig";
import { Button } from "@/components/ui/button";
import { Badge, Callout, Card, Empty, PageHeader, Textarea } from "@/components/ui/primitives";
import { hidePersonal, type TraitsAi } from "@/features/site-ai/client";
import { hasSavedAi, useSiteAi } from "@/features/site-ai/use-site-ai";
import { charCount } from "@/lib/utils";
import { useData, useUserData, type UserData } from "@/stores/data";

const HINT = "예: 나는 일을 시작하면 끝까지 하는 편이고 사람들과 친해지는 걸 좋아해. 그런데 너무 완벽하게 하려다 시간이 오래 걸리기도 해.";
const MAX = 4000;
const bodyOf = (text: string, projects: UserData["projects"]) => ({
  text: hidePersonal(text.trim()).slice(0, MAX),
  projects: projects.filter((p) => !p.archived).slice(0, 30).map((p) => ({ id: p.id, name: hidePersonal(p.name).slice(0, 200), text: hidePersonal([p.role, p.process, p.outcome].filter(Boolean).join("\n")).slice(0, 700) })),
});

export function MyStrengths() {
  const { d } = useUserData(), update = useData((s) => s.update);
  const [text, setText] = React.useState(d.personalityInput || "");
  // 전에 분석한 글이면 저장해 둔 결과를 바로 보여 준다. 새 글은 단추를 눌러야 AI에 보낸다
  const [body, setBody] = React.useState(() => { const old = d.personalityInput && bodyOf(d.personalityInput, d.projects); return old && hasSavedAi("traits", old) ? old : null; });
  const ai = useSiteAi<TraitsAi>("traits", body);
  const res = ai.data, nameOf = (ids: string[]) => ids.map((id) => d.projects.find((p) => p.id === id)?.name).filter(Boolean).join(", ");
  const run = () => { update(() => ({ personalityInput: text })); setBody(bodyOf(text, d.projects)); };
  return (
    <div>
      <PageHeader title="강점과 약점 분석" desc="정리되지 않은 생각을 편하게 적어 주세요. 업무 역량, 리스크, 개선 방법, 자소서·면접 표현으로 정리해 드려요." />
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.2fr]">
        <Card className="p-5">
          <Textarea rows={10} maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)} placeholder={HINT} aria-label="나에 대해 적기" className="text-[15px]" />
          <div className="mt-2 text-[12px] text-muted">{charCount(text).withSpace}자</div>
          <Button className="mt-4 w-full" onClick={run} loading={ai.loading} disabled={text.trim().length < 10}><Sparkles />분석하기</Button>
          <Callout tone="info" className="mt-4">단점을 좋아 보이게 하려고 사실을 바꾸지 않아요. 내가 적은 글과 내 프로젝트에 있는 것만 근거로 써요.</Callout>
        </Card>
        <div className="space-y-4">
          <AiStatus ai={ai} doing="적어 주신 글을 읽고 있어요." fallback="적은 글은 그대로 있어요." />
          {!body ? <Card><Empty icon={<Sig mood="thinking" size={64} />} title="생각을 적고 분석해 보세요." desc="말하듯이 써도 괜찮아요." /></Card> : res && <>
            {!res.strengths.length && !res.weaknesses.length && <Card><Empty icon={<Sig mood="concerned" size={60} />} title="아직 판단할 단서가 부족해요." desc="아래 질문에 대한 답을 더 적고 다시 분석해 보세요." /></Card>}
            {res.strengths.map((t) => (
              <Card key={`s-${t.name}`} className="p-5">
                <div className="flex items-center gap-2"><ThumbsUp className="size-4 text-success" /><h2 className="text-[16px] font-semibold">{t.name}</h2><Badge tone="success" size="sm">강점</Badge></div>
                <Quote>{t.quote}</Quote>
                <dl className="mt-3 grid gap-3 text-[13px] sm:grid-cols-2">
                  <Line label="살릴 수 있는 업무">{t.work}</Line><Line label="관련된 내 프로젝트">{nameOf(t.projects) || "아직 이어지는 경험을 찾지 못했어요"}</Line>
                  <Line label="자기소개서 표현">&ldquo;{t.letter}&rdquo;</Line><Line label="면접에서 말하기">{t.interview}</Line>
                </dl>
              </Card>
            ))}
            {res.weaknesses.map((t) => (
              <Card key={`w-${t.name}`} className="p-5">
                <div className="flex items-center gap-2"><ShieldAlert className="size-4 text-warning" /><h2 className="text-[16px] font-semibold">{t.name}</h2><Badge tone="warning" size="sm">보완할 점</Badge></div>
                <Quote>{t.quote}</Quote>
                <dl className="mt-3 grid gap-3 text-[13px] sm:grid-cols-2">
                  <Line label="일할 때 생길 수 있는 어려움">{t.risk}</Line><Line label={<span className="inline-flex items-center gap-1"><Sprout className="size-3.5" />앞으로 해 볼 방법</span>}>{t.improve}</Line>
                  <Line label="오히려 도움이 되는 업무">{t.work}</Line><Line label="면접에서 말하기">{t.interview}</Line>
                  <div className="sm:col-span-2"><Line label="자기소개서 표현">&ldquo;{t.letter}&rdquo;</Line></div>
                </dl>
              </Card>
            ))}
            {res.questions.length > 0 && <Card className="p-5"><div className="flex items-center gap-2 text-[15px] font-semibold"><MessageCircleQuestion className="size-4 text-primary" />더 생각해 볼 질문</div><ul className="mt-2 space-y-1.5 text-[14px]">{res.questions.map((q) => <li key={q} className="flex gap-2"><Lightbulb className="mt-0.5 size-4 shrink-0 text-warning" />{q}</li>)}</ul></Card>}
          </>}
        </div>
      </div>
    </div>
  );
}
const Quote = ({ children }: { children: React.ReactNode }) => <p className="mt-2 border-l-2 border-border pl-3 text-[13px] text-fg-2">내가 적은 글 · &ldquo;{children}&rdquo;</p>;
const Line = ({ label, children }: { label: React.ReactNode; children: React.ReactNode }) => <div><dt className="text-muted">{label}</dt><dd className="mt-0.5">{children}</dd></div>;
