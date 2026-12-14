import { notFound } from "next/navigation";

const DOCS: Record<string, { title: string; body: string[] }> = {
  terms: { title: "이용약관 (프로토타입)", body: ["본 서비스는 High-Fidelity Interactive Prototype이며 실제 서비스 계약이 체결되지 않습니다.", "표시되는 기업·채용공고·재무·공시 정보는 실제 기업명을 사용한 데모용 가상 데이터입니다.", "실제 채용 지원, 이메일 발송, 결제는 수행되지 않으며 모든 발송은 모의 발송함에만 기록됩니다.", "정식 출시 전 법률 검토를 거쳐 약관이 확정됩니다."] },
  privacy: { title: "개인정보 처리방침 (프로토타입)", body: ["업로드한 파일과 입력한 정보는 사용 중인 브라우저의 localStorage에만 저장되며 외부 서버로 전송되지 않습니다.", "데모 사용자 간 데이터는 사용자 ID 단위로 분리 저장됩니다.", "환경설정 > 개인정보 삭제 또는 게스트 초기화로 언제든 모든 데이터를 지울 수 있습니다.", "가치관 탐색의 민감한 답변은 사용자가 동의한 경우에만 지원서 작성에 활용됩니다."] },
  contact: { title: "문의", body: ["프로토타입 단계로 문의 접수 기능은 연결되어 있지 않습니다.", "피드백은 프로젝트 저장소 이슈로 남겨 주세요."] },
};

export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const doc = DOCS[slug];
  if (!doc) notFound();
  return (
    <div className="mx-auto max-w-[720px] px-5 py-20">
      <h1 className="text-[32px] font-bold tracking-[-0.03em]">{doc.title}</h1>
      <ol className="mt-8 list-decimal space-y-4 pl-5 text-[15px] leading-relaxed text-fg-2">{doc.body.map((b) => <li key={b}>{b}</li>)}</ol>
    </div>
  );
}

export function generateStaticParams() { return Object.keys(DOCS).map((slug) => ({ slug })); }
