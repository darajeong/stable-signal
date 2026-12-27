"use client";
/** 프로젝트 직접 쓰기·고치기. 정해 둔 형식(기간, 핵심성과, 담당 역할, 기술)을 먼저 채우고, 나머지는 '더 자세히'에 둔다 */
import * as React from "react";
import { Plus, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import type { Project, RoleLine } from "@/types";
import { Chip, Input, Label, NativeSelect, Textarea } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { TagInput } from "@/components/ui/tag-input";
import { COMPETENCIES, COMPETENCY_KEYS, compLabel, extractCompetencies } from "@/mocks/competencies";
import { cn } from "@/lib/utils";
import { cleanRoles, linesOf, MAX_ROLES, monthsOf, ROLE_HINT, ROLE_KINDS } from "@/features/project-format";

/** 핵심성과. 한 줄에 하나씩 여러 개 적는다. 경력기술서 작성에서도 쓴다 */
export function OutcomeInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const id = React.useId();
  return (
    <div>
      <Label htmlFor={id}>2. 핵심성과 (HOW + RESULT)</Label>
      <Textarea id={id} rows={4} className="field-sizing-content min-h-[104px]" value={value} onChange={(e) => onChange(e.target.value)} maxLength={2500} placeholder={"예: VOC 데이터 분석과 상담 절차 개선을 통해 반복 문의 20% 감소\n상담 기준을 하나로 맞춰 신규 상담원 교육 기간 2주 단축"} />
      <p className="mt-1 text-[12px] text-muted">무엇을 어떻게 해서 → 무엇이 얼마나 달라졌는지 순서로, 한 줄에 하나씩 적어요.</p>
    </div>
  );
}

const OWN = "직접 적기";
/** 담당 역할의 유형. 목록에서 고르거나 직접 적는다. 비워 두면 어디에도 나오지 않는다 */
function RoleKindInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const [own, setOwn] = React.useState(!ROLE_KINDS.includes(value));
  return (
    <div className="w-[132px] shrink-0 space-y-1.5">
      <NativeSelect value={own ? OWN : value} onChange={(e) => { const typed = e.target.value === OWN; setOwn(typed); onChange(typed ? "" : e.target.value); }} className="h-10 text-[13px]" aria-label={label}>{[...ROLE_KINDS, OWN].map((k) => <option key={k}>{k}</option>)}</NativeSelect>
      {own && <Input value={value} onChange={(e) => onChange(e.target.value)} maxLength={20} placeholder="비워도 돼요" className="h-9 text-[13px]" aria-label={`${label} 직접 적기`} />}
    </div>
  );
}

