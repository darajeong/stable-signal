"use client";
import * as React from "react";
import { Copy, RefreshCw, Sparkles } from "lucide-react";
import { Badge, Callout, Card, Chip, Input, Label, PageHeader, Segmented, Textarea } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { TagInput } from "@/components/ui/tag-input";
import { hashString, seeded } from "@/lib/utils";
import { toast } from "sonner";

type Style = "유머러스" | "진중함" | "명언 활용" | "은유적" | "스토리텔링" | "간결함" | "도전적";
const STYLES: Style[] = ["유머러스", "진중함", "명언 활용", "은유적", "스토리텔링", "간결함", "도전적"];

/** 가치 → 표현 소재 (가치어 자체는 사용하지 않도록 분리) */
const MOTIF: Record<string, { ko: string[]; en: string[] }> = {
  책임감: { ko: ["시작한 일의 마지막까지", "마지막 한 조각을 맞추는 사람", "모두가 끝났다고 생각한 그 순간", "끝을 만드는 힘", "결과가 나올 때까지"], en: ["Until the Last Piece Fits", "Finishing What I Start", "The Power to Close"] },
  성장: { ko: ["어제보다 한 칸 더", "배움이 쌓이는 속도", "작은 계단을 매일 오르는 법"], en: ["One Step Beyond Yesterday", "Learning in Compound Interest"] },
  신뢰: { ko: ["약속을 결과로 바꾸는 사람", "다시 찾게 되는 파트너", "숫자로 쌓은 믿음"], en: ["Promises, Delivered", "The Partner People Call Back"] },
  도전: { ko: ["처음 가는 길을 지도로", "아무도 시도하지 않은 첫 번째", "익숙함 밖의 한 걸음"], en: ["Mapping the Unmapped", "First to Try"] },
  협업: { ko: ["혼자보다 함께 멀리", "서로 다른 목표를 한 방향으로", "회의실의 번역가"], en: ["Translating Between Teams", "Many Goals, One Direction"] },
  데이터: { ko: ["감이 아닌 근거로", "숫자가 말하게 하는 법", "3.1%가 5.5%가 되기까지"], en: ["Let the Numbers Speak", "From Hunch to Evidence"] },
};
const PROVERBS = [{ t: "천 리 길도 한 걸음부터", src: "한국 속담" }, { t: "티끌 모아 태산", src: "한국 속담" }, { t: "우공이산(愚公移山)", src: "고사성어 · 『열자』" }, { t: "유종의 미", src: "관용 표현" }];
const STYLE_WRAP: Record<Style, (s: string) => string> = {
  유머러스: (s) => `${s}? 네, 제가 그 귀찮은 사람입니다`,
  진중함: (s) => s,
  "명언 활용": (s) => s,
  은유적: (s) => `${s}, 그 빈칸을 채우는 사람`,
  스토리텔링: (s) => `그날, ${s}`,
  간결함: (s) => s.split(" ").slice(0, 4).join(" "),
  도전적: (s) => `${s} — 다음은 더 크게`,
};

