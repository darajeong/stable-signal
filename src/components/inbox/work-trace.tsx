"use client";

import Link from "next/link";
import type { AgentRun } from "@/types";
import { RunView } from "@/components/agents/run-view";

export function WorkTrace({ run, fromHome, initiallyOpen }: { run: AgentRun; fromHome: boolean; initiallyOpen?: boolean }) {
  const files = run.steps.flatMap(step => step.artifact?.content.trim() ? [{ step, file: step.artifact }] : []);
  const resultNames = new Set(["resume_diff.md", "strategy.md", "interview.md", "offer.md"]);
  const activityHref = `/inbox?tab=activity&run=${encodeURIComponent(run.id)}&from=review${fromHome ? "&returnHome=1" : ""}#run-record`;

  return (
    <details id="work-trace" open={initiallyOpen} className="rounded-xl border border-border p-4">
      <summary className="cursor-pointer font-semibold">AI 작업 과정 보기</summary>
      <div className="mt-4 space-y-4">
        <p className="text-sm text-fg-2">브라우저 시뮬레이션에서 기록된 단계와 역할, 사용 자료, 도구 호출 예시를 보여줘요.</p>
        <RunView key={run.id} run={run} />
        {!!files.length && (
          <section aria-label="실행 파일" className="space-y-2">
            <h3 className="font-semibold">실행 당시 저장된 파일</h3>
            <p className="text-xs text-muted">이 파일은 실행 당시 기록이에요. 직접 편집한 내용은 위의 검토 초안에서 확인할 수 있어요.</p>
            {files.map(({ step, file }) => (
              <details key={step.id} className="rounded-lg border border-border bg-surface-2 p-3">
                <summary className="cursor-pointer text-sm">
                  <span className="font-mono font-medium">{file.name}</span>
                  <span className="ml-2 text-xs text-muted">{resultNames.has(file.name) ? "최종 결과 초안" : step.label}</span>
                </summary>
                <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-surface p-3 text-xs text-fg-2">{file.content}</pre>
              </details>
            ))}
          </section>
        )}
        {!files.some(({ file }) => file.name === "validation.md") && (
          <p className="text-xs text-muted">이 실행에는 별도의 출처 대조 기록이 저장되어 있지 않아요.</p>
        )}
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <Link href={activityHref} className="font-medium text-primary hover:underline">이 작업의 실행 기록 열기</Link>
          <Link href="/demo#backend-execution" className="text-fg-2 hover:underline">데모의 실제 백엔드 실행 보기</Link>
        </div>
      </div>
    </details>
  );
}
