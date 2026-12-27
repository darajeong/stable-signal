"use client";
/** 경력기술서 쓰기: AI로 프로젝트를 세 개씩 같이 쓰고, 고친 글과 답을 저장한다 */
import * as React from "react";
import { create } from "zustand";
import { toast } from "sonner";
import { useData } from "@/stores/data";
import { addNotes, EMPTY_PLAN, itemOf, NO_TARGET, sheetBody, type SheetItem, type SheetPlan, type SheetTarget } from "@/features/career-sheet";
import { siteAi, siteAiError, type SheetAi } from "@/features/site-ai/client";
import type { Project, ProjectNote } from "@/types";

const TOGETHER = 3;
/** 쓰는 중인 일. 다른 메뉴에 갔다 와도 이어서 보이게 화면 밖에 둔다. 열쇠는 `직무:프로젝트` */
const useWork = create<{ busy: string[]; failed: Record<string, string>; run: { done: number; total: number } | null }>(() => ({ busy: [], failed: {}, run: null }));

export function useCareerSheet(target: SheetTarget | undefined, kpis: string[]) {
  const key = target?.key ?? NO_TARGET;
  const { busy, failed, run } = useWork();
  const update = useData((s) => s.update);
  const plan = useData((s) => s.byUser[s.currentUserId]?.careerSheets?.[key]) ?? EMPTY_PLAN;
  /** 사용자를 바꿨으면 undefined */
  const current = React.useCallback(() => { const s = useData.getState(); return s.update === update ? s.byUser[s.currentUserId] : undefined; }, [update]);

  const setPlan = React.useCallback((fn: (p: SheetPlan) => Partial<SheetPlan>) => update((d) => {
    const now = d.careerSheets?.[key] ?? EMPTY_PLAN;
    return { careerSheets: { ...d.careerSheets, [key]: { ...now, ...fn(now) } } };
  }), [update, key]);
  const setItem = React.useCallback((id: string, item: SheetItem | undefined) => setPlan((p) => {
    const items = { ...p.items };
    if (item) items[id] = item; else delete items[id];
    return { items };
  }), [setPlan]);
  const setProject = React.useCallback((id: string, patch: Partial<Project>) => update((d) => ({ projects: d.projects.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: new Date().toISOString() } : p)) })), [update]);
  const answer = React.useCallback((id: string, notes: ProjectNote[]) => update((d) => ({ projects: d.projects.map((p) => (p.id === id ? { ...p, notes: addNotes(p, notes) } : p)) })), [update]);

  const write = React.useCallback(async (ids: string[]) => {
    if (useWork.getState().run || !ids.length) return;
    const left = [...new Set(ids)], total = left.length;
    let done = 0;
    useWork.setState({ run: { done: 0, total } });
    const one = async (id: string) => {
      const project = current()?.projects.find((p) => p.id === id);
      if (!project) return;
      const work = `${key}:${id}`;
      useWork.setState((w) => { const rest = { ...w.failed }; delete rest[work]; return { busy: [...w.busy, work], failed: rest }; });
      const before = current()?.careerSheets?.[key]?.items[id];
      let reason = "";
      try {
        const made = await siteAi<SheetAi>("sheet", sheetBody(project, target, kpis, before));
        if (!made) reason = "지금은 AI가 쉬고 있어요. ‘직접 수정’으로 쓸 수 있어요.";
        else if (current()?.projects.some((p) => p.id === id)) {
          setItem(id, itemOf(project, made, new Date().toISOString()));
          done++;
          // 확인했거나 고친 글을 새로 쓴 것이면 되돌릴 수 있게 한다
          if (before && total === 1) toast.success("AI가 다시 썼어요.", { description: before.edited ? "직접 고쳤던 글로 돌아갈 수 있어요." : undefined, action: { label: "되돌리기", onClick: () => setItem(id, before) }, duration: 10_000 });
        }
      } catch (error) { reason = `${siteAiError(error)} 잠시 뒤 다시 해 주세요.`; }
      useWork.setState((w) => ({ busy: w.busy.filter((x) => x !== work), run: w.run && { ...w.run, done: w.run.done + 1 }, failed: reason ? { ...w.failed, [work]: reason } : w.failed }));
    };
    const worker = async () => { for (let id = left.shift(); id; id = left.shift()) await one(id); };
    await Promise.all(Array.from({ length: Math.min(TOGETHER, total) }, worker));
    useWork.setState({ run: null });
    if (total > 1 && done) toast.success(`프로젝트 ${done}개를 썼어요.`, { description: "하나씩 읽어 보고 맞으면 ‘확인했어요’를 눌러 주세요." });
  }, [current, key, kpis, setItem, target]);

  return {
    plan, run, write, setPlan, setItem, setProject, answer,
    isBusy: (id: string) => busy.includes(`${key}:${id}`), failedOf: (id: string) => failed[`${key}:${id}`],
  };
}
export type CareerSheet = ReturnType<typeof useCareerSheet>;
