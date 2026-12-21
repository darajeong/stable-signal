"use client";

import {
  Building2,
  CalendarClock,
  Check,
  FileDiff,
  Layers,
  Mic,
  Target,
  type LucideIcon,
} from "lucide-react";

interface Scenario {
  icon: LucideIcon;
  trigger: string;
  title: string;
  description: string;
  output: string;
}

const SCENARIOS: Scenario[] = [
  {
    icon: Building2,
    trigger: "새로운 공고가 도착하면",
    title: "내 경력과 맞는 공고인지 바로 비교해요",
    description:
      "필수 요건마다 내 프로젝트와 경력의 근거를 찾아 충족 여부와 보완할 부분을 정리해요.",
    output: "요건별 매칭 · 관련 프로젝트",
  },
  {
    icon: FileDiff,
    trigger: "공고의 필수 요건이 바뀌면",
    title: "무엇이 달라졌는지 놓치지 않아요",
    description:
      "이전 버전과 최신 공고를 비교해 추가되거나 달라진 조건을 짚고 지원 전략에 반영해요.",
    output: "변경점 비교 · 전략 업데이트",
  },
  {
    icon: Layers,
    trigger: "이미 지원한 기업이라면",
    title: "지원 단계에 맞는 다음 결과물을 준비해요",
    description:
      "지원 중인지, 제출을 마쳤는지, 서류에 합격했는지 확인해 현재 상태에 맞는 작업을 준비해요.",
    output: "지원 상태별 맞춤 대응",
  },
  {
    icon: Mic,
    trigger: "서류 합격 소식이 도착하면",
    title: "바로 면접 준비를 시작해요",
    description:
      "채용공고와 기업 정보, 제출한 지원서를 바탕으로 예상 질문과 답변 포인트를 묶어요.",
    output: "맞춤 면접 패키지",
  },
  {
    icon: CalendarClock,
    trigger: "지원 마감이 가까워지면",
    title: "마감 전에 남은 일을 정리해요",
    description:
      "제출 서류와 준비 상태를 확인해 아직 끝내지 않은 항목을 우선순위에 따라 보여줘요.",
    output: "마감 체크리스트",
  },
  {
    icon: Target,
    trigger: "지원서마다 경력 수치가 다르면",
    title: "서류 간 숫자 불일치를 찾아 알려줘요",
    description:
      "기존 경력 기록과 작성한 지원서를 비교해 성과 수치나 기간이 다른 부분을 표시해요.",
    output: "일관성 경보 · 확인 항목",
  },
];

export function ScenarioSection() {
  return (
    <section
      id="why"
      className="scroll-mt-20 border-t border-border bg-surface"
    >
      <div className="mx-auto max-w-[1120px] px-5 py-20 md:py-24">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <div className="text-[13px] font-semibold text-primary">
              WHEN SOMETHING CHANGES
            </div>
            <h2 className="mt-3 text-[30px] leading-tight font-bold tracking-[-0.035em] md:text-[38px]">
              변화가 생기면,
              <br />
              다음 행동까지 먼저 준비해요.
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-fg-2 md:text-[16px]">
              단순히 새 소식을 알려주는 데서 끝나지 않아요. 내 경력과 지원
              상태를 함께 살펴보고, 지금 필요한 결과물을 준비해요.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-[12px] font-medium text-fg-2">
            {["내 경력", "지원 상태", "공고 변경 이력"].map((item) => (
              <span
                key={item}
                className="rounded-full border border-border bg-bg px-3 py-1.5"
              >
                {item}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SCENARIOS.map((scenario, index) => (
            <article
              key={scenario.trigger}
              className="group rounded-[18px] border border-border bg-bg p-6 transition duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:shadow-[var(--shadow-md)]"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex size-10 items-center justify-center rounded-[11px] bg-primary-surface text-primary">
                  <scenario.icon className="size-5" />
                </span>
                <span className="num text-[12px] font-semibold text-muted">
                  0{index + 1}
                </span>
              </div>
              <div className="mt-5 text-[12.5px] font-semibold text-primary">
                {scenario.trigger}
              </div>
              <h3 className="mt-1.5 text-[17px] leading-snug font-semibold tracking-tight">
                {scenario.title}
              </h3>
              <p className="mt-2 min-h-[66px] text-[13.5px] leading-relaxed text-fg-2">
                {scenario.description}
              </p>
              <div className="mt-5 flex items-start gap-2 border-t border-border pt-4 text-[12px]">
                <Check className="mt-0.5 size-3.5 shrink-0 text-success" />
                <span className="font-medium text-fg-2">
                  {scenario.output}
                </span>
              </div>
            </article>
          ))}
        </div>

        <p className="mt-4 text-[11.5px] leading-relaxed text-muted">
          각 상황에 대한 대응 예시예요. 실제 감지 범위와 준비 가능한 결과물은
          연결된 공고·지원 데이터 및 서비스 설정에 따라 달라질 수 있어요.
        </p>
      </div>
    </section>
  );
}
