import { notFound, redirect } from "next/navigation";
import { PROJECT_CONTACT_EMAIL } from "@/lib/contact";
import { WorkspaceReturn } from "@/components/layout/workspace-return";

const DOCS: Record<string, { title: string; body: string[] }> = {
  terms: { title: "이용약관 (프로토타입)", body: ["본 서비스는 High-Fidelity Interactive Prototype이며 실제 서비스 계약이 체결되지 않습니다.", "기업 분석 화면의 재무와 공시는 금융감독원 DART 자료이며, 그 밖에 표시되는 기업·채용공고·재무·공시 정보는 실제 기업명을 사용한 데모용 가상 데이터입니다.", "실제 채용 지원, 이메일 발송, 결제는 수행되지 않으며 모든 발송은 보낸 기록에만 남습니다.", "정식 출시 전 법률 검토를 거쳐 약관이 확정됩니다."] },
  contact: { title: "문의", body: ["프로토타입 단계로 문의 접수 기능은 연결되어 있지 않습니다.", "사용 중 불편한 점이나 발표 관련 문의는 담당자 이메일로 보내실 수 있어요."] },
};

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (slug === "privacy") redirect("/privacy"); // 실제 방침은 /privacy (구글 앱 게시용)
  const doc = DOCS[slug];
  if (!doc) notFound();
  return (
    <div className="mx-auto max-w-[720px] px-5 py-20">
      <h1 className="text-[32px] font-bold tracking-[-0.03em]">{doc.title}</h1>
      <ol className="mt-8 list-decimal space-y-4 pl-5 text-[15px] leading-relaxed text-fg-2">{doc.body.map((b) => <li key={b}>{b}</li>)}</ol>
      {slug === "contact" && <a href={`mailto:${PROJECT_CONTACT_EMAIL}`} className="mt-5 inline-block font-medium text-primary hover:underline">문의 이메일 작성</a>}
      <p className="mt-10 text-sm"><WorkspaceReturn /></p>
    </div>
  );
}

export function generateStaticParams() { return Object.keys(DOCS).map((slug) => ({ slug })); }
