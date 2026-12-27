"use client";
/**
 * 경력기술서 쓰기
 * - 위: 지원 직무를 고르면 그 직무가 보는 지표(KPI)를 찾고, 단추 하나로 아직 쓰지 않은 프로젝트를 모두 쓴다
 * - 아래 탭: 최종 경력기술서(맨 위 소개·순서·포함·내보내기, 처음 보이는 화면) | 프로젝트별(기간·핵심성과·담당 역할·기술, 모자란 것 묻기) | AI 개선 제안
 * - AI가 쓴 글은 내가 확인하거나 고쳐야 '작성 완료'가 된다. 질문과 제안은 문서에 들어가지 않는다
 */
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FolderPlus, Sparkles } from "lucide-react";
import { Badge, Callout, Card, Empty, Input, Label, NativeSelect, PageHeader, Progress, Stat } from "@/components/ui/primitives";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/overlay";
import { Sig } from "@/components/brand/sig";
import { SheetCard } from "@/components/studio/sheet-card";
import { SheetFinal } from "@/components/studio/sheet-final";
import { SheetTabs } from "@/components/studio/sheet-tabs";
import { useCareerSheet } from "@/components/studio/use-career-sheet";
import { checks, NO_TARGET, roleTarget, sheetTargets, sortProjects, statusOf, yearsText } from "@/features/career-sheet";
import type { KpiAi } from "@/features/site-ai/client";
import { useSiteAi } from "@/features/site-ai/use-site-ai";
import { useData, useUserData } from "@/stores/data";
import type { Project } from "@/types";

const OTHER = "other";

export default function CareerSheetPage() {
  return <React.Suspense><Route /></React.Suspense>;
}
function Route() {
  const { d } = useUserData();
  return <Write key={d.userId} />;
}

