"use client";
import * as React from "react";
import { useParams, useSearchParams } from "next/navigation";
import { useUserData } from "@/stores/data";
import { job as getJob, co } from "@/lib/lookup";
import { latestVersion } from "@/features/agent/engine";
import { analyzeVersion } from "@/features/analysis";
import { JobHeader } from "@/components/jobs/job-header";
import { DayTimeline, LeaderView, LongTerm } from "@/components/jobs/analysis";
import { Card, Empty, SectionTitle } from "@/components/ui/primitives";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/overlay";
import { Sig } from "@/components/brand/sig";
import { JobNextStep } from "@/components/journey/journey";

export default function PreviewPage() {
  return <React.Suspense><Inner /></React.Suspense>;
}
function Inner() {
  const { id } = useParams<{ id: string }>();
  const sp = useSearchParams();
  const { d } = useUserData();
  const job = getJob(id);
  if (!job) return <Empty icon={<Sig mood="concerned" size={56} />} title="공고를 찾을 수 없어요." />;
  const v = latestVersion(d, id);
  const a = analyzeVersion(job.roleKey, v, co(job.companyId).name, v.title);
  return (
    <div>
      <JobHeader job={job} v={v} />
      <Tabs defaultValue={sp.get("tab") ?? "day"}>
        <TabsList><TabsTrigger value="day">하루 일과</TabsTrigger><TabsTrigger value="long">장기 업무 시뮬레이션</TabsTrigger><TabsTrigger value="leader">현직자의 시선</TabsTrigger><TabsTrigger value="tasks">주요 업무 해석</TabsTrigger></TabsList>
        <div className="pt-6">
          <TabsContent value="day"><SectionTitle desc="업무를 선택하면 목적, 필요한 툴, 관련 부서, 준비할 역량을 볼 수 있어요.">입사 후 하루</SectionTitle><DayTimeline a={a} /></TabsContent>
          <TabsContent value="long"><SectionTitle desc="입사 첫날부터 3년 차까지 예상 업무와 성장 역량">장기 업무 시뮬레이션</SectionTitle><LongTerm a={a} /></TabsContent>
          <TabsContent value="leader"><SectionTitle desc="공개 자료에서 확인한 내용과 AI 추론을 배지로 구분해요.">현직자의 시선</SectionTitle><LeaderView a={a} companyName={co(job.companyId).name} title={v.title} /></TabsContent>
          <TabsContent value="tasks"><div className="grid gap-3 md:grid-cols-2">{a.responsibilities.map((r) => <Card key={r.text} className="p-5"><div className="text-[15px] font-semibold">{r.text}</div><p className="mt-2 text-[13px] text-fg-2">{r.meaning}</p></Card>)}</div></TabsContent>
        </div>
      </Tabs>
      <JobNextStep className="mt-10" jobId={job.id} companyName={co(job.companyId).name} />
    </div>
  );
}
