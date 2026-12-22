"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, X } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { Badge, Card, CardHeader, Input, NativeSelect, SimBadge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { defaultWatchRules, type WatchRules } from "@/features/agent/watch-rules";
import { latestVersion, makeEvent, type ProcessResult } from "@/features/agent/engine";
import { seoulDay } from "@/lib/schedule";
import { COMPANIES } from "@/mocks/companies";
import { JOBS } from "@/mocks/jobs";
import { DecisionBadge } from "@/components/agents/run-view";

const companies = COMPANIES.map(company => ({ id: company.id, label: company.name }));
const jobs = JOBS.map(job => ({ id: job.id, label: `${COMPANIES.find(c => c.id === job.companyId)?.name} · ${job.title}` }));

function TargetList({ label, options, selected, change }: {
  label: string;
  options: { id: string; label: string }[];
  selected: string[];
  change: (id: string, add: boolean) => void;
}) {
  return (
    <section className="space-y-2">
      <label className="block text-sm font-semibold">{label}
        <NativeSelect className="mt-1 w-full" value="" onChange={e => { if (e.target.value) change(e.target.value, true); }}>
          <option value="">추가할 대상 선택</option>
          {options.filter(option => !selected.includes(option.id)).map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </NativeSelect>
      </label>
      <ul className="flex flex-wrap gap-1.5">
        {options.filter(option => selected.includes(option.id)).map(option => (
          <li key={option.id} className="flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs">
            {option.label}
            <button type="button" className="rounded p-1 hover:bg-surface-2" aria-label={`${option.label} ${label}에서 제거`} onClick={() => change(option.id, false)}><X className="size-3.5" /></button>
          </li>
        ))}
      </ul>
      {selected.length === 0 && <p className="text-xs text-muted">등록된 대상이 없어요.</p>}
    </section>
  );
}

function changeSet(list: string[], id: string, add: boolean) {
  return add ? [...new Set([...list, id])] : list.filter(item => item !== id);
}

export function WatchPanel() {
  const { d, user } = useUserData();
  const update = useData(s => s.update);
  const ingest = useData(s => s.ingest);
  const rules = d.watchRules ?? defaultWatchRules;
  const setRules = (patch: Partial<WatchRules>) => update(current => ({ watchRules: { ...(current.watchRules ?? defaultWatchRules), ...patch } }));
  const [jobId, setJobId] = useState(d.monitoredJobs[0] ?? "lg-tvod");
  const [asOf, setAsOf] = useState(() => seoulDay());
  const [result, setResult] = useState<ProcessResult["run"]>();
  const version = latestVersion(d, jobId);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader icon={<Bell className="size-4" />} title="지켜보는 대상" desc={`${user.name} 프로필에 변경 내용이 자동으로 저장돼요.`} action={<SimBadge />} />
        <div className="grid gap-5 px-5 pb-5 lg:grid-cols-2">
          <TargetList label="관심 공고" options={jobs} selected={d.monitoredJobs}
            change={(id, add) => update(current => ({ monitoredJobs: changeSet(current.monitoredJobs, id, add) }))} />
          <TargetList label="관심 기업" options={companies} selected={d.profile.interestCompanies}
            change={(id, add) => update(current => ({ profile: { ...current.profile, interestCompanies: changeSet(current.profile.interestCompanies, id, add) } }))} />
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={rules.disclosures} onChange={event => setRules({ disclosures: event.target.checked })} />지원 기업의 관련 공시 확인</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={rules.applicationUpdates} onChange={event => setRules({ applicationUpdates: event.target.checked })} />지원 상태 변경에 따른 알림과 준비 자료</label>
            <label className="block text-sm font-semibold">마감 알림
              <NativeSelect className="mt-1 w-full" value={rules.deadlineDays}
                onChange={event => setRules({ deadlineDays: Number(event.target.value) as WatchRules["deadlineDays"] })}>
                <option value={0}>끄기</option><option value={1}>1일 이내</option><option value={3}>3일 이내</option><option value={7}>7일 이내</option>
              </NativeSelect>
            </label>
            <p className="text-xs text-muted">관심 공고·기업과 지원 준비 건에 적용해요. 이미 지원했거나 종료된 건은 마감 알림을 보내지 않아요.</p>
          </div>
          <div>
            <TargetList label="제외 기업" options={companies} selected={rules.excludedCompanies}
              change={(id, add) => setRules({ excludedCompanies: changeSet(rules.excludedCompanies, id, add) })} />
            <p className="mt-2 text-xs text-muted">관심 대상으로 등록되어 있어도 제외 기업의 이벤트는 알림 없이 기록해요.</p>
          </div>
        </div>
      </Card>
      <Card>
        <CardHeader title="마감 알림 미리 보기" desc="날짜를 고르면 그날 마감 알림이 오는지 바로 볼 수 있어요. 실제 알림은 보내지 않아요." />
        <form className="space-y-3 px-5 pb-5" onSubmit={event => {
          event.preventDefault();
          const next = ingest(makeEvent(d.userId, "DEADLINE_CHECK", jobId, version.version, { deadlineAsOf: asOf }, "마감 알림 시뮬레이션"));
          setResult(next.run);
        }}>
          <div className="grid items-end gap-3 sm:grid-cols-[2fr_1fr_auto]">
            <label className="text-sm">확인할 공고<NativeSelect className="mt-1 w-full" value={jobId} onChange={event => setJobId(event.target.value)}>
              {jobs.map(job => <option key={job.id} value={job.id}>{job.label}</option>)}
            </NativeSelect></label>
            <label className="text-sm">확인 기준일<Input className="mt-1" required type="date" value={asOf} onChange={event => setAsOf(event.target.value)} /></label>
            <Button type="submit">마감 확인 실행</Button>
          </div>
          <p className="text-xs text-muted">공고 v{version.version} 마감 {seoulDay(version.deadline)} · 한국 시간 기준</p>
          {result && <div role="status" className="space-y-1 rounded-lg bg-surface-2 p-3 text-sm">
            <DecisionBadge d={result.decision} code={result.reasonCode} />
            <p>{result.reason}</p>
            <Link className="text-primary hover:underline" href={`/inbox?tab=activity&run=${encodeURIComponent(result.id)}`}>처리 기록 보기</Link>
          </div>}
          <Link className="text-sm text-primary hover:underline" href="/demo">공고·공시·지원 상태 예제 실행 보기</Link>
        </form>
      </Card>
    </div>
  );
}
