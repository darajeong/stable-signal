"use client";
/**
 * 자료에서 학력·다닌 회사·교육 과정을 찾아 둔다. 자료가 바뀌었을 때만 다시 찾는다.
 * 처음 찾았을 때, 전에 자료마다 따로 찾아 넣어 겹치고 섞인 줄이 프로필에 있으면 새로 정리한 것으로 바꾸고 되돌릴 수 있게 알린다.
 */
import * as React from "react";
import { toast } from "sonner";
import { historyDocs, historyKey, replaceOldImports } from "@/features/career-history";
import { siteAi, siteAiError, type HistoryAi } from "@/features/site-ai/client";
import { useData, useUserData } from "@/stores/data";

type Update = ReturnType<typeof useData.getState>["update"];
/** 두 화면이 같이 불러도 한 번만 찾는다. 찾는 동안 화면을 떠나도 찾은 것은 남긴다 */
const running = new Map<string, Promise<boolean>>();
function look(userId: string, from: string, documents: ReturnType<typeof historyDocs>, update: Update): Promise<boolean> {
  const key = `${userId}:${from}`, now = running.get(key);
  if (now) return now;
  const work = siteAi<HistoryAi>("history", { documents }).then((found) => {
    const state = useData.getState(), d = state.byUser[userId];
    if (!found) return false;
    if (state.update !== update || !d) return true; // 그사이 사용자를 바꿨다
    const { schools, companies, courses } = found, { education, work: jobs, learned } = d.profile;
    const next = d.history ? null : replaceOldImports({ education, work: jobs, learned }, d.documents, found);
    update((dd) => ({ history: { schools, companies, courses, from, at: new Date().toISOString() }, ...(next && { profile: { ...dd.profile, ...next } }) }));
    if (next) toast.success("학력과 회사를 다시 정리했어요.", {
      description: "겹치거나 섞여 있던 줄을 하나로 모았어요. 직접 적은 줄은 그대로예요.", duration: 12_000,
      action: { label: "되돌리기", onClick: () => update((dd) => ({ profile: { ...dd.profile, education, work: jobs, learned } })) },
    });
    return true;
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
  return { /** 찾아 둔 것. 다시 찾는 동안에는 전에 찾은 것 */ history: from ? d.history : undefined, looking: on && !ready && !error, error, retry: () => setFailed(null) };
}
