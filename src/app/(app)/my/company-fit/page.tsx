"use client";
import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { MyCompanyFit } from "@/components/companies/my-company-fit";
import { Badge, Card, NativeSelect, PageHeader } from "@/components/ui/primitives";
import { withJob } from "@/features/job-journey";
import { COMPANIES } from "@/mocks/companies";
import { JOBS } from "@/mocks/jobs";
import { useUserData } from "@/stores/data";

export default function CompanyFitPage() {
  const { mine } = useUserData();
  return <Suspense>{mine ? <MyCompanyFit /> : <CompanyFit />}</Suspense>;
}

function CompanyFit() {
  const router = useRouter();
  const sp = useSearchParams();
  const { d } = useUserData();
  const posting = JOBS.find((job) => job.id === sp.get("job"));
  const company = COMPANIES.find((item) => item.id === (posting?.companyId ?? sp.get("company"))) ?? COMPANIES[0];
  const application = posting && d.applications.find((item) => item.jobId === posting.id);
  const priorities = d.valueKeywords.length ? d.valueKeywords : d.profile.values;
  return (
    <div>
      <PageHeader title="기업 궁합" desc="내가 중요하게 여기는 가치와 기업의 업무 환경 예시를 나란히 비교해요."
        actions={<NativeSelect aria-label="비교 기업" value={company.id} onChange={(e) => router.push(`/my/company-fit?company=${e.target.value}`)}>
          {COMPANIES.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </NativeSelect>} />
      <div className="grid gap-4 lg:grid-cols-[1fr_1.5fr]">
        <Card className="p-5">
          <h2 className="font-semibold">내가 중요하게 여기는 것</h2>
          <div className="my-3 flex flex-wrap gap-2">{priorities.length ? priorities.map((value) => <Badge key={value} tone="primary">{value}</Badge>) : <p className="text-sm text-muted">가치관 탐색에서 키워드를 정해 보세요.</p>}</div>
          <p className="mb-3 text-xs text-muted">희망 근무 형태 · {d.profile.workStyle.join(" · ") || "미설정"}<br />희망 지역 · {d.profile.locations.join(" · ") || "미설정"}</p>
          <div className="flex flex-wrap gap-3 text-sm text-primary"><Link href="/my/values">가치관 수정</Link><Link href="/career/profile#prefs">희망 조건 수정</Link></div>
        </Card>
        <Card className="p-5">
          <h2 className="font-semibold">{company.name}{posting ? ` · ${posting.title}` : ""}</h2>
          <p className="mt-1 text-sm text-muted">Stable Signal 예시 조직문화 · 실제 팀의 근무 조건은 채용 과정에서 확인해 주세요.</p>
          {company.culture.map((culture, index) => <dl key={index} className="my-3 divide-y divide-border">
            {([["업무 방식", culture.workStyle], ["성장 지원", culture.growth], ["안정성", culture.stability], ["근무 환경", culture.env], ["보상 방식", culture.reward]] as const).map(([label, value]) => (
              <div key={label} className="grid grid-cols-[100px_1fr] gap-2 py-2 text-sm"><dt className="text-muted">{label}</dt><dd>{value}</dd></div>
            ))}
          </dl>)}
          <div className="flex flex-wrap gap-3 text-sm text-primary">
            <Link href={withJob(`/companies/${company.id}`, posting?.id)}>기업 분석 보기</Link>
            {application && <Link href={`/applications/${application.id}`}>지원 상세로 돌아가기</Link>}
          </div>
        </Card>
      </div>
    </div>
  );
}
