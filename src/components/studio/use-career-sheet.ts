"use client";
/** 경력기술서: 공고에 맞는 프로젝트를 고르고, 다섯 개씩 같이 다듬고, 고친 글과 답을 저장한다 */
import * as React from "react";
import { create } from "zustand";
import { toast } from "sonner";
import { useData } from "@/stores/data";
import { addNotes, applyMatch, basePlan, EMPTY_PLAN, itemOf, matchBody, NO_TARGET, sheetBody, sheetText, wantsOf, withBrief, type SheetItem, type SheetPlan, type SheetTarget } from "@/features/career-sheet";
import { sheetLines } from "@/features/project-format";
import { passagesOf } from "@/features/source-passage";
import { siteAi, siteAiError, type MatchAi, type SheetAi } from "@/features/site-ai/client";
import type { Project, ProjectNote } from "@/types";

/** 한꺼번에 다듬는 수. 하나에 10~25초쯤 걸린다 */
const TOGETHER = 5;
/** 다듬기 전과 뒤. before: 다듬기 전에 화면에 보이던 글(없으면 내 경험에 적은 그대로), own: 그때 이 공고에 저장돼 있던 글, made: AI가 다듬은 글 */
export interface Change { before?: SheetItem; own?: SheetItem; made: SheetItem }
/** 하는 중인 일. 다른 메뉴에 갔다 와도 이어서 보이게 화면 밖에 둔다. busy, failed, changes의 열쇠는 `공고:프로젝트`, matching과 noMatch의 열쇠는 공고 */
const useWork = create<{ busy: string[]; failed: Record<string, string>; changes: Record<string, Change>; run: { key: string; ids: string[]; over: string[]; done: number; total: number } | null; matching: string[]; noMatch: Record<string, string>; watched: boolean }>(() => ({ busy: [], failed: {}, changes: {}, run: null, matching: [], noMatch: {}, watched: false }));
/** 다듬기 창이 열려 있는지. 열려 있으면 결과가 창에 바로 보이니 따로 알리지 않는다 */
export const watchWork = (watched: boolean) => useWork.setState({ watched });
const without = (list: Record<string, string>, key: string) => { const rest = { ...list }; delete rest[key]; return rest; };

