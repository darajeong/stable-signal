"use client";
/** 기업 궁합 (로그인한 사람): 내 희망 조건·가치관과 DART에 공시된 숫자를 비교한다. 게스트는 예시 화면(my/company-fit/page.tsx)을 본다 */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { MessageCircleQuestion, Search } from "lucide-react";
import { Sig } from "@/components/brand/sig";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge, Card, CompanyMark, Empty, NativeSelect, PageHeader, Skeleton } from "@/components/ui/primitives";
import { fitQuestions, fitRows, type Fit } from "@/features/company-fit";
import { companyCards } from "@/features/dart/cards";
import { sourceLine } from "@/features/dart/data";
import { statementOf, useCompany } from "@/features/dart/use-dart";
import { companyPage } from "@/features/my-application";
import { useUserData } from "@/stores/data";

const TONE: Record<Fit, "success" | "warning" | "error" | "outline"> = { 맞아요: "success", 달라요: "error", "확인 필요": "warning", 참고: "outline" };

export function MyCompanyFit() {
  const router = useRouter(), asked = useSearchParams().get("company") ?? "", { d } = useUserData();
  const cards = companyCards(d);
  const id = companyPage(asked) ? asked : [...d.applications.filter((a) => !["불합격", "지원 철회"].includes(a.stage)).map((a) => a.companyId), ...d.favoriteCompanies].find(companyPage) ?? "";
  const { c, data, failed, why, missing, retry } = useCompany(id, false);
  const values = d.valueKeywords.length ? d.valueKeywords : d.profile.values;
  const known = cards.some((x) => x.id === id);
  const fs = data && statementOf(data);
  const rows = data ? fitRows(d.profile, values, { employees: data.employees, address: data.profile.address, years: fs!.years }) : [];
  return (
    <div>
      <PageHeader title="기업 궁합" desc="내가 바라는 조건과 가치관을 회사가 금융감독원에 공시한 숫자와 비교해요."
        actions={<NativeSelect aria-label="비교 기업" value={id} onChange={(e) => router.push(`/my/company-fit?company=${e.target.value}`)}>
          {!id && <option value="">회사 고르기</option>}{id && !known && <option value={id}>{c?.name ?? "불러오는 중"}</option>}
          {cards.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </NativeSelect>} />
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_2fr]">
        <Card className="p-5">
          <h2 className="font-semibold">내가 중요하게 여기는 것</h2>
          <div className="my-3 flex flex-wrap gap-2">{values.length ? values.map((v) => <Badge key={v} tone="primary">{v}</Badge>) : <p className="text-sm text-muted">가치관 탐색에서 키워드를 정하면 함께 비교해요.</p>}</div>
          <p className="mb-3 text-xs text-muted">희망 근무 형태 · {d.profile.workStyle.join(" · ") || "미설정"}<br />희망 지역 · {d.profile.locations.join(" · ") || "미설정"}<br />희망 기업 규모 · {d.profile.companySize.join(" · ") || "미설정"}</p>
          <div className="flex flex-wrap gap-3 text-sm text-primary"><Link href="/my/values" className="hover:underline">가치관 탐색</Link><Link href="/career/profile#prefs" className="hover:underline">희망 조건 수정</Link></div>
        </Card>
        {!id ? (
          <Card><Empty icon={<Sig mood="thinking" size={60} />} title="비교할 회사를 골라 주세요." desc="위에서 고르거나, 기업 검색에서 찾은 회사를 열면 목록에 생겨요." action={<Link href="/companies" className={buttonVariants({ size: "sm" })}><Search />기업 검색</Link>} /></Card>
        ) : missing || failed ? (
          <Card><Empty icon={<Sig mood="concerned" size={60} />} title="회사 자료를 불러오지 못했어요." desc={missing ? "DART에 공시한 자료가 없는 회사예요." : why ?? "잠시 뒤에 다시 시도해 주세요."} action={missing ? undefined : <Button size="sm" onClick={retry}>다시 시도</Button>} /></Card>
        ) : !data || !c ? <Skeleton className="h-[360px]" /> : (
          <div className="space-y-4">
            <Card className="p-5">
              <div className="flex items-center gap-3"><CompanyMark name={c.name} color={c.color} size={36} /><h2 className="min-w-0 flex-1 truncate font-semibold">{c.name}</h2><Link href={`/companies/${id}`} className="shrink-0 text-sm text-primary hover:underline">기업 분석 보기</Link></div>
              <ul className="mt-3 divide-y divide-border">{rows.map((r) => (
                <li key={r.topic} className="grid gap-x-4 gap-y-1 py-3 text-sm sm:grid-cols-[90px_1fr_1.4fr_76px]">
                  <span className="font-medium">{r.topic}</span>
                  <span className="text-fg-2"><span className="text-muted sm:hidden">나 · </span>{r.mine}</span>
                  <span><span className="text-muted sm:hidden">회사 · </span>{r.company}{r.note && <span className="block text-xs text-muted">{r.note}</span>}</span>
                  <span className="sm:text-right"><Badge size="sm" tone={TONE[r.fit]}>{r.fit}</Badge></span>
                </li>
              ))}</ul>
              <p className="mt-2 text-[11px] text-muted">{fs!.years.length ? sourceLine(fs!) : "자료 출처 · 금융감독원 DART"}</p>
            </Card>
            <Card className="p-5">
              <h2 className="flex items-center gap-2 font-semibold"><MessageCircleQuestion className="size-4 text-primary" />면접에서 직접 물어볼 것</h2>
              <p className="mt-1 text-sm text-muted">조직문화와 근무 형태는 공시에 없어서, 내 기준에 맞춰 질문으로 정리했어요.</p>
              <ul className="mt-3 space-y-2 text-sm">{fitQuestions(d.profile, values).map((q) => <li key={q}>• {q}</li>)}</ul>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
