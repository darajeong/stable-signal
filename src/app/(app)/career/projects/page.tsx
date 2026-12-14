"use client";
import * as React from "react";
import { Archive, ArchiveRestore, Copy, LayoutGrid, List, MoreHorizontal, PenLine, Plus, Search, Sparkles, Star, Trash2 } from "lucide-react";
import type { CompetencyKey, Project } from "@/types";
import { useData, useUserData } from "@/stores/data";
import { Badge, Card, Chip, Empty, Input, Label, NativeSelect, PageHeader, Segmented, Textarea, InferBadge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger, Sheet } from "@/components/ui/overlay";
import { TagInput } from "@/components/ui/tag-input";
import { Sig } from "@/components/brand/sig";
import { COMPETENCIES, COMPETENCY_KEYS, compLabel, extractCompetencies } from "@/mocks/competencies";
import { cn, uid } from "@/lib/utils";
import { toast } from "sonner";

const blank = (userId: string): Project => ({ id: uid("p"), userId, name: "", originalName: "", period: { start: "2025-01", end: "2025-06" }, org: "", purpose: "", problem: "", process: "", role: "", outcome: "", quantitative: [], qualitative: [], tools: [], competencies: [], industries: [], evidence: [], aiTags: [], updatedAt: new Date().toISOString() });

/** 같은 경험을 직무 관점별로 다르게 표현 (등록된 사실만 사용) */
function perspectives(p: Project) {
  const m = p.quantitative[0] ?? p.outcome;
  return [
    { role: "마케팅", text: `${p.purpose}을(를) 위해 ${p.process.split(/[,·]/)[0]}을(를) 실행해 ${m}의 고객·매출 성과를 만들었습니다.` },
    { role: "컨설팅", text: `[문제] ${p.problem} → [접근] ${p.process} → [결과] ${m}. 이해관계자 합의를 이끈 구조화 경험입니다.` },
    { role: "데이터 분석", text: `${p.tools.filter((t) => /SQL|Python|Tableau|BigQuery|Excel/i.test(t)).join("·") || "분석 도구"}로 ${p.problem.slice(0, 30)}… 문제를 정량화하고, ${m}로 효과를 검증했습니다.` },
    { role: "AI 기획", text: `${p.problem.slice(0, 32)}… 문제를 자동화·개인화 관점에서 재정의할 수 있는 근거 데이터를 확보한 경험(${m})입니다.` },
    { role: "PM", text: `가설: ${p.purpose} / 실행: ${p.role} / 지표: ${m}. 우선순위를 정하고 협업 조직과 결과를 낸 경험입니다.` },
  ];
}

