"use client";
import * as React from "react";
import Link from "next/link";
import { Heart, Scale } from "lucide-react";
import { useUserData } from "@/stores/data";
import { COMPANIES, FINANCIALS, ratios } from "@/mocks/companies";
import { JOBS } from "@/mocks/jobs";
import { TAROT } from "@/mocks/personal";
import { Badge, Callout, Card, CompanyMark, NativeSelect, PageHeader, Segmented } from "@/components/ui/primitives";
import { Sig } from "@/components/brand/sig";
import { TarotArt } from "@/components/brand/tarot-art";
import { cn, hashString, seeded } from "@/lib/utils";

type Row = { axis: string; mine: string; theirs: string; status: "일치" | "차이" | "확인 필요"; note: string };

export default function CompatibilityPage() {
  const { d, user } = useUserData();
  const [mode, setMode] = React.useState<"fun" | "value">("value");
  const [cid, setCid] = React.useState(d.profile.interestCompanies[0] ?? "lg");
  const c = COMPANIES.find((x) => x.id === cid)!;
  const cul = c.culture[0];
  const fs = FINANCIALS[cid]; const r = ratios(fs.years[4], fs.years[3]);
  const maxSalary = Math.max(...JOBS.filter((j) => j.companyId === cid).map((j) => j.salaryMax ?? 0));
  const p = d.profile;
  const rows: Row[] = [
    { axis: "업무 방식", mine: p.culture.join(", ") || "-", theirs: cul.workStyle, status: cul.verified ? "일치" : "확인 필요", note: "공개 자료로 확인되지 않은 조직문화는 확인 필요로 표시해요." },
    { axis: "조직문화", mine: p.culture.join(", ") || "-", theirs: cul.workStyle, status: "확인 필요", note: "현직자 인터뷰·공식 채용 페이지로 검증이 필요해요." },
    { axis: "성장 기회", mine: p.values.includes("성장") ? "성장 중시" : "보통", theirs: cul.growth, status: p.values.includes("성장") ? "확인 필요" : "일치", note: "교육 제도는 가상 데이터 기준이에요." },
    { axis: "안정성", mine: p.companySize.join(", ") || "-", theirs: `${cul.stability} · 부채비율 ${r.debtRatio.toFixed(0)}% (가상)`, status: r.debtRatio < 150 ? "일치" : "차이", note: "가상 재무 기준 부채비율 150% 미만을 안정으로 판단했어요." },
    { axis: "근무 환경", mine: p.workStyle.join(", ") || "-", theirs: cul.env, status: p.workStyle.some((w) => cul.env.includes(w)) ? "일치" : "확인 필요", note: "공고 근무 형태와 함께 확인하세요." },
    { axis: "보상 선호도", mine: `희망 ${p.desiredSalary.toLocaleString()}만원`, theirs: maxSalary ? `공고 상한 ${maxSalary.toLocaleString()}만원 (가상)` : "공고 미기재", status: !maxSalary ? "확인 필요" : maxSalary >= p.desiredSalary ? "일치" : "차이", note: "실제 처우는 협의 단계에서 확인돼요." },
    { axis: "핵심 가치관", mine: (d.valueKeywords.length ? d.valueKeywords : p.values).join(", "), theirs: c.strategy.slice(0, 2).join(", "), status: "확인 필요", note: "가치관 탐색 키워드와 기업 전략 키워드를 나란히 놓았어요. 해석은 사용자 판단이에요." },
  ];
  const match = rows.filter((x) => x.status === "일치").length;
  const rnd = seeded(hashString(`${user.id}:${cid}:fun`));
  const fun = 62 + Math.floor(rnd() * 37);
  const card = TAROT[Math.floor(rnd() * TAROT.length)];
  return (
    <div>
      <PageHeader title="기업 궁합" desc="재미로 보는 궁합과, 확보된 정보로 비교하는 가치관 기반 적합성을 구분해서 보여드려요." actions={<><NativeSelect value={cid} onChange={(e) => setCid(e.target.value)} className="w-[180px]" aria-label="기업">{COMPANIES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</NativeSelect><Segmented value={mode} onChange={setMode} options={[{ value: "value", label: <><Scale />가치관 기반 적합성</> }, { value: "fun", label: <><Heart />재미로 보는 궁합</> }]} /></>} />
      {mode === "value" ? (
        <>
          <Card className="mb-4 flex flex-col gap-4 p-5 sm:flex-row sm:items-center"><CompanyMark name={c.name} color={c.color} size={48} /><div className="flex-1"><div className="text-[18px] font-semibold">{c.name}과(와) {user.name.slice(1)}님</div><div className="text-[13px] text-muted">7개 기준 중 일치 {match} · 차이 {rows.filter((x) => x.status === "차이").length} · 확인 필요 {rows.filter((x) => x.status === "확인 필요").length}</div></div><Link href={`/companies/${cid}`} className="text-[13px] text-primary">기업 분석 보기</Link></Card>
          <Card className="overflow-x-auto"><table className="w-full min-w-[760px] text-[13px]"><thead><tr className="border-b border-border text-left text-[12px] text-muted">{["기준", "나의 선호", "확보된 기업 정보", "판단", "메모"].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr></thead><tbody>{rows.map((x) => <tr key={x.axis} className="border-b border-border last:border-0 align-top"><td className="px-4 py-3 font-medium">{x.axis}</td><td className="px-4 py-3 text-fg-2">{x.mine}</td><td className="px-4 py-3 text-fg-2">{x.theirs}</td><td className="px-4 py-3"><Badge size="sm" tone={x.status === "일치" ? "success" : x.status === "차이" ? "error" : "warning"}>{x.status}</Badge></td><td className="px-4 py-3 text-[12px] text-muted">{x.note}</td></tr>)}</tbody></table></Card>
          <Callout tone="warning" className="mt-4">기업 조직문화 정보는 데모용 가상 데이터이며 공개 자료로 검증되지 않았어요. 점수로 합산하지 않고 항목별로만 보여드려요.</Callout>
        </>
      ) : (
        <div className="mx-auto max-w-[720px] overflow-hidden rounded-[20px] bg-[#0b0d24] p-8 text-center text-[#f4f1e8]">
          <Badge className="border border-[#C9A24A]/40 bg-transparent text-[#e8cf8f]">재미로 보는 콘텐츠 · 지원 판단에 쓰지 마세요</Badge>
          <div className="mt-6 flex items-center justify-center gap-6"><Sig size={72} mood="wink" /><Heart className="size-6 fill-[#f472b6] text-[#f472b6]" /><CompanyMark name={c.name} color={c.color} size={64} className="rounded-[16px]" /></div>
          <div className="num mt-6 text-[56px] leading-none font-bold text-[#f4e6bd]">{fun}<span className="text-[22px]">%</span></div>
          <div className="mt-2 text-[16px]">{c.name}과의 오늘의 궁합</div>
          <div className="mx-auto mt-6 flex max-w-[420px] items-center gap-4 rounded-[14px] border border-white/10 bg-white/[0.04] p-4 text-left"><div className="h-24 w-16 shrink-0 rounded-[8px] border border-[#C9A24A]/50 p-1"><TarotArt motif={card.motif} color={card.color} /></div><div><div className="text-[12px] text-[#C9A24A]">궁합 카드 · {card.name}</div><p className="mt-1 text-[14px] text-[#dcdaf2]">{card.message}</p></div></div>
          <p className={cn("mt-6 text-[13px] text-[#c9c7e8]")}>같은 날·같은 기업이면 결과가 같아요. 진짜 적합성은 &lsquo;가치관 기반 적합성&rsquo;에서 확인하세요.</p>
        </div>
      )}
    </div>
  );
}
