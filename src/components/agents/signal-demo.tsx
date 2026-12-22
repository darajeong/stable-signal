"use client";
import * as React from "react";
import Link from "next/link";
import { FileCheck2, Landmark, Play, RotateCcw, TrendingUp } from "lucide-react";
import type { AgentRun, Decision } from "@/types";
import { useData, useUserData } from "@/stores/data";
import { makeEvent, latestVersion, DECISION_COPY } from "@/features/agent/engine";
import { Badge, Card } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { DecisionBadge } from "./run-view";
import { co, job } from "@/lib/lookup";
import { toast } from "sonner";

/* 데모 실험실 · 사건 2·3·4·6 바로 실행 */

interface Trigger { id: string; label: string; expect: Decision; hint: string; run: () => { decision: Decision; run: AgentRun; reasonCode: string } | null }

export function SignalDemo({ onRun }: { onRun: (r: AgentRun) => void }) {
  const { d, user } = useUserData();
  const ingest = useData((s) => s.ingest);
  const sendDisclosure = useData((s) => s.sendDisclosure);
  const checkConsistency = useData((s) => s.checkConsistency);
  const checkMarket = useData((s) => s.checkMarket);
  const [last, setLast] = React.useState<Record<string, { decision: Decision; code: string }>>({});

  const jobEvent = (jobId: string) => () => ingest(makeEvent(user.id, "JOB_CREATED", jobId, latestVersion(d, jobId).version, undefined, "사람인·잡코리아 Mock Adapter"));
  const savedResume = d.resumes.find((r) => r.id === `resume-${d.userId}-lg`) ?? d.resumes.find((r) => r.jobId) ?? d.resumes[0];
  const hasToss = d.resumes.some((r) => r.id === `resume-${d.userId}-toss`);

  const groups: { key: string; no: number; title: string; icon: React.ReactNode; desc: string; triggers: Trigger[]; foot?: React.ReactNode }[] = [
    {
      key: "retry", no: 2, title: "떨어진 회사에 새 자리 (재도전)", icon: <RotateCcw className="size-4" />,
      desc: "불합격·철회했던 회사에 다른 직무 공고가 올라오면, 지난 사유와 새 직무 요건을 비교해요.",
      triggers: [
        { id: "r1", label: `${co("coupang").name} · ${job("coupang-customer-insight").title}`, expect: "ACTION", hint: "지난번 CRM 직무 불합격(사유 기록 있음)", run: jobEvent("coupang-customer-insight") },
        { id: "r2", label: `${co("hyundai").name} · ${job("hyundai-data-analyst").title}`, expect: "HOLD", hint: "지난번 지원 철회 · 사유 기록 없음", run: jobEvent("hyundai-data-analyst") },
      ],
      foot: <>같은 유형의 직무면 <b className="font-medium">SILENT</b>예요. 사유를 기록하면 HOLD가 풀려요 → <Link className="text-primary underline underline-offset-2" href="/applications/app-dara-hyundai-service-planner?tab=history">현대차 지원 이력</Link></>,
    },
    {
      key: "disclosure", no: 4, title: "관심 기업 새 공시", icon: <Landmark className="size-4" />,
      desc: "지원 중인 회사에 공시가 나오면, 지원 직무와 관련 있을 때만 면접 포인트를 만들어요.",
      triggers: [
        { id: "d1", label: "LG전자 · 콘텐츠 플랫폼 지분 취득", expect: "ACTION", hint: "TVOD 제휴마케팅 지원 중", run: () => sendDisclosure("dis-lg-x0") },
        { id: "d2", label: "LG전자 · [기재정정] 분기보고서", expect: "HOLD", hint: "정정 공시 → 출처 충돌", run: () => sendDisclosure("dis-lg-x1") },
        { id: "d3", label: "삼성전자 · 시설투자 결정", expect: "SILENT", hint: "반도체(DS) ↔ 지원 직무(DX 경영전략) 무관", run: () => sendDisclosure("dis-samsung-x0") },
      ],
      foot: <>공시 화면에서도 보낼 수 있어요 → <Link className="text-primary underline underline-offset-2" href="/companies/lg/disclosures">LG전자 공시</Link></>,
    },
    {
      key: "consistency", no: 6, title: "지원서 저장 (일관성 경보)", icon: <FileCheck2 className="size-4" />,
      desc: "경력기술서를 저장하면 다른 회사에 낸 지원서와 같은 프로젝트의 수치를 비교해요.",
      triggers: [
        { id: "c1", label: `${savedResume?.title ?? "경력기술서"} 저장`, expect: hasToss ? "ACTION" : "SILENT", hint: hasToss ? "토스 제출본에는 TVOD 매출이 +45%로 적혀 있음 (원본 +38%)" : "비교할 다른 수치가 없음", run: () => (savedResume ? checkConsistency(savedResume.id) : null) },
      ],
      foot: <>스튜디오에서 수치를 직접 바꾸고 <b className="font-medium">버전 저장</b>해 보세요. 원본에도 없는 수치끼리 다르면 HOLD예요 → <Link className="text-primary underline underline-offset-2" href={`/studio/resume?doc=${savedResume?.id ?? ""}&mode=edit`}>경력기술서 편집</Link></>,
    },
    {
      key: "market", no: 3, title: "요즘 뜨는 내 경험 (숨은 강점)", icon: <TrendingUp className="size-4" />,
      desc: "최근 관심 직무 공고 5건의 필수요건을 모아, 자주 나오는 경험이 경력기술서 뒤쪽에 묻혀 있는지 봐요.",
      triggers: [
        { id: "m1", label: "최근 공고 5건으로 확인", expect: "ACTION", hint: "승인 후 다시 누르면 SILENT(이미 앞쪽)", run: () => checkMarket() },
      ],
      foot: <>홈 화면 &lsquo;요즘 뜨는 내 경험&rsquo; 카드에서도 확인할 수 있어요 → <Link className="text-primary underline underline-offset-2" href="/dashboard">홈</Link></>,
    },
  ];

  const fire = (t: Trigger) => {
    const r = t.run();
    if (!r) { toast.error("확인할 경력기술서가 없어요."); return; }
    setLast((x) => ({ ...x, [t.id]: { decision: r.decision, code: r.reasonCode } }));
    onRun(r.run);
    (r.decision === "ACTION" ? toast.success : r.decision === "HOLD" ? toast.warning : toast)(DECISION_COPY[r.decision], { description: r.run.reason });
  };

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="text-[16px] font-semibold">사건 2·3·4·6 바로 실행</div>
          <p className="mt-0.5 text-[13px] text-muted">현재 사용자({user.name})의 작업 공간에서 실행돼요. 같은 사건을 다시 보내면 중복으로 SILENT 처리돼요. 처음부터 다시 보려면 위에서 사용자를 초기화하세요.</p>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {groups.map((g) => (
          <Card key={g.key} className="flex flex-col p-5">
            <div className="flex items-center gap-2"><span className="flex size-7 items-center justify-center rounded-[8px] bg-primary-surface text-primary">{g.icon}</span><span className="text-[15px] font-semibold">{g.no}. {g.title}</span></div>
            <p className="mt-1.5 text-[13px] text-fg-2">{g.desc}</p>
            <ul className="mt-4 flex-1 space-y-2">
              {g.triggers.map((t) => { const l = last[t.id]; return (
                <li key={t.id} className="flex flex-col gap-2 rounded-[10px] border border-border px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-medium sm:truncate">{t.label}</div>
                    <div className="mt-0.5 text-[12px] text-muted sm:truncate">{user.id === "dara" ? t.hint : user.name + "의 자료와 지원 이력 기준"}</div>
                  </div>
                  <div className="flex items-center gap-2 sm:shrink-0">
                    <div className="flex flex-1 flex-wrap items-center gap-1 sm:flex-col sm:items-end">
                      {user.id === "dara" && <Badge size="sm" tone="outline">기대 {t.expect}</Badge>}
                      {l && <DecisionBadge d={l.decision} code={l.code} />}
                    </div>
                    <Button size="xs" onClick={() => fire(t)} aria-label={`${t.label} 실행`}><Play />실행</Button>
                  </div>
                </li>
              ); })}
            </ul>
            {user.id === "dara" && g.foot && <p className="mt-3 text-[12px] text-muted">{g.foot}</p>}
          </Card>
        ))}
      </div>
    </section>
  );
}
