"use client";

import Link from "next/link";
import { useUserData } from "@/stores/data";
import { careerComparison } from "@/features/career-comparison";
import { Badge, Card, CardHeader, MockBadge } from "@/components/ui/primitives";
import { co } from "@/lib/lookup";

export function PostingComparison() {
  const { d } = useUserData();
  const cases = careerComparison(d);
  return (
    <section id="posting-comparison" aria-labelledby="posting-comparison-title" className="mb-6 scroll-mt-24">
      <h2 id="posting-comparison-title" className="text-lg font-semibold">공고별 강점과 보완할 경험</h2>
      <p className="mt-1 text-sm text-muted">현재 공고 버전과 적용 중인 프로젝트·자료를 비교했어요.</p>
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        {cases.map(({ job, version, rows }) => (
          <Card key={job.id} className="min-w-0">
            <CardHeader title={`${co(job.companyId).name} · ${version.title}`} desc={`공고 v${version.version} · 필수요건 비교`} action={<MockBadge label="예제 공고" />} />
            <ul className="divide-y divide-border px-5">
              {rows.map(({ requirement, project, context, sources, gap }) => (
                <li key={requirement.id} className="space-y-2 py-3 text-sm">
                  <p className="font-semibold">{requirement.text}</p>
                  {project && <>
                    <Badge size="sm" tone="success">연결된 경험</Badge>
                    <p>{context}</p>
                    <Link href={`/career/experience?open=${encodeURIComponent(project.id)}#project-archive`} className="font-medium text-primary hover:underline">{project.name}</Link>
                    <p className="text-fg-2">{project.role} · {project.process}</p>
                    <div className="flex flex-wrap gap-2 text-xs text-muted"><span>{project.period.start} ~ {project.period.end}</span>{project.outcome && <span>{project.outcome}</span>}</div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">{sources.map(doc =>
                      <Link key={doc.id} className="text-primary underline" href={`/career/experience?open=${encodeURIComponent(project.id)}&doc=${encodeURIComponent(doc.id)}#career-materials`}>{doc.name}</Link>)}</div>
                  </>}
                  {gap && <p className="rounded-md bg-warning-surface px-2 py-1.5 text-fg-2"><b>보완·확인 필요</b> · {gap}</p>}
                </li>
              ))}
            </ul>
            <Link href={`/jobs/${job.id}?tab=match&instant=1`} className="inline-block px-5 py-3 text-sm font-medium text-primary hover:underline">전체 공고 적합도 보기</Link>
          </Card>
        ))}
      </div>
    </section>
  );
}
