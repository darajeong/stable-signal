"use client";
/** 지원 건 추가와 고치기 (로그인한 사람). 분석해 둔 내 공고를 고르거나 회사와 공고 제목을 직접 적는다 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { Input, Label, NativeSelect } from "@/components/ui/primitives";
import { cleanUrl, companyIdOf, findApplication, makeApplication } from "@/features/my-application";
import { setSaved } from "@/features/job-history";
import { appInfo } from "@/lib/lookup";
import { seoulDay } from "@/lib/schedule";
import { useData, useUserData } from "@/stores/data";
import { APP_STAGES, type Application, type AppStage } from "@/types";

export function ApplicationForm({ open, onClose, app }: { open: boolean; onClose: () => void; /** 있으면 고치기 */ app?: Application }) {
  return <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>{open && <Form onClose={onClose} app={app} />}</Dialog>;
}

function Form({ onClose, app }: { onClose: () => void; app?: Application }) {
  const { d } = useUserData(), update = useData((s) => s.update), router = useRouter();
  const records = (d.jobHistory ?? []).filter((r) => r.kind === "custom" && r.text && !findApplication(d.applications, { company: r.companyName, title: r.title, url: r.source?.url, recordId: r.id }));
  const [recordId, setRecordId] = React.useState(app?.posting?.recordId ?? "");
  const [f, setF] = React.useState({ company: app ? appInfo(app).name : "", title: app ? appInfo(app).title : "", url: app?.posting?.url ?? "", deadline: app?.deadline ? seoulDay(app.deadline) : "", stage: app?.stage ?? "지원 준비" as AppStage });
  const id = React.useId();
  const set = (key: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [key]: e.target.value });
  const pick = (value: string) => {
    const r = records.find((x) => x.id === value);
    setRecordId(value);
    setF({ ...f, company: r?.companyName ?? "", title: r?.title ?? "", url: r?.source?.url ?? "" });
  };
  const save = () => {
    const company = f.company.trim(), title = f.title.trim(), url = f.url.trim();
    if (!company || !title) { toast.error("회사와 공고 제목을 적어 주세요."); return; }
    if (url && !cleanUrl(url)) { toast.error("공고 주소를 확인해 주세요.", { description: "https:// 로 시작하는 주소를 넣어 주세요." }); return; }
    const old = findApplication(d.applications.filter((a) => a.id !== app?.id), { company, title, url: cleanUrl(url), recordId: recordId || undefined });
    if (old) { toast.error("이미 지원 현황에 있는 공고예요.", { action: { label: "열기", onClick: () => router.push(`/applications/${old.id}`) } }); return; }
    if (app) {
      update((dd) => ({ applications: dd.applications.map((a) => (a.id === app.id ? { ...a, companyId: companyIdOf(dd, company), deadline: f.deadline, updatedAt: new Date().toISOString(), posting: { ...a.posting, company, title, url: cleanUrl(url) } } : a)) }));
      toast.success("고쳤어요.");
    } else {
      const made = makeApplication(d, { company, title, url, deadline: f.deadline, stage: f.stage, recordId: recordId || undefined });
      // 최근 기록에서 밀려나지 않게 관심 공고에도 담아 둔다
      update((dd) => ({ applications: [made, ...dd.applications], ...(recordId && { jobHistory: setSaved(dd.jobHistory, recordId, true) }) }));
      toast.success("지원 현황에 넣었어요.", { action: { label: "열기", onClick: () => router.push(`/applications/${made.id}`) } });
    }
    onClose();
  };
  return (
    <DialogContent title={app ? "공고 정보 고치기" : "지원 건 추가"} desc={app ? undefined : "지원할 공고나 이미 지원한 공고를 넣어 두세요."} size="sm" footer={<><Button size="sm" variant="secondary" onClick={onClose}>취소</Button><Button size="sm" type="submit" form={id}>{app ? "저장" : "추가"}</Button></>}>
      <form id={id} className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
        {!app && records.length > 0 && <div><Label htmlFor={`${id}-r`}>분석한 내 공고에서 고르기</Label><NativeSelect id={`${id}-r`} className="w-full" value={recordId} onChange={(e) => pick(e.target.value)}><option value="">직접 적기</option>{records.map((r) => <option key={r.id} value={r.id}>{[r.companyName, r.title].filter(Boolean).join(" · ")}</option>)}</NativeSelect></div>}
        <div><Label htmlFor={`${id}-c`}>회사</Label><Input id={`${id}-c`} required maxLength={100} value={f.company} onChange={set("company")} /></div>
        <div><Label htmlFor={`${id}-t`}>공고 제목</Label><Input id={`${id}-t`} required maxLength={200} value={f.title} onChange={set("title")} /></div>
        <div><Label htmlFor={`${id}-u`}>공고 주소 (선택)</Label><Input id={`${id}-u`} inputMode="url" placeholder="https://" value={f.url} onChange={set("url")} /></div>
        <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
          <div><Label htmlFor={`${id}-d`}>마감일 (선택)</Label><Input id={`${id}-d`} type="date" value={f.deadline} onChange={set("deadline")} /></div>
          {!app && <div><Label htmlFor={`${id}-s`}>단계</Label><NativeSelect id={`${id}-s`} className="w-full" value={f.stage} onChange={set("stage")}>{APP_STAGES.map((s) => <option key={s}>{s}</option>)}</NativeSelect></div>}
        </div>
      </form>
    </DialogContent>
  );
}
