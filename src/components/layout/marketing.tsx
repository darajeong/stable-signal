"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { signOut, useSignedIn } from "@/features/backend/sign-in";
import { entryLink, workspaceDestination } from "@/lib/entry-navigation";
import { cn } from "@/lib/utils";

export function MarketingNav() {
  const signedIn = useSignedIn();
  const [open, setOpen] = React.useState(false);
  const [scrolled, setScrolled] = React.useState(false);
  React.useEffect(() => { const f = () => setScrolled(window.scrollY > 8); f(); window.addEventListener("scroll", f); return () => window.removeEventListener("scroll", f); }, []);
  // 랜딩 섹션 순서와 같게: 두 가지 차별점 → 시그 레이더 → 공고 하나로 5단계 → 기업 분석
  const links = [["서비스 소개", "/#why"], ["AI 알림", "/#how"], ["이용 흐름", "/#flow"], ["기업 분석", "/#company"], ["요금제", "/pricing"]];
  return (
    <header className={cn("sticky top-0 z-50 transition", scrolled ? "border-b border-border bg-bg/85 backdrop-blur-md" : "bg-transparent")}>
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-6 px-5 md:grid md:grid-cols-[1fr_auto_1fr]">
        <Link href="/" aria-label="Stable Signal" className="justify-self-start"><Logo /></Link>
        <nav className="hidden items-center gap-1 md:flex" aria-label="서비스 메뉴">
          {links.map(([l, h]) => <Link key={h} href={h} className="rounded-full px-3 py-2 text-[14px] text-fg-2 transition hover:text-fg">{l}</Link>)}
        </nav>
        <div className="ml-auto flex items-center gap-2 md:ml-0 md:justify-self-end">
          {signedIn ? (
            <>
              <Button variant="secondary" size="sm" className="hidden rounded-full px-4 sm:inline-flex" onClick={signOut}>로그아웃</Button>
              <Link href="/dashboard" className="hidden sm:block"><Button variant="dark" size="sm" className="rounded-full px-4">Stable Signal 열기</Button></Link>
            </>
          ) : (
            <>
              <Link href="/login" className="hidden sm:block"><Button variant="secondary" size="sm" className="rounded-full px-4">로그인</Button></Link>
              <Link href="/login?mode=signup" className="hidden sm:block"><Button variant="dark" size="sm" className="rounded-full px-4">시작하기</Button></Link>
            </>
          )}
          <button onClick={() => setOpen(!open)} className="rounded-[8px] p-2 md:hidden" aria-label="메뉴">{open ? <X className="size-5" /> : <Menu className="size-5" />}</button>
        </div>
      </div>
      {open && (
        <div className="border-t border-border bg-surface px-5 py-3 md:hidden">
          {links.map(([l, h]) => <Link key={h} href={h} onClick={() => setOpen(false)} className="block py-2.5 text-[15px]">{l}</Link>)}
          {signedIn ? (
            <div className="mt-2 flex gap-2"><Button variant="secondary" className="flex-1 rounded-full" onClick={signOut}>로그아웃</Button><Link href="/dashboard" onClick={() => setOpen(false)} className="flex-1"><Button variant="dark" className="w-full rounded-full">Stable Signal 열기</Button></Link></div>
          ) : (
            <div className="mt-2 flex gap-2"><Link href="/login" className="flex-1"><Button variant="secondary" className="w-full rounded-full">로그인</Button></Link><Link href="/login?mode=signup" className="flex-1"><Button variant="dark" className="w-full rounded-full">시작하기</Button></Link></div>
          )}
        </div>
      )}
    </header>
  );
}

/** 사이트 아래 정보. 대시보드 안(inApp)에서는 '데모 체험'이 게스트로 바꾸지 않고 시뮬레이터로 바로 간다 */
export function MarketingFooter({ inApp = false, className }: { inApp?: boolean; className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const policyLink = (href: string, label: string) => (
    <Link href={entryLink(href, inApp ? workspaceDestination(pathname) : null)} className="hover:text-fg" onClick={(event) => {
      if (!inApp || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const { pathname, search, hash } = window.location;
      router.push(entryLink(href, workspaceDestination(pathname + search + hash)));
    }}>{label}</Link>
  );
  // 앱 안에서는 헤더·본문(main)과 같은 폭·좌우 여백: 로고와 끝 열이 위쪽 화면의 왼쪽·오른쪽 끝에 맞는다
  const wrap = inApp ? "max-w-[1440px] px-4 md:px-8" : "max-w-[1200px] px-5";
  return (
    <footer className={cn("border-t border-border bg-surface", className)}>
      <div className={cn("mx-auto grid gap-8 py-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]", wrap)}>
        <div>
          <Link href={inApp ? "/dashboard" : "/"} aria-label="Stable Signal 홈"><Logo /></Link>
          <p className="mt-3 max-w-xs text-[13px] leading-relaxed text-muted">채용공고 하나로, 지원부터 면접까지.<br />다음 할 일을 먼저 준비하는 AI 커리어 매니저</p>
        </div>
        <div>
          <div className="mb-3 text-[13px] font-semibold">서비스</div>
          <ul className="space-y-2 text-[13px] text-muted"><li><Link href="/" onClick={() => { if (pathname === "/") window.scrollTo({ top: 0 }); }} className="hover:text-fg">서비스 소개</Link></li><li>{policyLink("/pricing", "요금제")}</li><li><Link href="/demo" className="hover:text-fg">데모 체험</Link></li></ul>
        </div>
        <div>
          <div className="mb-3 text-[13px] font-semibold">정책</div>
          <ul className="space-y-2 text-[13px] text-muted"><li>{policyLink("/legal/terms", "이용약관")}</li><li>{policyLink("/privacy", "개인정보 처리방침")}</li></ul>
        </div>
        <div>
          <div className="mb-3 text-[13px] font-semibold">문의</div>
          <ul className="space-y-2 text-[13px] text-muted"><li>{policyLink("/legal/contact", "문의하기")}</li></ul>
        </div>
      </div>
      <div className="border-t border-border">
        <div className={cn("mx-auto flex flex-wrap items-center justify-between gap-2 py-5 text-[12px] text-muted", wrap)}>
          <span>© 2026 Stable Signal. All rights reserved.</span>
        </div>
      </div>
    </footer>
  );
}