function ProjectForm({ value, onSave, onCancel }: { value: Project; onSave: (p: Project) => void; onCancel: () => void }) {
  const [p, setP] = React.useState(value);
  const set = <K extends keyof Project>(k: K, v: Project[K]) => setP((x) => ({ ...x, [k]: v }));
  const suggest = () => { const comps = extractCompetencies([p.name, p.purpose, p.problem, p.process, p.role, p.outcome, ...p.tools].join(" ")).map((c) => c.key); set("competencies", [...new Set([...p.competencies, ...comps])]); set("aiTags", comps.slice(0, 4).map(compLabel)); toast("본문에서 관련 역량을 추천했어요."); };
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><Label>프로젝트명 *</Label><Input value={p.name} onChange={(e) => set("name", e.target.value)} placeholder="예: 고객 구매 데이터 분석 기반 리타겟팅 개선" /></div>
        <div><Label>원본 프로젝트명</Label><Input value={p.originalName} onChange={(e) => set("originalName", e.target.value)} placeholder="사내에서 부르던 이름" /></div>
        <div><Label>소속 회사 또는 기관</Label><Input value={p.org} onChange={(e) => set("org", e.target.value)} /></div>
        <div><Label>시작</Label><Input type="month" value={p.period.start} onChange={(e) => set("period", { ...p.period, start: e.target.value })} /></div>
        <div><Label>종료</Label><Input type="month" value={p.period.end} onChange={(e) => set("period", { ...p.period, end: e.target.value })} /></div>
      </div>
      {([["purpose", "프로젝트 목적"], ["problem", "문제 상황"], ["process", "해결 과정"], ["role", "수행 역할"], ["outcome", "핵심 성과"]] as const).map(([k, l]) => <div key={k}><Label>{l}</Label><Textarea rows={2} value={p[k]} onChange={(e) => set(k, e.target.value)} /></div>)}
      <div><Label>정량적 성과 (수치로)</Label><TagInput value={p.quantitative} onChange={(v) => set("quantitative", v)} placeholder="예: 전환율 3.1% → 5.5%" /></div>
      <div><Label>정성적 성과</Label><TagInput value={p.qualitative} onChange={(v) => set("qualitative", v)} /></div>
      <div className="grid gap-3 sm:grid-cols-2"><div><Label>활용 기술</Label><TagInput value={p.tools} onChange={(v) => set("tools", v)} suggestions={["SQL", "Python", "Excel", "Tableau", "Figma"]} /></div><div><Label>관련 산업</Label><TagInput value={p.industries} onChange={(v) => set("industries", v)} /></div></div>
      <div><Label>프로젝트 링크</Label><Input value={p.link ?? ""} onChange={(e) => set("link", e.target.value)} placeholder="https://" /></div>
      <div><div className="mb-1.5 flex items-center justify-between"><Label className="mb-0">관련 역량</Label><Button type="button" size="xs" variant="soft" onClick={suggest}><Sparkles />AI 역량 추천</Button></div><div className="flex flex-wrap gap-1.5">{COMPETENCY_KEYS.map((k) => <Chip key={k} active={p.competencies.includes(k)} onClick={() => set("competencies", p.competencies.includes(k) ? p.competencies.filter((x) => x !== k) : [...p.competencies, k])}>{COMPETENCIES[k].label}</Chip>)}</div></div>
      <div className="flex justify-end gap-2 border-t border-border pt-4"><Button variant="secondary" size="sm" onClick={onCancel}>취소</Button><Button size="sm" onClick={() => { if (!p.name.trim()) { toast.error("프로젝트명을 입력해 주세요."); return; } onSave({ ...p, originalName: p.originalName || p.name, updatedAt: new Date().toISOString() }); }}>저장</Button></div>
    </div>
  );
}

