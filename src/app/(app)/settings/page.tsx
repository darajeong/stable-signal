"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Bell, Bot, Building2, CreditCard, Download, FileText, History, ImageUp, Link2, Moon, NotebookPen, RefreshCw, ShieldAlert, Trash2, User } from "lucide-react";
import { useData, useUserData, type Settings } from "@/stores/data";
import { useUI, type Theme } from "@/stores/ui";
import { Avatar, Badge, Callout, Card, NativeSelect, PageHeader, Segmented } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { AccountPrivacy } from "@/components/account/account-privacy";
import { CareerSaveButton, useSaved } from "@/components/career/career-save";
import { pauseCareer } from "@/features/backend/career-sync";
import { DeleteAccount } from "@/components/account/delete-account";
import { AlertSettings } from "@/components/settings/alert-settings";
import { ChannelLines, Line, useConnections } from "@/components/settings/connections";
import { MailReading } from "@/components/settings/mail-reading";
import { ModelSettings } from "@/components/settings/model-settings";
import { interestLabel } from "@/mocks/company-directory";
import { fileToDataUrl } from "@/lib/file-extract";
import { cn, downloadText } from "@/lib/utils";
import { toast } from "sonner";

/** 먼저 잇고(연동), 무엇을 알릴지 고르고(알림), 조건을 정하는 순서. 지우는 단추가 있는 개인정보가 맨 끝이다. 아래 카드도 이 순서로 놓는다 */
const SECTIONS = [["account", "회원 정보", User], ["integrations", "연동", Link2], ["notify", "알림", Bell], ["interest", "공고 알림 조건", Building2], ["ai", "AI·문서 스타일", Bot], ["theme", "화면", Moon], ["billing", "구독 관리", CreditCard], ["history", "승인 및 실행 이력", History], ["privacy", "개인정보", ShieldAlert]] as const;
/** 묶음 안의 자리. 주소의 #로 바로 갈 수 있다 */
const INSIDE: Record<string, string> = { channels: "integrations", slack: "integrations", mails: "integrations", "mail-pick": "integrations", "mail-apply": "integrations", reminders: "notify", "career-save": "privacy" };

function Row({ title, desc, id, children }: { title: string; desc?: string; id?: string; children: React.ReactNode }) {
  return <div id={id} className="flex scroll-mt-32 flex-col gap-3 border-b border-border py-4 last:border-0 sm:flex-row sm:items-center sm:justify-between"><div><div className="text-[14px] font-medium">{title}</div>{desc && <div className="mt-0.5 text-[12px] text-muted">{desc}</div>}</div><div className="shrink-0">{children}</div></div>;
}

