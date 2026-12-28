"use client";
/**
 * 자료에서 학력·다닌 회사·교육 과정·자격증·활동·기술을 찾아 둔다. 자료가 바뀌었을 때만 다시 찾는다.
 * 자료를 빼거나 고쳤으면, 저절로 채운 줄 가운데 이제 자료에 없는 것은 프로필에서도 지운다. 되돌릴 수 있게 알린다.
 * 처음 찾았을 때, 전에 자료마다 따로 찾아 넣어 겹치고 섞인 줄이 프로필에 있으면 새로 정리한 것으로 바꾸고 되돌릴 수 있게 알린다.
 */
import * as React from "react";
import { toast } from "sonner";
import { dropTwins, followHistory, hasHistoryDocs, historyDocs, historyKey, NOTHING, replaceOldImports, sameDocs } from "@/features/career-history";
import { FACT_LABEL, factsText, fillEmpty, findProfileFacts, type FactKey } from "@/features/profile-facts";
import { siteAi, siteAiError, type HistoryAi } from "@/features/site-ai/client";
import { useData, useUserData, type UserData } from "@/stores/data";

type Update = ReturnType<typeof useData.getState>["update"];
/** 지금 자료에 맞춰 프로필을 고치고 알린다 */
function follow(d: UserData, found: HistoryAi, update: Update): Partial<UserData["profile"]> | null {
  const next = followHistory(d.profile, d.history ?? found, found); // 전에 찾아 둔 것이 없으면 이름만 다르게 겹친 줄만 뺀다
  if (!next) return null;
  const keys = Object.keys(next) as (keyof typeof next)[], before = Object.fromEntries(keys.map((k) => [k, d.profile[k]]));
  toast.success("지금 넣은 자료에 맞춰 경력기술서를 고쳤어요.", {
    description: `${keys.map((k) => FACT_LABEL[k]).join(", ")}에서 이제 자료에 없는 줄을 빼고 새로 적힌 줄을 넣었어요. 직접 적은 줄은 그대로예요.`, duration: 12_000,
    action: { label: "되돌리기", onClick: () => update((dd) => ({ profile: { ...dd.profile, ...before } })) },
  });
  return next;
}
/** 두 화면이 같이 불러도 한 번만 찾는다. 찾는 동안 화면을 떠나도 찾은 것은 남긴다 */
const running = new Map<string, Promise<boolean>>();
function look(userId: string, from: string, documents: ReturnType<typeof historyDocs>, update: Update): Promise<boolean> {
  const key = `${userId}:${from}`, now = running.get(key);
  if (now) return now;
  const work = siteAi<HistoryAi>("history", { documents }).then((answer) => {
    const state = useData.getState(), d = state.byUser[userId];
    if (!answer) return false;
    if (state.update !== update || !d) return true; // 그사이 사용자를 바꿨다
    const found = dropTwins(answer, d.documents);
    // 학교나 회사를 하나도 못 찾았으면 잘못 읽은 것일 수 있어서 있던 것을 지우지 않는다
    const sure = { ...found, ...(!found.schools.length && { schools: d.history?.schools ?? [] }), ...(!found.companies.length && { companies: d.history?.companies ?? [] }) };
    const { schools, companies, courses, certificates, activities, skills } = sure, { education, work: jobs, learned } = d.profile;
    const next = d.history ? null : replaceOldImports({ education, work: jobs, learned }, d.documents, found);
    const synced = follow({ ...d, profile: { ...d.profile, ...next } }, sure, update);
    // 자격증·활동·기술을 읽지 못했으면 다음에 이 화면을 열 때 다시 찾는다
    update((dd) => ({ history: { schools, companies, courses, ...(certificates && { certificates, activities, skills }), from: certificates ? from : "", at: new Date().toISOString(), filled: dd.history?.filled, tidied: true, ...(sameDocs(dd.history?.from, from) && { checked: dd.history?.checked }) }, ...((next || synced) && { profile: { ...dd.profile, ...next, ...synced } }) }));
    if (next) toast.success("학력과 회사를 다시 정리했어요.", {
      description: "겹치거나 섞여 있던 줄을 하나로 모았어요. 직접 적은 줄은 그대로예요.", duration: 12_000,
      action: { label: "되돌리기", onClick: () => update((dd) => ({ profile: { ...dd.profile, education, work: jobs, learned } })) },
    });
    return !!certificates;
  }).finally(() => running.delete(key));
  running.set(key, work);
  return work;
}

