"use client";
import Link from "next/link";
import { Sig } from "@/components/brand/sig";
import { buttonVariants } from "@/components/ui/button";
import { Empty } from "@/components/ui/primitives";

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-bg">
      <Empty
        icon={<Sig size={64} mood="thinking" />}
        title={<h1>페이지를 찾을 수 없어요</h1>}
        desc="주소가 바뀌었거나 없는 화면이에요."
        action={<div className="flex flex-wrap justify-center gap-2"><Link href="/dashboard" className={buttonVariants({ size: "sm" })}>내 홈으로</Link><Link href="/" className={buttonVariants({ size: "sm", variant: "secondary" })}>처음 화면</Link></div>}
      />
    </main>
  );
}
