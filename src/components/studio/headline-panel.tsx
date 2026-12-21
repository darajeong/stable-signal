/**
 * 자기소개서 화면 오른쪽 패널: 문단마다 소제목 고르기.
 * 문단 내용에 맞춰 문단별 후보 3개씩 만들고, 누르면 그 문단 맨 위 [소제목]으로 넣는다(있으면 바꿔 끼움).
 * 처음엔 '스타일'만, 나머지는 '자세히' 안에 접어 둔다.
 */
import * as React from "react";
import { Check, ChevronDown, RefreshCw, Sparkles } from "lucide-react";
import { Sheet } from "@/components/ui/overlay";
import { Badge, Chip, Input, Label, Segmented } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { TagInput } from "@/components/ui/tag-input";
import { HEADLINE_STYLES, paragraphHeadlines, splitParagraphs, type Headline, type HeadlineStyle } from "@/features/headlines";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export function HeadlinePanel({ open, onOpenChange, body, onApplyAt }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** 지금 쓰고 있는 자기소개서 본문 */
  body: string;
  /** n번째 문단 맨 위에 소제목 넣기 */
  onApplyAt: (index: number, headline: string) => void;
}) {
  const [styles, setStyles] = React.useState<HeadlineStyle[]>(["진중함", "은유적"]);
  const [more, setMore] = React.useState(false);
  const [exclude, setExclude] = React.useState<string[]>([]);
  const [mood, setMood] = React.useState("담백하고 단단한");
  const [lang, setLang] = React.useState<"ko" | "en">("ko");
  const [useQuote, setUseQuote] = React.useState(false);
  const [era, setEra] = React.useState("");
  const [seed, setSeed] = React.useState(1);
  const [per, setPer] = React.useState<Headline[][]>([]);
  const paras = splitParagraphs(body);
  const done = paras.filter((p) => p.headline).length;

  const make = (nextSeed = seed) => {
    const res = paragraphHeadlines(body, { exclude, mood, lang, useQuote, styles, seed: nextSeed });
    setPer(res);
    if (!res.some((r) => r.length)) toast("조건에 맞는 소제목을 만들지 못했어요.", { description: "제외할 단어나 스타일을 줄여 보세요." });
  };
  // 패널을 열면 바로 후보를 보여 준다
  const [shownFor, setShownFor] = React.useState<string | null>(null);
  if (open && body.trim() && shownFor !== body.replace(/\[[^\]\n]*\]\n/g, "")) {
    setShownFor(body.replace(/\[[^\]\n]*\]\n/g, ""));
    setPer(paragraphHeadlines(body, { exclude, mood, lang, useQuote, styles, seed }));
  }
  const toggleStyle = (s: HeadlineStyle) => setStyles((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="문단마다 소제목 고르기"
      desc="문단 내용에 맞춘 후보예요. 누르면 그 문단 맨 위에 넣고, 글자 수가 넘치면 본문을 줄여요."
      width={460}
      footer={<div className="flex items-center justify-between gap-2 text-[12px] text-muted"><span>문단 {paras.length}개 중 <b className="num font-medium text-fg">{done}개</b>에 소제목이 있어요.</span><Button size="sm" variant="secondary" onClick={() => onOpenChange(false)}>닫기</Button></div>}
    >
      <div className="space-y-5 p-5">
        {!body.trim() && <div className="rounded-[10px] bg-warning-surface px-3 py-2.5 text-[12px] leading-relaxed text-warning">본문이 비어 있어요. 초안을 먼저 만들면 문단마다 후보를 보여 드려요.</div>}

        <div className="space-y-4">
          <div><Label>스타일 (여러 개 고를 수 있어요)</Label><div className="flex flex-wrap gap-1.5">{HEADLINE_STYLES.map((s) => <Chip key={s} active={styles.includes(s)} onClick={() => toggleStyle(s)}>{s}</Chip>)}</div></div>
        </div>

        <div className="rounded-[12px] border border-border">
          <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className="flex w-full items-center justify-between px-3.5 py-2.5 text-[13px] font-medium text-fg-2 hover:text-fg">
            자세히 <span className="text-[12px] font-normal text-muted">제외할 단어 · 분위기 · 언어 · 명언</span><ChevronDown className={cn("size-4 transition", more && "rotate-180")} />
          </button>
          {more && (
            <div className="space-y-4 border-t border-border p-3.5">
              <div><Label>제외할 단어</Label><TagInput value={exclude} onChange={setExclude} /></div>
              <div><Label htmlFor="hl-mood">원하는 분위기</Label><Input id="hl-mood" value={mood} onChange={(e) => setMood(e.target.value)} /></div>
              <div><Label>언어</Label><Segmented value={lang} onChange={setLang} options={[{ value: "ko", label: "한글" }, { value: "en", label: "영어" }]} className="w-full [&>button]:flex-1 [&>button]:justify-center" /></div>
              <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={useQuote} onChange={(e) => { setUseQuote(e.target.checked); if (e.target.checked && !styles.includes("명언 활용")) setStyles([...styles, "명언 활용"]); }} className="size-4 accent-[var(--primary)]" />명언 활용</label>
              {useQuote && <div><Label htmlFor="hl-era">시대 및 인물 조건</Label><Input id="hl-era" value={era} onChange={(e) => setEra(e.target.value)} placeholder="예: 조선 시대, 현대 기업가" /><p className="mt-1 text-[12px] text-muted">출처를 검증할 수 있는 속담·고사성어만 써요. 인물 명언은 검증할 수 있게 되기 전까지 만들지 않아요{era ? ` (조건 '${era}'는 저장만 돼요)` : ""}.</p></div>}
            </div>
          )}
        </div>

        <Button className="w-full" variant={per.length ? "secondary" : "primary"} onClick={() => make()} disabled={!body.trim()}><Sparkles />이 조건으로 다시 만들기</Button>

        {per.length > 0 && (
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

      </div>
    </Sheet>
  );
}