/** on이 false면 새로 찾지 않는다 */
export function useHistory(on = true) {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const docs = React.useMemo(() => historyDocs(d.documents), [d.documents]);
  const from = React.useMemo(() => historyKey(docs), [docs]);
  const [failed, setFailed] = React.useState<{ from: string; why: string } | null>(null);
  const ready = !from || d.history?.from === from, error = failed?.from === from ? failed.why : "";
  // 아직 읽는 중인 자료가 있으면 다 읽은 뒤에 한 번만 찾는다
  const busy = d.documents.some((x) => x.inUse && x.status === "분석 중");
  const start = on && !ready && !error && !busy;
  React.useEffect(() => {
    if (!start) return;
    let off = false;
    look(d.userId, from, docs, update).then((ok) => { if (!off && !ok) setFailed({ from, why: "지금은 AI가 쉬고 있어요." }); })
      .catch((why: unknown) => { if (!off) setFailed({ from, why: siteAiError(why) }); });
    return () => { off = true; };
  }, [start, from]); // eslint-disable-line react-hooks/exhaustive-deps -- 자료가 바뀌면 from이 바뀐다
  // 이력이 적힌 자료를 모두 뺐거나, 전에 찾아 둔 것에 이름만 다른 같은 학교가 겹쳐 있으면 AI 없이 바로 맞춘다
  const emptied = on && !busy && !from && !!d.history?.from && !hasHistoryDocs(d.documents), untidy = on && !!from && d.history?.from === from && !d.history.tidied;
  React.useEffect(() => {
    if (!emptied && !untidy) return;
    const now = useData.getState().byUser[d.userId];
    if (!now?.history || (untidy && now.history.tidied) || (emptied && !now.history.from)) return;
    const found = emptied ? NOTHING : dropTwins(now.history, now.documents), profile = follow(now, found, update);
    update((dd) => ({ history: { ...now.history!, ...found, ...(emptied && { from: "", checked: undefined }), tidied: true }, ...(profile && { profile: { ...dd.profile, ...profile } }) }));
  }, [emptied, untidy, d.userId, update]);
  return { /** 찾아 둔 것. 다시 찾는 동안에는 전에 찾은 것 */ history: from ? d.history : undefined, looking: on && !ready && !error, error, retry: () => setFailed(null) };
}

/** 이전에는 자격증·활동·기술만 채우고 history.filled에 적었다 */
const OLD_FILLED: FactKey[] = ["certificates", "activities", "skillGroups"];
/** 경력기술서에서 비어 있는 칸(학력, 회사, 강점 등)을 자료에서 찾은 것으로 한 번 채우고, 되돌릴 수 있게 알린다. looking: 아직 찾는 중인지 */
export function useFillFacts(looking: boolean) {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const { userId, documents, projects, history } = d;
  React.useEffect(() => {
    if (looking) return;
    const now = useData.getState().byUser[userId];
    if (!now) return;
    const docs = now.documents.filter((x) => x.inUse && x.status !== "분석 중" && x.status !== "추출 실패");
    const old = now.filledFacts ?? (now.history?.filled ? OLD_FILLED : []);
    const { patch, done } = fillEmpty(now.profile, findProfileFacts(docs, now.projects.filter((p) => !p.archived), undefined, now.history), old);
    if (done.length === old.length) return;
    const keys = Object.keys(patch) as FactKey[], before = Object.fromEntries(keys.map((k) => [k, now.profile[k]]));
    update((dd) => ({ filledFacts: done, ...(keys.length && { profile: { ...dd.profile, ...patch } }) }));
    if (keys.length) toast.success("비어 있던 곳을 올린 자료로 채웠어요.", {
      description: `${factsText(patch)}. 틀린 것은 문서에서 눌러 고쳐 주세요.`, duration: 12_000,
      action: { label: "되돌리기", onClick: () => update((dd) => ({ profile: { ...dd.profile, ...before } })) },
    });
  }, [looking, userId, documents, projects, history, update]);
}
