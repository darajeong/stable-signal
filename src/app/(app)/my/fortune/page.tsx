"use client";
/**
 * 오늘의 면접 운세 (재미로 보는 콘텐츠): 카드 세 장 중 한 장을 고르면 오늘의 카드·점수·행운·미션을 보여 준다.
 * 카드를 고르면 AI가 카드·생일·희망 직무로 오늘의 풀이를 쓰고(backend/app/fortune.py, 형준), 내 프로젝트로 예상 질문을 만든다.
 * 생일은 이 브라우저에 저장하고, 카드를 골랐을 때 풀이를 만들려고 서버로 보낸다(서버에는 저장하지 않음).
 * 점수·행운의 숫자·오행의 기운은 AI가 아니라 계산한 재미용 값이다.
 */
import * as React from "react";
import Link from "next/link";
import { Check, MessageCircleQuestion, Mic, Pencil, Sparkles, Sun } from "lucide-react";
import { AiStatus } from "@/components/ai/ai-status";
import { AiBadge } from "@/components/jobs/sections";
import { projectDoc } from "@/features/rag/docs";
import { questionsBody } from "@/features/site-ai/interview";
import type { FortuneAi, QuestionsAi } from "@/features/site-ai/client";
import { useSiteAi } from "@/features/site-ai/use-site-ai";
import { ELEMENT_HANJA, expectedQuestion, sajuReading } from "@/features/fortune-saju";
import { useData, useUserData } from "@/stores/data";
import { TAROT } from "@/mocks/personal";
import { TarotArt, TarotBack } from "@/components/brand/tarot-art";
import { Sig } from "@/components/brand/sig";
import { Badge, Card, Label, NativeSelect, PageHeader, Skeleton } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { cn, hashString, seeded } from "@/lib/utils";
import { format } from "date-fns";
import { ko } from "date-fns/locale";

/**
 * 12시진: 사주는 태어난 시각을 2시간 단위로 본다. 서버에는 각 시진의 가운데 시각을 보낸다.
 * 가운데 시각(짝수 시 30분)은 30분 보정을 하든 안 하든 같은 시진에 들어간다.
 */
const SIJIN = [
  ["자시", "23:30~01:29", "00:30"], ["축시", "01:30~03:29", "02:30"], ["인시", "03:30~05:29", "04:30"], ["묘시", "05:30~07:29", "06:30"],
  ["진시", "07:30~09:29", "08:30"], ["사시", "09:30~11:29", "10:30"], ["오시", "11:30~13:29", "12:30"], ["미시", "13:30~15:29", "14:30"],
  ["신시", "15:30~17:29", "16:30"], ["유시", "17:30~19:29", "18:30"], ["술시", "19:30~21:29", "20:30"], ["해시", "21:30~23:29", "22:30"],
] as const;

const pad = (n: number) => String(n).padStart(2, "0");
const sijinName = (time?: string) => SIJIN.find(([, , mid]) => mid === time)?.[0];
function birthLabel(date?: string, time?: string) {
  if (!date) return "";
  const [y, m, d] = date.split("-").map(Number);
  const sj = sijinName(time);
  return `${y}년 ${m}월 ${d}일 · ${sj ? `${sj}생` : "태어난 시간 모름"}`;
}

const ZODIAC = ["원숭이", "닭", "개", "돼지", "쥐", "소", "호랑이", "토끼", "용", "뱀", "말", "양"];
const zodiacOf = (date?: string) => (date ? `${ZODIAC[Number(date.slice(0, 4)) % 12]}띠` : "");

