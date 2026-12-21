"use client";

import {
  ArrowRight,
  BellRing,
  Building2,
  CalendarClock,
  Check,
  Compass,
  FileCheck,
  FileDiff,
  Handshake,
  Mic,
  PenLine,
  ShieldAlert,
  UserCheck,
} from "lucide-react";

const JOURNEY = [
  { icon: Compass, label: "공고 분석" },
  { icon: Building2, label: "기업 분석" },
  { icon: PenLine, label: "지원서 작성" },
  { icon: Mic, label: "AI 면접" },
  { icon: Handshake, label: "처우·입사 준비" },
];

const WATCH_ITEMS = [
  { icon: BellRing, label: "새 공고 도착" },
  { icon: FileDiff, label: "공고 요건 변경" },
  { icon: UserCheck, label: "지원 상태 변경" },
  { icon: FileCheck, label: "서류 합격" },
  { icon: CalendarClock, label: "마감 임박" },
  { icon: ShieldAlert, label: "경력 일관성 경보" },
];

export function ScenarioSection() {
  return (
    <section
      id="why"
      className="scroll-mt-20 border-t border-border bg-surface"
    >
      <div className="mx-auto max-w-[1120px] px-5 py-20 md:py-24">
        <div className="grid gap-4 md:grid-cols-2">
          <a
            href="#flow"
            className="group rounded-[20px] border border-border bg-bg p-6 transition hover:border-border-strong hover:shadow-[var(--shadow-md)] md:p-7"
          >
            <div className="num text-[13px] font-semibold text-primary">01</div>
            <h2 className="mt-3 text-[21px] leading-snug font-bold tracking-[-0.03em] md:text-[22px]">
              공고 하나로 취업 준비의
              <br />
              전 과정을 연결해요.
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-fg-2">
              공고를 넣는 순간부터 면접 준비까지, 같은 정보를 반복해서 입력할
              필요가 없어요.
            </p>

            <ol className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-2 text-[12px]">
              {JOURNEY.map((step, index) => (
                <li key={step.label} className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1.5 font-medium">
                    <step.icon className="size-3.5 text-primary" />
                    {step.label}
                  </span>
                  {index < JOURNEY.length - 1 && (
                    <ArrowRight
                      className="size-3 shrink-0 text-muted"
                      aria-hidden="true"
                    />
                  )}
                </li>
              ))}
            </ol>

            <span className="mt-6 inline-flex items-center gap-1 text-[13px] font-semibold text-primary group-hover:underline">
              공고 하나로 따라가 보기
              <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </a>

          <a
            href="#how"
            className="group rounded-[20px] border border-border bg-bg p-6 transition hover:border-border-strong hover:shadow-[var(--shadow-md)] md:p-7"
          >
            <div className="num text-[13px] font-semibold text-primary">02</div>
            <h2 className="mt-3 text-[21px] leading-snug font-bold tracking-[-0.03em] md:text-[22px]">
              접속하지 않는 동안에도
              <br />
              필요한 변화를 감지해요.
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-fg-2">
              공고와 지원 현황의 변화를 살피고, 내 상황에 맞는 결과물을 먼저
              준비해 승인을 기다려요.
            </p>

            <ul className="mt-5 flex flex-wrap gap-2 text-[12px]">
              {WATCH_ITEMS.map((item) => (
                <li
                  key={item.label}
                  className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1.5 font-medium"
                >
                  <item.icon className="size-3.5 text-primary" />
                  {item.label}
                </li>
              ))}
            </ul>

            <span className="mt-6 inline-flex items-center gap-1 text-[13px] font-semibold text-primary group-hover:underline">
              AI 매니저가 먼저 준비하는 방식
              <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </a>
        </div>
      </div>
    </section>
  );
}