export default function SettingsPage() {
  const { d, user, mine } = useUserData();
  const router = useRouter();
  const update = useData((s) => s.update);
  const resetUser = useData((s) => s.resetUser);
  const isGuest = useData((s) => s.isGuest);
  const { theme, setTheme } = useUI();
  const { account: accountId, on: saved } = useSaved();
  const connections = useConnections();
  const s = d.settings;
  const set = (patch: Partial<Settings>) => update((dd) => ({ settings: { ...dd.settings, ...patch } }));
  const [active, setActive] = React.useState("account");
  const refs = React.useRef<Record<string, HTMLElement | null>>({});
  const menu = React.useRef<HTMLElement>(null);
  const picked = React.useRef(false); // 눌러서 고른 메뉴는 직접 스크롤하기 전까지 그대로 둔다
  const goal = React.useRef(""); // 고른 자리
  const body = React.useRef<HTMLDivElement>(null);
  const spot = (k: string) => refs.current[k] ?? document.getElementById(k);
  const go = (k: string) => { picked.current = true; goal.current = k; setActive(INSIDE[k] ?? k); spot(k)?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  React.useEffect(() => {
    const readHash = () => { const key = window.location.hash.slice(1); if (refs.current[key] || INSIDE[key]) go(key); };
    // 이미 그 #에 있으면 링크를 눌러도 주소가 그대로라 hashchange가 오지 않는다. 그때도 그 자리로 옮긴다
    const sameHash = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest("a") : null;
      if (a?.hash && a.hash === window.location.hash && a.pathname === window.location.pathname) readHash();
    };
    readHash();
    window.addEventListener("hashchange", readHash);
    document.addEventListener("click", sameHash);
    return () => { window.removeEventListener("hashchange", readHash); document.removeEventListener("click", sameHash); };
  }, []);
  // 연동 칸은 서버 답이 온 뒤에 길어져서 아래 칸을 민다. 직접 스크롤하기 전까지는 고른 자리에 다시 맞춘다
  React.useEffect(() => {
    const grown = new ResizeObserver(() => { if (picked.current) spot(goal.current)?.scrollIntoView({ block: "start" }); });
    if (body.current) grown.observe(body.current);
    return () => grown.disconnect();
  }, []);
  // 스크롤하면 지금 보는 묶음을 메뉴에 표시한다
  React.useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      if (picked.current) return;
      const seen = SECTIONS.map(([k]) => k).filter((k) => refs.current[k]);
      const end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      const now = end ? seen.at(-1) : seen.filter((k) => refs.current[k]!.getBoundingClientRect().top <= 180).at(-1) ?? seen[0];
      if (now) setActive(now);
    };
    const onScroll = () => { frame ||= requestAnimationFrame(read); };
    const release = () => { picked.current = false; };
    const by = ["wheel", "touchmove", "keydown", "mousedown"] as const;
    window.addEventListener("scroll", onScroll, { passive: true });
    by.forEach((name) => window.addEventListener(name, release, { passive: true }));
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      by.forEach((name) => window.removeEventListener(name, release));
    };
  }, []);
  // 좁은 화면의 한 줄 메뉴: 지금 보는 항목이 줄 안에 보이게 옆으로 민다
  React.useEffect(() => {
    const row = menu.current, on = row?.querySelector<HTMLElement>("[aria-current]");
    if (row && on && row.scrollWidth > row.clientWidth) row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
  }, [active]);
  const exportData = () => { const { chat, ...rest } = d; downloadText(JSON.stringify({ exportedAt: new Date().toISOString(), user: { id: user.id, name: user.name, email: user.email }, data: { ...rest, chatCount: chat.length } }, null, 2), `stable-signal_${user.id}_export.json`, "application/json"); toast.success("내 데이터를 JSON으로 내보냈어요."); };
  return (
    <div>
      <PageHeader title="환경설정" desc="계정, 연동, 알림, AI 동작 범위, 개인정보를 관리해요." />
      <div className="lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-6">
        {/* 넓은 화면: 왼쪽 세로 메뉴. 좁은 화면: 위에 붙어 옆으로 미는 한 줄 메뉴 (공고 상세의 항목 바로가기와 같은 모양) */}
        <nav ref={menu} aria-label="설정 메뉴" className="sticky top-[var(--app-header)] z-20 -mx-1 mb-4 flex gap-1.5 overflow-x-auto border-b border-border bg-bg/90 px-1 py-2.5 backdrop-blur-md [scrollbar-width:none] lg:top-24 lg:z-auto lg:mx-0 lg:mb-0 lg:block lg:h-fit lg:space-y-0.5 lg:overflow-visible lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
          {SECTIONS.map(([k, l, Icon]) => (
            <button key={k} type="button" aria-current={active === k ? "true" : undefined}
              onClick={() => { window.history.replaceState(null, "", `#${k}`); go(k); }}
              className={cn("flex shrink-0 items-center gap-2.5 rounded-full px-3 py-1.5 text-[13px] whitespace-nowrap lg:w-full lg:rounded-[9px] lg:py-2 lg:text-left lg:text-[14px]",
                active === k ? "bg-fg font-medium text-bg lg:bg-surface-2 lg:text-fg" : "text-fg-2 hover:bg-surface-2")}>
              <Icon className="hidden size-4 text-muted lg:block" />{l}
            </button>
          ))}
        </nav>
        <div ref={body} className="space-y-5">
          <Card className="scroll-mt-32 px-6 py-2" ref={(el) => { refs.current.account = el; }}>
            <div className="py-4 text-[16px] font-semibold">회원 정보</div>
            <Row title="프로필 이미지" desc="이 브라우저에만 저장돼요."><div className="flex items-center gap-3"><Avatar name={user.name} color={user.avatarColor} src={s.avatar} size={44} /><label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[9px] border border-border px-3 text-[13px] hover:bg-surface-2"><ImageUp className="size-4" />변경<input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 1.5e6) { toast.error("1.5MB 이하 이미지를 올려 주세요."); return; } set({ avatar: await fileToDataUrl(f) }); toast.success("프로필 이미지를 바꿨어요."); }} /></label>{s.avatar && <Button size="xs" variant="ghost" onClick={() => set({ avatar: undefined })}>삭제</Button>}</div></Row>
            <Row title="이름 · 이메일" desc={mine ? "로그인한 계정이에요." : "데모용 가상 계정이에요."}><div className="text-right text-[13px]"><div className="font-medium">{user.name}</div><div className="text-muted">{user.email}</div></div></Row>
            <Row title="계정 유형"><Badge tone={isGuest ? "warning" : "success"}>{isGuest ? "게스트 체험" : "로그인"}</Badge></Row>
            <Row title="경력 프로필" desc="희망 직무와 경력·근무 조건을 수정해요."><Link className="text-sm font-medium text-primary hover:underline" href="/career/profile">내 프로필 열기</Link></Row>
          </Card>
          <div className="scroll-mt-32 space-y-5" ref={(el) => { refs.current.integrations = el; }}>
            <Card id="channels" className="scroll-mt-32 px-6 py-2">
              <div className="py-4 text-[16px] font-semibold">연동</div>
              <ChannelLines {...connections} />
              <Line icon={<NotebookPen />} title="Notion" desc={s.notion.connected ? `연결됨 (모의) · ${s.notion.workspace}` : "지원 전략·기업 리서치를 Notion으로 내보내요."}>
                {s.notion.connected ? <Button size="xs" variant="secondary" onClick={() => set({ notion: { connected: false, workspace: "" } })}>연결 해제</Button> : <Button size="xs" onClick={() => { set({ notion: { connected: true, workspace: `${user.name}의 워크스페이스` } }); toast.success("Notion을 연결했어요 (모의).", { description: "실제 OAuth는 백엔드 연결 후 제공돼요." }); }}>연결 (모의)</Button>}
              </Line>
            </Card>
            <MailReading />
          </div>
          <div className="scroll-mt-32 space-y-5" ref={(el) => { refs.current.notify = el; }}><AlertSettings connections={connections} /></div>
          {/* 공고 알림 조건(희망 직무·관심 기업·지역·연봉…)은 내 프로필 › 희망 조건 한 곳에서만 정한다. 여기서는 요약과 바로가기만 */}
          <Card className="scroll-mt-32 p-6" ref={(el) => { refs.current.interest = el; }}>
            <div className="text-[16px] font-semibold">공고 알림 조건</div>
            <p className="mt-1 text-[13px] text-fg-2">새 공고·공고 변경을 알릴지, 조용히 넘길지는 <b className="font-semibold text-fg">내 프로필 › 희망 조건</b>으로 정해요. 바꾸면 어떤 공고가 알림·제외되는지 바로 미리 볼 수 있어요.</p>
            <dl className="mt-4 grid gap-2 text-[13px] sm:grid-cols-2">
              {([
                ["희망 직무", d.profile.desiredRoles.join(", ")],
                ["관심 기업", d.profile.interestCompanies.map(interestLabel).join(", ")],
                ["근무 지역 · 형태", [...d.profile.locations, ...d.profile.workStyle].join(", ")],
                ["희망 연봉", d.profile.desiredSalary ? `${d.profile.desiredSalary.toLocaleString()}만 원` : ""],
              ] as const).map(([k, v]) => <div key={k} className="min-w-0 rounded-[10px] bg-surface-2 px-3 py-2"><dt className="text-[11.5px] text-muted">{k}</dt><dd className="mt-0.5 truncate font-medium">{v || <span className="font-normal text-muted">정하지 않음</span>}</dd></div>)}
            </dl>
            <Link href="/career/profile#prefs" className="mt-4 inline-block"><Button size="sm" variant="secondary">희망 조건 바꾸기<ArrowRight /></Button></Link>
          </Card>
          <Card className="scroll-mt-32 px-6 py-2" ref={(el) => { refs.current.ai = el; }}>
            <div className="py-4 text-[16px] font-semibold">AI · 문서 스타일</div>
            <ModelSettings />
            <Row title="AI 말투" desc="기본값은 상황별로 바뀌어요 (선배·애널리스트·헤드헌터·면접 코치)."><NativeSelect value={s.aiTone} onChange={(e) => set({ aiTone: e.target.value as Settings["aiTone"] })} className="h-9 w-[200px]">{["기본(상황별)", "따뜻한 선배", "담백한 전문가", "직설적인 코치"].map((x) => <option key={x}>{x}</option>)}</NativeSelect></Row>
            <Row title="문서 작성 스타일" desc="자기소개서 초안과 경력기술서 수정 문장에 적용돼요."><NativeSelect value={s.writingStyle} onChange={(e) => set({ writingStyle: e.target.value as Settings["writingStyle"] })} className="h-9 w-[200px]">{["간결형", "성과 중심", "스토리텔링"].map((x) => <option key={x}>{x}</option>)}</NativeSelect></Row>
          </Card>
          <Card className="scroll-mt-32 px-6 py-2" ref={(el) => { refs.current.theme = el; }}>
            <div className="py-4 text-[16px] font-semibold">화면</div>
            <Row title="테마" desc="이 브라우저에 저장돼요."><Segmented value={theme} onChange={(v) => setTheme(v as Theme)} options={[{ value: "light", label: "라이트" }, { value: "dark", label: "다크" }, { value: "system", label: "시스템" }]} /></Row>
          </Card>
          <Card className="scroll-mt-32 px-6 py-2" ref={(el) => { refs.current.billing = el; }}>
            <div className="py-4 text-[16px] font-semibold">구독 관리</div>
            <Row title={`현재 플랜 · ${s.plan}`} desc={`${mine ? "지금은" : "게스트 데모에서는"} 모든 유료 기능이 열려 있어요. 실제 결제는 연결되지 않아요.`}><div className="flex gap-2"><Segmented size="sm" value={s.plan} onChange={(v) => { set({ plan: v }); toast(`${v} 플랜으로 전환했어요 (모의).`); }} options={[{ value: "Free", label: "Free" }, { value: "Pro", label: "Pro" }]} /><Link href="/pricing"><Button size="xs" variant="secondary"><FileText />요금제</Button></Link></div></Row>
          </Card>
          <Card className="scroll-mt-32 px-6 py-2" ref={(el) => { refs.current.history = el; }}>
            <div className="py-4 text-[16px] font-semibold">승인 및 실행 이력</div>
            <Row title={`승인 ${d.approvals.filter((a) => a.status === "승인").length} · 거절 ${d.approvals.filter((a) => a.status === "거절").length} · 무효화 ${d.approvals.filter((a) => a.status === "무효화").length}`} desc={`AI 실행 기록 ${d.runs.length}건`}><div className="flex gap-2"><Link href="/inbox?tab=approvals"><Button size="xs" variant="secondary">승인 요청</Button></Link><Link href="/inbox?tab=activity"><Button size="xs" variant="secondary">처리 기록</Button></Link></div></Row>
          </Card>
          <Card className="scroll-mt-32 px-6 py-2" ref={(el) => { refs.current.privacy = el; }}>
            <div className="py-4 text-[16px] font-semibold">개인정보</div>
            <Callout tone="info" className="mb-2">{mine ? saved ? "내 경험, 내 프로필, 경력기술서는 계정에도 저장해요. 그 밖의 설정과 작업 기록은 이 브라우저에만 있어요." : "이 설정과 적은 자료·작업 기록은 이 브라우저에만 저장돼요. 다른 기기에서 로그인하면 보이지 않아요." : "이 설정과 데모 작업 기록은 브라우저에 사용자별로 저장돼요."} 별도 서버 기능은 해당 화면에서 전송 내용을 안내해요.</Callout>
            <AccountPrivacy />
            {mine && accountId && <Row id="career-save" title="내 경험을 계정에 저장" desc={saved ? "넣거나 고치면 저절로 저장돼서, 로그인한 기기마다 똑같이 보여요. 끄면 계정에 저장한 것을 바로 지워요." : "지금은 이 기기에만 저장해요. 켜면 휴대폰에서도 내 경험이 똑같이 보여요."}><CareerSaveButton /></Row>}
            <Row title="개인정보 내보내기" desc="현재 사용자의 데이터를 파일로 받아요."><Button size="xs" variant="secondary" onClick={exportData}><Download />내보내기</Button></Row>
            <Row title={mine ? "이 브라우저 자료만 삭제" : "개인정보 삭제"} desc={mine ? `이 브라우저에 저장된 내 자료를 모두 지우고 빈 상태로 되돌려요.${saved ? " 계정에 저장한 내 경험은 지우지 않아요." : ""}` : "현재 사용자의 데이터를 모두 지우고 데모 초기 상태로 되돌려요."}><Button size="xs" variant="danger-soft" onClick={() => { if (window.confirm(`${user.name}의 모든 데이터를 삭제할까요? 되돌릴 수 없어요.`)) { if (mine && accountId) pauseCareer(accountId); resetUser(); toast("데이터를 삭제하고 초기 상태로 되돌렸어요."); } }}><Trash2 />삭제</Button></Row>
            {!mine && <Row title="게스트 초기화" desc="네 데모 사용자의 체험 데이터를 모두 지우고 처음부터 시작해요."><Button size="xs" variant="secondary" onClick={() => { if (!window.confirm("네 데모 사용자의 체험 데이터를 모두 지울까요? 되돌릴 수 없어요.")) return; useData.getState().resetAll(); useData.setState({ loggedIn: false }); toast("게스트 데이터를 초기화했어요."); router.push("/"); }}><RefreshCw />초기화</Button></Row>}
            <DeleteAccount />
          </Card>
        </div>
      </div>
    </div>
  );
}
