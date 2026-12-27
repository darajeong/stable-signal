"use client";
/**
 * 경력기술서 프로젝트 앞뒤에 넣을 내용 고치기: 인적 사항 / 학력 / 교육 과정 / 강점 / 회사 경력 / 자격증·어학·수상.
 * 한 줄로 저장해 둔 학력과 회사를 칸으로 나눠 보여 주고, 저장할 때 다시 한 줄로 합친다. 건드리지 않은 줄은 적힌 그대로 둔다.
 */
import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { CareerProfile } from "@/types";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/overlay";
import { CatalogTagInput } from "@/components/ui/catalog-input";
import { LanguageInput } from "@/components/ui/language-input";
import { TagInput } from "@/components/ui/tag-input";
import { isCourse, type IntroPart } from "@/features/career-intro";
import { differing, sourcesOf } from "@/features/career-history";
import { companyLine, COURSE_STATUS, courseLine, parseCompany, parseCourse, parseSchool, schoolLine, type Company, type Course, type RowKey, type School, type Span } from "@/features/career-rows";
import { certLabel, CERTIFICATES } from "@/mocks/catalog";
import { useData, useUserData } from "@/stores/data";

const TITLE: Record<IntroPart, { title: string; desc: string }> = {
  personal: { title: "인적 사항", desc: "이름과 총 경력은 문서 맨 위에 들어가요. 생년월일과 성별은 필요한 회사에만 넣고, AI에게 보내지 않아요." },
  education: { title: "학력", desc: "최근 학교부터 적어요. 대학교를 나왔으면 고등학교는 보통 적지 않아요." },
  learned: { title: "교육 과정", desc: "부트캠프처럼 학교 밖에서 등록해 다닌 과정만 적어요. 비워 두면 문서에 나오지 않아요." },
  strengths: { title: "강점", desc: "한 줄에 하나씩, 3~5개가 알맞아요." },
  work: { title: "회사 경력", desc: "직원으로 다닌 회사만 적어요. 프로젝트를 함께한 고객사는 프로젝트에 적어요." },
  extra: { title: "자격증·어학·수상", desc: "문서 맨 뒤에 들어가요. 여기서 고치면 내 프로필에도 저장돼요." },
};

export function IntroEditDialog({ part, onClose }: { part: IntroPart | null; onClose: () => void }) {
  return <Dialog open={!!part} onOpenChange={(open) => !open && onClose()}>{part && <Editor key={part} part={part} onClose={onClose} />}</Dialog>;
}

