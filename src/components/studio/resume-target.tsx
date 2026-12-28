"use client";
/**
 * 경력기술서 위쪽: 어느 공고에 낼지(기업명·직무·공고 직접 넣기)와 '내 자료에서 불러오기'.
 * 목록에 있는 직무를 고르면 바로 그 공고용 문서를 열고, 직접 입력한 공고는 버튼을 눌러야 문서를 만든다(글자마다 문서가 생기지 않게).
 */
import * as React from "react";
import { ArrowRight, FileText, FolderOpen } from "lucide-react";
import { ComboInput, type ComboOption } from "@/components/studio/combo-input";
import { JdDialog, cleanJdTitle } from "@/components/studio/jd-dialog";
import { Card, Label } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { parseJD } from "@/features/analysis";
import { useUserData } from "@/stores/data";
import { COMPANIES } from "@/mocks/companies";
import { JOBS } from "@/mocks/jobs";
import type { Resume } from "@/types";
import { toast } from "sonner";

export interface Target { companyName: string; jobTitle: string; jdText?: string }

/** 화면에서 문서(doc.id)마다 key를 달리해 쓴다: 다른 문서로 바뀌면 칸도 그 문서 값으로 시작한다 */
export function ResumeTarget({ current, resumes, onOpen, onImport }: { current: Target; resumes: Resume[]; onOpen: (t: Target) => void; onImport: () => void }) {
  const { d, mine } = useUserData();
  const [company, setCompany] = React.useState(current.companyName);
  const [title, setTitle] = React.useState(current.jobTitle);
  const [jd, setJd] = React.useState<string | undefined>();
  const [jdOpen, setJdOpen] = React.useState(false);
  const name = company.trim(), job = title.trim();
  const history = d.jobHistory ?? [];
  const known = COMPANIES.find((c) => c.name === name);
  const jobs = known && !mine ? JOBS.filter((j) => j.companyId === known.id) : [];
  const customs = resumes.filter((r) => r.custom);
  const hasDoc = (n: string, t: string) => resumes.some((r) => (r.custom ? r.custom.companyName === n && r.custom.jobTitle === t : !!r.jobId && JOBS.some((j) => j.id === r.jobId && j.title === t && COMPANIES.find((c) => c.id === j.companyId)?.name === n)));

  const extra = [...new Set([...customs.map((r) => r.custom!.companyName), ...history.map((r) => r.companyName)])].filter((n) => n && !COMPANIES.some((c) => c.name === n));
  const companyOptions: ComboOption[] = [...extra.map((n) => ({ value: `custom:${n}`, label: n, hint: "직접 넣은 공고" })), ...COMPANIES.map((c) => ({ value: c.id, label: c.name }))];
  const titles = [...new Set([...jobs.map((j) => j.title), ...customs.filter((r) => r.custom!.companyName === name).map((r) => r.custom!.jobTitle), ...history.filter((r) => r.companyName === name).map((r) => r.title)])];
  const jobOptions: ComboOption[] = titles.map((t) => ({ value: t, label: t, hint: hasDoc(name, t) ? "문서 있음" : jobs.some((j) => j.title === t && d.favoriteJobs.includes(j.id)) ? "관심 공고" : "공고" }));

  const changed = jd !== undefined || name !== current.companyName || job !== current.jobTitle;
  const applyJd = (text: string) => {
    const pj = parseJD(text);
    const n = pj.companyName?.trim(), t = cleanJdTitle(pj.title);
    if (n && t) { onOpen({ companyName: n, jobTitle: t, jdText: text }); return; }
    // 회사나 직무를 못 찾았으면 지금 공고 이름을 섞지 않고 비워 둔다
    setJd(text); setCompany(n ?? ""); setTitle(t ?? "");
    toast(`공고에서 ${[!n && "회사 이름", !t && "직무 이름"].filter(Boolean).join("과 ")}을 찾지 못했어요. 빈칸을 채워 주세요.`);
  };

  return (
    <Card className="p-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1.4fr_auto_auto] lg:items-end">
        <div><Label htmlFor="rs-company">기업명</Label><ComboInput id="rs-company" value={company} onChange={setCompany} onPick={(o) => { if (o.label !== name) { setCompany(o.label); setTitle(""); setJd(undefined); } }} options={companyOptions} placeholder="회사 이름을 고르거나 입력" /></div>
        <div><Label htmlFor="rs-job">직무</Label><ComboInput id="rs-job" value={title} onChange={setTitle} onPick={(o) => { setTitle(o.label); onOpen({ companyName: name, jobTitle: o.label, jdText: jd }); }} options={jobOptions} placeholder={name ? "직무를 고르거나 입력" : "회사를 먼저 골라 주세요"} /></div>
        <button type="button" onClick={() => setJdOpen(true)} className="flex h-11 items-center gap-2 rounded-[10px] border border-dashed border-border px-3 text-left text-[13px] font-medium text-fg-2 hover:bg-surface-2/60">
          <FileText className="size-4 shrink-0 text-primary" />{current.jdText ? "넣은 공고(JD) 보기·바꾸기" : "목록에 없으면 공고(JD) URL·본문 넣기"}
        </button>
        <Button variant="secondary" className="h-11" onClick={onImport} aria-haspopup="dialog"><FolderOpen />내 자료에서 불러오기</Button>
      </div>
      {changed && (name || job) && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-[10px] bg-primary-surface/50 px-3 py-2 text-[13px]">
          <span className="min-w-0 flex-1 text-fg-2">{!name ? "기업명을 채워 주세요." : !job ? `${name}의 어떤 직무인지 고르거나 적어 주세요.` : <><b className="font-semibold text-fg">{name} · {job}</b> 공고로 바꿀까요? 지금 문서는 그대로 남아요.</>}</span>
          <Button size="sm" variant="ghost" onClick={() => { setCompany(current.companyName); setTitle(current.jobTitle); setJd(undefined); }}>취소</Button>
          <Button size="sm" disabled={!name || !job} onClick={() => onOpen({ companyName: name, jobTitle: job, jdText: jd })}>{hasDoc(name, job) ? "이 공고용 문서 열기" : "이 공고용으로 만들기"}<ArrowRight /></Button>
        </div>
      )}
      <JdDialog open={jdOpen} onOpenChange={setJdOpen} initial={jd ?? current.jdText ?? ""} onApply={applyJd} />
    </Card>
  );
}
