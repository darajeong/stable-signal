/** 프로젝트를 정해 둔 형식으로 보여 준다: 1. 기간 / 2. 핵심성과(HOW + RESULT) / 3. 담당 역할 / 4. 기술 (features/project-format.ts). 내 경험 카드와 경력기술서 작성이 같이 쓴다 */
import * as React from "react";
import { Badge } from "@/components/ui/primitives";
import { linesOf, type SheetText } from "@/features/project-format";
import { cn } from "@/lib/utils";

const TONE: Record<string, "warning" | "success" | "info"> = { "문제 해결": "warning", "생산성 향상": "success", "의사소통": "info" };
const RoleBadge = ({ kind }: { kind: string }) => <Badge tone={TONE[kind] ?? "neutral"} size="sm" className="shrink-0">{kind}</Badge>;

function Row({ n, name, children }: { n: number; name: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-4 gap-y-1 sm:grid-cols-[92px_minmax(0,1fr)]">
      <dt className="text-[13px] font-semibold text-muted"><span className="num">{n}.</span> {name}</dt>
      <dd className="min-w-0 text-[14px] leading-relaxed">{children}</dd>
    </div>
  );
}

/** 성과 문장에서 결과에 해당하는 말을 눈에 띄게 한다 */
function Outcome({ text, results }: { text: string; results: string[] }) {
  const result = results.find((r) => text.includes(r)), at = result ? text.lastIndexOf(result) : -1;
  return !result ? text : <>{text.slice(0, at)}<mark className="rounded-[4px] bg-primary-surface box-decoration-clone px-1 font-semibold text-primary">{result}</mark>{text.slice(at + result.length)}</>;
}

/** result: 핵심성과의 줄마다 결과에 해당하는 말. 줄로 나눠 적는다. kinds: 담당 역할 앞에 유형을 보일지 (경력기술서에서는 끈다) */
export function ProjectSheet({ sheet, result = "", empty = "확인 필요", kinds = true, className }: { sheet: SheetText; result?: string; empty?: React.ReactNode; kinds?: boolean; className?: string }) {
  const none = <span className="text-muted">{empty}</span>;
  const outcomes = linesOf(sheet.outcome), results = linesOf(result);
  const skills = ([["활용 기술·도구", sheet.tools], ["업무 지식·프로세스", sheet.knowledge]] as const).filter(([, list]) => list.length);
  return (
    <dl className={cn("space-y-3.5", className)}>
      <Row n={1} name="기간">{sheet.period ? <span className="num">{sheet.period}</span> : none}</Row>
      <Row n={2} name="핵심성과">
        {outcomes.length ? <ul className="space-y-1.5">{outcomes.map((text, i) => <li key={`${i}-${text}`} className="flex items-start gap-2"><span className="mt-[9px] size-1 shrink-0 rounded-full bg-muted" aria-hidden /><span className="min-w-0"><Outcome text={text} results={results} /></span></li>)}</ul> : none}
      </Row>
      <Row n={3} name="담당 역할">
        {sheet.roles.length ? <ul className="space-y-1.5">{sheet.roles.map((r) => <li key={r.text} className="flex items-start gap-2">{kinds && r.kind ? <span className="mt-0.5"><RoleBadge kind={r.kind} /></span> : <span className="mt-[9px] size-1 shrink-0 rounded-full bg-muted" aria-hidden />}<span className="min-w-0">{r.text}</span></li>)}</ul> : none}
      </Row>
      <Row n={4} name="기술">
        {skills.length ? <ul className="space-y-1.5">{skills.map(([name, list]) => <li key={name} className="flex flex-wrap items-center gap-1"><span className="mr-1 text-[12px] text-muted">{name}</span>{list.map((x) => <Badge key={x} tone="outline">{x}</Badge>)}</li>)}</ul> : none}
      </Row>
    </dl>
  );
}