function Editor({ part, onClose }: { part: IntroPart; onClose: () => void }) {
  const { d, user, mine } = useUserData();
  const setProfile = useData((s) => s.setProfile), update = useData((s) => s.update);
  const p = d.profile, form = React.useId();
  const save = (patch: Partial<CareerProfile>) => { setProfile(patch); toast.success("저장했어요."); onClose(); };
  // 수상 칸에 적혀 있던 교육 수료도 문서에서는 교육 과정에 나온다. 여기서 같이 고치고, 저장하면 교육 과정으로 옮긴다
  const moved = p.awards.filter(isCourse), prizes = p.awards.filter((x) => !isCourse(x));
  const lines = { education: p.education ?? [], learned: [...(p.learned ?? []), ...moved], work: p.work ?? [] };
  /** 여러 줄인 칸. 자료마다 값이 달랐던 줄에는 무엇이 다른지 적어 주고, 저장하면 확인한 것으로 본다 */
  const rows = (key: RowKey) => ({
    form, lines: lines[key], notes: differing(key, lines[key], d.history),
    from: (line: string) => {
      const files = sourcesOf(key, line, d.documents, d.history), award = key === "learned" && moved.includes(line);
      const found = files.length ? files : award ? d.documents.filter((x) => x.aiFacts?.awards?.includes(line)).map((x) => x.title ?? x.name) : [];
      return found.length ? `${[...new Set(found)].slice(0, 3).join(", ")}에서 찾았어요` : award ? "내 프로필의 수상 칸에 적혀 있던 내용이에요" : "직접 적은 내용이에요";
    },
    onSave: (value: string[]) => { update((dd) => (dd.history ? { history: { ...dd.history, checked: [...new Set([...(dd.history.checked ?? []), key])] } } : {})); save({ [key]: value, ...(key === "learned" && moved.length && { awards: prizes }) }); },
  });
  return (
    <DialogContent title={TITLE[part].title} desc={TITLE[part].desc} size="lg" footer={<><Button variant="secondary" size="sm" onClick={onClose}>취소</Button><Button size="sm" type="submit" form={form}>저장</Button></>}>
      {part === "personal" ? <Personal form={form} name={user.name} canName={mine} profile={p} onSave={save} />
        : part === "strengths" ? <Strengths form={form} value={p.strengths ?? []} onSave={(strengths) => save({ strengths })} />
        : part === "extra" ? <Extra form={form} profile={{ ...p, awards: prizes }} onSave={(patch) => save({ ...patch, awards: [...(patch.awards ?? prizes), ...moved] })} />
        : part === "education" ? <Rows {...rows("education")} parse={parseSchool} line={schoolLine} add="학교 추가">{(x, set) => <SchoolFields x={x} set={set} />}</Rows>
        : part === "work" ? <Rows {...rows("work")} parse={parseCompany} line={companyLine} add="회사 추가">{(x, set) => <CompanyFields x={x} set={set} />}</Rows>
        : <Rows {...rows("learned")} parse={parseCourse} line={courseLine} add="과정 추가">{(x, set) => <CourseFields x={x} set={set} />}</Rows>}
    </DialogContent>
  );
}

function Personal({ form, name, canName, profile, onSave }: { form: string; name: string; canName: boolean; profile: CareerProfile; onSave: (patch: Partial<CareerProfile>) => void }) {
  const [v, setV] = React.useState({ name, resumeBirth: profile.resumeBirth ?? "", gender: profile.gender ?? "", years: profile.totalYears ? String(profile.totalYears) : "" });
  const id = React.useId();
  return (
    <form id={form} className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); onSave({ totalYears: Math.min(45, Math.max(0, Number(v.years) || 0)), resumeBirth: v.resumeBirth, gender: v.gender, ...(canName && v.name.trim() && { name: v.name.trim() }) }); }}>
      <div><Label htmlFor={`${id}n`}>이름</Label><Input id={`${id}n`} value={v.name} maxLength={20} disabled={!canName} autoComplete="name" onChange={(e) => setV({ ...v, name: e.target.value })} /></div>
      <div><Label htmlFor={`${id}y`}>총 경력 (년)</Label><Input id={`${id}y`} type="number" min={0} max={45} step="any" inputMode="decimal" placeholder="예: 5.5" value={v.years} onChange={(e) => setV({ ...v, years: e.target.value })} /></div>
      <div><Label htmlFor={`${id}b`}>생년월일 (선택)</Label><Input id={`${id}b`} type="date" min="1930-01-01" max="2015-12-31" value={v.resumeBirth} onChange={(e) => setV({ ...v, resumeBirth: e.target.value })} /></div>
      <div><Label htmlFor={`${id}g`}>성별 (선택)</Label><NativeSelect id={`${id}g`} value={v.gender} onChange={(e) => setV({ ...v, gender: e.target.value as typeof v.gender })}><option value="">적지 않음</option><option>여성</option><option>남성</option></NativeSelect></div>
    </form>
  );
}

function Strengths({ form, value, onSave }: { form: string; value: string[]; onSave: (lines: string[]) => void }) {
  const [text, setText] = React.useState(value.join("\n"));
  return (
    <form id={form} onSubmit={(e) => { e.preventDefault(); onSave(text.split("\n").map((x) => x.trim()).filter(Boolean)); }}>
      <Textarea rows={Math.min(12, Math.max(5, value.length + 2))} value={text} onChange={(e) => setText(e.target.value)} aria-label="강점" placeholder={"예: 데이터 분석: SQL로 고객을 나누고 캠페인 대상을 정함\n예: 협업: 개발자, 디자이너와 일정을 맞춰 출시"} />
    </form>
  );
}

