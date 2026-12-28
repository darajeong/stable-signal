"use client";
/** 경력기술서 문서. 내려받는 글과 똑같이 보이고, 글을 누르면 그 자리에서 바로 고친다. 칸으로 나눠 고치는 창은 왼쪽 목록의 '고치기'에 있다 */
import * as React from "react";
import { flushSync } from "react-dom";
import { ClipboardPaste, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { CareerProfile, Project } from "@/types";
import { Badge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { EditList, EditText } from "@/components/studio/edit-text";
import type { CareerSheet } from "@/components/studio/use-career-sheet";
import { ProjectTools } from "@/components/studio/project-tools";
import { STATUS_NAME, STATUS_TONE } from "@/components/studio/sheet-outline";
import { coursesOf, GENDER, prizesOf, skillGroupsOf, splitCourse, splitEntry, type IntroPart } from "@/features/career-intro";
import { parseSkills } from "@/features/career-rows";
import { editItem, headText, sheetText, statusOf, yearsText, type FinalPart, type SheetItem, type SheetTarget } from "@/features/career-sheet";
import { linesOf, NONE } from "@/features/project-format";
import { birthOf, editEntry, editSkills, genderOf, listOf, periodOf, yearsOf } from "@/features/sheet-edit";
import { useData, useUserData } from "@/stores/data";
import { cn } from "@/lib/utils";

/** 바로 가기 메뉴(sheet-nav.tsx)가 찾아가는 자리 */
export const partId = (key: string) => `sheet-part-${key}`;
const PROSE = "ss-prose break-words [&>:first-child]:mt-0!";
const saved = (undo: () => void) => toast.success("고친 글을 저장했어요.", { id: "paper", description: undefined, action: { label: "되돌리기", onClick: undo } });
const wrong = (how: string) => toast.error("고치기 전으로 되돌렸어요.", { id: "paper", description: how, action: undefined });

export function SheetPaper({ parts, projects, sheet, target, looking, open, onOpen, onWrite, onCompare, onPaste }: { parts: FinalPart[]; projects: Project[]; sheet: CareerSheet; target?: SheetTarget; /** 자료에서 자격증과 활동을 찾는 중인지 */ looking: boolean; /** AI에게 부탁하는 칸이 펼쳐진 프로젝트 */ open: string | null; onOpen: (id: string | null) => void; onWrite: (id: string, ask?: { text: string; mine: boolean }) => void; onCompare: (id: string) => void; /** 자격증과 활동이 모두 비어 있을 때 맨 끝에 보여 줄 단추. 없으면 보여 주지 않는다 */ onPaste?: () => void }) {
  const { d, user, mine } = useUserData();
  const setProfile = useData((s) => s.setProfile), p = d.profile;
  const save = (patch: Partial<CareerProfile>) => {
    const before = Object.fromEntries(Object.keys(patch).map((k) => [k, p[k as keyof CareerProfile]]));
    setProfile(patch);
    saved(() => setProfile(before));
  };
  /** 위에 펼쳐져 있던 칸이 접혀도 누른 글이 제자리에 있게 한다 */
  const focus = (id: string, el: HTMLElement) => {
    if (open === id) return;
    const before = el.getBoundingClientRect().top;
    flushSync(() => onOpen(id));
    window.scrollBy(0, el.getBoundingClientRect().top - before);
  };
  const entries = (key: "education" | "learned" | "work", lines: string[], keep: (lines: string[]) => Partial<CareerProfile>) => lines.map((line, at) => {
    const { head, body } = (key === "learned" ? splitCourse : splitEntry)(line), put = (part: "head" | "body") => (text: string) => save(keep(editEntry(key, lines, at, part, text)));
    return <React.Fragment key={at}><h3><EditText value={head} label="이름과 기간" onSave={put("head")} /></h3>{body && <p><EditText value={body} label="설명" onSave={put("body")} /></p>}</React.Fragment>;
  });
  const groups = skillGroupsOf(p), prizes = prizesOf(p), courses = coursesOf(p), moved = (p.awards ?? []).length - prizes.length;
  const list = (title: string, lines: string[], keep: (lines: string[]) => Partial<CareerProfile>) => lines.length > 0 && <><h2>{title}</h2><EditList value={lines} label={title} onSave={(next) => save(keep(next))} /></>;

  const intro: Record<IntroPart | "head" | "projects", () => React.ReactNode> = {
    head: () => {
      const { before, years } = headText(target, p.totalYears);
      return <>
        <h1>{mine ? <EditText value={user.name} label="이름" onSave={(name) => (name ? save({ name: name.slice(0, 20) }) : wrong("이름은 비워 둘 수 없어요."))} /> : user.name} · 경력기술서</h1>
        {(before || years) && <p>{before}{years && <>총 경력: <EditText value={yearsText(p.totalYears)} label="총 경력" onSave={(text) => { const n = yearsOf(text); if (n === null) wrong("‘5년 6개월’처럼 적어 주세요."); else save({ totalYears: n }); }} /></>}</p>}
      </>;
    },
    projects: () => <h2>Project Experience</h2>,
    personal: () => <>
      <h2>Personal Information</h2>
      {p.resumeBirth && <p>DOB : <EditText value={p.resumeBirth.replaceAll("-", ".")} label="생년월일" onSave={(text) => { const day = birthOf(text); if (day === null) wrong("‘1990.01.02’처럼 적어 주세요."); else save({ resumeBirth: day }); }} /></p>}
      {p.gender && <p>Gender : <EditText value={GENDER[p.gender]} label="성별" onSave={(text) => { const g = genderOf(text); if (g === null) wrong("Female이나 Male로 적거나 비워 주세요."); else save({ gender: g }); }} /></p>}
    </>,
    education: () => <><h2>Education</h2>{entries("education", p.education ?? [], (education) => ({ education }))}</>,
    // 수상 칸에 적혀 있던 교육 수료를 고치면 교육 과정으로 옮긴다
    learned: () => <><h2>Professional Development</h2>{entries("learned", courses, (learned) => ({ learned, ...(moved > 0 && { awards: prizes }) }))}</>,
    strengths: () => list("Strengths", p.strengths ?? [], (strengths) => ({ strengths })),
    work: () => <><h2>Experience</h2>{entries("work", p.work ?? [], (work) => ({ work }))}</>,
    certificates: () => <>{list("Certificates", p.certificates, (certificates) => ({ certificates }))}{list("Languages", p.languages, (languages) => ({ languages }))}</>,
    activities: () => <>{list("Activities", p.activities ?? [], (activities) => ({ activities }))}{list("Awards", prizes, (awards) => ({ awards: [...awards, ...(p.awards ?? []).filter((x) => !prizes.includes(x))] }))}</>,
    skills: () => <><h2>Skills</h2><ul className="[&>li]:my-1">{groups.map((line, at) => {
      const g = parseSkills(line), put = (name: string, items: string[]) => save({ skillGroups: editSkills(groups, at, name, items) });
      return <li key={at}>{g.name && <><EditText value={g.name} label="기술 묶음 이름" onSave={(name) => put(name, g.items)} />: </>}<EditText value={g.items.join(", ")} label={`${g.name || "기술"} 목록`} onSave={(text) => put(g.name, listOf(text))} /></li>;
    })}</ul></>,
  };

  return (
    <div className="force-light rounded-[14px] border border-border bg-white px-2 py-6 text-fg sm:px-7 sm:py-8">
      {parts.map((part, i) => {
        const id = part.key.startsWith("project:") ? part.key.slice(8) : null, project = id && projects.find((x) => x.id === id);
        if (!project) return <section key={part.key} id={partId(part.key)} className={cn("scroll-mt-32 px-3", i > 0 && "mt-6")}><div className={PROSE}>{intro[part.key as IntroPart]?.()}</div></section>;
        const item = sheet.items[project.id], status = statusOf(project, item), on = open === project.id, busy = sheet.isBusy(project.id);
        return (
          <section key={part.key} id={`sheet-${project.id}`} onFocus={(e) => focus(project.id, e.currentTarget)} className={cn("relative mt-3 scroll-mt-32 rounded-[12px] px-3 py-2.5", on && "ring-2 ring-primary/40")}>
            <ProjectText project={project} item={item} sheet={sheet} busy={busy} />
            <Badge size="sm" tone={busy ? "primary" : STATUS_TONE[status]} className="absolute top-2.5 right-3">{busy ? "쓰는 중" : STATUS_NAME[status]}</Badge>
            {on && <ProjectTools project={project} sheet={sheet} hasPosting={!!target?.posting} onWrite={(ask) => onWrite(project.id, ask)} onCompare={() => onCompare(project.id)} onClose={() => { (document.activeElement as HTMLElement | null)?.blur(); onOpen(null); }} />}
          </section>
        );
      })}
      {onPaste && (
        <div className="mx-3 mt-8 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-dashed border-border-strong px-4 py-3.5 text-[13.5px] text-fg-2">
          {looking ? <span className="inline-flex items-center gap-2" aria-live="polite"><Loader2 className="size-4 animate-spin text-primary" />올린 자료에서 자격증, 활동, 기술을 찾고 있어요.</span> : <span>자격증과 활동이 비어 있어요. 적으면 여기에 들어가요.</span>}
          <Button size="sm" variant="secondary" onClick={onPaste}><ClipboardPaste />적어 둔 글 붙여 넣기</Button>
        </div>
      )}
    </div>
  );
}

/** 프로젝트 하나. 번호와 칸 이름은 정해 둔 형식이라 고치지 않는다 */
function ProjectText({ project: p, item, sheet, busy }: { project: Project; item?: SheetItem; sheet: CareerSheet; busy: boolean }) {
  const s = sheetText(p, item), outcomes = linesOf(s.outcome), period = s.period.replace(/ \(\d+개월\)$/, "");
  const put = (patch: Parameters<typeof editItem>[2]) => {
    const before = sheet.plan.items[p.id];
    sheet.setItem(p.id, editItem(p, item, patch, new Date().toISOString()));
    saved(() => sheet.setItem(p.id, before));
  };
  const outcome = (lines: string[]) => put({ outcome: lines.join("\n") });
  // 문장만 고쳤으면 내 경험에서 고른 역할 유형을 그대로 둔다
  const roles = (lines: string[]) => put({ roles: lines.map((text, i) => ({ text, kind: s.roles.find((r) => r.text === text)?.kind ?? (lines.length === s.roles.length ? s.roles[i].kind : "") ?? "" })) });
  const dates = (text: string) => {
    const next = periodOf(text), before = p.period;
    if (!next) { wrong("‘2024.01 ~ 2024.06’처럼 적어 주세요."); return; }
    sheet.setProject(p.id, { period: next });
    saved(() => sheet.setProject(p.id, { period: before }));
  };
  const blank = (label: string, onSave: (text: string) => void) => <>: <EditText value="" empty={NONE} label={label} disabled={busy} onSave={onSave} /></>;
  return (
    <div className={cn(PROSE, busy && "animate-pulse opacity-50")}>
      <h3 className="pr-24"><EditText value={s.name} label="프로젝트명" disabled={busy} onSave={(name) => (name ? put({ name }) : wrong("프로젝트명은 비워 둘 수 없어요."))} /></h3>
      <p>1. 기간: <EditText value={period} empty={NONE} label="기간" disabled={busy} onSave={dates} />{s.period.slice(period.length)}</p>
      <p>2. 핵심성과{!outcomes.length && blank("핵심성과", (text) => outcome([text]))}</p>
      {outcomes.length > 0 && <EditList value={outcomes} label="핵심성과" disabled={busy} onSave={outcome} />}
      <p>3. 담당 역할{!s.roles.length && blank("담당 역할", (text) => roles([text]))}</p>
      {s.roles.length > 0 && <EditList value={s.roles.map((r) => r.text)} label="담당 역할" disabled={busy} onSave={roles} />}
      <p>4. 기술{!s.tools.length && !s.knowledge.length && blank("기술", (text) => put({ tools: listOf(text) }))}</p>
      {(s.tools.length > 0 || s.knowledge.length > 0) && (
        <ul className="[&>li]:my-1">
          {s.tools.length > 0 && <li>활용 기술·도구: <EditText value={s.tools.join(", ")} label="활용 기술·도구" disabled={busy} onSave={(text) => put({ tools: listOf(text) })} /></li>}
          {s.knowledge.length > 0 && <li>업무 지식·프로세스: <EditText value={s.knowledge.join(", ")} label="업무 지식·프로세스" disabled={busy} onSave={(text) => put({ knowledge: listOf(text) })} /></li>}
        </ul>
      )}
    </div>
  );
}