export default function FortunePage() {
  const { d, userId } = useUserData();
  const update = useData((s) => s.update);
  const setProfile = useData((s) => s.setProfile);
  const today = format(new Date(), "yyyy-MM-dd");
  const saved = d.fortunes.find((f) => f.date === today && f.userId === userId);
  const [flipping, setFlipping] = React.useState<number | null>(null);
  const rnd = React.useMemo(() => seeded(hashString(`${userId}:${today}`)), [userId, today]);
  const deck = React.useMemo(() => { const r = seeded(hashString(`${userId}:${today}:deck`)); return [...TAROT].sort(() => r() - 0.5).slice(0, 3); }, [userId, today]);
  const birth = d.profile.birthDate ?? "";
  const birthTime = d.profile.birthTime ?? "";
  const [editing, setEditing] = React.useState(!birth);
  const pick = (i: number) => {
    if (saved || flipping !== null) return;
    setFlipping(i);
    const card = deck[i];
    const sc = () => 60 + Math.floor(rnd() * 40);
    setTimeout(() => update((dd) => dd.fortunes.some((f) => f.date === today && f.userId === userId) ? {} : ({ fortunes: [{ date: today, userId, cardId: card.id, pickedIndex: i, scores: { 자신감: sc(), 순발력: sc(), 커뮤니케이션: sc(), 집중력: sc() }, luckyNumber: 1 + Math.floor(rnd() * 9), missionDone: false }, ...dd.fortunes].slice(0, 60) })), 750);
  };
  const result = saved ? TAROT.find((t) => t.id === saved.cardId) ?? null : null;
  const picked = saved?.pickedIndex ?? flipping;
  const dateLabel = format(new Date(), "M월 d일 EEEE", { locale: ko });
  const saju = birth ? sajuReading(birth, today) : null;
  const eq = result ? expectedQuestion(result.id, d.projects, hashString(`${userId}:${today}:q`)) : null;
  // 같은 날 같은 카드면 다시 부르지 않는다 (day는 하루에 한 번 새로 쓰게 하는 값이라 서버로 보내는 글에는 넣지 않는다)
  const short = (text: string | undefined, fallback: string) => (text?.trim() || fallback).slice(0, 80);
  const reading = useSiteAi<FortuneAi>("fortune", result && birth && !editing ? {
    birth_date: birth, birth_time: birthTime || null, card: short(result.name, "카드"), keyword: short(result.keyword, "준비"),
    role: short(d.profile.currentRole, "구직자"), goal: short(d.profile.desiredRoles[0], "새로운 직무"), skills: d.profile.skills.filter((s) => s.trim()).slice(0, 3).map((s) => s.trim().slice(0, 80)),
  } : null, 0, today);
  // 카드의 기본 질문에 프로젝트가 없으면 오늘의 프로젝트 하나를 골라 묻는다
  const live = d.projects.filter((p) => !p.archived);
  const about = eq ? eq.project ?? live[hashString(`${userId}:${today}:p`) % Math.max(1, live.length)] : undefined;
  const asked = useSiteAi<QuestionsAi>("questions", about ? questionsBody({ documents: [projectDoc(about)], count: 1, profile: d.profile, projectsOnly: true }) : null, 0, today);
  const aiQ = asked.data?.questions[0];

  return (
    <div>
      <PageHeader
        eyebrow={<><Badge tone="primary"><Sparkles />재미로 보는 콘텐츠</Badge><span>합격 여부나 지원 추천에는 반영되지 않아요</span></>}
        title="오늘의 면접 운세"
        desc={`${dateLabel} · ${saved ? "오늘 고른 카드는 하루 동안 유지돼요." : "마음이 가는 카드 한 장을 골라 보세요."}`}
      />

      {/* 내 사주 정보: 이 브라우저에 저장 */}
      <Card className="mb-4 p-5">
        {editing ? (
          <BirthForm key={`${birth}:${birthTime}`} initialDate={birth} initialTime={birthTime} defaultYear={d.profile.birthYear} today={today} canCancel={!!birth}
            onCancel={() => setEditing(false)} onSave={(date, time) => { setProfile({ birthDate: date, birthTime: time || undefined }); setEditing(false); }} />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[12px] font-medium text-muted">내 사주 정보</div>
              <div className="mt-0.5 text-[15px] font-semibold text-fg">{birthLabel(birth, birthTime)} · {zodiacOf(birth)}</div>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden text-[12px] text-muted sm:inline">이 브라우저에 저장돼요</span>
              <Button variant="secondary" size="sm" onClick={() => setEditing(true)}><Pencil />수정</Button>
            </div>
          </div>
        )}
      </Card>

      {/* 카드 세 장 */}
      <Card className="p-6 md:p-10">
        <div className="flex justify-center gap-4 md:gap-8">
          {deck.map((card, i) => {
            const flipped = picked === i && (!!saved || flipping === i);
            const dim = picked !== null && picked !== i;
            return (
              <button key={card.id} onClick={() => pick(i)} disabled={!!saved || flipping !== null} className={cn("flip-scene w-[104px] transition duration-500 sm:w-[150px] md:w-[180px]", dim && "scale-95 opacity-40", !saved && flipping === null && "hover:-translate-y-2")} aria-label={`카드 ${i + 1} 선택`}>
                <div className={cn("flip-card relative aspect-[2/3]", flipped && "is-flipped")}>
                  <div className="flip-face absolute inset-0 rounded-[14px] border border-primary/20 bg-gradient-to-b from-primary-surface to-surface p-1.5 shadow-[var(--shadow-md)]"><TarotBack /></div>
                  <div className="flip-face flip-back absolute inset-0 flex flex-col rounded-[14px] border border-primary/40 bg-gradient-to-b from-surface to-primary-surface p-3 shadow-[var(--shadow-md)]">
                    <div className="text-center text-[10px] tracking-[0.2em] text-primary uppercase">{card.nameEn}</div>
                    <div className="flex-1 p-2"><TarotArt motif={card.motif} color={card.color} /></div>
                    <div className="text-center text-[15px] font-semibold text-fg">{card.name}</div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
        {!saved && <p className="mt-6 text-center text-[13px] text-muted">카드를 누르면 뒤집혀요. 오늘은 한 장만 고를 수 있어요.</p>}
      </Card>

      {result && saved && (
        <div className="mt-4 grid gap-4 animate-slide-up md:grid-cols-[1.2fr_1fr]">
          <Card className="p-6">
            <div className="text-[12px] font-medium text-primary">오늘의 카드 · {result.name}</div>
            <div className="mt-1 text-[22px] font-bold tracking-[-0.02em]">{result.meaning}</div>
            <p className="mt-3 text-[15px] leading-relaxed text-fg-2">{result.message}</p>
            <div className="mt-6 space-y-3">{Object.entries(saved.scores).map(([k, v]) => <div key={k} className="grid grid-cols-[86px_1fr_36px] items-center gap-3 text-[13px]"><span className="text-muted">{k}</span><span className="h-1.5 overflow-hidden rounded-full bg-surface-2"><span className="block h-full rounded-full bg-primary" style={{ width: `${v}%` }} /></span><span className="num text-right font-semibold">{v}</span></div>)}</div>
          </Card>
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              <Card className="p-3"><span className="mx-auto block size-6 rounded-full border border-border" style={{ background: result.color }} /><div className="mt-1.5 text-[11px] text-muted">행운의 컬러</div><div className="text-[13px] font-semibold">{result.colorName}</div></Card>
              <Card className="p-3"><div className="num text-[24px] leading-6 font-bold text-primary">{saved.luckyNumber}</div><div className="mt-1.5 text-[11px] text-muted">행운의 숫자</div></Card>
              <Card className="p-3"><Sparkles className="mx-auto size-6 text-primary" /><div className="mt-1.5 text-[11px] text-muted">행운의 키워드</div><div className="text-[13px] font-semibold">{result.keyword}</div></Card>
            </div>
            <Card className="p-5"><div className="text-[12px] font-medium text-primary">오늘의 면접 미션</div><div className="mt-1 text-[15px] font-semibold">{result.mission}</div><Button size="sm" variant={saved.missionDone ? "primary" : "secondary"} className="mt-3" onClick={() => update((dd) => ({ fortunes: dd.fortunes.map((f) => (f.date === today && f.userId === userId ? { ...f, missionDone: !f.missionDone } : f)) }))}><Check />{saved.missionDone ? "미션 완료!" : "미션 완료하기"}</Button></Card>
            <Card className="flex items-center gap-3 p-4"><Sig size={48} mood={saved.missionDone ? "cheer" : "wink"} /><p className="text-[14px] text-fg-2">{saved.missionDone ? "멋져요! 오늘의 준비는 이미 충분해요. 응원할게요 ✦" : `${d.profile.currentRole}로 쌓아 온 시간이 오늘 빛날 거예요. 숨 한 번 고르고 들어가요!`}</p></Card>
          </div>
        </div>
      )}

      {result && saved && birth && !editing && (
        <Card className="mt-4 p-6 animate-slide-up">
          <h2 className="flex items-center gap-2 text-[16px] font-semibold">AI가 풀어 본 오늘의 면접{reading.data && <AiBadge label="AI 풀이" />}</h2>
          <AiStatus ai={reading} doing="AI가 카드와 사주를 함께 풀고 있어요." fallback="카드의 기본 풀이는 위에서 볼 수 있어요." className="mt-3" />
          {reading.loading && <Skeleton className="mt-3 h-32" />}
          {reading.data && (<>
            <p className="mt-3 text-[16px] leading-relaxed font-medium">{reading.data.summary}</p>
            <dl className="mt-4 grid gap-3 md:grid-cols-2">
              {([["일과 커리어", reading.data.career], ["오늘의 면접", reading.data.interview], ["조심할 것", reading.data.caution], ["해 볼 일", reading.data.mission]] as const).map(([k, v]) => (
                <div key={k} className="rounded-[12px] bg-surface-2/70 p-3.5"><dt className="text-[13px] font-semibold">{k}</dt><dd className="mt-1 text-[13px] leading-relaxed text-fg-2">{v}</dd></div>
              ))}
            </dl>
          </>)}
        </Card>
      )}

      {result && saved && eq && (
        <div className="mt-4 grid gap-4 animate-slide-up md:grid-cols-2">
          {/* 사주로 보는 오늘의 면접 기운 */}
          <Card className="p-6">
            <div className="flex items-center gap-1.5 text-[12px] font-medium text-primary"><Sun className="size-3.5" />사주로 보는 오늘의 면접 기운</div>
            {saju ? (
              <>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px]">
                  <Badge tone="outline">나 · {saju.myStem} {saju.me}의 기운</Badge>
                  <span className="text-muted">×</span>
                  <Badge tone="outline">오늘 · {saju.todayStem} {saju.today}의 기운</Badge>
                  <Badge tone="primary">{saju.relation}</Badge>
                </div>
                <div className="mt-3 flex items-end justify-between gap-3">
                  <div className="text-[20px] font-bold tracking-[-0.02em]">{saju.title}</div>
                  <div className="shrink-0 text-right"><div className="num text-[26px] leading-none font-bold text-primary">{saju.score}</div><div className="text-[11px] text-muted">오늘의 기운</div></div>
                </div>
                <p className="mt-2 text-[14px] leading-relaxed text-fg-2">{saju.line}</p>
                <div className="mt-4 space-y-2 rounded-[12px] bg-surface-2/70 p-3.5 text-[13px] leading-relaxed">
                  <div><span className="font-semibold">내 기운({ELEMENT_HANJA[saju.me]}) · {saju.trait}</span> <span className="text-fg-2">{saju.shine} 가장 빛나요.</span></div>
                  <div><span className="font-semibold">오늘의 팁</span> <span className="text-fg-2">{saju.tip}</span></div>
                </div>
                <p className="mt-2 text-[11px] text-muted">태어난 해(입춘 기준)와 오늘 일진의 오행으로 본 재미용 해석이에요.</p>
              </>
            ) : (
              <>
                <div className="mt-2 text-[16px] font-semibold">생일을 넣으면 AI 풀이와 오늘의 기운을 볼 수 있어요</div>
                <p className="mt-1 text-[13px] text-fg-2">태어난 해의 오행과 오늘 일진의 오행을 견줘, 오늘 면접에서 어떤 모습이 빛나는지 알려 드려요.</p>
                <Button size="sm" variant="secondary" className="mt-3" onClick={() => { setEditing(true); window.scrollTo({ top: 0, behavior: "smooth" }); }}><Pencil />내 사주 정보 넣기</Button>
              </>
            )}
          </Card>

          {/* 오늘의 예상 질문 */}
          <Card className="flex flex-col p-6">
            <div className="flex items-center gap-1.5 text-[12px] font-medium text-primary"><MessageCircleQuestion className="size-3.5" />오늘의 예상 질문{aiQ && <AiBadge label="AI 생성" />}</div>
            {asked.loading ? <Skeleton className="mt-3 h-32" /> : (<>
            <div className="mt-3 text-[19px] leading-snug font-bold tracking-[-0.02em]">&ldquo;{aiQ?.question ?? eq.question}&rdquo;</div>
            <p className="mt-2 text-[13px] text-muted">{aiQ ? `질문 의도 · ${aiQ.intent.replace(/\.$/, "")}.` : eq.why}{(aiQ ? about : eq.project) ? ` 내 프로젝트 '${(aiQ ? about : eq.project)!.name}'로 물어볼 수 있어요.` : ""}</p>
            <div className="mt-4 rounded-[12px] bg-surface-2/70 p-3.5 text-[13px] leading-relaxed"><span className="font-semibold">답변 팁</span> <span className="text-fg-2">{aiQ ? `${aiQ.keywords.join(", ")}을(를) 넣어 답해 보세요. 피할 것: ${aiQ.avoid[0] ?? "근거 없는 말"}` : eq.tip}</span></div>
            </>)}
            <div className="mt-auto flex justify-end pt-4">
              <Link href={about ? `/interview/practice?mode=projects&projects=${about.id}` : "/interview/practice"} className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-primary px-3.5 text-[13px] font-medium text-primary-fg transition hover:bg-primary-hover"><Mic className="size-4" />이 프로젝트로 모의 면접</Link>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

function BirthForm({ initialDate, initialTime, defaultYear, today, canCancel, onCancel, onSave }: {
  initialDate: string; initialTime: string; defaultYear?: number; today: string; canCancel: boolean;
  onCancel: () => void; onSave: (date: string, time: string) => void;
}) {
  const [y0, m0, d0] = initialDate ? initialDate.split("-").map(Number) : [defaultYear ?? 0, 0, 0];
  const [year, setYear] = React.useState(y0 || 0);
  const [month, setMonth] = React.useState(m0 || 0);
  const [day, setDay] = React.useState(d0 || 0);
  const [time, setTime] = React.useState(initialTime);
  const thisYear = Number(today.slice(0, 4));
  const years = Array.from({ length: thisYear - 1939 }, (_, i) => thisYear - i);
  const days = year && month ? new Date(year, month, 0).getDate() : 31;
  const date = year && month && day && day <= days ? `${year}-${pad(month)}-${pad(day)}` : "";
  const future = !!date && date > today;

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (date && !future) onSave(date, time); }}>
      <div className="text-[15px] font-semibold text-fg">내 사주 정보</div>
      <p className="mt-0.5 text-[13px] text-muted">생일을 한 번 저장해 두면 띠와 태어난 시진을 함께 보여 드려요. 데모에서는 가상의 생일을 넣어 주세요.</p>
      <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-[1.2fr_1fr_1fr_1.6fr] sm:gap-3">
        <div><Label htmlFor="by">년</Label>
          <NativeSelect id="by" value={year || ""} onChange={(e) => setYear(Number(e.target.value))}>
            <option value="" disabled>년도</option>{years.map((v) => <option key={v} value={v}>{v}년</option>)}
          </NativeSelect></div>
        <div><Label htmlFor="bm">월</Label>
          <NativeSelect id="bm" value={month || ""} onChange={(e) => setMonth(Number(e.target.value))}>
            <option value="" disabled>월</option>{Array.from({ length: 12 }, (_, i) => i + 1).map((v) => <option key={v} value={v}>{v}월</option>)}
          </NativeSelect></div>
        <div><Label htmlFor="bd">일</Label>
          <NativeSelect id="bd" value={day && day <= days ? day : ""} onChange={(e) => setDay(Number(e.target.value))}>
            <option value="" disabled>일</option>{Array.from({ length: days }, (_, i) => i + 1).map((v) => <option key={v} value={v}>{v}일</option>)}
          </NativeSelect></div>
        <div className="col-span-3 sm:col-span-1"><Label htmlFor="bt">태어난 시간 (선택)</Label>
          <NativeSelect id="bt" value={time} onChange={(e) => setTime(e.target.value)}>
            <option value="">모름 · 년월일만 볼게요</option>
            {SIJIN.map(([name, range, mid]) => <option key={mid} value={mid}>{name} ({range})</option>)}
          </NativeSelect></div>
      </div>
      {future && <p className="mt-2 text-[12px] text-error">오늘 이후 날짜는 고를 수 없어요.</p>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={!date || future}><Check />저장하기</Button>
        {canCancel && <Button type="button" variant="ghost" size="sm" onClick={onCancel}>취소</Button>}
        <span className="text-[12px] text-muted">입력한 정보는 브라우저에 저장되며, 해석 요청 시 서버에 전송돼요.</span>
      </div>
    </form>
  );
}