function Extra({ form, profile, onSave }: { form: string; profile: CareerProfile; onSave: (patch: Partial<CareerProfile>) => void }) {
  const [v, setV] = React.useState({ certificates: profile.certificates, languages: profile.languages, awards: profile.awards });
  const id = React.useId();
  return (
    <form id={form} className="space-y-5" onSubmit={(e) => { e.preventDefault(); onSave(v); }}>
      <div><Label htmlFor={`${id}c`}>자격증</Label><CatalogTagInput id={`${id}c`} value={v.certificates} onChange={(certificates) => setV({ ...v, certificates })} list={CERTIFICATES} label={certLabel} describe={(c) => [c.group, c.issuer].filter(Boolean).join(" · ")} placeholder="예: ADsP, 컴활, SQLD" /></div>
      <div><Label htmlFor={`${id}l`}>어학</Label><LanguageInput id={`${id}l`} value={v.languages} onChange={(languages) => setV({ ...v, languages })} /></div>
      <div><Label>수상</Label><TagInput value={v.awards} onChange={(awards) => setV({ ...v, awards })} /></div>
    </form>
  );
}

type Set<T> = (patch: Partial<T>) => void;
function Rows<T extends Span & { name: string }>({ form, lines, notes, from, parse, line, add, onSave, children }: { form: string; lines: string[]; notes: { line: string; note: string }[]; /** 이 줄이 어디서 왔는지 */ from: (line: string) => string; parse: (line: string) => T; line: (x: T) => string; add: string; onSave: (lines: string[]) => void; children: (x: T, set: Set<T>) => React.ReactNode }) {
  const next = React.useRef(lines.length || 1);
  const [rows, setRows] = React.useState(() => (lines.length ? lines : [""]).map((raw, id) => ({ id, raw, x: parse(raw) })));
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const kept = rows.map((r) => ({ ...r, text: line(r.x) })).filter((r) => r.text);
    if (kept.some((r) => !r.x.name.trim())) { toast.error("이름을 적지 않은 칸이 있어요.", { description: "이름을 적거나 휴지통을 눌러 빼 주세요." }); return; }
    onSave(kept.map((r) => (r.raw && line(parse(r.raw)) === r.text ? r.raw : r.text)));
  };
  return (
    <form id={form} onSubmit={save} className="space-y-3">
      {rows.map((r) => (
        <div key={r.id} className="relative rounded-[12px] border border-border p-4 pr-12">
          {notes.filter((n) => n.line === r.raw).map((n) => <p key={n.note} className="mb-3 text-[12.5px] text-warning">{n.note}</p>)}
          <div className="grid gap-3 sm:grid-cols-2">{children(r.x, (patch) => setRows((list) => list.map((o) => (o.id === r.id ? { ...o, x: { ...o.x, ...patch } } : o))))}</div>
          {r.raw && <p className="mt-3 truncate text-[12px] text-muted">{from(r.raw)}</p>}
          <Button type="button" size="icon-sm" variant="ghost" className="absolute top-2.5 right-2.5" aria-label={`${r.x.name || "빈 칸"} 빼기`} title="빼기" onClick={() => setRows((list) => list.filter((o) => o.id !== r.id))}><Trash2 /></Button>
        </div>
      ))}
      <Button type="button" size="sm" variant="secondary" onClick={() => setRows((list) => [...list, { id: next.current++, raw: "", x: parse("") }])}><Plus />{add}</Button>
    </form>
  );
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: (id: string) => React.ReactNode }) {
  const id = React.useId();
  return <div className={wide ? "sm:col-span-2" : undefined}><Label htmlFor={id} className="text-[12.5px]">{label}</Label>{children(id)}</div>;
}
/** 시작한 달과 끝난 달. now가 있으면 '지금도 다니는 중'을 고를 수 있다 */
function Months({ x, set, from, to, now }: { x: Span; set: Set<Span>; from: string; to: string; now?: string }) {
  const present = x.end === "현재", id = React.useId();
  return (
    <>
      <Field label={from}>{(f) => <Input id={f} type="month" className="h-10" value={x.start} onChange={(e) => set({ start: e.target.value })} />}</Field>
      <div>
        <div className="flex items-start justify-between gap-2"><Label htmlFor={`${id}e`} className="text-[12.5px]">{to}</Label>
          {now && <label className="flex items-center gap-1.5 text-[12.5px] text-fg-2"><input type="checkbox" className="size-4 accent-[var(--primary)]" checked={present} onChange={(e) => set({ end: e.target.checked ? "현재" : "" })} />{now}</label>}</div>
        <Input id={`${id}e`} type="month" className="h-10" disabled={present} value={present ? "" : x.end} onChange={(e) => set({ end: e.target.value })} />
      </div>
    </>
  );
}
function SchoolFields({ x, set }: { x: School; set: Set<School> }) {
  return (
    <>
      <Field label="학교">{(id) => <Input id={id} className="h-10" value={x.name} maxLength={80} placeholder="예: 가나대학교" onChange={(e) => set({ name: e.target.value })} />}</Field>
      <Field label="전공·학위">{(id) => <Input id={id} className="h-10" value={x.major} maxLength={100} placeholder="예: 경영학과 학사" onChange={(e) => set({ major: e.target.value })} />}</Field>
      <Months x={x} set={set} from="입학" to="졸업" now="재학 중" />
      <Field label="학점">{(id) => <Input id={id} className="h-10" value={x.gpa} maxLength={6} inputMode="decimal" placeholder="예: 3.8" onChange={(e) => set({ gpa: e.target.value.replace(/[^\d.]/g, "") })} />}</Field>
      <Field label="만점">{(id) => <Input id={id} className="h-10" value={x.scale} maxLength={6} inputMode="decimal" placeholder="예: 4.5" onChange={(e) => set({ scale: e.target.value.replace(/[^\d.]/g, "") })} />}</Field>
    </>
  );
}
function CompanyFields({ x, set }: { x: Company; set: Set<Company> }) {
  return (
    <>
      <Field label="회사">{(id) => <Input id={id} className="h-10" value={x.name} maxLength={80} placeholder="예: 가나미디어" onChange={(e) => set({ name: e.target.value })} />}</Field>
      <Field label="부서·직책">{(id) => <Input id={id} className="h-10" value={x.team} maxLength={100} placeholder="예: 광고 분석팀 매니저" onChange={(e) => set({ team: e.target.value })} />}</Field>
      <Months x={x} set={set} from="입사" to="퇴사" now="재직 중" />
    </>
  );
}
function CourseFields({ x, set }: { x: Course; set: Set<Course> }) {
  return (
    <>
      <Field label="기관과 과정 이름" wide>{(id) => <Input id={id} className="h-10" value={x.name} maxLength={120} placeholder="예: 가나과학원 데이터 분석 과정" onChange={(e) => set({ name: e.target.value })} />}</Field>
      <Months x={x} set={set} from="시작" to="끝" />
      <Field label="수료 여부">{(id) => <NativeSelect id={id} className="h-10" value={x.status} onChange={(e) => set({ status: e.target.value })}><option value="">적지 않음</option>{COURSE_STATUS.map((s) => <option key={s}>{s}</option>)}</NativeSelect>}</Field>
      <Field label="한 줄 설명 (선택)">{(id) => <Input id={id} className="h-10" value={x.topics} maxLength={200} placeholder="예: 통계, SQL, 팀 프로젝트" onChange={(e) => set({ topics: e.target.value })} />}</Field>
    </>
  );
}
