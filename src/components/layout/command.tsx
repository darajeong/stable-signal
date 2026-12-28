"use client";
import * as React from "react";
import { Command } from "cmdk";
import * as D from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2, Briefcase, Moon, RefreshCw, Search, Sparkles, LayoutGrid } from "lucide-react";
import { useUI } from "@/stores/ui";
import { useData, useMe } from "@/stores/data";
import { NAV } from "@/lib/nav";
import { COMPANIES } from "@/mocks/companies";
import { JOBS } from "@/mocks/jobs";
import { useOpenRecord } from "@/components/jobs/job-records";
import { Kbd } from "@/components/ui/primitives";
import { workspaceFavorites } from "@/features/workspace-navigation";
import { latestVersion } from "@/features/agent/engine";
import { toast } from "sonner";

export function CommandPalette() {
  const { cmdOpen, setCmd, setTheme, theme, setAiPanel } = useUI();
  const { data, mine } = useMe();
  const resetUser = useData((s) => s.resetUser);
  const router = useRouter(), openRecord = useOpenRecord();
  React.useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setCmd(!useUI.getState().cmdOpen); }
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [setCmd]);
  const go = (href: string) => { setCmd(false); router.push(href); };
  const pages = [
    { label: "홈", href: "/dashboard" },
    ...NAV.flatMap((s) => s.items.flatMap((i) => (i.children ? i.children.map((c) => ({ label: `${i.label} › ${c.label}`, href: c.href })) : [{ label: i.label, href: i.href }]))),
    // 상단 메뉴에는 없지만 찾아 들어갈 수 있는 화면
    { label: "MY 커리어 › 내 경험 (자료·프로젝트)", href: "/career/experience" },
    { label: "받은 알림", href: "/inbox" },
    { label: "환경설정", href: "/settings" },
  ];
  const item = "flex cursor-pointer items-center gap-3 rounded-[8px] px-3 py-2.5 text-[14px] text-fg aria-selected:bg-surface-2 [&_svg]:size-4 [&_svg]:text-muted";
  const group = "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:text-muted";
  return (
    <D.Root open={cmdOpen} onOpenChange={setCmd}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-[85] bg-black/40 backdrop-blur-[2px]" />
        <D.Content className="fixed top-[12vh] left-1/2 z-[86] w-[calc(100vw-24px)] max-w-[620px] -translate-x-1/2 overflow-hidden rounded-[16px] border border-border bg-surface shadow-pop data-[state=open]:animate-slide-up">
          <D.Title className="sr-only">통합 검색</D.Title>
          <D.Description className="sr-only">메뉴, 기업, 채용공고와 내 지원 건을 검색합니다</D.Description>
          <Command loop label="통합 검색">
            <div className="flex items-center gap-3 border-b border-border px-4">
              <Search className="size-4 text-muted" />
              <Command.Input autoFocus placeholder="메뉴, 기업, 채용공고, 명령 검색…" className="h-14 flex-1 bg-transparent text-[15px] text-fg outline-none! placeholder:text-muted" />
              <Kbd>ESC</Kbd>
            </div>
            <Command.List className="max-h-[420px] overflow-y-auto p-2 scroll-thin">
              <Command.Empty className="p-8 text-center text-[13px] text-muted">검색 결과가 없어요.</Command.Empty>
              <Command.Group heading="빠른 실행" className={group}>
                <Command.Item className={item} onSelect={() => go("/jobs/analyze")}><Sparkles />새 채용공고 분석하기</Command.Item>
                <Command.Item className={item} onSelect={() => { setCmd(false); setAiPanel(true); }}><Sparkles />AI 매니저 열기</Command.Item>
                <Command.Item className={item} onSelect={() => { setTheme(theme === "dark" ? "light" : "dark"); setCmd(false); }}><Moon />테마 전환</Command.Item>
                {!mine && <Command.Item className={item} onSelect={() => { if (!window.confirm("현재 사용자의 데모 데이터를 초기화할까요?")) return; resetUser(); setCmd(false); toast("데모 데이터를 초기화했어요."); }}><RefreshCw />현재 사용자 데모 초기화</Command.Item>}
              </Command.Group>
              <Command.Group heading="메뉴" className={group}>
                {pages.map((p) => <Command.Item key={p.href + p.label} value={p.label} className={item} onSelect={() => go(p.href)}><LayoutGrid />{p.label}<ArrowRight className="ml-auto opacity-0" /></Command.Item>)}
              </Command.Group>
              <Command.Group heading="기업" className={group}>
                {COMPANIES.map((c) => <Command.Item key={c.id} value={`${c.name} ${c.nameEn} ${c.industry}`} className={item} onSelect={() => go(`/companies/${c.id}`)}><Building2 />{c.name}<span className="ml-auto text-[12px] text-muted">{c.industry}</span></Command.Item>)}
              </Command.Group>
              {data && <><Command.Group heading="내 지원 건" className={group}>{data.applications.map((app) => { const posting = JOBS.find((j) => j.id === app.jobId); const company = COMPANIES.find((c) => c.id === app.companyId); return <Command.Item key={app.id} value={`지원 건 ${company?.name} ${posting?.title} ${app.stage} ${app.id}`} className={item} onSelect={() => go(`/applications/${app.id}`)}><Briefcase />{company?.name} · {posting?.title}<span className="ml-auto text-xs text-muted">{app.stage}</span></Command.Item>; })}</Command.Group>
              <Command.Group heading="최근 항목" className={group}>{(data.recentLocations ?? []).slice(0, 5).map((entry) => <Command.Item key={entry.href} value={`최근 ${entry.label} ${entry.href}`} className={item} onSelect={() => go(entry.href)}>{entry.label}</Command.Item>)}</Command.Group>
              <Command.Group heading="즐겨찾기" className={group}>{workspaceFavorites(data).slice(0, 10).map((entry) => <Command.Item key={entry.href} value={`즐겨찾기 ${entry.label} ${entry.href}`} className={item} onSelect={() => go(entry.href)}>{entry.label}</Command.Item>)}</Command.Group></>}
              {mine ? <Command.Group heading="내 공고" className={group}>
                {(data?.jobHistory ?? []).filter((r) => r.kind === "custom" && r.text && !r.brief).slice(0, 20).map((r) => <Command.Item key={r.id} value={`공고 ${r.companyName} ${r.title} ${r.id}`} className={item} onSelect={() => { setCmd(false); openRecord(r); }}><Briefcase />{[r.companyName, r.title].filter(Boolean).join(" · ")}</Command.Item>)}
              </Command.Group> : <Command.Group heading="채용공고 (가상)" className={group}>
                {JOBS.map((j) => { const co = COMPANIES.find((c) => c.id === j.companyId)!; const title = data ? latestVersion(data, j.id)?.title ?? j.title : j.title; return <Command.Item key={j.id} value={`공고 ${co.name} ${co.nameEn} ${title} ${j.keywords.join(" ")} ${j.id}`} className={item} onSelect={() => go(`/jobs/${j.id}?instant=1`)}><Briefcase />{co.name} · {title}</Command.Item>; })}
              </Command.Group>}
            </Command.List>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