/** 담당 역할 줄 고치기. 경력기술서에서는 유형을 적지 않으므로 kinds를 끈다 */
export function RoleRows({ value, onChange, kinds = true }: { value: RoleLine[]; onChange: (v: RoleLine[]) => void; kinds?: boolean }) {
  // 줄을 지워도 다른 줄의 입력 칸 상태가 섞이지 않게 줄마다 번호를 붙인다
  const [ids, setIds] = React.useState(() => value.map((_, i) => i));
  const set = (i: number, patch: Partial<RoleLine>) => onChange(value.map((r, n) => (n === i ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-2">
      {value.map((r, i) => (
        <div key={ids[i] ?? i} className="flex flex-wrap items-start gap-2 sm:flex-nowrap">
          {kinds && <RoleKindInput value={r.kind} onChange={(kind) => set(i, { kind })} label={`담당 역할 ${i + 1} 유형`} />}
          <Textarea rows={2} value={r.text} onChange={(e) => set(i, { text: e.target.value.replace(/\n/g, " ") })} placeholder={ROLE_HINT[r.kind] ?? "무엇을, 어떤 자료나 도구로, 누구와, 어디까지 했는지"} className={cn("field-sizing-content min-h-[64px] min-w-0 flex-1", kinds && "order-last basis-full sm:order-none sm:basis-0")} aria-label={`담당 역할 ${i + 1}`} maxLength={450} />
          <Button type="button" size="icon-sm" variant="ghost" className="mt-1 ml-auto sm:ml-0" onClick={() => { setIds(ids.filter((_, n) => n !== i)); onChange(value.filter((_, n) => n !== i)); }} aria-label={`담당 역할 ${i + 1} 지우기`}><X /></Button>
        </div>
      ))}
      {value.length < MAX_ROLES && <Button type="button" size="xs" variant="secondary" onClick={() => { setIds([...ids, Math.max(-1, ...ids) + 1]); onChange([...value, { kind: "", text: "" }]); }}><Plus />담당 역할 추가</Button>}
    </div>
  );
}

/** 시작 달과 끝 달. '지금도 하는 중'이면 끝을 '현재'로 적는다 */
export function PeriodInputs({ value, onChange }: { value: Project["period"]; onChange: (v: Project["period"]) => void }) {
  const now = value.end === "현재", months = monthsOf(value), id = React.useId();
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Input type="month" value={value.start} onChange={(e) => onChange({ ...value, start: e.target.value })} className="h-10 w-[160px]" aria-label="시작한 달" />
        <span className="text-muted">~</span>
        <Input type="month" value={now ? "" : value.end} disabled={now} onChange={(e) => onChange({ ...value, end: e.target.value })} className="h-10 w-[160px]" aria-label="끝난 달" />
        <label htmlFor={id} className="flex items-center gap-1.5 text-[13px] text-fg-2"><input id={id} type="checkbox" checked={now} onChange={(e) => onChange({ ...value, end: e.target.checked ? "현재" : "" })} className="size-4 accent-[var(--primary)]" />지금도 하는 중</label>
        {months > 0 && <span className="num text-[13px] font-medium text-primary">{months}개월</span>}
      </div>
      <p className="mt-1 text-[12px] text-muted">{months > 12 ? "1년이 넘어요. 재직 기간이 아니라 이 성과를 낸 기간으로 좁히면 더 또렷해요." : "재직 기간이 아니라 이 프로젝트를 한 기간이에요. 보통 6개월 안팎으로 적어요."}</p>
    </div>
  );
}

export function ProjectForm({ value, onSave, onCancel }: { value: Project; onSave: (p: Project) => void; onCancel: () => void }) {
  // 형식이 생기기 전에 만든 프로젝트는 적어 둔 역할 한 줄을 첫 줄로 옮겨 온다
  const [p, setP] = React.useState<Project>(() => ({ ...value, roles: value.roles?.length ? value.roles : [{ kind: "", text: value.role.trim() }] }));
  const set = <K extends keyof Project>(k: K, v: Project[K]) => setP((x) => ({ ...x, [k]: v }));
  const roles = p.roles ?? [];
  const suggest = () => { const comps = extractCompetencies([p.name, p.purpose, p.problem, p.process, ...roles.map((r) => r.text), p.outcome, ...p.tools].join(" ")).map((c) => c.key); set("competencies", [...new Set([...p.competencies, ...comps])]); set("aiTags", [...new Set([...p.aiTags, ...comps.slice(0, 4).map(compLabel)])]); toast("본문에서 관련 역량을 추천했어요."); };
  const save = () => {
    if (!p.name.trim()) { toast.error("프로젝트명을 입력해 주세요."); return; }
    const kept = cleanRoles(roles);
    // 역할 줄을 고쳤으면 다른 화면이 쓰는 한 줄 역할(role)도 맞춘다
    const role = JSON.stringify(kept) === JSON.stringify(cleanRoles(value.roles ?? [])) ? p.role : kept.map((r) => r.text).join(", ");
    onSave({ ...p, outcome: linesOf(p.outcome).join("\n"), roles: kept, role, originalName: p.originalName || p.name, updatedAt: new Date().toISOString() });
  };
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-[1fr_220px]">
        <div><Label>프로젝트명 *</Label><Input value={p.name} onChange={(e) => set("name", e.target.value)} placeholder="예: 고객 구매 데이터 분석 기반 리타겟팅 개선" /></div>
        <div><Label>소속 회사 또는 기관</Label><Input value={p.org} onChange={(e) => set("org", e.target.value)} /></div>
      </div>
      <div><Label>1. 기간</Label><PeriodInputs value={p.period} onChange={(v) => set("period", v)} /></div>
      <OutcomeInput value={p.outcome} onChange={(v) => set("outcome", v)} />
      <div><Label>3. 담당 역할</Label><p className="-mt-1 mb-2 text-[12px] text-muted">무엇을, 어떤 자료나 도구로, 누구와, 어디까지 했는지 자세히 적어요. 왼쪽 유형은 ‘직접 적기’로 바꿔 적거나 비워 둘 수 있고, 비워 두면 나오지 않아요.</p><RoleRows value={roles} onChange={(v) => set("roles", v)} /></div>
      <div><Label>4. 기술</Label>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><div className="mb-1 text-[12px] text-muted">활용 기술·도구</div><TagInput value={p.tools} onChange={(v) => set("tools", v)} suggestions={["SQL", "Python", "Excel", "Tableau", "Figma"]} /></div>
          <div><div className="mb-1 text-[12px] text-muted">업무 지식·프로세스</div><TagInput value={p.knowledge ?? []} onChange={(v) => set("knowledge", v)} suggestions={["데이터 분석", "VOC 분석", "요구사항 정의", "서비스 기획", "프로젝트 관리"]} /></div>
        </div>
      </div>
      <details className="rounded-[12px] border border-border px-4 py-3">
        <summary className="cursor-pointer text-[13px] font-medium text-fg-2">더 자세히 (배경, 문제, 한 일, 숫자 성과, 역량)</summary>
        <div className="mt-4 space-y-4">
          {([["purpose", "프로젝트 목적"], ["problem", "문제 상황"], ["process", "해결 과정"]] as const).map(([k, l]) => <div key={k}><Label>{l}</Label><Textarea rows={2} value={p[k]} onChange={(e) => set(k, e.target.value)} /></div>)}
          <div><Label>정량적 성과 (수치로)</Label><TagInput value={p.quantitative} onChange={(v) => set("quantitative", v)} placeholder="예: 전환율 3.1% → 5.5%" /></div>
          <div><Label>정성적 성과</Label><TagInput value={p.qualitative} onChange={(v) => set("qualitative", v)} /></div>
          <div className="grid gap-3 sm:grid-cols-2"><div><Label>관련 산업</Label><TagInput value={p.industries} onChange={(v) => set("industries", v)} /></div><div><Label>프로젝트 링크</Label><Input value={p.link ?? ""} onChange={(e) => set("link", e.target.value)} placeholder="https://" /></div></div>
          <div><Label>원본 프로젝트명</Label><Input value={p.originalName} onChange={(e) => set("originalName", e.target.value)} placeholder="사내에서 부르던 이름" /></div>
          <div><div className="mb-1.5 flex items-center justify-between"><Label className="mb-0">관련 역량</Label><Button type="button" size="xs" variant="soft" onClick={suggest}><Sparkles />AI 역량 추천</Button></div><div className="flex flex-wrap gap-1.5">{COMPETENCY_KEYS.map((k) => <Chip key={k} active={p.competencies.includes(k)} onClick={() => set("competencies", p.competencies.includes(k) ? p.competencies.filter((x) => x !== k) : [...p.competencies, k])}>{COMPETENCIES[k].label}</Chip>)}</div></div>
        </div>
      </details>
      <div className="flex justify-end gap-2 border-t border-border pt-4"><Button variant="secondary" size="sm" onClick={onCancel}>취소</Button><Button size="sm" onClick={save}>저장</Button></div>
    </div>
  );
}
