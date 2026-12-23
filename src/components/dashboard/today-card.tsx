"use client";
import * as React from "react";
import Link from "next/link";
import { ArrowRight, CircleCheck, Circle, ListTodo, RefreshCw, Sparkles } from "lucide-react";
import { arrange, isNew, openToday, todayItems, todayLine, type TodayItem } from "@/features/today";
import { useSiteAi } from "@/features/site-ai/use-site-ai";
import type { TodayAi } from "@/features/site-ai/client";
import { useData, useUserData } from "@/stores/data";
import { Badge, Card, CardHeader } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const FEW = 5;
const clock = new Intl.DateTimeFormat("ko-KR", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Seoul" });
const dayName = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "long", timeZone: "Asia/Seoul" });
const tone = (x: TodayItem) => (x.due ? "error" : x.when === "내일" || x.when.startsWith("내일") || x.when === "D-1" ? "warning" : x.when ? "neutral" : "primary") as "error" | "warning" | "neutral" | "primary";

/** 홈 맨 위 '오늘 할 일'. 그날 처음 열 때 새로 정리하고, 창을 켜 둔 채 날이 바뀌어도 다시 정리한다 */
export function TodayCard({ className }: { className?: string }) {
  const { d } = useUserData();
  const update = useData((s) => s.update);
  const [now, setNow] = React.useState(() => new Date());
  const [all, setAll] = React.useState(false);
  React.useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, []);

  const items = React.useMemo(() => todayItems(d, now), [d, now]);
  const next = openToday(d.today, items, now);
  React.useEffect(() => { if (next) update(() => ({ today: next })); });
  const saved = next ?? d.today;

  // 하루에 한 번만 묻는다. 답은 저장해 두고 그날 내내 쓴다
  const ask = !next && saved && !saved.plan && saved.ask.length > 1 ? saved : null;
  const ai = useSiteAi<TodayAi>("today", ask && { date: ask.day, items: ask.ask.map((x) => ({ kind: x.kind, when: x.when, title: x.title.slice(0, 200), todo: x.todo.slice(0, 200), due: x.due })) }, 0, ask?.at);
  React.useEffect(() => {
    if (!ask || !ai.data) return;
    const plan = { order: ai.data.order.map((i) => ask.ask[i]?.id).filter(Boolean), line: ai.data.line };
    update((x) => (x.today?.at === ask.at ? { today: { ...x.today, plan } } : {}));
  }, [ask, ai.data, update]);

  const done = saved?.done ?? [];
  const rows = arrange(items, saved);
  const line = todayLine(rows, saved);
  const left = rows.filter((x) => !done.includes(x.id)).length;
  const toggle = (id: string) => update((x) => (x.today ? { today: { ...x.today, done: x.today.done.includes(id) ? x.today.done.filter((y) => y !== id) : [...x.today.done, id] } } : {}));
  const again = () => update((x) => (x.today ? { today: { ...x.today, at: new Date().toISOString(), ask: items.filter((y) => !done.includes(y.id)).slice(0, 10), plan: undefined } } : {}));

  return (
    <Card id="today" className={cn("scroll-mt-24", className)}>
      <CardHeader icon={<ListTodo className="size-[18px] text-primary" />} title={<>오늘 할 일 {left > 0 && <span className="num text-primary">{left}</span>}</>}
        desc={`${dayName.format(now)}${saved ? ` · ${clock.format(new Date(saved.at))}에 정리했어요` : ""}`}
        action={rows.length > 0 && <button type="button" onClick={again} disabled={ai.loading} className="inline-flex items-center gap-1 whitespace-nowrap text-[13px] text-muted hover:text-primary disabled:opacity-60"><RefreshCw className={cn("size-3.5", ai.loading && "animate-spin")} />다시 정리</button>} />
      <p className="mx-5 mb-2 flex items-start gap-2 rounded-[10px] bg-primary-surface px-3.5 py-2.5 text-[14px] text-fg" aria-live="polite">
        <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0 break-keep">{ai.loading ? "시그가 오늘 순서를 정하고 있어요…" : line.text}{!ai.loading && line.ai && <Badge size="sm" tone="outline" className="ml-1.5 align-middle">AI</Badge>}</span>
      </p>
      {rows.length > 0 && (
        <ul className="divide-y divide-border px-5">
          {rows.slice(0, all ? undefined : FEW).map((x) => {
            const checked = done.includes(x.id);
            return (
              <li key={x.id} className="flex items-center gap-3 py-2.5 xl:py-2">
                <button type="button" role="checkbox" aria-checked={checked} aria-label={`${x.title} 챙겼어요`} onClick={() => toggle(x.id)} className="shrink-0 rounded-full text-muted hover:text-primary">{checked ? <CircleCheck className="size-5 text-primary" /> : <Circle className="size-5" />}</button>
                <Link href={x.href} className="group flex min-w-0 flex-1 items-center gap-3">
                  <span className={cn("min-w-0 flex-1", checked && "opacity-50")}>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Badge size="sm" tone={checked ? "neutral" : tone(x)}>{x.when || x.kind}</Badge>
                      {!checked && isNew(x, saved) && <Badge size="sm" tone="success">새로</Badge>}
                      <span className={cn("min-w-0 break-keep text-[14px] font-medium text-fg group-hover:text-primary", checked && "line-through")}>{x.title}</span>
                    </span>
                    <span className="mt-0.5 block text-[12.5px] text-muted">{x.todo}</span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-muted group-hover:text-primary" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pb-4 pt-2 text-[12px] xl:pb-3 xl:pt-1 text-muted">
        <span>매일 처음 열 때 새로 정리해요. AI에는 위 목록의 제목과 할 일만 보내고 서버에 저장하지 않아요.</span>
        {rows.length > FEW && <button type="button" onClick={() => setAll(!all)} className="text-[13px] text-primary hover:underline">{all ? "접기" : `${rows.length - FEW}건 더 보기`}</button>}
      </div>
    </Card>
  );
}
