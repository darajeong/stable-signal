"use client";
import * as React from "react";
import Link from "next/link";
import { Sig } from "@/components/brand/sig";
import { Button, buttonVariants } from "@/components/ui/button";
import { Empty } from "@/components/ui/primitives";

/** 화면 하나에서 오류가 나도 상단 메뉴는 그대로 두고 본문 자리에만 안내를 보여 준다 */
export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  React.useEffect(() => { console.error(error); }, [error]);
  return (
    <div role="alert">
      <Empty
        icon={<Sig size={64} mood="concerned" />}
        title={<h1>화면을 불러오지 못했어요</h1>}
        desc="저장한 내용은 그대로 있어요. 다시 시도해도 안 되면 홈에서 다시 들어와 주세요."
        action={<div className="flex flex-wrap justify-center gap-2"><Button size="sm" onClick={() => retry()}>다시 시도</Button><Link href="/dashboard" className={buttonVariants({ size: "sm", variant: "secondary" })}>홈으로</Link></div>}
      />
    </div>
  );
}
