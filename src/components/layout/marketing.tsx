"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Equal, X } from "lucide-react";
import { Logo, LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { signOut, useSignedIn } from "@/features/backend/sign-in";
import { entryLink, workspaceDestination } from "@/lib/entry-navigation";
import { cn } from "@/lib/utils";

export function MarketingNav() {
  const signedIn = useSignedIn();
  const [open, setOpen] = React.useState(false); // 휴대폰 메뉴
  const close = () => setOpen(false);
  const [scrolled, setScrolled] = React.useState(false);
  React.useEffect(() => { const f = () => setScrolled(window.scrollY > 8); f(); window.addEventListener("scroll", f); return () => window.removeEventListener("scroll", f); }, []);
  // 메뉴가 열려 있는 동안 뒤 화면은 멈추고, Esc를 누르거나 PC 너비가 되면 닫는다
  React.useEffect(() => {
    if (!open) return;
    const wide = window.matchMedia("(min-width: 768px)");
    const shut = () => setOpen(false);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") shut(); };
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    wide.addEventListener("change", shut);
    return () => { document.body.style.overflow = before; window.removeEventListener("keydown", onKey); wide.removeEventListener("change", shut); };
  }, [open]);
  // 랜딩 섹션 순서와 같게: 두 가지 차별점 → 시그 레이더 → 공고 하나로 5단계 → 기업 분석
  const links = [["서비스 소개", "/#why"], ["AI 알림", "/#how"], ["이용 흐름", "/#flow"], ["기업 분석", "/#company"], ["요금제", "/pricing"]];
  return (
    <header className={cn("sticky top-0 z-50 transition", open ? "bg-bg" : scrolled ? "border-b border-border bg-bg/85 backdrop-blur-md" : "bg-transparent")}>
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-6 px-5 md:grid md:grid-cols-[1fr_auto_1fr]">
        {/* 좁은 휴대폰은 버튼과 겹치지 않게 로고 글자를 조금 줄이고, 350px 미만은 심볼만 */}
        <Link href="/" onClick={close} aria-label="Stable Signal" className="shrink-0 justify-self-start"><span className="flex min-[350px]:hidden"><LogoMark /></span><span className="hidden min-[350px]:flex md:inline"><Logo className="max-[389px]:gap-1.5 max-[389px]:[&>span]:text-[17px]" /></span></Link>
        <nav className="hidden items-center gap-1 md:flex" aria-label="서비스 메뉴">
          {links.map(([l, h]) => <Link key={h} href={h} className="rounded-full px-3 py-2 text-[14px] text-fg-2 transition hover:text-fg">{l}</Link>)}
        </nav>
        {/* 휴대폰도 로그인·시작하기를 바로 보여 주고, 나머지 메뉴는 오른쪽 끝 두 줄 버튼으로 연다 */}
        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2 md:ml-0 md:justify-self-end">
          {signedIn ? (
            <>
              <Button variant="secondary" size="sm" className="hidden rounded-full px-4 sm:inline-flex" onClick={signOut}>로그아웃</Button>
              <Link href="/dashboard" onClick={close} aria-label="Stable Signal 열기"><Button variant="dark" size="sm" className="rounded-full px-4"><span><span className="hidden sm:inline">Stable Signal </span>열기</span></Button></Link>
            </>
          ) : (
            <>
              <Link href="/login" onClick={close}><Button variant="secondary" size="sm" className="rounded-full px-3 sm:px-4">로그인</Button></Link>
              <Link href="/login?mode=signup" onClick={close}><Button variant="dark" size="sm" className="rounded-full px-3 sm:px-4">시작하기</Button></Link>
            </>
          )}
          <button type="button" onClick={() => setOpen(!open)} aria-label={open ? "메뉴 닫기" : "메뉴 열기"} aria-expanded={open} aria-controls="site-menu" className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-fg md:hidden">{open ? <X className="size-[18px]" /> : <Equal className="size-[18px]" />}</button>
        </div>
      </div>
      {open && (
        <nav id="site-menu" aria-label="서비스 메뉴" className="absolute inset-x-0 top-full h-[calc(100dvh-64px)] animate-fade-in overflow-y-auto bg-bg px-5 pt-2 pb-10 md:hidden">
          {links.map(([l, h]) => <Link key={h} href={h} onClick={close} className="flex h-[52px] items-center border-b border-border text-[16px] font-medium text-fg">{l}</Link>)}
          {signedIn && <button type="button" onClick={() => { close(); signOut(); }} className="flex h-[52px] w-full items-center border-b border-border text-[16px] font-medium text-fg-2">로그아웃</button>}
        </nav>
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
