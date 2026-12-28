"use client";
import * as React from "react";
import { fixJosa } from "@/lib/josa";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CircleHelp, FileInput, Mail, Plus, Send, Trash2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { MailComposer } from "@/components/applications/mail-composer";
import { appInfo } from "@/lib/lookup";
import { applicationForOffer, canCompareOffers } from "@/features/application-status";
import { Empty, NativeSelect } from "@/components/ui/primitives";
import type { ApprovalRequest, Offer } from "@/types";
import { useData, useUserData } from "@/stores/data";
import { Badge, Callout, Card, CardHeader, Input, Label, PageHeader, Segmented, Textarea } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { ApprovalStatusBadge, useApprovalActions } from "@/components/agents/approval-actions";
import { ChartCard, ChartTooltip, SERIES, axisProps, gridProps } from "@/components/charts/chart-kit";
import { cn, uid } from "@/lib/utils";
import { toast } from "sonner";

function parseOffer(text: string, label: string): Offer {
  const num = (re: RegExp) => { const m = text.match(re); return m ? Number(m[1].replace(/,/g, "")) : 0; };
  const base = num(/(?:기본\s?연봉|연봉)\s*([\d,]+)\s*만/);
  const pct = text.match(/성과급[^\d]*(\d+)\s*~\s*(\d+)\s*%/);
  const bonus = pct ? Math.round((base * (Number(pct[1]) + Number(pct[2]))) / 200) : num(/성과급\s*([\d,]+)\s*만/);
  const welfare = num(/복지\s?포인트[^\d]*([\d,]+)\s*만/);
  const signing = num(/사이닝[^\d]*([\d,]+)\s*만/);
  const allowance = num(/(?:고정\s?수당|직책\s?수당)[^\d]*([\d,]+)\s*만/);
  const stock = text.match(/스톡옵션\s*([^,.\n]+)/)?.[1]?.trim() ?? "없음";
  const start = text.match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/);
  const prob = text.match(/수습\s*([^,.\n)]+\)?)/)?.[1]?.trim() ?? "확인 필요";
  const unknown = [!/직급/.test(text) && "직급", !/(재택|하이브리드|출근|원격)/.test(text) && "근무 형태", !/(출퇴근|근무 시간|코어)/.test(text) && "출퇴근 시간", /스톡옵션/.test(text) && /(추후|미정)/.test(text) && "스톡옵션 행사가·베스팅", pct && "성과급 지급 기준(평가 연동 여부)"].filter(Boolean) as string[];
  return { id: uid("offer"), label, company: label.replace(/ 제안$/, ""), base, fixedAllowance: allowance, bonus, welfare, signing, stock, workType: /하이브리드/.test(text) ? "하이브리드" : "확인 필요", title: text.match(/직급\s*([^\s,.]+)/)?.[1] ?? "확인 필요", hours: "확인 필요", probation: prob, startDate: start ? `${start[1]}-${start[2].padStart(2, "0")}-${start[3].padStart(2, "0")}` : "확인 필요", unknown };
}

export default function OffersPage() {
  return <React.Suspense><OfferRoute /></React.Suspense>;
}
function OfferRoute() {
  const sp = useSearchParams();
  const { d } = useUserData();
  return <Inner key={`${d.userId}:${sp.toString()}`} />;
}

