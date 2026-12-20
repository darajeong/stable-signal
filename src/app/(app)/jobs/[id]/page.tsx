"use client";
/** 직무 탐색 › 공고 검색에서 연 공고: 바로 분석 화면(실행 기록 → 탭) */
import { useParams } from "next/navigation";
import { AnalyzeScreen } from "@/components/jobs/analyze-screen";
import { job as getJob } from "@/lib/lookup";
import { Empty } from "@/components/ui/primitives";
import { Sig } from "@/components/brand/sig";

export default function JobPage() {
  const { id } = useParams<{ id: string }>();
  if (!getJob(id)) return <Empty icon={<Sig mood="concerned" size={56} />} title="공고를 찾을 수 없어요." />;
  return <AnalyzeScreen jobId={id} />;
}
