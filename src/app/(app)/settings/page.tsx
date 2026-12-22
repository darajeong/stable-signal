"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Bell, Bot, Building2, CreditCard, Download, FileText, History, ImageUp, Link2, Mail, Moon, NotebookPen, RefreshCw, ShieldAlert, Tags, Trash2, User } from "lucide-react";
import { useData, useUserData, type Settings } from "@/stores/data";
import { useUI, type Theme } from "@/stores/ui";
import { Avatar, Badge, Callout, Card, NativeSelect, PageHeader, Segmented } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/overlay";
import { interestLabel } from "@/mocks/company-directory";
import { fileToDataUrl } from "@/lib/file-extract";
import { cn, downloadText } from "@/lib/utils";
import { toast } from "sonner";

const SECTIONS = [["account", "회원 정보", User], ["notify", "알림 설정", Bell], ["interest", "알림 기준", Building2], ["ai", "AI·문서 스타일", Bot], ["theme", "화면", Moon], ["integrations", "연동", Link2], ["history", "승인 및 실행 이력", History], ["privacy", "개인정보", ShieldAlert], ["billing", "구독 관리", CreditCard]] as const;

function Row({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return <div className="flex flex-col gap-3 border-b border-border py-4 last:border-0 sm:flex-row sm:items-center sm:justify-between"><div><div className="text-[14px] font-medium">{title}</div>{desc && <div className="mt-0.5 text-[12px] text-muted">{desc}</div>}</div><div className="shrink-0">{children}</div></div>;
}

export default function SettingsPage() {
  const { d, user } = useUserData();
  const router = useRouter();
  const update = useData((s) => s.update);
  const resetUser = useData((s) => s.resetUser);
  const isGuest = useData((s) => s.isGuest);
  const { theme, setTheme } = useUI();
  const s = d.settings;
  const set = (patch: Partial<Settings>) => update((dd) => ({ settings: { ...dd.settings, ...patch } }));
  const [active, setActive] = React.useState("account");
  const refs = React.useRef<Record<string, HTMLElement | null>>({});
  const go = (k: string) => { setActive(k); refs.current[k]?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  React.useEffect(() => {
    const readHash = () => { const key = window.location.hash.slice(1); if (refs.current[key]) go(key); };
    readHash();
    window.addEventListener("hashchange", readHash);
    return () => window.removeEventListener("hashchange", readHash);
  }, []);
  const exportData = () => { const { chat, ...rest } = d; downloadText(JSON.stringify({ exportedAt: new Date().toISOString(), user: { id: user.id, name: user.name, email: user.email }, data: { ...rest, chatCount: chat.length } }, null, 2), `stable-signal_${user.id}_export.json`, "application/json"); toast.success("내 데이터를 JSON으로 내보냈어요."); };
  return (
    <div>
      <PageHeader title="환경설정" desc="계정, 알림, AI 동작 범위, 연동, 개인정보를 관리해요." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav className="h-fit space-y-0.5 lg:sticky lg:top-24" aria-label="설정 메뉴">{SECTIONS.map(([k, l, Icon]) => <button key={k} onClick={() => { window.history.replaceState(null, "", `#${k}`); go(k); }} className={cn("flex w-full items-center gap-2.5 rounded-[9px] px-3 py-2 text-left text-[14px]", active === k ? "bg-surface-2 font-medium text-fg" : "text-fg-2 hover:bg-surface-2")}><Icon className="size-4 text-muted" />{l}</button>)}</nav>
        <div className="space-y-5">
          <Card className="scroll-mt-32 px-6 py-2" ref={(el) => { refs.current.account = el; }}>
            <div className="py-4 text-[16px] font-semibold">회원 정보</div>
            <Row title="프로필 이미지" desc="이 브라우저에만 저장돼요."><div className="flex items-center gap-3"><Avatar name={user.name} color={user.avatarColor} src={s.avatar} size={44} /><label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[9px] border border-border px-3 text-[13px] hover:bg-surface-2"><ImageUp className="size-4" />변경<input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 1.5e6) { toast.error("1.5MB 이하 이미지를 올려 주세요."); return; } set({ avatar: await fileToDataUrl(f) }); toast.success("프로필 이미지를 바꿨어요."); }} /></label>{s.avatar && <Button size="xs" variant="ghost" onClick={() => set({ avatar: undefined })}>삭제</Button>}</div></Row>
            <Row title="이름 · 이메일" desc="데모용 가상 계정이에요."><div className="text-right text-[13px]"><div className="font-medium">{user.name}</div><div className="text-muted">{user.email}</div></div></Row>
            <Row title="경력 프로필" desc="희망 직무와 경력·근무 조건을 수정해요."><Link className="text-sm font-medium text-primary hover:underline" href="/career/profile">내 프로필 열기</Link></Row>
            <Row title="계정 유형"><Badge tone={isGuest ? "warning" : "success"}>{isGuest ? "게스트 체험" : "로그인(시뮬레이션)"}</Badge></Row>
          </Card>
          <Card className="scroll-mt-32 px-6 py-2" ref={(el) => { refs.current.notify = el; }}>
            <div className="py-4 text-[16px] font-semibold">알림 설정</div>
            <Row title="검토할 작업 (ACTION)" desc="새 승인 요청의 알림만 제어해요. 요청과 처리 기록은 계속 보관돼요."><Switch checked={s.notifications.action} onCheckedChange={(v) => set({ notifications: { ...s.notifications, action: v } })} label="ACTION 알림" /></Row>
            <Row title="확인이 필요한 정보 (HOLD)"><Switch checked={s.notifications.hold} onCheckedChange={(v) => set({ notifications: { ...s.notifications, hold: v } })} label="HOLD 알림" /></Row>
            <Row title="마감 일정 알림" desc="시뮬레이션에서 마감 알림을 받을지 정해요. 등록된 일정은 캘린더에서 계속 볼 수 있어요."><Switch checked={s.notifications.schedule} onCheckedChange={(v) => set({ notifications: { ...s.notifications, schedule: v } })} label="일정 알림" /></Row>
            <Row title="이메일 알림" desc="이 체험에서는 알림 센터에서 확인할 수 있어요."><Badge tone="outline">미연동</Badge></Row>
            <Row title="추가 작업 없음 (SILENT)" desc="SILENT 결과는 정책상 알림을 보내지 않아요."><Badge tone="outline">항상 끔</Badge></Row>
          </Card>
          {/* 알림 기준(희망 직무·관심 기업·지역·연봉…)은 내 프로필 › 희망 조건 한 곳에서만 정한다. 여기서는 요약과 바로가기만 */}
          <Card className="scroll-mt-32 p-6" ref={(el) => { refs.current.interest = el; }}>
            <div className="text-[16px] font-semibold">알림 기준</div>
            <p className="mt-1 text-[13px] text-fg-2">새 공고·공고 변경을 알릴지, 조용히 넘길지는 <b className="font-semibold text-fg">내 프로필 › 희망 조건</b>으로 정해요. 바꾸면 어떤 공고가 알림·제외되는지 바로 미리 볼 수 있어요.</p>
            <dl className="mt-4 grid gap-2 text-[13px] sm:grid-cols-2">
              {([
                ["희망 직무", d.profile.desiredRoles.join(", ")],
                ["관심 기업", d.profile.interestCompanies.map(interestLabel).join(", ")],
                ["근무 지역 · 형태", [...d.profile.locations, ...d.profile.workStyle].join(", ")],
                ["희망 연봉", d.profile.desiredSalary ? `${d.profile.desiredSalary.toLocaleString()}만 원` : ""],
              ] as const).map(([k, v]) => <div key={k} className="rounded-[10px] bg-surface-2 px-3 py-2"><dt className="text-[11.5px] text-muted">{k}</dt><dd className="mt-0.5 truncate font-medium">{v || <span className="font-normal text-muted">정하지 않음</span>}</dd></div>)}
            </dl>
            <Link href="/inbox?tab=watch" className="mr-3 mt-4 inline-block text-sm text-primary hover:underline">지켜보는 대상·마감 조건</Link>
            <Link href="/career/profile#prefs" className="mt-4 inline-block"><Button size="sm" variant="secondary">희망 조건 바꾸기<ArrowRight /></Button></Link>
          </Card>
          <Card className="scroll-mt-32 px-6 py-2" ref={(el) => { refs.current.ai = el; }}>
            <div className="py-4 text-[16px] font-semibold">AI · 문서 스타일</div>
            <Row title="AI 말투" desc="기본값은 상황별로 바뀌어요 (선배·애널리스트·헤드헌터·면접 코치)."><NativeSelect value={s.aiTone} onChange={(e) => set({ aiTone: e.target.value as Settings["aiTone"] })} className="h-9 w-[200px]">{["기본(상황별)", "따뜻한 선배", "담백한 전문가", "직설적인 코치"].map((x) => <option key={x}>{x}</option>)}</NativeSelect></Row>
            <Row title="문서 작성 스타일"><NativeSelect value={s.writingStyle} onChange={(e) => set({ writingStyle: e.target.value as Settings["writingStyle"] })} className="h-9 w-[200px]">{["간결형", "성과 중심", "스토리텔링"].map((x) => <option key={x}>{x}</option>)}</NativeSelect></Row>
          </Card>
          <Card className="scroll-mt-32 px-6 py-2" ref={(el) => { refs.current.theme = el; }}>
            <div className="py-4 text-[16px] font-semibold">화면</div>
            <Row title="테마" desc="이 브라우저에 저장돼요."><Segmented value={theme} onChange={(v) => setTheme(v as Theme)} options={[{ value: "light", label: "라이트" }, { value: "dark", label: "다크" }, { value: "system", label: "시스템" }]} /></Row>
          </Card>
          <Card className="scroll-mt-32 px-6 py-2" ref={(el) => { refs.current.integrations = el; }}>
            <div className="py-4 text-[16px] font-semibold">연동</div>
            <Row title="Notion" desc={s.notion.connected ? `연결됨 (모의) · ${s.notion.workspace}` : "지원 전략·기업 리서치를 Notion으로 내보내요."}><div className="flex items-center gap-2"><NotebookPen className="size-4 text-muted" />{s.notion.connected ? <Button size="xs" variant="secondary" onClick={() => set({ notion: { connected: false, workspace: "" } })}>연결 해제</Button> : <Button size="xs" onClick={() => { set({ notion: { connected: true, workspace: `${user.name}의 워크스페이스` } }); toast.success("Notion을 연결했어요 (모의).", { description: "실제 OAuth는 백엔드 연결 후 제공돼요." }); }}>연결 (모의)</Button>}</div></Row>
            <Row title="이메일" desc={s.email.connected ? `연결됨 (모의) · ${s.email.address}` : "HR 메일 수신·발송 초안 연동"}><div className="flex items-center gap-2"><Mail className="size-4 text-muted" />{s.email.connected ? <Button size="xs" variant="secondary" onClick={() => set({ email: { connected: false, address: "" } })}>연결 해제</Button> : <Button size="xs" onClick={() => { set({ email: { connected: true, address: user.email } }); toast.success("이메일을 연결했어요 (모의).", { description: "실제 발송은 일어나지 않아요." }); }}>연결 (모의)</Button>}</div></Row>
          </Card>
          <Card className="scroll-mt-32 px-6 py-2" ref={(el) => { refs.current.history = el; }}>
            <div className="py-4 text-[16px] font-semibold">승인 및 실행 이력</div>
            <Row title={`승인 ${d.approvals.filter((a) => a.status === "승인").length} · 거절 ${d.approvals.filter((a) => a.status === "거절").length} · 무효화 ${d.approvals.filter((a) => a.status === "무효화").length}`} desc={`AI 실행 기록 ${d.runs.length}건 · 모의 발송 ${d.outbox.length}건`}><div className="flex gap-2"><Link href="/inbox?tab=approvals"><Button size="xs" variant="secondary">승인 요청</Button></Link><Link href="/inbox?tab=activity"><Button size="xs" variant="secondary">처리 기록</Button></Link><Link href="/inbox?tab=outbox"><Button size="xs" variant="secondary">모의 발송함</Button></Link></div></Row>
          </Card>
          <Card className="scroll-mt-32 px-6 py-2" ref={(el) => { refs.current.privacy = el; }}>
            <div className="py-4 text-[16px] font-semibold">개인정보</div>
            <Callout tone="info" className="mb-2">이 설정과 데모 작업 기록은 브라우저에 사용자별로 저장돼요. 별도 서버 기능은 해당 화면에서 전송 내용을 안내해요.</Callout>
            <Row title="개인정보 내보내기" desc="현재 사용자의 데이터를 JSON 파일로 받아요."><Button size="xs" variant="secondary" onClick={exportData}><Download />내보내기</Button></Row>
            <Row title="개인정보 삭제" desc="현재 사용자의 데이터를 모두 지우고 데모 초기 상태로 되돌려요."><Button size="xs" variant="danger-soft" onClick={() => { if (window.confirm(`${user.name}의 모든 데이터를 삭제할까요? 되돌릴 수 없어요.`)) { resetUser(); toast("데이터를 삭제하고 초기 상태로 되돌렸어요."); } }}><Trash2 />삭제</Button></Row>
            <Row title="게스트 초기화" desc="네 데모 사용자의 체험 데이터를 모두 지우고 처음부터 시작해요."><Button size="xs" variant="secondary" onClick={() => { if (!window.confirm("네 데모 사용자의 체험 데이터를 모두 지울까요? 되돌릴 수 없어요.")) return; useData.getState().resetAll(); useData.setState({ loggedIn: false }); toast("게스트 데이터를 초기화했어요."); router.push("/"); }}><RefreshCw />초기화</Button></Row>
          </Card>
          <Card className="scroll-mt-32 px-6 py-2" ref={(el) => { refs.current.billing = el; }}>
            <div className="py-4 text-[16px] font-semibold">구독 관리</div>
            <Row title={`현재 플랜 · ${s.plan}`} desc="게스트 데모에서는 모든 유료 기능이 열려 있어요. 실제 결제는 연결되지 않아요."><div className="flex gap-2"><Segmented size="sm" value={s.plan} onChange={(v) => { set({ plan: v }); toast(`${v} 플랜으로 전환했어요 (모의).`); }} options={[{ value: "Free", label: "Free" }, { value: "Pro", label: "Pro" }]} /><Link href="/pricing"><Button size="xs" variant="secondary"><FileText />요금제</Button></Link></div></Row>
          </Card>
          <Card className="px-6 py-4 text-[12px] text-muted"><Tags className="mb-1 size-4" />데이터 모드: {process.env.NEXT_PUBLIC_DATA_MODE ?? "mock"} · 데모: {process.env.NEXT_PUBLIC_ENABLE_DEMO ?? "true"} · 민감한 API 키는 프런트엔드에 포함하지 않아요.</Card>
        </div>
      </div>
    </div>
  );
}
