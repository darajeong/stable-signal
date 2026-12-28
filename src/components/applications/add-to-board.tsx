"use client";
/** 분석한 실제 공고를 지원 현황에 넣기. 이미 있으면 그 지원 건을 연다 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FolderOpen, FolderPlus } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { setSaved } from "@/features/job-history";
import { findApplication, inputOf, makeApplication } from "@/features/my-application";
import { useData, useUserData } from "@/stores/data";

export function AddToBoard({ recordId }: { recordId: string }) {
  const { d, mine } = useUserData(), update = useData((s) => s.update), router = useRouter();
  const record = mine ? (d.jobHistory ?? []).find((r) => r.id === recordId) : undefined;
  if (!record) return null;
  const old = findApplication(d.applications, inputOf(record));
  if (old) return <Link href={`/applications/${old.id}`} className={buttonVariants({ variant: "secondary", size: "sm" })}><FolderOpen />지원 상세 보기</Link>;
  const add = () => {
    const app = makeApplication(d, inputOf(record));
    update((dd) => ({ applications: [app, ...dd.applications], jobHistory: setSaved(dd.jobHistory, record.id, true) }));
    toast.success("지원 현황에 넣었어요.", { description: "마감일과 면접 일정도 넣어 두면 때맞춰 알려 드려요.", action: { label: "열기", onClick: () => router.push(`/applications/${app.id}`) } });
  };
  return <Button variant="secondary" size="sm" onClick={add}><FolderPlus />지원 현황에 넣기</Button>;
}
