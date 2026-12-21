"use client";
/**
 * 자기소개서 화면 오른쪽 패널: 소제목 만들기.
 * 지금 쓰고 있는 본문을 읽어 소재를 고르고, 후보를 누르면 [소제목]으로 넣는다(있으면 바꿔 끼움).
 * 문단이 2개 이상이면 기본은 '문단마다': 문단 내용에 맞춰 문단별 후보 3개씩, 누르면 그 문단 맨 위에 넣는다.
 * '맨 위 하나'는 예전처럼 본문 맨 위 소제목 하나.
 * 처음엔 '강조할 가치'와 '스타일'만, 나머지는 '자세히' 안에 접어 둔다.
 */
import * as React from "react";
import { Check, ChevronDown, Copy, CornerDownLeft, RefreshCw, Sparkles } from "lucide-react";
import { Sheet } from "@/components/ui/overlay";
import { Badge, Chip, Input, Label, Segmented } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { TagInput } from "@/components/ui/tag-input";
import { HEADLINE_STYLES, currentHeadline, generateHeadlines, paragraphHeadlines, splitParagraphs, type Headline, type HeadlineStyle } from "@/features/headlines";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export function HeadlinePanel({ open, onOpenChange, body, emphasis, onApply, onApplyAt }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** 지금 쓰고 있는 자기소개서 본문 */
  body: string;
  /** 자기소개서 화면의 '강조 역량' (가치 칸의 처음 값) */
  emphasis: string;
  onApply: (headline: string) => void;
  /** n번째 문단 맨 위에 소제목 넣기 */
  onApplyAt: (index: number, headline: string) => void;
}) {
  const [value, setValue] = React.useState(emphasis);
  const [styles, setStyles] = React.useState<HeadlineStyle[]>(["진중함", "은유적"]);
  const [more, setMore] = React.useState(false);
  const [exclude, setExclude] = React.useState<string[]>([]);
  const [mood, setMood] = React.useState("담백하고 단단한");
  const [count, setCount] = React.useState(5);
  const [lang, setLang] = React.useState<"ko" | "en">("ko");
  const [useQuote, setUseQuote] = React.useState(false);
  const [era, setEra] = React.useState("");
  const [seed, setSeed] = React.useState(1);
  const [out, setOut] = React.useState<Headline[]>([]);
  const [per, setPer] = React.useState<Headline[][]>([]);
  const paras = splitParagraphs(body);
  const multi = paras.length >= 2;
  const [modePick, setModePick] = React.useState<"each" | "top">("each");
  const mode = multi ? modePick : "top";
  const applied = currentHeadline(body);
  const plain = body.replace(/^\s*\[[^\]\n]{1,80}\]\s*\n?/, "");

  const make = (nextSeed = seed) => {
    if (mode === "each") {
      const res = paragraphHeadlines(body, { exclude, mood, lang, useQuote, styles, seed: nextSeed });
      setPer(res);
      if (!res.some((r) => r.length)) toast("조건에 맞는 소제목을 만들지 못했어요.", { description: "제외할 단어나 스타일을 줄여 보세요." });
      return;
    }
    const res = generateHeadlines({ value, exclude, mood, count, lang, body: plain, useQuote, styles, seed: nextSeed });
    setOut(res);
    if (!res.length) toast("조건에 맞는 소제목을 만들지 못했어요.", { description: "제외할 단어나 스타일을 줄여 보세요." });
  };
  const toggleStyle = (s: HeadlineStyle) => setStyles((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="소제목 만들기"
      desc="강조하고 싶은 가치는 살리고, 그 단어 자체는 빼고 싶을 때 쓰세요."
      width={460}
      footer={<div className="flex items-center justify-between gap-2 text-[12px] text-muted"><span>{applied ? <>지금 소제목 · <b className="font-medium text-fg">{applied}</b></> : "아직 소제목이 없어요."}</span><Button size="sm" variant="secondary" onClick={() => onOpenChange(false)}>닫기</Button></div>}
    >
      <div className="space-y-5 p-5">
        <div className={cn("rounded-[10px] px-3 py-2.5 text-[12px] leading-relaxed", plain.trim() ? "bg-surface-2 text-fg-2" : "bg-warning-surface text-warning")}>
          {plain.trim()
            ? <>지금 쓰고 있는 본문 <b className="num font-semibold text-fg">{plain.trim().length.toLocaleString()}자</b>를 읽고, 본문에 맞는 소재로 골라요.</>
            : "본문이 비어 있어서 강조할 가치만 보고 만들어요. 본문을 쓰고 나서 만들면 더 잘 맞아요."}
        </div>

        {multi && (
          <div>
            <Label>어디에 넣을까요?</Label>
            <Segmented value={modePick} onChange={(v) => { setModePick(v); setOut([]); setPer([]); }} options={[{ value: "each", label: `문단마다 (${paras.length}개)` }, { value: "top", label: "맨 위 하나" }]} className="w-full [&>button]:flex-1 [&>button]:justify-center" />
          </div>
        )}

        <div className="space-y-4">
          {mode === "top" && <div><Label htmlFor="hl-value">강조할 가치</Label><Input id="hl-value" value={value} onChange={(e) => setValue(e.target.value)} placeholder="예: 책임감, 신뢰, 데이터" /></div>}
          <div><Label>스타일 (여러 개 고를 수 있어요)</Label><div className="flex flex-wrap gap-1.5">{HEADLINE_STYLES.map((s) => <Chip key={s} active={styles.includes(s)} onClick={() => toggleStyle(s)}>{s}</Chip>)}</div></div>
        </div>

        <div className="rounded-[12px] border border-border">
          <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className="flex w-full items-center justify-between px-3.5 py-2.5 text-[13px] font-medium text-fg-2 hover:text-fg">
            자세히 <span className="text-[12px] font-normal text-muted">제외할 단어 · 분위기 · 개수 · 언어 · 명언</span><ChevronDown className={cn("size-4 transition", more && "rotate-180")} />
          </button>
          {more && (
            <div className="space-y-4 border-t border-border p-3.5">
              <div><Label>제외할 단어</Label><TagInput value={exclude} onChange={setExclude} />
                {value.trim() && !exclude.includes(value.trim()) && <button type="button" onClick={() => setExclude([...exclude, value.trim()])} className="mt-1.5 text-[12px] text-primary hover:underline">‘{value.trim()}’ 자체는 빼기</button>}
              </div>
              <div><Label htmlFor="hl-mood">원하는 분위기</Label><Input id="hl-mood" value={mood} onChange={(e) => setMood(e.target.value)} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label htmlFor="hl-count">만들 개수</Label><Input id="hl-count" type="number" min={1} max={12} value={count} onChange={(e) => setCount(Math.max(1, Math.min(12, Number(e.target.value) || 1)))} /></div>
                <div><Label>언어</Label><Segmented value={lang} onChange={setLang} options={[{ value: "ko", label: "한글" }, { value: "en", label: "영어" }]} className="w-full [&>button]:flex-1 [&>button]:justify-center" /></div>
              </div>
              <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={useQuote} onChange={(e) => { setUseQuote(e.target.checked); if (e.target.checked && !styles.includes("명언 활용")) setStyles([...styles, "명언 활용"]); }} className="size-4 accent-[var(--primary)]" />명언 활용</label>
              {useQuote && <div><Label htmlFor="hl-era">시대 및 인물 조건</Label><Input id="hl-era" value={era} onChange={(e) => setEra(e.target.value)} placeholder="예: 조선 시대, 현대 기업가" /><p className="mt-1 text-[12px] text-muted">출처를 검증할 수 있는 속담·고사성어만 써요. 인물 명언은 검증할 수 있게 되기 전까지 만들지 않아요{era ? ` (조건 '${era}'는 저장만 돼요)` : ""}.</p></div>}
            </div>
          )}
        </div>

        <Button className="w-full" onClick={() => make()} disabled={!value.trim() && !plain.trim()}><Sparkles />{mode === "each" ? "문단마다 소제목 만들기" : "소제목 만들기"}</Button>

        {mode === "each" && per.length > 0 && (
          <section aria-label="문단별 소제목 후보" className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-[13px] font-semibold">문단 {per.length}개 <span className="font-normal text-muted">· 누르면 그 문단 맨 위에 넣어요</span></div>
              <Button size="xs" variant="ghost" onClick={() => { const n = seed + 1; setSeed(n); make(n); }}><RefreshCw />다시 만들기</Button>
            </div>
            <Button size="sm" variant="soft" className="w-full" onClick={() => { per.forEach((cands, i) => { if (cands[0]) onApplyAt(i, cands[0].text); }); toast.success("문단마다 추천 소제목을 넣었어요."); }}><Check />추천 소제목 모두 넣기</Button>
            {per.map((cands, i) => {
              const now = paras[i]?.headline ?? "";
              return (
                <div key={i} className="rounded-[12px] border border-border p-3">
                  <div className="text-[12px] text-muted"><b className="font-semibold text-fg-2">문단 {i + 1}</b> · <span className="line-clamp-1 inline">{paras[i]?.body.slice(0, 60)}…</span></div>
                  <ul className="mt-2 space-y-1.5">
                    {cands.map((o, k) => {
                      const on = now === o.text;
                      return (
                        <li key={o.text}>
                          <button type="button" onClick={() => { onApplyAt(i, o.text); toast.success(now ? `문단 ${i + 1} 소제목을 바꿨어요.` : `문단 ${i + 1}에 소제목을 넣었어요.`); }} className={cn("flex w-full items-center gap-2 rounded-[8px] border px-2.5 py-2 text-left text-[14px] font-medium transition", on ? "border-primary/50 bg-primary-surface/50" : "border-border hover:border-border-strong")}>
                            <span className="min-w-0 flex-1">{o.text}</span>
                            {k === 0 && !on && <Badge size="sm" tone="primary">추천</Badge>}
                            {on && <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[11px] text-primary-fg"><Check className="size-3" />넣음</span>}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </section>
        )}

        {mode === "top" && out.length > 0 && (
          <section aria-label="소제목 후보">
            <div className="mb-2 flex items-center justify-between">
              <div className="text-[13px] font-semibold">후보 {out.length}개 <span className="font-normal text-muted">· 누르면 본문 맨 위에 넣어요</span></div>
              <Button size="xs" variant="ghost" onClick={() => { const n = seed + 1; setSeed(n); make(n); }}><RefreshCw />다시 만들기</Button>
            </div>
            <ul className="space-y-2">
              {out.map((o) => {
                const on = applied === o.text;
                return (
                  <li key={o.text} className={cn("group flex items-start gap-2 rounded-[12px] border p-3 transition", on ? "border-primary/50 bg-primary-surface/50" : "border-border hover:border-border-strong")}>
                    <button type="button" onClick={() => { onApply(o.text); toast.success(applied ? "소제목을 바꿔 끼웠어요." : "본문 맨 위에 소제목을 넣었어요."); }} className="min-w-0 flex-1 text-left" aria-label={`${o.text} 본문에 넣기`}>
                      <div className="text-[15px] leading-snug font-semibold">{o.text}</div>
                      <div className="mt-1.5 flex flex-wrap gap-1"><Badge size="sm" tone="outline">{o.style}</Badge><Badge size="sm" tone={o.kind === "창작 문구" ? "primary" : "info"}>{o.kind}{o.src ? ` · ${o.src}` : ""}</Badge></div>
                    </button>
                    <span className={cn("mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium", on ? "bg-primary text-primary-fg" : "text-muted opacity-0 transition group-hover:opacity-100")}>{on ? <><Check className="size-3" />넣음</> : <><CornerDownLeft className="size-3" />넣기</>}</span>
                    <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(o.text); toast.success("복사했어요."); } catch { toast.error("복사 권한이 없어요."); } }} className="rounded-[7px] p-1 text-muted hover:bg-surface-2 hover:text-fg" aria-label={`${o.text} 복사`}><Copy className="size-3.5" /></button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </Sheet>
  );
}