export default function HeadlinesPage() {
  const [value, setValue] = React.useState("책임감");
  const [exclude, setExclude] = React.useState<string[]>(["책임감"]);
  const [mood, setMood] = React.useState("담백하고 단단한");
  const [count, setCount] = React.useState(5);
  const [lang, setLang] = React.useState<"ko" | "en">("ko");
  const [body, setBody] = React.useState("");
  const [useQuote, setUseQuote] = React.useState(false);
  const [era, setEra] = React.useState("");
  const [styles, setStyles] = React.useState<Style[]>(["진중함", "은유적"]);
  const [seed, setSeed] = React.useState(1);
  const [out, setOut] = React.useState<{ text: string; style: Style; kind: "창작 문구" | "속담·고사성어"; src?: string }[]>([]);

  const gen = () => {
    const rnd = seeded(hashString(value + mood + styles.join() + lang + body.slice(0, 40)) + seed);
    const pool = MOTIF[Object.keys(MOTIF).find((k) => value.includes(k)) ?? (/(데이터|분석|숫자)/.test(body) ? "데이터" : "책임감")][lang];
    const res: typeof out = [];
    const ex = exclude.map((e) => e.trim()).filter(Boolean);
    let guard = 0;
    while (res.length < count && guard++ < 80) {
      const st = styles[Math.floor(rnd() * styles.length)] ?? "진중함";
      if (st === "명언 활용" && useQuote && lang === "ko") {
        const q = PROVERBS[Math.floor(rnd() * PROVERBS.length)];
        if (!res.some((r) => r.text.startsWith(q.t))) res.push({ text: `${q.t}, ${pool[Math.floor(rnd() * pool.length)]}`, style: st, kind: "속담·고사성어", src: q.src });
        continue;
      }
      const base = pool[Math.floor(rnd() * pool.length)];
      const t = lang === "en" ? base : STYLE_WRAP[st](base);
      if (ex.some((e) => t.includes(e))) continue;
      if (!res.some((r) => r.text === t)) res.push({ text: t, style: st, kind: "창작 문구" });
    }
    setOut(res);
  };
  return (
    <div>
      <PageHeader title="자기소개서 소제목 생성기" desc="강조하고 싶은 가치는 살리고, 그 단어 자체는 빼고 싶을 때 쓰세요." />
      <div className="grid gap-5 xl:grid-cols-[420px_1fr]">
        <Card className="h-fit space-y-4 p-5">
          <div><Label>강조하고 싶은 가치</Label><Input value={value} onChange={(e) => setValue(e.target.value)} placeholder="예: 책임감, 신뢰, 데이터" /></div>
          <div><Label>제외할 단어</Label><TagInput value={exclude} onChange={setExclude} /></div>
          <div><Label>원하는 분위기</Label><Input value={mood} onChange={(e) => setMood(e.target.value)} /></div>
          <div><Label>스타일 (복수 선택)</Label><div className="flex flex-wrap gap-1.5">{STYLES.map((s) => <Chip key={s} active={styles.includes(s)} onClick={() => setStyles(styles.includes(s) ? styles.filter((x) => x !== s) : [...styles, s])}>{s}</Chip>)}</div></div>
          <div className="grid grid-cols-2 gap-3"><div><Label>생성 개수</Label><Input type="number" min={1} max={12} value={count} onChange={(e) => setCount(Math.max(1, Math.min(12, Number(e.target.value))))} /></div><div><Label>언어</Label><Segmented value={lang} onChange={setLang} options={[{ value: "ko", label: "한글" }, { value: "en", label: "영어" }]} className="w-full [&>button]:flex-1 [&>button]:justify-center" /></div></div>
          <div><Label>자기소개서 본문 (선택)</Label><Textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="본문을 넣으면 소재를 본문에 맞춰 골라요." /></div>
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={useQuote} onChange={(e) => { setUseQuote(e.target.checked); if (e.target.checked && !styles.includes("명언 활용")) setStyles([...styles, "명언 활용"]); }} className="size-4 accent-[var(--primary)]" />명언 활용</label>
          {useQuote && <div><Label>시대 및 인물 조건</Label><Input value={era} onChange={(e) => setEra(e.target.value)} placeholder="예: 조선 시대, 현대 기업가" /><p className="mt-1 text-[12px] text-muted">출처를 검증할 수 있는 속담·고사성어만 사용해요. 인물 명언은 검증 DB 연결 전까지 생성하지 않아요{era ? ` (조건 '${era}'는 저장만 됩니다)` : ""}.</p></div>}
          <Button className="w-full" onClick={gen}><Sparkles />소제목 생성</Button>
        </Card>
        <div>
          {out.length === 0 ? <Callout tone="info" title="예시: 핵심 역량은 '책임감', 해당 단어는 제외">시작한 일의 마지막까지 · 마지막 한 조각을 맞추는 사람 · 모두가 끝났다고 생각한 그 순간 · 끝을 만드는 힘 · 결과가 나올 때까지</Callout> : (
            <Card className="divide-y divide-border">
              {out.map((o, i) => (
                <div key={i} className="flex items-center gap-3 px-5 py-4"><span className="num w-6 text-[13px] text-muted">{i + 1}</span><div className="flex-1"><div className="text-[16px] font-semibold">{o.text}</div><div className="mt-1 flex gap-1.5"><Badge size="sm" tone="outline">{o.style}</Badge><Badge size="sm" tone={o.kind === "창작 문구" ? "primary" : "info"}>{o.kind}{o.src ? ` · ${o.src}` : ""}</Badge></div></div><Button size="icon-sm" variant="ghost" onClick={async () => { try { await navigator.clipboard.writeText(o.text); toast.success("복사했어요."); } catch { toast.error("복사 권한이 없어요."); } }} aria-label="복사"><Copy /></Button></div>
              ))}
              <div className="flex justify-end px-5 py-3"><Button size="xs" variant="secondary" onClick={() => { setSeed(seed + 1); setTimeout(gen, 0); }}><RefreshCw />다시 생성</Button></div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
