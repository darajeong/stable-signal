"use client";
import * as React from "react";
import { useSearchParams } from "next/navigation";
import { ChevronDown, FileSearch, KeyRound, Mic, ShieldX } from "lucide-react";
import { QUESTIONS } from "@/mocks/interview";
import { COMPANIES } from "@/mocks/companies";
import type { InterviewType, Interviewer } from "@/types";
import { useUserData } from "@/stores/data";
import { buildAnswers } from "@/features/interview";
import { Badge, Card, Chip, Empty, NativeSelect, PageHeader, Segmented } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import Link from "next/link";

const TYPES: InterviewType[] = ["인성", "직무", "경력", "기업 분석", "압박", "상황", "임원", "영어"];
const INTERVIEWERS: Interviewer[] = ["인사팀 담당자", "실무 담당자", "20년 차 팀장", "사업부장", "임원", "CEO"];
type Fmt = "s20" | "s30" | "m1" | "m2" | "star";

export default function QuestionsPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}
function Inner() {
  const sp = useSearchParams();
  const { d } = useUserData();
  const [company, setCompany] = React.useState(sp.get("company") ?? "");
  const [type, setType] = React.useState<InterviewType | "">("");
  const [who, setWho] = React.useState<Interviewer | "">("");
  const [open, setOpen] = React.useState<string | null>(null);
  const [fmt, setFmt] = React.useState<Fmt>("m1");
  const list = QUESTIONS.filter((q) => (!company || q.companyId === company || !q.companyId) && (!type || q.type === type) && (!who || q.interviewer === who));
  return (
    <div>
      <PageHeader title="예상 질문" desc={`총 ${QUESTIONS.length}개 질문 · 각 질문의 생성 근거를 확인할 수 있어요. 답변은 등록된 프로젝트 사실로만 구성돼요.`} actions={<Link href="/interview/practice"><Button size="sm"><Mic />모의 면접으로 연습</Button></Link>} />
      <Card className="mb-4 space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2"><span className="w-14 text-[12px] font-medium text-muted">면접 유형</span><Chip active={!type} onClick={() => setType("")}>전체</Chip>{TYPES.map((t) => <Chip key={t} active={type === t} onClick={() => setType(t)}>{t}</Chip>)}</div>
        <div className="flex flex-wrap items-center gap-2"><span className="w-14 text-[12px] font-medium text-muted">면접관</span><Chip active={!who} onClick={() => setWho("")}>전체</Chip>{INTERVIEWERS.map((t) => <Chip key={t} active={who === t} onClick={() => setWho(t)}>{t}</Chip>)}</div>
        <div className="flex items-center gap-2"><span className="w-14 text-[12px] font-medium text-muted">기업</span><NativeSelect value={company} onChange={(e) => setCompany(e.target.value)} className="h-9 w-[200px]"><option value="">전체 (공통 포함)</option>{COMPANIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</NativeSelect><span className="ml-auto text-[12px] text-muted">{list.length}개</span></div>
      </Card>
      {list.length === 0 ? <Card><Empty title="조건에 맞는 질문이 없어요." /></Card> : (
        <div className="space-y-2">
          {list.map((q) => {
            const ans = open === q.id ? buildAnswers(q, d.projects) : null;
            const co = COMPANIES.find((c) => c.id === q.companyId);
            return (
              <Card key={q.id} className={cn("overflow-hidden", open === q.id && "border-border-strong")}>
                <button onClick={() => setOpen(open === q.id ? null : q.id)} className="flex w-full items-start gap-3 px-5 py-4 text-left" aria-expanded={open === q.id}>
                  <div className="flex shrink-0 flex-col gap-1"><Badge size="sm">{q.type}</Badge></div>
                  <div className="min-w-0 flex-1"><div className="text-[15px] font-medium">{q.question}</div><div className="mt-1 flex flex-wrap gap-2 text-[12px] text-muted"><span>{q.interviewer}</span>{co && <span>· {co.name}</span>}<span>· 의도: {q.intent}</span><span>· 난이도 {"●".repeat(q.difficulty)}{"○".repeat(3 - q.difficulty)}</span></div></div>
                  <ChevronDown className={cn("mt-1 size-4 text-muted transition", open === q.id && "rotate-180")} />
                </button>
                {open === q.id && (
                  <div className="border-t border-border bg-surface-2/40 px-5 py-5 animate-fade-in">
                    <div className="mb-4"><div className="flex items-center gap-1 text-[12px] font-semibold text-muted"><FileSearch className="size-3.5" />질문 생성 근거</div><div className="mt-1.5 flex flex-wrap gap-1.5">{q.basis.map((b) => <Badge key={b.kind} tone="info" size="sm">{b.kind} · {b.text}</Badge>)}{q.projectId && <Badge tone="primary" size="sm">개인 경력기술서 · {d.projects.find((p) => p.id === q.projectId)?.name}</Badge>}</div></div>
                    {ans ? (<>
                      <Segmented value={fmt} onChange={setFmt} size="sm" options={[{ value: "s20", label: "20초 핵심" }, { value: "s30", label: "30초" }, { value: "m1", label: "1분" }, { value: "m2", label: "2분 심층" }, { value: "star", label: "STAR" }]} />
                      <div className="mt-3 rounded-[12px] border border-border bg-surface p-4 text-[14px] leading-[1.8]">
                        {fmt === "star" ? <dl className="grid gap-2 sm:grid-cols-[90px_1fr]">{(["S", "T", "A", "R"] as const).map((k) => <React.Fragment key={k}><dt className="font-semibold text-primary">{{ S: "Situation", T: "Task", A: "Action", R: "Result" }[k]}</dt><dd>{ans.star[k]}</dd></React.Fragment>)}</dl> : ans[fmt]}
                      </div>
                      <div className="mt-1 text-[11px] text-muted">근거 프로젝트 · {ans.project.name} · 약 {Math.round(ans[fmt === "star" ? "m1" : fmt].replace(/\s/g, "").length / 4.2)}초 분량</div>
                      <div className="mt-4 grid gap-3 md:grid-cols-3">
                        <div><div className="flex items-center gap-1 text-[12px] font-semibold text-muted"><KeyRound className="size-3.5" />암기용 핵심 키워드</div><div className="mt-1.5 flex flex-wrap gap-1">{ans.keywords.map((k) => <Badge key={k} tone="primary" size="sm">{k}</Badge>)}</div></div>
                        <div><div className="text-[12px] font-semibold text-muted">예상 꼬리 질문</div><ul className="mt-1.5 space-y-1 text-[13px]">{q.followUps.map((f) => <li key={f}>↳ {f}</li>)}</ul></div>
                        <div><div className="flex items-center gap-1 text-[12px] font-semibold text-muted"><ShieldX className="size-3.5" />피해야 할 표현</div><ul className="mt-1.5 space-y-1 text-[13px]">{q.avoid.map((f) => <li key={f}>✕ {f}</li>)}</ul></div>
                      </div>
                    </>) : <div className="text-[13px] text-muted">연결할 프로젝트가 없어요. 프로젝트 보관함에 경험을 등록하면 개인 맞춤 답변이 만들어져요.</div>}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