/** kpis: 희망 직무로 쓸 때의 지표. 공고로 쓸 때는 공고를 읽고 고른 지표(plan.match)를 쓴다 */
export function useCareerSheet(target: SheetTarget | undefined, kpis: string[]) {
  const key = target?.key ?? NO_TARGET;
  const { busy, failed, changes, run, matching, noMatch } = useWork();
  const update = useData((s) => s.update);
  const plans = useData((s) => s.byUser[s.currentUserId]?.careerSheets);
  const plan = basePlan(key, plans?.[key]), base = plans?.[NO_TARGET] ?? EMPTY_PLAN;
  /** 화면에 보일 글. 이 공고로 아직 쓰지 않은 프로젝트는 기본 경력기술서의 글을 보여 준다 */
  const items = React.useMemo(() => (key === NO_TARGET ? plan.items : { ...base.items, ...plan.items }), [key, plan.items, base.items]);
  /** 사용자를 바꿨으면 undefined */
  const current = React.useCallback(() => { const s = useData.getState(); return s.update === update ? s.byUser[s.currentUserId] : undefined; }, [update]);

  const setPlan = React.useCallback((fn: (p: SheetPlan) => Partial<SheetPlan>) => update((d) => {
    const now = d.careerSheets?.[key] ?? EMPTY_PLAN;
    return { careerSheets: { ...d.careerSheets, [key]: { ...now, ...fn(now) } } };
  }), [update, key]);
  const setItem = React.useCallback((id: string, item: SheetItem | undefined) => setPlan((p) => {
    const next = { ...p.items };
    if (item) next[id] = item; else delete next[id];
    return { items: next };
  }), [setPlan]);
  const setProject = React.useCallback((id: string, patch: Partial<Project>) => update((d) => ({ projects: d.projects.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p)) })), [update]);
  const answer = React.useCallback((id: string, notes: ProjectNote[]) => update((d) => ({ projects: d.projects.map((p) => (p.id === id ? { ...p, notes: addNotes(p, notes) } : p)) })), [update]);

  /** ask: 지금 글을 이렇게 고쳐 달라는 부탁. mine이면 직접 적은 말이라 다음에 쓸 때도 기억한다 */
  const write = React.useCallback(async (ids: string[], ask?: { text: string; mine: boolean }) => {
    if (useWork.getState().run || !ids.length) return;
    const left = [...new Set(ids)], total = left.length, start = current()?.careerSheets?.[key]?.items ?? {};
    let done = 0;
    useWork.setState({ run: { key, ids: [...left], over: [], done: 0, total } });
    const one = async (id: string) => {
      const d = current(), project = d?.projects.find((p) => p.id === id);
      if (!d || !project) return;
      const work = `${key}:${id}`;
      useWork.setState((w) => ({ busy: [...w.busy, work], failed: without(w.failed, work) }));
      const now = d.careerSheets?.[key], first = d.careerSheets?.[NO_TARGET]?.items[id];
      const before = now?.items[id] ?? first; // 이 공고로 처음 쓰면 기본 글에서 직접 고친 사실을 이어 간다
      let reason = "";
      try {
        const made = await siteAi<SheetAi>("sheet", sheetBody(project, target, now?.match?.kpis ?? kpis, before, {
          wants: wantsOf(now?.match, id), source: passagesOf(project, d.documents), ask: ask?.text, now: ask && sheetLines(sheetText(project, before)).map((x) => (x.tag === "li" ? `- ${x.text}` : x.text)).join("\n"),
        }));
        if (!made) reason = "지금은 AI가 쉬고 있어요. 위의 글을 눌러 직접 고칠 수 있어요.";
        else if (current()?.projects.some((p) => p.id === id)) {
          const item = itemOf(project, made, new Date().toISOString(), before, ask?.mine ? ask.text : undefined);
          setItem(id, item);
          useWork.setState((w) => ({ changes: { ...w.changes, [work]: { before, own: now?.items[id], made: item } } }));
          done++;
        }
      } catch (error) { reason = `${siteAiError(error)} 잠시 뒤 다시 해 주세요.`; }
      useWork.setState((w) => ({ busy: w.busy.filter((x) => x !== work), run: w.run && { ...w.run, over: [...w.run.over, id], done: w.run.done + 1 }, failed: reason ? { ...w.failed, [work]: reason } : w.failed }));
    };
    const worker = async () => { for (let id = left.shift(); id; id = left.shift()) await one(id); };
    await Promise.all(Array.from({ length: Math.min(TOGETHER, total) }, worker));
    useWork.setState({ run: null });
    if (!done || useWork.getState().watched) return;
    // 확인했거나 고친 글을 새로 썼을 수 있으니 언제나 쓰기 전으로 돌아갈 수 있게 한다
    const undo = { label: "되돌리기", onClick: () => setPlan((p) => ({ items: Object.fromEntries([...Object.entries(p.items).filter(([id]) => !ids.includes(id)), ...ids.flatMap((id) => (start[id] ? [[id, start[id]] as const] : []))]) })) };
    if (total > 1) toast.success(`프로젝트 ${done}개를 다듬었어요.`, { description: "읽어 보고, 고칠 글을 누르세요.", action: undo, duration: 10_000 });
    else toast.success(ask ? "부탁한 대로 고쳤어요." : "AI가 썼어요.", { action: undo, duration: 10_000 });
  }, [current, key, kpis, setItem, setPlan, target]);

  /** 다듬은 글과 전 글을 바꿔 끼운다. 다듬은 글은 남겨 두어 다시 돌아올 수 있다 */
  const swap = React.useCallback((id: string) => {
    const work = `${key}:${id}`, now = current()?.careerSheets?.[key]?.items[id], change = useWork.getState().changes[work];
    if (now && (!change || now.madeAt === change.made.madeAt)) {
      useWork.setState((w) => ({ changes: { ...w.changes, [work]: { before: change ? change.before : key === NO_TARGET ? undefined : base.items[id], own: change?.own, made: now } } }));
      setItem(id, change?.own);
    } else if (change) setItem(id, change.made);
  }, [base.items, current, key, setItem]);

  /** 공고를 읽고 맞는 프로젝트를 고른다. only면 이미 써 둔 글이 있어도 맞는 것만 남긴다 */
  const match = React.useCallback(async (only = false) => {
    const d = current(), posting = target?.posting;
    if (!d || !posting || useWork.getState().matching.includes(key)) return;
    const projects = d.projects.filter((p) => !p.archived), ids = projects.map((p) => p.id);
    if (!ids.length) return;
    useWork.setState((w) => ({ matching: [...w.matching, key], noMatch: without(w.noMatch, key) }));
    let reason = "";
    let made: MatchAi | null = null;
    try {
      made = await siteAi<MatchAi>("match", matchBody(projects, posting, d.careerSheets?.[NO_TARGET]?.items ?? {}));
      if (!made) reason = "지금은 AI가 쉬고 있어요. 넣을 프로젝트를 직접 골라 주세요.";
    } catch (error) { reason = siteAiError(error); }
    const got = withBrief(made, target.record?.brief);
    if (got) { reason = ""; setPlan((p) => applyMatch(p, got, ids, new Date().toISOString(), only || !Object.keys(p.items).length)); }
    useWork.setState((w) => ({ matching: w.matching.filter((x) => x !== key), noMatch: reason ? { ...w.noMatch, [key]: reason } : w.noMatch }));
  }, [current, key, setPlan, target]);

  return {
    plan, items, run, write, swap, match, setPlan, setItem, setProject, answer,
    matching: matching.includes(key), noMatch: noMatch[key],
    isBusy: (id: string) => busy.includes(`${key}:${id}`), failedOf: (id: string) => failed[`${key}:${id}`],
    /** 방금 다듬은 글의 전과 뒤. 새로고침하면 없어진다 */ changeOf: (id: string): Change | undefined => changes[`${key}:${id}`],
    /** 이 공고로 다듬기 전에 보이던 기본 글 */ baseOf: (id: string) => (key === NO_TARGET ? undefined : base.items[id]),
    /** 지금 다듬는 중인 것이 이 공고의 글인지 */ here: run?.key === key,
    /** 지금 다듬는 중인 프로젝트인지(이 공고의 것만). 아직 차례가 오지 않은 것도 그렇다 */ inRun: (id: string) => run?.key === key && run.ids.includes(id) && !run.over.includes(id),
  };
}
export type CareerSheet = ReturnType<typeof useCareerSheet>;
