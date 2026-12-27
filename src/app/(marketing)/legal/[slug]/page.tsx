import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PROJECT_CONTACT_EMAIL } from "@/lib/contact";
import { WorkspaceReturn } from "@/components/layout/workspace-return";

const DOCS: Record<string, { title: string; body: string[] }> = {
  terms: { title: "이용약관", body: ["Stable Signal은 이직 준비를 돕는 체험용 서비스이며, 이용해도 서비스 계약이 체결되거나 요금이 청구되지 않습니다.", "기업 분석 화면의 재무와 공시는 금융감독원 DART 자료이며, 그 밖에 표시되는 기업·채용공고·재무·공시 정보는 실제 기업명을 사용한 데모용 가상 데이터입니다.", "실제 채용 지원과 결제는 이루어지지 않습니다. 기업에 보내는 메일도 실제로 발송되지 않고 보낸 기록에만 남습니다.", "Gmail이나 Google Calendar를 연결하고 알림을 예약하거나 홈 캘린더의 일정을 구글에 넣으면, 본인의 메일과 캘린더로 실제로 보내집니다. 연결은 환경설정에서 언제든 끊을 수 있습니다.", "팀 시연 키를 넣은 팀원의 브라우저에서는 알림이 팀 슬랙 채널로도 보내집니다.", "이 약관은 정식 출시 전에 법률 검토를 거쳐 확정됩니다."] },
  contact: { title: "문의", body: ["사용 중 불편한 점이나 궁금한 점은 담당자 이메일로 보내 주세요."] },
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return { title: DOCS[(await params).slug]?.title };
}

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (slug === "privacy") redirect("/privacy"); // 실제 방침은 /privacy (구글 앱 게시용)
  const doc = DOCS[slug];
  if (!doc) notFound();
  return (
    <div className="mx-auto max-w-[720px] px-5 py-20">
      <h1 className="text-[32px] font-bold tracking-[-0.03em]">{doc.title}</h1>
      {doc.body.length === 1 ? <p className="mt-8 text-[15px] leading-relaxed text-fg-2">{doc.body[0]}</p>
        : <ol className="mt-8 list-decimal space-y-4 pl-5 text-[15px] leading-relaxed text-fg-2">{doc.body.map((b) => <li key={b}>{b}</li>)}</ol>}
      {slug === "contact" && <a href={`mailto:${PROJECT_CONTACT_EMAIL}`} className="mt-5 inline-block font-medium text-primary hover:underline">문의 이메일 작성</a>}
      <p className="mt-10 text-sm"><WorkspaceReturn /></p>
    </div>
  );
}

export function generateStaticParams() { return Object.keys(DOCS).map((slug) => ({ slug })); }