function Inner() {
  const router = useRouter();
  const sp = useSearchParams();
  const { d, user, mine } = useUserData();
  const update = useData((s) => s.update);
  const act = useApprovalActions();
  const candidates = d.applications.filter((a) => canCompareOffers(a.stage));
  const requested = sp.get("app");
  const app = requested ? candidates.find((a) => a.id === requested) : candidates.find((a) => a.stage === "처우 협의") ?? candidates[0];
  const [text, setText] = React.useState(app?.hrMails.find((m) => m.direction === "수신")?.body ?? "");
  const [label, setLabel] = React.useState(app ? `${appInfo(app).name} 제안` : "새 오퍼");
  const offers = d.offers.filter((o) => !o.applicationId || candidates.some((a) => a.id === o.applicationId));
  const linked = offers.filter((o) => app && applicationForOffer(o, candidates)?.id === app.id);
  const [targetId, setTargetId] = React.useState("");
  const [kind, setKind] = React.useState<"협상" | "수락" | "거절">("협상");
  const target = linked.find((o) => o.id === targetId) ?? linked[0];
  const fixed = (o: Offer) => o.base + o.fixedAllowance;
  const variable = (o: Offer) => o.bonus + o.signing;
  const total = (o: Offer) => fixed(o) + variable(o) + o.welfare;
  const cur = offers.find((o) => o.isCurrent);
  // 내 프로필 › 희망 조건의 희망 연봉 (협상 기준선)
  const want = d.profile.desiredSalary;
  const drafts = target && { 협상: `안녕하세요, ${target.company} 채용 담당자님.\n\n좋은 제안에 감사드립니다. 제안해 주신 조건을 신중히 검토했습니다.\n${!mine || cur?.base ? `현재 기본 연봉(${cur?.base.toLocaleString() ?? "-"}만원)과 역할 범위` : "맡게 될 역할 범위"}를 고려해, 기본 연봉 ${Math.max(Math.round(target.base * 1.06), want).toLocaleString()}만원 수준으로 조정이 가능할지 여쭙고 싶습니다.\n아울러 ${target.unknown.slice(0, 2).join(", ") || "세부 조건"}에 대해서도 안내 부탁드립니다.\n\n${user.name} 드림`, 수락: `안녕하세요, ${target.company} 채용 담당자님.\n\n제안해 주신 조건을 감사히 수락하겠습니다. ${mine && target.startDate === "확인 필요" ? "안내해 주시는 입사일" : `입사 예정일(${target.startDate})`}에 맞춰 준비하겠습니다.\n필요한 서류와 절차를 안내해 주시면 감사하겠습니다.\n\n${user.name} 드림`, 거절: `안녕하세요, ${target.company} 채용 담당자님.\n\n귀한 제안에 진심으로 감사드립니다. 오랜 고민 끝에 이번에는 제안을 정중히 고사하기로 결정했습니다.\n전형 과정에서 보여주신 배려에 감사드리며, 좋은 인연으로 다시 뵙기를 바랍니다.\n\n${user.name} 드림` };
  const draft = drafts ? drafts[kind] : "";
  const [body, setBody] = React.useState(draft);
  React.useEffect(() => setBody(draft), [kind, target?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const reqs = d.approvals.filter((a) => a.applicationId === app?.id && a.kind === "HR 메일 발송" && a.title.includes("처우"));
  const rows: [string, (o: Offer) => React.ReactNode, "확정" | "변동" | "조건"][] = [
    ["기본 연봉", (o) => `${o.base.toLocaleString()}만`, "확정"], ["고정 수당", (o) => `${o.fixedAllowance.toLocaleString()}만`, "확정"], ["성과급(예상 중간값)", (o) => `${o.bonus.toLocaleString()}만`, "변동"], ["사이닝 보너스", (o) => `${o.signing.toLocaleString()}만`, "변동"], ["복지포인트", (o) => `${o.welfare.toLocaleString()}만`, "확정"], ["스톡옵션", (o) => o.stock, "변동"],
    ["근무 형태", (o) => o.workType, "조건"], ["직급", (o) => o.title, "조건"], ["출퇴근 시간", (o) => o.hours, "조건"], ["수습 기간", (o) => o.probation, "조건"], ["입사 예정일", (o) => o.startDate, "조건"],
  ];
  if (requested && !app) return <Empty title="이 지원 건은 처우 비교 단계가 아니에요." desc="최종 합격 이후 해당 지원 건의 오퍼를 등록할 수 있어요." action={<Link href="/applications?view=list" className="text-primary hover:underline">지원 현황 보기</Link>} />;
  return (
    <div>
      <PageHeader title="처우 협의" desc="HR 메일이나 오퍼레터를 붙여넣으면 조건을 추출해 확정 보상과 변동 보상을 나눠 비교해요." actions={candidates.length > 0 && <NativeSelect aria-label="처우 비교 지원 건" value={app?.id ?? ""} onChange={(e) => router.push(`/applications/offers?app=${e.target.value}`)}>{candidates.map((item) => <option key={item.id} value={item.id}>{appInfo(item).label}</option>)}</NativeSelect>} />
      {app && <div className="mb-4 flex flex-wrap gap-3 text-sm"><Badge>{app.stage}</Badge><Link className="text-primary hover:underline" href={`/applications/${app.id}`}>지원 상세</Link><Link className="text-primary hover:underline" href={`/applications/onboarding?app=${app.id}`}>입사 준비</Link></div>}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[380px_minmax(0,1fr)]">
        <Card className="h-fit p-5">
          <div className="flex items-center gap-2 text-[14px] font-semibold"><FileInput className="size-4" />오퍼 입력</div>
          <div className="mt-3 space-y-3"><div><Label>이름</Label><Input aria-label="오퍼 이름" value={label} onChange={(e) => setLabel(e.target.value)} /></div><Textarea aria-label="오퍼 원문" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder="예: 기본 연봉 7,400만원, 성과급 0~20%, 복지포인트 연 300만원…" /><Button className="w-full" onClick={() => { if (!text.trim()) return; const parsed = parseOffer(text, label.trim() || (app ? `${appInfo(app).name} 제안` : "새 오퍼")); const o = app ? { ...parsed, applicationId: app.id, company: appInfo(app).name } : parsed; if (!o.base) { toast.error("기본 연봉을 찾지 못했어요.", { description: "'기본 연봉 0,000만원' 형식이 포함되어야 해요." }); return; } update((dd) => ({ offers: [...dd.offers, o] })); setTargetId(o.id); toast.success("오퍼 조건을 추출했어요.", { description: `미확인 조건 ${o.unknown.length}개` }); }}><Plus />조건 추출해 비교에 추가</Button></div>
          <Callout tone="info" className="mt-3">{mine ? "붙여넣은 글에서 숫자와 조건을 찾아 옮겨요. 원문과 같은지 비교표에서 꼭 확인해 주세요." : "추출은 규칙 기반 시뮬레이션이에요. 원문과 다르면 비교표에서 직접 확인하세요."}</Callout>
        </Card>
        <div className="space-y-4">
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-[13px]">
              <thead><tr className="border-b border-border text-left text-[12px] text-muted"><th className="px-4 py-3 font-medium">항목</th><th className="px-2 py-3 font-medium">구분</th>{offers.map((o) => <th key={o.id} className="px-4 py-3 font-medium"><div className="flex items-center gap-1.5">{o.label}{linked.some((item) => item.id === o.id) && <Badge size="sm" tone="primary">선택한 지원 건</Badge>}{o.isCurrent && <Badge size="sm">현재</Badge>}{!o.isCurrent && <button onClick={() => update((dd) => ({ offers: dd.offers.filter((x) => x.id !== o.id) }))} aria-label="삭제"><Trash2 className="size-3.5 text-muted" /></button>}</div></th>)}</tr></thead>
              <tbody>
                {rows.map(([l, fn, k]) => <tr key={l} className="border-b border-border"><td className="px-4 py-2.5">{l}</td><td className="px-2 py-2.5"><Badge size="sm" tone={k === "확정" ? "success" : k === "변동" ? "warning" : "outline"}>{k}</Badge></td>{offers.map((o) => { const v = fn(o); return <td key={o.id} className={cn("num px-4 py-2.5", v === "확인 필요" && "text-warning")}>{v}</td>; })}</tr>)}
                <tr className="border-b border-border bg-surface-2/60 font-semibold"><td className="px-4 py-2.5" colSpan={2}>확정 보상 합계</td>{offers.map((o) => <td key={o.id} className="num px-4 py-2.5">{(fixed(o) + o.welfare).toLocaleString()}만</td>)}</tr>
                <tr className="bg-surface-2/60 font-semibold"><td className="px-4 py-2.5" colSpan={2}>총보상 (변동 포함 추정)</td>{offers.map((o) => <td key={o.id} className="num px-4 py-2.5">{total(o).toLocaleString()}만{cur && total(cur) > 0 && !o.isCurrent && <span className={cn("ml-1 text-[12px]", total(o) >= total(cur) ? "text-success" : "text-error")}>({total(o) >= total(cur) ? "+" : ""}{(((total(o) - total(cur)) / total(cur)) * 100).toFixed(1)}%)</span>}</td>)}</tr>
                {want > 0 && <tr className="border-t border-border"><td className="px-4 py-2.5" colSpan={2}><Link href="/career/profile#prefs" className="hover:underline">희망 연봉 대비 기본 연봉</Link><div className="text-[11.5px] text-muted">내 프로필 · 희망 {want.toLocaleString()}만{d.profile.currentSalary > 0 ? ` · 현재 ${d.profile.currentSalary.toLocaleString()}만` : ""}</div></td>{offers.map((o) => { const gap = o.base - want; return <td key={o.id} className={cn("num px-4 py-2.5 font-medium", gap >= 0 ? "text-success" : "text-error")}>{gap >= 0 ? "+" : ""}{gap.toLocaleString()}만<span className="ml-1 text-[12px] font-normal">({gap >= 0 ? "+" : ""}{((gap / want) * 100).toFixed(1)}%)</span></td>; })}</tr>}
              </tbody>
            </table>
          </Card>
          <ChartCard title="확정·변동 보상 비교" desc="단위: 만원 · 변동 보상은 불확실성이 있어요" filename="offers" header={["오퍼", "확정(연봉+수당+복지)", "변동(성과급+사이닝)"]} rows={offers.map((o) => [o.label, fixed(o) + o.welfare, variable(o)])} legend={[{ label: "확정 보상", color: SERIES[0] }, { label: "변동 보상", color: SERIES[3] }]} height={220}>
            <ResponsiveContainer><BarChart data={offers.map((o) => ({ label: o.label, 확정: fixed(o) + o.welfare, 변동: variable(o) }))} barCategoryGap="35%"><CartesianGrid {...gridProps} /><XAxis dataKey="label" {...axisProps} /><YAxis {...axisProps} width={56} /><Tooltip cursor={{ fill: "var(--surface-2)" }} content={<ChartTooltip unit="만" />} /><Bar dataKey="확정" stackId="a" fill={SERIES[0]} stroke="var(--surface)" strokeWidth={2} /><Bar dataKey="변동" stackId="a" fill={SERIES[3]} stroke="var(--surface)" strokeWidth={2} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
          </ChartCard>
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="p-5"><div className="flex items-center gap-2 text-[14px] font-semibold"><CircleHelp className="size-4 text-warning" />미확인 조건 · HR에 확인할 질문</div><ul className="mt-2 space-y-1.5 text-[13px]">{offers.filter((o) => !o.isCurrent).flatMap((o) => o.unknown.map((u) => <li key={o.id + u}>• {fixJosa(`[${o.company}] ${u}을(를) 확인할 수 있을까요?`)}</li>))}{!offers.some((o) => o.unknown.length) && <li className="text-muted">{offers.some((o) => !o.isCurrent) ? "모든 조건이 확인됐어요." : "오퍼를 추가하면 확인할 질문을 알려 드려요."}</li>}</ul></Card>
            <Card className="p-5"><div className="text-[14px] font-semibold">판단 가이드</div><ul className="mt-2 space-y-1.5 text-[13px] text-fg-2"><li>• 변동 보상은 평가·회사 실적에 따라 0이 될 수 있어요.</li><li>• 스톡옵션은 행사가·베스팅·행사 기간을 확인하기 전 금액으로 환산하지 않아요.</li><li>• 최종 결정은 사용자가 내려요. AI는 비교 근거만 제공해요.</li></ul></Card>
          </div>
          {mine && app && target && drafts ? <div className="space-y-2">
            {linked.length > 1 && <NativeSelect aria-label="메일을 쓸 오퍼" value={target.id} onChange={(e) => setTargetId(e.target.value)}>{linked.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</NativeSelect>}
            <MailComposer key={target.id} app={app} templates={(["협상", "수락", "거절"] as const).map((k) => ({ label: k, subject: `[처우 ${k}] ${user.name}`, body: drafts[k] }))} />
          </div> : app && target ? <Card className="p-5">
            <NativeSelect className="mb-2" aria-label="메일 초안 대상 오퍼" value={target.id} onChange={(e) => setTargetId(e.target.value)}>{linked.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</NativeSelect>
            <CardHeader className="px-0 pt-0" icon={<Mail className="size-4" />} title={`이메일 초안 · ${target?.company ?? ""}`} action={<Segmented size="sm" value={kind} onChange={setKind} options={[{ value: "협상", label: "협상" }, { value: "수락", label: "수락" }, { value: "거절", label: "거절" }]} />} />
            <Textarea rows={9} value={body} onChange={(e) => setBody(e.target.value)} />
            <div className="mt-3 flex items-center justify-between gap-2"><span className="text-[12px] text-muted">승인해도 기록만 남아요. 실제 발송 없음.</span><Button size="sm" disabled={!body.trim()} onClick={() => { const now = new Date(); const exp = new Date(now); exp.setDate(exp.getDate() + 3); const a = app; const ap: ApprovalRequest = { id: uid("apr"), userId: d.userId, runId: "", jobId: a.jobId, jobVersion: d.knownVersions[a.jobId], applicationId: a.id, companyId: a.companyId, title: `${target.company} · 처우 ${kind} 메일`, change: `처우 ${kind} 메일 발송 요청`, output: `${kind} 메일`, kind: "HR 메일 발송", status: "대기", createdAt: now.toISOString(), expiresAt: exp.toISOString(), outbox: { to: a.hrMails[0]?.from ?? "hr@company.demo", subject: `[처우 ${kind}] ${user.name}`, body, channel: "이메일(모의)" } }; update((dd) => ({ approvals: [ap, ...dd.approvals] })); toast.success("발송 승인 요청을 만들었어요."); }}><Send />승인 요청 만들기</Button></div>
            {reqs.length > 0 && <div className="mt-3 space-y-2">{reqs.map((x) => <div key={x.id} className="flex items-center gap-2 rounded-[10px] border border-border px-3 py-2 text-[13px]"><ApprovalStatusBadge a={x} /><span className="flex-1 truncate">{x.title}</span>{x.status === "대기" && <><Button size="xs" onClick={() => act.approve(x)}>승인</Button><Button size="xs" variant="danger-soft" onClick={() => act.reject(x)}>거절</Button></>}</div>)}</div>}
          </Card> : <Callout tone="info">지원 건에 연결된 오퍼를 등록하면 해당 기업에 대한 이메일 초안을 작성할 수 있어요.</Callout>}
        </div>
      </div>
    </div>
  );
}