function Write() {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const sp = useSearchParams(), path = usePathname(), router = useRouter();
  const [tab, setTab] = React.useState("final");
  const [typing, setTyping] = React.useState(false);
  const [typed, setTyped] = React.useState("");
  const asked = sp.get("job") ? `job:${sp.get("job")}` : sp.get("record") ? `record:${sp.get("record")}` : "";
  const wanted = asked || d.careerTarget || "";
  const targets = React.useMemo(() => sheetTargets(d, wanted), [d, wanted]);
  // 처음이면 첫 번째 희망 직무로 시작한다. 고른 공고가 지워졌으면 직무 없이 본다
  const target = wanted ? targets.find((t) => t.key === wanted) : targets.find((t) => t.group === "희망 직무");
  const ask = target?.posting ? { posting: target.posting } : target?.role ? { target_role: target.role.slice(0, 100) } : null;
  const kpi = useSiteAi<KpiAi>("kpi", ask);
  const kpis = React.useMemo(() => kpi.data?.kpis.map((k) => k.name) ?? [], [kpi.data]);
  const sheet = useCareerSheet(target, kpis);
  const { plan, run } = sheet;
  const projects = sortProjects(d.projects.filter((p) => !p.archived), plan);
  const count = (status: string) => projects.filter((p) => statusOf(p, plan.items[p.id]) === status).length;
  const left = projects.filter((p) => !plan.items[p.id]);
  const tips = projects.flatMap((p) => (plan.items[p.id]?.tips ?? []).map((t) => ({ ...t, project: p })));
  const rules = checks(projects, plan, d.profile.totalYears);

  const pick = (key: string) => {
    if (key === OTHER) { setTyping(true); return; }
    setTyping(false);
    update(() => ({ careerTarget: key }));
    if (asked) router.replace(path, { scroll: false });
  };
  const go = (p: Project) => { setTab("projects"); setTimeout(() => document.getElementById(`sheet-${p.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60); };
  const query = target?.jobId ? `job=${encodeURIComponent(target.jobId)}` : target?.key.startsWith("record:") ? `record=${encodeURIComponent(target.key.slice(7))}` : undefined;

  return (
    <div>
      <SheetTabs current="write" query={query} />
      <PageHeader title="경력기술서 쓰기" desc="학력과 강점은 내 프로필에서, 프로젝트는 내 경험에서 가져와요. 있는 사실만 쓰고, 모자란 것은 물어봐요." />
      {!projects.length ? (
        <Card><Empty icon={<Sig mood="thinking" size={56} />} title="아직 등록된 프로젝트가 없어요." desc="내 경험에 자료를 넣고 분석하면 프로젝트가 만들어져요." action={<Link href="/career/experience" className={buttonVariants({})}><FolderPlus />자료 넣으러 가기</Link>} /></Card>
      ) : (
        <>
          <Card className="overflow-hidden">
            <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
              <div className="min-w-0">
                <Label htmlFor="sheet-target">지원 직무</Label>
                <NativeSelect id="sheet-target" className="w-full max-w-[460px]" disabled={!!run} value={typing ? OTHER : target?.key ?? NO_TARGET} onChange={(e) => pick(e.target.value)}>
                  {(["희망 직무", "내 공고"] as const).map((g) => { const list = targets.filter((t) => t.group === g); return list.length ? <optgroup key={g} label={g}>{list.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}</optgroup> : null; })}
                  <option value={OTHER}>다른 직무 직접 적기</option>
                  <option value={NO_TARGET}>직무를 정하지 않고 쓰기</option>
                </NativeSelect>
                {typing && (
                  <form className="mt-2 flex max-w-[460px] gap-2" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) { pick(roleTarget(typed.trim()).key); setTyped(""); } }}>
                    <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="예: 서비스 기획자" aria-label="지원 직무 적기" maxLength={60} autoFocus />
                    <Button type="submit" variant="secondary" disabled={!typed.trim()}>정하기</Button>
                  </form>
                )}
              </div>
              <div className="grid grid-cols-2 gap-x-7 gap-y-3 sm:grid-cols-4">
                <Stat label="총 경력" value={yearsText(d.profile.totalYears) || "-"} sub={d.profile.totalYears > 0 ? undefined : <Link href="/career/profile" className="text-primary hover:underline">내 프로필에서 입력</Link>} />
                <Stat label="등록된 프로젝트" value={`${projects.length}개`} />
                <Stat label="작성 완료" value={`${count("작성 완료")}개`} />
                <Stat label="추가 정보 필요" value={`${count("추가 정보 필요")}개`} />
              </div>
            </div>
            {target && (
              <div className="border-t border-border px-5 py-3.5 text-[13px]">
                {kpi.data ? <div className="flex flex-wrap items-center gap-1.5"><span className="mr-1 font-medium">이 직무가 보는 지표</span>{kpi.data.kpis.map((k) => <Badge key={k.name} tone={k.posted ? "primary" : "neutral"} title={k.why}>{k.name}</Badge>)}<span className="basis-full text-[12px] text-muted sm:basis-auto">{kpi.data.kpis.some((k) => k.posted) ? "보라색은 공고에 적힌 내용에서 찾은 지표예요." : "이 직무에서 흔히 보는 지표를 AI가 고른 거예요."}</span></div>
                  : kpi.loading ? <span className="text-fg-2" role="status">이 직무가 어떤 지표를 보는지 찾고 있어요…</span>
                  : <span className="text-fg-2">지금은 이 직무의 지표를 찾지 못했어요. 이대로 써도 괜찮아요. <button type="button" className="font-medium text-primary hover:underline" onClick={kpi.retry}>다시 찾기</button></span>}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-border bg-primary-surface/40 px-5 py-3.5" aria-live="polite">
              <div className="min-w-0 flex-1 basis-[240px]">
                <div className="text-[14px] font-semibold">{run ? `${run.total}개 가운데 ${run.done}개를 썼어요` : left.length ? `아직 쓰지 않은 프로젝트 ${left.length}개` : "프로젝트를 모두 썼어요"}</div>
                <div className="mt-0.5 text-[12.5px] text-fg-2">{run ? "다른 메뉴를 봐도 계속돼요. 새로고침만 하지 말아 주세요." : left.length ? "하나에 10~30초쯤 걸리고 3개씩 같이 써요." : "‘프로젝트별 경력기술서’에서 읽어 보고 맞으면 ‘확인했어요’를 누른 뒤 내려받으세요."}</div>
                {run && <Progress value={(run.done / run.total) * 100} label="작성 진행률" className="mt-2" />}
              </div>
              {(run || left.length > 0) && <Button className="w-full sm:w-auto" loading={!!run} disabled={!!run || kpi.loading} onClick={() => void sheet.write(left.map((p) => p.id))}>{!run && <Sparkles />}{run ? "쓰는 중" : `AI로 ${left.length}개 쓰기`}</Button>}
            </div>
          </Card>

          <Tabs value={tab} onValueChange={setTab} className="mt-7">
            <TabsList>
              <TabsTrigger value="final">최종 경력기술서</TabsTrigger>
              <TabsTrigger value="projects">프로젝트별 경력기술서</TabsTrigger>
              <TabsTrigger value="tips">AI 개선 제안{tips.length > 0 && <span className="num text-[12px] text-muted">{tips.length}</span>}</TabsTrigger>
            </TabsList>
            <TabsContent value="final" className="mt-5"><SheetFinal projects={projects} sheet={sheet} target={target} onOpen={go} /></TabsContent>
            <TabsContent value="projects" className="mt-5 space-y-4">
              {projects.map((p) => <SheetCard key={p.id} project={p} sheet={sheet} hasTarget={!!target} />)}
            </TabsContent>
            <TabsContent value="tips" className="mt-5 space-y-5">
              <Callout tone="primary" title="AI가 권하는 말이에요">사실로 확인한 내용이 아니라서 경력기술서에는 들어가지 않아요. 맞는 것만 골라 직접 고치거나 답해 주세요.</Callout>
              {!tips.length && <p className="text-[13px] text-muted">프로젝트를 AI로 쓰면 성과, 수치, 기여도에서 보탤 점을 알려 드려요.</p>}
              {projects.filter((p) => plan.items[p.id]?.tips.length).map((p) => (
                <Card key={p.id} className="p-5">
                  <div className="flex items-start justify-between gap-3"><h3 className="text-[15px] font-semibold">{plan.items[p.id].name}</h3><Button size="xs" variant="secondary" onClick={() => go(p)}>고치러 가기</Button></div>
                  <ul className="mt-3 space-y-2.5">{plan.items[p.id].tips.map((t) => <li key={t.text} className="flex flex-wrap items-start gap-x-2.5 gap-y-1 text-[13.5px] leading-relaxed sm:flex-nowrap"><Badge size="sm" tone="outline" className="mt-0.5 shrink-0">{t.kind}</Badge><span>{t.text}</span></li>)}</ul>
                </Card>
              ))}
              {rules.length > 0 && (
                <Card className="p-5">
                  <h3 className="text-[15px] font-semibold">작성 기준으로 본 점검</h3>
                  <ul className="mt-3 space-y-3 text-[13.5px] leading-relaxed">{rules.map((r) => <li key={r.id}>{r.text}{r.projects.length > 0 && <span className="mt-1 flex flex-wrap gap-1.5">{r.projects.map((p) => <button key={p.id} type="button" onClick={() => go(p)} className="rounded-[6px] bg-surface-2 px-2 py-0.5 text-left text-[12px] text-fg-2 hover:text-primary">{plan.items[p.id]?.name ?? p.name}</button>)}</span>}</li>)}</ul>
                </Card>
              )}
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
