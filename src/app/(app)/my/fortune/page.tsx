"use client";
import * as React from "react";
import { Check, Sparkles } from "lucide-react";
import { useData, useUserData } from "@/stores/data";
import { TAROT } from "@/mocks/personal";
import { TarotArt, TarotBack } from "@/components/brand/tarot-art";
import { Sig } from "@/components/brand/sig";
import { Badge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { cn, hashString, seeded } from "@/lib/utils";
import { api, BackendError, wakeBackend } from "@/features/backend/client";
import type { FortuneReading } from "@/types";
import { format } from "date-fns";
import { ko } from "date-fns/locale";

export default function FortunePage() {
  const { userId } = useUserData();
  return <DailyFortune key={userId} />;
}

function DailyFortune() {
  const { d, userId } = useUserData();
  const update = useData((s) => s.update);
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
  const saved = d.fortunes.find((f) => f.date === today && f.userId === userId);
  const deck = React.useMemo(() => { const r = seeded(hashString(`${userId}:${today}:deck`)); return [...TAROT].sort(() => r() - 0.5).slice(0, 3); }, [userId, today]);

  const [birth, setBirth] = React.useState("");
  const [hour, setHour] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [waking, setWaking] = React.useState(false);
  const [error, setError] = React.useState("");
  const picked = saved?.pickedIndex ?? null;
  const result = picked === null ? null : TAROT.find((card) => card.id === saved?.cardId) ?? deck[picked];
  const reading = saved?.reading;
  const role = d.profile.currentRole.trim() || "취업 준비";
  const goal = d.profile.desiredRoles.find((value) => value.trim()) || role;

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

  async function readFortune(event: React.FormEvent) {
    event.preventDefault();
    if (!result || picked === null || busy || reading?.ai) return;
    setBusy(true);
    setError("");
    try {
      setWaking(true);
      await wakeBackend();
      setWaking(false);
      if (useData.getState().currentUserId !== userId) return;
      const data = await api<FortuneReading>("fortune", {
        method: "POST",
        body: {
          birth_date: birth, birth_time: hour || null, card: result.name, keyword: result.keyword,
          role: role.slice(0, 80), goal: goal.slice(0, 80),
          skills: d.profile.skills.filter((skill) => skill.trim()).slice(0, 3).map((skill) => skill.slice(0, 80)),
        },
      });
      if (useData.getState().currentUserId !== userId) return;
      if (data.date !== today) {
        setError("날짜가 바뀌었어요. 새로고침 후 다시 뽑아 주세요.");
        return;
      }
      update((current) => {
        const existing = current.fortunes.find((f) => f.date === today && f.userId === userId);
        if (!existing || existing.reading?.ai || existing.cardId !== result.id) return {};
        return { fortunes: current.fortunes.map((f) => f === existing ? { ...f, reading: data, missionDone: false } : f) };
      });
      setBirth("");
      setHour("");
    } catch (err) {
      if (err instanceof BackendError && err.status === 429) setError("이 세션의 AI 체험 횟수를 모두 사용했어요.");
      else if (err instanceof BackendError && err.status === 422) setError("입력한 날짜와 시간을 확인해 주세요.");
      else if (err instanceof BackendError && err.status === 503) setError("아직 운세 서버가 연결되지 않았어요. 아래에서 오늘의 카드와 미션을 확인해 주세요.");
      else if (err instanceof BackendError && err.status === 504) setError("서버 준비가 늦어지고 있어요. 잠시 후 다시 눌러 주세요.");
      else setError("운세를 가져오지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setWaking(false);
      setBusy(false);
    }
  }

  return (
    <div className="relative -mx-4 -mt-6 min-h-[calc(100vh-64px)] overflow-hidden bg-[#0b0d24] px-4 pt-10 pb-24 text-[#f4f1e8] md:-mx-8 md:-mt-8 md:px-8">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>{Array.from({ length: 48 }).map((_, i) => { const r = seeded(i + 7); return <span key={i} className="absolute size-[2px] rounded-full bg-white" style={{ left: `${r() * 100}%`, top: `${r() * 100}%`, opacity: 0.3 + r() * 0.6, animation: `twinkle ${2 + r() * 3}s ease-in-out ${r() * 3}s infinite` }} />; })}</div>
      <div className="relative mx-auto max-w-[920px]">
        <div className="text-center">
          <Badge className="border border-[#C9A24A]/40 bg-transparent text-[#e8cf8f]">재미로 보는 콘텐츠 · 합격 여부나 지원 추천에 반영되지 않아요</Badge>
          <h1 className="mt-4 text-[32px] font-bold tracking-[-0.03em] md:text-[40px]">오늘의 면접 운세</h1>
          <p className="mt-2 text-[15px] text-[#c9c7e8]">{format(new Date(today + "T12:00:00"), "M월 d일 EEEE", { locale: ko })} · {saved ? "오늘 고른 카드는 하루 동안 유지돼요" : "마음이 가는 카드 한 장을 골라 보세요"}</p>
        </div>
        <div className="mt-10 flex justify-center gap-4 md:gap-8">
          {deck.map((card, i) => {
            const flipped = picked === i;
            const dim = picked !== null && picked !== i;
            return (
              <button key={card.id} onClick={() => pick(i)} aria-pressed={flipped} disabled={!!saved || busy} className={cn("flip-scene w-[104px] transition duration-500 sm:w-[150px] md:w-[180px]", dim && "scale-95 opacity-30", !saved && !busy && "hover:-translate-y-2")} aria-label={`카드 ${i + 1} 선택`}>
                <div className={cn("flip-card relative aspect-[2/3]", flipped && "is-flipped")}>
                  <div className="flip-face absolute inset-0 rounded-[14px] border border-[#C9A24A]/50 bg-gradient-to-b from-[#1b1f52] to-[#11143a] p-1.5 shadow-[0_20px_40px_-10px_rgba(0,0,0,.6)]"><TarotBack /></div>
                  <div className="flip-face flip-back absolute inset-0 flex flex-col rounded-[14px] border border-[#C9A24A]/70 bg-gradient-to-b from-[#20255e] to-[#13163f] p-3 shadow-[0_20px_40px_-10px_rgba(0,0,0,.6)]">
                    <div className="text-center text-[10px] tracking-[0.2em] text-[#C9A24A] uppercase">{card.nameEn}</div>
                    <div className="flex-1 p-2"><TarotArt motif={card.motif} color={card.color} /></div>
                    <div className="text-center text-[15px] font-semibold text-[#f4e6bd]">{card.name}</div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
        {result && !reading?.ai && (
          <form onSubmit={readFortune} className="mx-auto mt-7 max-w-xl rounded-2xl border border-[#C9A24A]/40 bg-white/5 p-5">
            <h2 className="text-lg font-semibold text-[#f4e6bd]">{result.name} · {goal} 면접운</h2>
            <p className="mt-1 text-sm text-[#c9c7e8]">가상 프로필의 양력 생일과 한국 시간을 입력해 주세요. 시간을 비우면 년·월·일만 사용해요.</p>
            <div className="my-4 grid gap-3 sm:grid-cols-2">
              <label className="text-sm">생년월일
                <input type="date" required min="1901-01-01" max={today} value={birth} disabled={busy} onChange={(e) => setBirth(e.target.value)} className="mt-1 block w-full rounded-lg border border-white/25 bg-[#161938] p-2 [color-scheme:dark]" />
              </label>
              <label className="text-sm">태어난 시간 (선택)
                <input type="time" value={hour} disabled={busy} onChange={(e) => setHour(e.target.value)} className="mt-1 block w-full rounded-lg border border-white/25 bg-[#161938] p-2 [color-scheme:dark]" />
              </label>
            </div>
            <p className="mb-3 text-xs leading-5 text-[#c9c7e8]">AI 해석에는 사주 간지, 카드, 현재·희망 직무와 기술 최대 3개를 사용해요. 모델이 켜져 있으면 체험 횟수 1회를 사용해요.</p>
            <Button type="submit" loading={busy} className="w-full bg-[#ebce88] text-[#11143a] hover:bg-[#f4e6bd]">
              {waking ? "서버를 깨우고 있어요…" : busy ? "면접운을 읽고 있어요…" : "사주와 타로로 면접운 보기"}
            </Button>
            {waking && <p role="status" className="mt-3 text-sm text-[#dcdaf2]">최대 2분 정도 걸릴 수 있어요. 서버가 준비되면 자동으로 운세를 읽어요.</p>}
            {error && <p role="alert" className="mt-3 text-sm text-rose-200">{error}</p>}
          </form>
        )}
        {result && saved && (
          <div className="mt-12 grid gap-4 animate-slide-up md:grid-cols-[1.2fr_1fr]">
            <div className="rounded-[18px] border border-[#C9A24A]/30 bg-white/[0.04] p-6 backdrop-blur-sm">
              <div className="text-[12px] tracking-wide text-[#C9A24A]">오늘의 카드 · {result.name}</div>
              <div className="mt-1 text-[22px] font-bold">{reading?.summary ?? result.meaning}</div>
              {reading ? (
                <div className="mt-4 space-y-4 text-[15px] leading-relaxed text-[#dcdaf2]" aria-live="polite">
                  <p className="text-sm text-[#e8cf8f]">{reading.ai ? "AI 맞춤 해석" : "모델이 꺼져 있어 예시 조언을 표시해요"}</p>
                  <p className="text-sm">{Object.entries(reading.pillars).map(([key, value]) => value && <span className="mr-3 inline-block" key={key}>{key} {value}</span>)}</p>
                  <p><b className="block text-[#f4e6bd]">취업·이직운</b>{reading.career}</p>
                  <p><b className="block text-[#f4e6bd]">면접에서 해 볼 말</b>{reading.interview}</p>
                  <p><b className="block text-[#f4e6bd]">주의할 점</b>{reading.caution}</p>
                </div>
              ) : <p className="mt-3 text-[#dcdaf2]">{result.message}</p>}
              <p className="mt-5 text-xs text-[#c9c7e8]">재미로 보는 오늘의 점수</p>
              <div className="mt-6 space-y-3">{Object.entries(saved.scores).map(([k, v]) => <div key={k} className="grid grid-cols-[86px_1fr_36px] items-center gap-3 text-[13px]"><span className="text-[#c9c7e8]">{k}</span><span className="h-1.5 overflow-hidden rounded-full bg-white/10"><span className="block h-full rounded-full bg-gradient-to-r from-[#818CF8] to-[#C9A24A]" style={{ width: `${v}%` }} /></span><span className="num text-right font-semibold">{v}</span></div>)}</div>
            </div>
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-[14px] border border-white/10 bg-white/[0.04] p-3"><span className="mx-auto block size-6 rounded-full border border-white/30" style={{ background: result.color }} /><div className="mt-1.5 text-[11px] text-[#c9c7e8]">행운의 컬러</div><div className="text-[13px] font-semibold">{result.colorName}</div></div>
                <div className="rounded-[14px] border border-white/10 bg-white/[0.04] p-3"><div className="num text-[24px] leading-6 font-bold text-[#f4e6bd]">{saved.luckyNumber}</div><div className="mt-1.5 text-[11px] text-[#c9c7e8]">행운의 숫자</div></div>
                <div className="rounded-[14px] border border-white/10 bg-white/[0.04] p-3"><Sparkles className="mx-auto size-6 text-[#C9A24A]" /><div className="mt-1.5 text-[11px] text-[#c9c7e8]">행운의 키워드</div><div className="text-[13px] font-semibold">{result.keyword}</div></div>
              </div>
              <div className="rounded-[14px] border border-[#C9A24A]/30 bg-white/[0.04] p-5"><div className="text-[12px] text-[#C9A24A]">오늘의 면접 미션</div><div className="mt-1 text-[15px] font-semibold">{reading?.mission ?? result.mission}</div><Button size="sm" className={cn("mt-3", saved.missionDone ? "bg-[#C9A24A] text-[#11143a] hover:bg-[#C9A24A]" : "bg-white/10 text-white hover:bg-white/20")} onClick={() => update((dd) => ({ fortunes: dd.fortunes.map((f) => (f.date === today && f.userId === userId ? { ...f, missionDone: !f.missionDone } : f)) }))}><Check />{saved.missionDone ? "미션 완료!" : "미션 완료하기"}</Button></div>
              <div className="flex items-center gap-3 rounded-[14px] border border-white/10 bg-white/[0.04] p-4"><Sig size={48} mood={saved.missionDone ? "cheer" : "wink"} /><p className="text-[14px] text-[#dcdaf2]">{saved.missionDone ? "멋져요! 오늘의 준비는 이미 충분해요. 응원할게요 ✦" : `${d.profile.currentRole}로 쌓아 온 시간이 오늘 빛날 거예요. 숨 한 번 고르고 들어가요!`}</p></div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