export default function ProjectsPage() {
  const { d } = useUserData();
  const upsert = useData((s) => s.upsertProject);
  const remove = useData((s) => s.removeProject);
  const [view, setView] = React.useState<"card" | "list">("card");
  const [q, setQ] = React.useState("");
  const [comp, setComp] = React.useState<CompetencyKey | "">("");
  const [sort, setSort] = React.useState<"최신순" | "성과 많은 순" | "이름순">("최신순");
  const [showArchived, setShowArchived] = React.useState(false);
  const [edit, setEdit] = React.useState<Project | null>(null);
  const [detail, setDetail] = React.useState<Project | null>(null);
  let list = d.projects.filter((p) => !!p.archived === showArchived && (!q || [p.name, p.originalName, p.org, ...p.tools, ...p.aiTags].join(" ").toLowerCase().includes(q.toLowerCase())) && (!comp || p.competencies.includes(comp)));
  list = [...list].sort((a, b) => sort === "이름순" ? a.name.localeCompare(b.name) : sort === "성과 많은 순" ? b.quantitative.length - a.quantitative.length : b.period.end.localeCompare(a.period.end));
  const menu = (p: Project) => (
    <Dropdown><DropdownTrigger asChild><Button size="icon-sm" variant="ghost" aria-label="더 보기" onClick={(e) => e.stopPropagation()}><MoreHorizontal /></Button></DropdownTrigger>
      <DropdownContent>
        <DropdownItem icon={<PenLine />} onSelect={() => setEdit(p)}>수정</DropdownItem>
        <DropdownItem icon={<Copy />} onSelect={() => { upsert({ ...p, id: uid("p"), name: `${p.name} (복제)`, updatedAt: new Date().toISOString() }); toast("프로젝트를 복제했어요."); }}>복제</DropdownItem>
        <DropdownItem icon={<Star />} onSelect={() => upsert({ ...p, starred: !p.starred })}>{p.starred ? "즐겨찾기 해제" : "즐겨찾기"}</DropdownItem>
        <DropdownItem icon={p.archived ? <ArchiveRestore /> : <Archive />} onSelect={() => { upsert({ ...p, archived: !p.archived }); toast(p.archived ? "보관을 해제했어요." : "보관했어요. 분석에서 제외돼요."); }}>{p.archived ? "보관 해제" : "보관"}</DropdownItem>
        <DropdownSeparator />
        <DropdownItem danger icon={<Trash2 />} onSelect={() => { if (window.confirm("삭제하면 되돌릴 수 없어요. 보관을 권장해요. 삭제할까요?")) { remove(p.id); toast("삭제했어요."); } }}>삭제</DropdownItem>
      </DropdownContent>
    </Dropdown>
  );
  return (
    <div>
      <PageHeader title="프로젝트 보관함" desc={`경험을 구조화해 두면 공고마다 가장 적합한 프로젝트를 골라 드려요. 현재 ${d.projects.filter((p) => !p.archived).length}건 활성 · ${d.projects.filter((p) => p.archived).length}건 보관`} actions={<><Segmented value={view} onChange={setView} options={[{ value: "card", label: <><LayoutGrid />카드</> }, { value: "list", label: <><List />리스트</> }]} /><Button size="sm" onClick={() => setEdit(blank(d.userId))}><Plus />프로젝트 추가</Button></>} />
      <div className="mb-5 flex flex-col gap-2 md:flex-row">
        <div className="relative flex-1"><Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="프로젝트명, 기술, 태그 검색" className="pl-10" /></div>
        <NativeSelect value={comp} onChange={(e) => setComp(e.target.value as CompetencyKey)} className="md:w-[200px]" aria-label="역량 필터"><option value="">모든 역량</option>{COMPETENCY_KEYS.map((k) => <option key={k} value={k}>{COMPETENCIES[k].label}</option>)}</NativeSelect>
        <NativeSelect value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="md:w-[150px]" aria-label="정렬"><option>최신순</option><option>성과 많은 순</option><option>이름순</option></NativeSelect>
        <Button variant={showArchived ? "soft" : "secondary"} onClick={() => setShowArchived(!showArchived)}><Archive />보관함</Button>
      </div>
      {list.length === 0 ? <Card><Empty icon={<Sig mood="thinking" size={60} />} title={showArchived ? "보관한 프로젝트가 없어요." : "조건에 맞는 프로젝트가 없어요."} action={<Button size="sm" onClick={() => setEdit(blank(d.userId))}><Plus />프로젝트 추가</Button>} /></Card> : view === "card" ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((p) => (
            <Card key={p.id} className="group flex cursor-pointer flex-col p-5 transition hover:border-border-strong hover:shadow-[var(--shadow-md)]" onClick={() => setDetail(p)}>
              <div className="flex items-start gap-2"><div className="min-w-0 flex-1"><div className="flex items-center gap-1.5 text-[12px] text-muted">{p.period.start} – {p.period.end}{p.starred && <Star className="size-3 fill-warning text-warning" />}</div><div className="mt-1 text-[15px] leading-snug font-semibold group-hover:text-primary">{p.name}</div><div className="mt-0.5 truncate text-[12px] text-muted">{p.org}</div></div><div onClick={(e) => e.stopPropagation()}>{menu(p)}</div></div>
              <p className="mt-3 line-clamp-2 text-[13px] text-fg-2">{p.outcome || p.purpose}</p>
              <div className="mt-3 flex flex-wrap gap-1">{p.quantitative.slice(0, 2).map((x) => <Badge key={x} tone="success" size="sm">{x}</Badge>)}{!p.quantitative.length && <Badge tone="warning" size="sm">정량 성과 없음</Badge>}{!p.role && <Badge tone="warning" size="sm">역할 미기재</Badge>}</div>
              <div className="mt-auto flex flex-wrap gap-1 pt-4">{p.competencies.slice(0, 4).map((c) => <span key={c} className="rounded-[5px] bg-surface-2 px-1.5 py-0.5 text-[11px] text-fg-2">{compLabel(c)}</span>)}</div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="overflow-x-auto"><table className="w-full min-w-[760px] text-[13px]"><thead><tr className="border-b border-border text-left text-[12px] text-muted">{["프로젝트", "기간", "역할", "정량 성과", "역량", ""].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr></thead><tbody>{list.map((p) => <tr key={p.id} className="cursor-pointer border-b border-border last:border-0 hover:bg-surface-2/40" onClick={() => setDetail(p)}><td className="px-4 py-3 font-medium">{p.name}</td><td className="num px-4 py-3 text-muted">{p.period.start}~{p.period.end}</td><td className="max-w-[200px] truncate px-4 py-3 text-fg-2">{p.role || "-"}</td><td className="px-4 py-3">{p.quantitative[0] ?? "-"}</td><td className="px-4 py-3">{p.competencies.slice(0, 2).map(compLabel).join(", ")}</td><td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>{menu(p)}</td></tr>)}</tbody></table></Card>
      )}

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        {edit && <DialogContent title={d.projects.some((p) => p.id === edit.id) ? "프로젝트 수정" : "프로젝트 추가"} desc="실제로 수행한 내용만 적어 주세요. AI는 이 데이터 범위 안에서만 표현을 바꿔요." size="lg"><ProjectForm value={edit} onCancel={() => setEdit(null)} onSave={(p) => { upsert(p); setEdit(null); toast.success("저장했어요."); }} /></DialogContent>}
      </Dialog>
      <Sheet open={!!detail} onOpenChange={(o) => !o && setDetail(null)} title={detail?.name ?? ""} width={560} desc={detail ? `${detail.org} · ${detail.period.start} – ${detail.period.end}` : ""} footer={detail && <div className="flex justify-end gap-2"><Button size="sm" variant="secondary" onClick={() => { setEdit(detail); setDetail(null); }}><PenLine />수정</Button></div>}>
        {detail && <div className="space-y-5 p-5 text-[14px]">
          {([["프로젝트 목적", detail.purpose], ["문제 상황", detail.problem], ["해결 과정", detail.process], ["수행 역할", detail.role || "(미기재 — 면접 대비를 위해 꼭 채워 주세요)"], ["핵심 성과", detail.outcome]] as const).map(([k, v]) => <div key={k}><div className="text-[12px] font-semibold text-muted">{k}</div><p className="mt-1 leading-relaxed">{v || "-"}</p></div>)}
          <div><div className="text-[12px] font-semibold text-muted">정량 / 정성 성과</div><div className="mt-1.5 flex flex-wrap gap-1">{detail.quantitative.map((x) => <Badge key={x} tone="success">{x}</Badge>)}{detail.qualitative.map((x) => <Badge key={x}>{x}</Badge>)}</div></div>
          <div><div className="text-[12px] font-semibold text-muted">활용 기술 · 근거 자료</div><div className="mt-1.5 flex flex-wrap gap-1">{detail.tools.map((x) => <Badge key={x} tone="outline">{x}</Badge>)}{detail.evidence.map((x) => <Badge key={x} tone="info">{d.documents.find((doc) => doc.id === x)?.name ?? x}</Badge>)}{!detail.evidence.length && <Badge tone="warning">근거 자료 없음</Badge>}</div></div>
          <div><div className="mb-2 flex items-center gap-2 text-[12px] font-semibold text-muted">같은 경험, 다른 직무 언어로 <InferBadge /></div><ul className="space-y-2">{perspectives(detail).map((x) => <li key={x.role} className={cn("rounded-[10px] border border-border p-3")}><div className="text-[12px] font-semibold text-primary">{x.role}</div><p className="mt-1 text-[13px] leading-relaxed">{x.text}</p></li>)}</ul></div>
        </div>}
      </Sheet>
    </div>
  );
}
