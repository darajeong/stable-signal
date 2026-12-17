"use client";
import * as React from "react";
import { Check, Pencil, RotateCw, Sparkles } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { TAROT } from "@/mocks/personal";
import { TarotArt, TarotBack } from "@/components/brand/tarot-art";
import { Sig } from "@/components/brand/sig";
import { Badge, Callout, Card, Label, NativeSelect, PageHeader, Progress, Separator, Skeleton } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { cn, hashString, seeded } from "@/lib/utils";
import { api, BackendError, wakeBackend } from "@/features/backend/client";
import type { FortuneReading } from "@/types";
import { format } from "date-fns";
import { ko } from "date-fns/locale";

type TarotCard = (typeof TAROT)[number];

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

export default function FortunePage() {
  const { userId } = useUserData();
  return <DailyFortune key={userId} />;
}

function DailyFortune() {
  const { d, userId } = useUserData();
  const update = useData((s) => s.update);
  const setProfile = useData((s) => s.setProfile);
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
  const saved = d.fortunes.find((f) => f.date === today && f.userId === userId);
  const deck = React.useMemo(() => { const r = seeded(hashString(`${userId}:${today}:deck`)); return [...TAROT].sort(() => r() - 0.5).slice(0, 3); }, [userId, today]);

  const birth = d.profile.birthDate ?? "";
  const birthTime = d.profile.birthTime ?? "";
  const [editing, setEditing] = React.useState(!birth);
  const [busy, setBusy] = React.useState(false);
  const [waking, setWaking] = React.useState(false);
  const [error, setError] = React.useState("");
  const picked = saved?.pickedIndex ?? null;
  const result = picked === null ? null : TAROT.find((card) => card.id === saved?.cardId) ?? deck[picked];
  const reading = saved?.reading;

  // 무료 서버는 잠들어 있으면 깨는 데 1분쯤 걸린다. 화면을 여는 순간 미리 깨워 두면 카드를 누를 때 바로 읽힌다.
  React.useEffect(() => { wakeBackend().catch(() => {}); }, []);

  function pick(index: number) {
    update((current) => {
      if (current.fortunes.some((f) => f.date === today && f.userId === userId)) return {};
      const random = seeded(hashString(`${userId}:${today}`));
      const score = () => 60 + Math.floor(random() * 40);
      const entry = {
        date: today, userId, cardId: deck[index].id, pickedIndex: index, missionDone: false,
        scores: { 자신감: score(), 순발력: score(), 커뮤니케이션: score(), 집중력: score() },
        luckyNumber: 1 + Math.floor(random() * 9),
      };
      return { fortunes: [entry, ...current.fortunes].slice(0, 60) };
    });
  }

  /** 저장된 생일과 고른 카드로 면접운을 읽는다. 생일은 서버에 보내기만 하고 저장하지 않는다(서버도 저장하지 않음). */
  async function readFortune(card: TarotCard) {
    const state = useData.getState();
    const profile = state.byUser[state.currentUserId]?.profile;
    if (!profile?.birthDate || busy) return;
    setBusy(true);
    setError("");
    try {
      await wakeBackend(() => setWaking(true));
      setWaking(false);
      if (useData.getState().currentUserId !== userId) return;
      const role = profile.currentRole.trim() || "취업 준비";
      const target = profile.desiredRoles.find((value) => value.trim()) || role;
      const data = await api<FortuneReading>("fortune", {
        method: "POST",
        body: {
          birth_date: profile.birthDate, birth_time: profile.birthTime || null, card: card.name, keyword: card.keyword,
          role: role.slice(0, 80), goal: target.slice(0, 80),
          skills: profile.skills.filter((skill) => skill.trim()).slice(0, 3).map((skill) => skill.slice(0, 80)),
        },
      });
      if (useData.getState().currentUserId !== userId) return;
      if (data.date !== today) {
        setError("날짜가 바뀌었어요. 새로고침한 뒤 카드를 다시 골라 주세요.");
        return;
      }
      update((current) => {
        const existing = current.fortunes.find((f) => f.date === today && f.userId === userId);
        if (!existing || existing.reading?.ai || existing.cardId !== card.id) return {};
        return { fortunes: current.fortunes.map((f) => f === existing ? { ...f, reading: data, missionDone: false } : f) };
      });
    } catch (err) {
      if (err instanceof BackendError && err.status === 429) setError("이 세션의 AI 체험 횟수를 모두 사용했어요. 오늘의 카드와 미션은 그대로 볼 수 있어요.");
      else if (err instanceof BackendError && err.status === 422) { setError("저장된 생일을 확인해 주세요."); setEditing(true); }
      else if (err instanceof BackendError && err.status === 503) setError("운세 서버 주소가 아직 설정되지 않았어요. 오늘의 카드와 미션은 그대로 볼 수 있어요.");
      else if (err instanceof BackendError && err.status === 504) setError("서버 준비가 늦어지고 있어요. 잠시 후 다시 불러와 주세요.");
      else setError("면접운을 가져오지 못했어요. 잠시 후 다시 불러와 주세요.");
    } finally {
      setWaking(false);
      setBusy(false);
    }
  }

  function onPick(index: number) {
    if (saved || busy) return;
    pick(index);
    if (birth) void readFortune(deck[index]);
  }

  function onSaveBirth(date: string, time: string) {
    setProfile({ birthDate: date, birthTime: time || undefined });
    setEditing(false);
    if (result && !reading) void readFortune(result);
  }

  const dateLabel = format(new Date(today + "T12:00:00"), "M월 d일 EEEE", { locale: ko });

  return (
    <div>
      <PageHeader
        eyebrow={<><Badge tone="primary"><Sparkles />재미로 보는 콘텐츠</Badge><span>합격 여부나 지원 추천에는 반영되지 않아요</span></>}
        title="오늘의 면접 운세"
        desc={`${dateLabel} · ${saved ? "오늘 고른 카드는 하루 동안 유지돼요." : "마음이 가는 카드 한 장을 골라 보세요."}`}
      />

      {/* 내 사주 정보: 한 번 저장하면 매일 카드를 누르는 즉시 읽는다 */}
      <Card className="mb-4 p-5">
        {editing ? (
          <BirthForm
            key={`${birth}:${birthTime}`}
            initialDate={birth}
            initialTime={birthTime}
            defaultYear={d.profile.birthYear}
            today={today}
            canCancel={!!birth}
            onCancel={() => setEditing(false)}
            onSave={onSaveBirth}
          />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[12px] font-medium text-muted">내 사주 정보</div>
              <div className="mt-0.5 text-[15px] font-semibold text-fg">{birthLabel(birth, birthTime)}</div>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden text-[12px] text-muted sm:inline">이 브라우저에만 저장돼요</span>
              <Button variant="secondary" size="sm" onClick={() => setEditing(true)}><Pencil />수정</Button>
            </div>
          </div>
        )}
      </Card>

      {/* 카드 세 장 */}
      <Card className="p-6 md:p-8">
        <div className="flex justify-center gap-4 md:gap-8">
          {deck.map((card, i) => {
            const flipped = picked === i;
            const dim = picked !== null && picked !== i;
            return (
              <button key={card.id} onClick={() => onPick(i)} aria-pressed={flipped} disabled={!!saved || busy}
                className={cn("flip-scene w-[96px] transition duration-500 sm:w-[128px] md:w-[148px]", dim && "scale-95 opacity-35", !saved && !busy && "hover:-translate-y-1.5")}
                aria-label={`카드 ${i + 1} 선택`}>
                <div className={cn("flip-card relative aspect-[2/3]", flipped && "is-flipped")}>
                  <div className="flip-face absolute inset-0 rounded-[14px] bg-gradient-to-b from-[#4f46e5] to-[#2e2a8f] p-1.5 shadow-[0_18px_36px_-18px_rgba(79,70,229,.7)]"><TarotBack /></div>
                  <div className="flip-face flip-back absolute inset-0 flex flex-col rounded-[14px] bg-gradient-to-b from-[#4f46e5] to-[#2e2a8f] p-3 shadow-[0_18px_36px_-18px_rgba(79,70,229,.7)]">
                    <div className="text-center text-[9px] tracking-[0.2em] text-white/70 uppercase">{card.nameEn}</div>
                    <div className="flex-1 p-1.5"><TarotArt motif={card.motif} color={card.color} /></div>
                    <div className="text-center text-[14px] font-semibold text-white">{card.name}</div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
        {!saved && (
          <p className="mt-5 text-center text-[13px] text-muted">
            {birth ? "카드를 고르면 바로 면접운을 읽어 드려요." : "카드를 먼저 골라도 돼요. 생일을 저장하면 사주와 카드를 엮은 해석이 이어져요."}
          </p>
        )}
      </Card>

      {result && saved && (
        <div className="mt-4 grid gap-4 animate-slide-up md:grid-cols-[1.2fr_1fr]">
          <Card className="p-6">
            <div className="text-[12px] font-medium text-primary">오늘의 카드 · {result.name}</div>
            <div className="mt-1 text-[22px] font-bold tracking-[-0.02em] text-fg">{reading?.summary ?? result.meaning}</div>

            <div className="mt-4" aria-live="polite">
              {busy ? (
                <div className="space-y-2.5">
                  <p className="text-[13px] font-medium text-primary">{waking ? "서버를 깨우고 있어요 · 처음 한 번은 1분쯤 걸릴 수 있어요" : "면접운을 읽고 있어요…"}</p>
                  <Skeleton className="w-11/12" /><Skeleton className="w-4/5" /><Skeleton className="w-3/5" />
                </div>
              ) : reading ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {reading.ai ? <Badge tone="primary"><Sparkles />AI 맞춤 해석</Badge> : <Badge>예시 해석 · AI 모델이 꺼져 있어요</Badge>}
                    {Object.entries(reading.pillars).map(([key, value]) => value && <Badge key={key} tone="outline">{key} {value}</Badge>)}
                  </div>
                  <ReadingRow title="취업·이직운" text={reading.career} />
                  <ReadingRow title="면접에서 해 볼 말" text={reading.interview} />
                  <ReadingRow title="주의할 점" text={reading.caution} />
                  {!reading.ai && (
                    <Button variant="ghost" size="xs" onClick={() => void readFortune(result)}><RotateCw />AI 해석 다시 불러오기</Button>
                  )}
                </div>
              ) : error ? (
                <Callout tone="warning">
                  <p>{error}</p>
                  {birth && <Button variant="secondary" size="xs" className="mt-2" onClick={() => void readFortune(result)}><RotateCw />다시 불러오기</Button>}
                </Callout>
              ) : !birth ? (
                <Callout tone="primary">
                  <p>위에 생일을 저장하면 사주와 오늘의 카드를 엮은 면접운이 바로 이어져요.</p>
                </Callout>
              ) : (
                <p className="text-[15px] leading-relaxed text-fg-2">{result.message}</p>
              )}
            </div>

            <Separator className="my-5" />
            <div className="text-[12px] font-medium text-muted">재미로 보는 오늘의 점수</div>
            <div className="mt-3 space-y-3">
              {Object.entries(saved.scores).map(([k, v]) => (
                <div key={k} className="grid grid-cols-[86px_1fr_36px] items-center gap-3 text-[13px]">
                  <span className="text-fg-2">{k}</span><Progress value={v} /><span className="num text-right font-semibold text-fg">{v}</span>
                </div>
              ))}
            </div>
          </Card>

          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3 text-center">
              <Card className="p-3.5"><span className="mx-auto block size-6 rounded-full border border-border" style={{ background: result.color }} /><div className="mt-1.5 text-[11px] text-muted">행운의 컬러</div><div className="text-[13px] font-semibold text-fg">{result.colorName}</div></Card>
              <Card className="p-3.5"><div className="num text-[24px] leading-6 font-bold text-primary">{saved.luckyNumber}</div><div className="mt-1.5 text-[11px] text-muted">행운의 숫자</div></Card>
              <Card className="p-3.5"><Sparkles className="mx-auto size-6 text-primary" /><div className="mt-1.5 text-[11px] text-muted">행운의 키워드</div><div className="text-[13px] font-semibold text-fg">{result.keyword}</div></Card>
            </div>
            <Card className="p-5">
              <div className="text-[12px] font-medium text-primary">오늘의 면접 미션</div>
              <div className="mt-1 text-[15px] font-semibold text-fg">{reading?.mission ?? result.mission}</div>
              <Button size="sm" variant={saved.missionDone ? "success" : "secondary"} className="mt-3"
                onClick={() => update((dd) => ({ fortunes: dd.fortunes.map((f) => (f.date === today && f.userId === userId ? { ...f, missionDone: !f.missionDone } : f)) }))}>
                <Check />{saved.missionDone ? "미션 완료!" : "미션 완료하기"}
              </Button>
            </Card>
            <Card className="flex items-center gap-3 p-4">
              <Sig size={48} mood={saved.missionDone ? "cheer" : "wink"} />
              <p className="text-[14px] text-fg-2">{saved.missionDone ? "멋져요! 오늘의 준비는 이미 충분해요. 응원할게요." : `${d.profile.currentRole}로 쌓아 온 시간이 오늘 빛날 거예요. 숨 한 번 고르고 들어가요!`}</p>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

function ReadingRow({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <div className="text-[13px] font-semibold text-fg">{title}</div>
      <p className="mt-0.5 text-[14px] leading-relaxed text-fg-2">{text}</p>
    </div>
  );
}

/** 생년월일은 년·월·일 선택칸으로, 태어난 시간은 12시진(모름 포함)으로 받는다. */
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
      <p className="mt-0.5 text-[13px] text-muted">생일을 한 번만 저장하면, 매일 카드를 누르는 즉시 면접운이 나와요. 데모에서는 가상의 생일을 넣어 주세요.</p>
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
        <span className="text-[12px] text-muted">이 브라우저에만 저장되고, 서버에는 남지 않아요.</span>
      </div>
    </form>
  );
}
