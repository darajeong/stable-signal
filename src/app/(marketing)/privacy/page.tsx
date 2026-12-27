/**
 * 개인정보처리방침 (다라 12/18 로그인, 형준 리뷰 반영). 구글 로그인 앱 게시에 필요하다.
 * 받는 정보·저장하는 정보·처리 위탁과 국외 이전·보관 기간·삭제 요청·브라우저 저장소·LangSmith 동의를 적는다.
 * 코드가 바뀌면(받는 정보, 쓰는 외부 서비스) 이 페이지도 같이 고친다.
 */
import type { Metadata } from "next";
import { PROJECT_CONTACT_EMAIL } from "@/lib/contact";
import { WorkspaceReturn } from "@/components/layout/workspace-return";

export const metadata: Metadata = { title: "개인정보처리방침" };

const EFFECTIVE = "2026년 12월 28일";
/** 메일 읽기를 켠 사람의 메일을 여는 곳 (backend/app/alert_mails.py의 SITES) */
const MAIL_SITES = "사람인·잡코리아·원티드·인크루트·리멤버·잡플래닛·링크드인·캐치";

const PROCESSORS: [string, string, string][] = [
  ["Supabase, Inc. (미국 회사, 서버 싱가포르)", "로그인(구글·카카오·깃허브)과 데이터베이스", "로그인 계정 정보, 경력 문서, 지원 기록, 실행 결과"],
  ["Render Services, Inc. (미국 회사, 서버 싱가포르)", "백엔드 서버 운영", "서버로 보낸 요청 전부(경력 문서, 실행 결과 포함)"],
  ["Vercel Inc. (미국)", "웹 화면 운영", "화면 요청과 백엔드로 넘기는 요청"],
  ["OpenAI, L.L.C. (미국)", "결과물을 만드는 AI 모델 API", `실행할 때 필요한 경력 문단, 공고 원문, 지원 상태, 운세 풀이용 사주 간지, AI 기능을 쓸 때의 내 프로필(학력·자격증·활동·교육 과정·강점·다닌 회사 포함)·경력기술서·자기소개서·면접 답변·올린 자료 본문·직접 넣은 노션 페이지와 깃허브 공개 저장소의 글과 코드, 홈의 오늘 할 일 제목. 메일 읽기를 켠 사람은 ${MAIL_SITES} 알림 메일의 제목과 본문(이메일·휴대전화 번호·'○○○님'을 가린 뒤). 공고 고르기를 켠 사람은 맡긴 경력 요약. 새 공고·재도전 알림을 슬랙으로 받는 사람은 희망 직무, 경력 연수, 지난 지원의 결과 사유`],
  ["Google LLC (미국) · Gmail, Google Calendar", `직접 연결한 사람만: 예약한 알림을 본인 메일과 본인 캘린더로 보내기, 홈 캘린더에 본인 일정을 함께 보여 주기, 홈에서 고른 일정을 본인 캘린더에 넣기. 메일 읽기를 따로 켠 사람만: ${MAIL_SITES}에서 보낸 알림 메일에서 공고 소식 찾기`, "구글 이메일 주소, 예약한 알림의 할 일과 시각, 구글에 넣은 일정의 제목·시각·메모. 구글 캘린더에서 읽은 일정은 제목과 시각만 화면에 보여 주고, 서버에 저장하거나 AI로 보내지 않습니다. 메일을 읽는 권한은 메일 읽기를 켤 때만 받아요. 켜면 위에 적은 채용 사이트에서 보낸 메일만 열고, 골라낸 소식(회사, 공고 제목, 달라진 점, 공고 주소)과 메일 번호·받은 때만 저장합니다. 연결용 토큰은 암호화해 보관하고 연결을 끊으면 지웁니다"],
  ["Slack Technologies, LLC (미국)", "내 슬랙을 직접 연결한 사람만: 메일에서 고른 공고, 저절로 오는 알림(바뀐 공고, 마감, 면접, 새 공고, 재도전, 서류 합격, 지원 준비 완료), 예약한 알림을 본인 슬랙으로 보내기", "고른 공고(회사, 제목, 지역·경력·마감), 고른 이유와 근거가 된 내 경험 이름, 메일 속 다른 공고와 뺀 이유, 지원하거나 맡긴 공고의 회사·제목·달라진 점·마감일·면접일, 재도전 전략 한 줄, 예약한 알림의 할 일과 시각. 슬랙 주소(웹훅)는 암호화해 보관하고 연결을 끊으면 지웁니다"],
  ["Notion Labs, Inc. (미국)", "내 노션을 직접 연결한 사람만: 본인이 허락한 노션 페이지 읽기, ‘노션에 넣기’를 눌렀을 때 내 문서를 새 페이지로 만들기", "직접 붙여넣은 노션 토큰, 읽을 페이지 주소, 노션에 넣기를 누른 경력기술서 내용"],
  ["GitHub, Inc. (미국)", "깃허브 링크를 넣었을 때만: 공개 저장소의 소개글, 문서, 코드, 작업 기록 읽기(브라우저에서 바로 읽고, 내 경험을 열 때 바뀐 저장소만 다시 읽어요)", "넣은 깃허브 주소, IP 주소"],
  ["LangChain, Inc. (미국) · LangSmith", "에이전트 실행 기록(개발·개선용)", "동의하면 실행 입력·출력 전부, 동의하지 않으면 계정 id·단계 이름·걸린 시간·토큰 수·오류 종류만"],
];

function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mt-10 scroll-mt-24">
      <h2 className="text-[19px] font-bold tracking-[-0.02em]">{title}</h2>
      <div className="mt-3 space-y-2 text-[15px] leading-relaxed text-fg-2">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-[760px] px-5 py-20">
      <h1 className="text-[32px] font-bold tracking-[-0.03em]">개인정보처리방침</h1>
      <p className="mt-3 text-[14px] text-muted">시행일: {EFFECTIVE}</p>
      <p className="mt-6 text-[15px] leading-relaxed text-fg-2">
        Stable Signal은 STABLE 팀(정다라, 안형준)이 교육 과정 프로젝트로 만든 비상업 서비스예요.
        이 방침은 로그인해서 쓸 때 어떤 정보를 받고, 어디에 두고, 언제 지우는지 알려 드려요.
        로그인하지 않은 게스트 체험은 예제 사용자 자료만 쓰고 개인정보를 받지 않아요.
      </p>

      <Section title="1. 받는 정보">
        <ul className="list-disc space-y-1 pl-5">
          <li><b className="font-medium text-fg">로그인할 때</b>(Supabase Auth가 자동으로 저장): 계정 id, 로그인 제공자 이름(구글·카카오·깃허브), 이메일(카카오는 선택 동의), 이름·닉네임, 프로필 사진 주소(카카오는 선택 동의), 가입·마지막 로그인 시각</li>
          <li><b className="font-medium text-fg">서비스를 쓸 때</b>: 예전에 직접 넣은 경력 문서(지금은 새로 받지 않아요), 관심 공고와 지원 상태, 에이전트 실행 결과(판단, 결과물, 보낸 기록), 시그에게 남긴 부탁, 실행 기록 저장 동의 여부</li>
          <li><b className="font-medium text-fg">메일 읽기를 켰을 때만</b>: 매일 아침(공고 고르기를 켰으면 아침 8시부터 밤 11시까지 수시로, 그리고 홈이나 환경설정을 열거나 &lsquo;지금 확인&rsquo;을 누를 때) 내 Gmail에서 {MAIL_SITES}에서 보낸 메일을 찾아 공고 소식을 골라요. 처음에는 최근 7일, 그 뒤에는 새로 온 메일만 봐요. 메일의 제목과 본문은 저장하지 않고, 골라낸 회사·공고 제목·달라진 점·지역·경력·마감·주요 업무·공고 주소를 60일 동안 저장해요. 홈이 바로 뜨게 지난번에 본 목록을 이 브라우저에도 두고, 로그아웃하면 지워요. 메일 내용은 이 기능에만 쓰고, 광고나 AI 모델 학습에 쓰지 않아요. 환경설정 &gt; 알림에서 언제든 끌 수 있고, 끄면 저장한 소식을 바로 지워요.</li>
          <li><b className="font-medium text-fg">공고 고르기를 켰을 때만</b>: 메일 속 공고와 비교하려고 경력 요약(희망 직무·지역·근무 형태, 총 경력 연수, 보유 기술, 경험 이름과 내용 800자까지)을 받아 암호화해 저장해요. 이름, 연락처, 연봉, 다닌 회사 이름 칸은 받지 않아요. 고른 공고와 이유는 60일 동안 저장해요. 고르기나 메일 읽기를 끄거나 구글 연결을 끊으면 경력 요약과 고른 결과를 바로 지워요.</li>
          <li><b className="font-medium text-fg">내 슬랙을 연결했을 때만</b>: 직접 붙여넣은 슬랙 주소(웹훅)를 암호화해 저장하고, 그 주소로 내 알림만 보내요. 저절로 오는 알림도 켜면 희망 직무, 경력 연수, 지원 마감일, 면접 날짜, 지난 지원의 결과 사유, 고른 알림 종류를 서버에 저장해요. &lsquo;슬랙으로 받기&rsquo;를 끄거나 30일 동안 사이트를 열지 않으면 지우고, 보낸 알림의 기록은 60일 뒤에 지워요. 환경설정 &gt; 알림에서 슬랙 연결을 끊으면 주소와 이 정보, 기록을 모두 바로 지워요.</li>
          <li><b className="font-medium text-fg">내 노션을 연결했을 때만</b>: 직접 붙여넣은 노션 토큰과 워크스페이스 이름을 저장해요. 토큰은 암호화해요. 노션 링크를 넣었을 때와 내 경험을 열어 바뀐 것이 있는지 볼 때 허락한 페이지와 그 하위 페이지의 글만 읽고, 사람·이메일·전화번호·파일 칸은 빼고 가져와요. 읽은 글은 우리 서버에 저장하지 않고 이 브라우저에만 둬요. ‘노션에 넣기’를 누르면 그때만 경력기술서를 고른 페이지 아래에 새 페이지로 만들고, 노션에 있던 글은 고치거나 지우지 않아요. &lsquo;연결 끊기&rsquo;를 누르면 토큰을 바로 지워요.</li>
          <li><b className="font-medium text-fg">접속 기록</b>: Supabase 로그인 기록과 서버(Render) 로그에 IP 주소와 접속 시각이 남아요.</li>
          <li>운세 기능에 넣는 생년월일·태어난 시간은 저장하지 않고, AI 모델과 실행 기록 도구에도 보내지 않아요. 생년월일로 계산한 사주 간지(년·월·일·시주)는 풀이를 위해 AI 모델에 보내요.</li>
        </ul>
      </Section>

      <Section title="2. 쓰는 목적">
        <ul className="list-disc space-y-1 pl-5">
          <li>로그인과 내 자료를 내 계정으로만 구분하기</li>
          <li>관심 공고가 바뀌었을 때 내 경력을 근거로 판단하고 결과물(지원 전략서, 면접 준비 자료 등)을 만들기. 시그에게 맡긴 실제 공고는 마지막으로 판단한 날부터 60일 동안 매일 아침 서버가 스스로 다시 읽고, 바뀌었으면 버튼을 누르지 않아도 판단해요. 만든 글은 승인하기 전에는 보내지 않아요.</li>
          <li>동의한 경우에만: 실행 기록을 보고 시그가 일하는 과정을 고치고 다듬기</li>
        </ul>
        <p>광고, 판매, 다른 사람에게 제공하는 데는 쓰지 않아요.</p>
      </Section>

      <Section title="3. 처리 위탁과 국외 이전">
        <p>서비스를 운영하려고 아래 회사의 서비스를 써요. 모두 미국 회사이고, 정보가 싱가포르·미국 서버로 옮겨져 저장·처리될 수 있어요. 옮기는 때는 로그인하거나 기능을 쓸 때, 그리고 시그에게 맡긴 실제 공고가 바뀐 것을 아침에 서버가 알아챘을 때이고, 인터넷(암호화된 연결)으로 보내요.</p>
        <p><b className="font-medium text-fg">경력 문서 내용은 결과물을 만들 때 AI 모델 API(OpenAI)로 보내져요.</b> 화면의 AI 기능(공고 분석, 지원서, 자료 읽기, 모의 면접)도 그 화면에 필요한 글을 보내고, 우리 서버에는 저장하지 않아요. 올린 자료의 전화번호·이메일·주민등록번호와 생년월일·성별은 찾아서 가린 뒤 보내요. 내 프로필에 적은 경력기술서용 생년월일과 성별은 보내지 않아요. OpenAI는 API로 받은 내용을 기본적으로 모델 학습에 쓰지 않는다고 밝히고 있어요.</p>
        <div className="mt-3 overflow-x-auto rounded-[12px] border border-border">
          <table className="w-full min-w-[560px] text-left text-[13px]">
            <thead className="bg-surface-2 text-fg"><tr><th className="px-3 py-2 font-semibold">회사 (나라)</th><th className="px-3 py-2 font-semibold">맡기는 일</th><th className="px-3 py-2 font-semibold">옮겨지는 정보</th></tr></thead>
            <tbody>{PROCESSORS.map(([who, job, what]) => (
              <tr key={who} className="border-t border-border align-top"><td className="px-3 py-2 font-medium text-fg">{who}</td><td className="px-3 py-2">{job}</td><td className="px-3 py-2">{what}</td></tr>
            ))}</tbody>
          </table>
        </div>
        <p className="text-[13px] text-muted">팀 시연 키를 넣은 팀원의 브라우저에서만 팀 슬랙 채널(Slack Technologies, 미국)에 새 공고·지원 준비·서류 합격·마감·면접 소식과 시그에게 부탁한 알림이 가요. 경력 내용은 넣지 않고, 일반 사용자의 소식은 팀 채널로 보내지 않아요. 내 슬랙을 연결한 사람의 알림은 본인 슬랙으로만 가요. 팀 채널로 매일 아침 스스로 알리기 위해 그 브라우저에 적힌 이름(성 제외), 희망 직무, 경력 연수, 지원 마감일, 면접일, 지난 지원의 결과 사유, 고른 알림 종류를 서버에 저장하고, 30일 동안 사이트를 열지 않거나 환경설정 › 알림에서 슬랙 알림을 끄면 지워요.</p>
      </Section>

      <Section title="4. 실행 기록 저장 동의 (LangSmith)">
        <p>처음 로그인할 때 동의를 물어요. 고르지 않으면 &lsquo;동의 안 함&rsquo;이에요.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>동의하면 입력한 경력 문장과 만든 결과물까지 기록돼요. 팀원(개발자 2명)이 서비스를 고칠 때만 봐요.</li>
          <li>동의하지 않으면 입력·결과·오류 문장은 가리고 계정 id와 실행 단계·걸린 시간·토큰 수만 남아요.</li>
          <li>환경설정 &gt; 개인정보에서 언제든 철회할 수 있어요. 바꾼 뒤 실행부터 적용돼요.</li>
        </ul>
      </Section>

      <Section id="keep" title="5. 보관 기간과 파기">
        <p>로그인 계정, 경력 문서, 지원 기록, 실행 결과, 실행 기록은 <b className="font-medium text-fg">계정을 지울 때까지</b> 보관해요. 메일 소식처럼 1번에 기간을 따로 적은 것은 그 기간이 지나면 먼저 지워요. 서비스를 끝내게 되면 미리 알리고 모두 지워요.</p>
        <p className="rounded-[12px] bg-surface-2 px-4 py-3 text-[14px]"><b className="font-medium text-fg">2026년 12월 28일에 바뀌었어요.</b> 전에는 모든 정보를 2027년 1월 23일까지 지우겠다고 안내했는데, 서비스를 계속 운영하게 되어 그날 지우지 않아요. 계속 보관하는 것을 원하지 않으면 아래의 계정 전체 삭제를 누르세요. 바로 지워요. 연락처로 알려 주시면 7일 안에 지워 드려요.</p>
        <p>환경설정 &gt; 개인정보의 <b className="font-medium text-fg">계정 전체 삭제</b>로 언제든 직접 지울 수 있어요. 누르면 우리 서버의 자료와 로그인 계정, 구글·슬랙·노션 연결, 그 브라우저에 저장된 내 자료를 바로 지우고 모든 기기에서 로그아웃해요. LangSmith 기록은 삭제를 바로 요청하고, 실제로 지워지기까지 몇 시간 걸려요. 자동으로 지우지 못한 것이 있으면 화면에 알려 드리고, 아래 연락처로 알려 주시면 7일 안에 지워요.</p>
        <p>이미 받은 메일과 슬랙 메시지, 내 구글 캘린더에 넣은 일정, 다른 기기의 브라우저에 저장된 자료는 함께 지워지지 않아요. 서버 접속 기록(IP 주소, 시각)은 각 회사의 기록 보관 기간이 끝나면 없어져요.</p>
      </Section>

      <Section title="6. 브라우저에 저장하는 것">
        <p>로그인 상태(Supabase 로그인 정보, 우리 서버 세션 id, 계정 id·이메일)는 쓰는 브라우저의 저장소(localStorage)에 보관해요. 광고·추적 쿠키는 쓰지 않아요. 로그아웃하면 이 브라우저의 로그인 정보를 지우고, 우리 서버의 로그인도 바로 끝내요. 로그아웃하지 않아도 서버의 로그인은 24시간마다 다시 확인해요.</p>
      </Section>

      <Section title="7. 내 권리">
        <p>내 정보를 보거나, 고치거나, 지우거나, 처리를 멈추게 요청할 수 있어요. 내보내기와 계정 전체 삭제는 환경설정 &gt; 개인정보에서 바로 할 수 있고, 그 밖의 요청은 아래 연락처로 보내 주세요.</p>
      </Section>

      <Section title="8. 연락처">
        <p>개인정보 담당: 정다라(STABLE 팀) · <a href={`mailto:${PROJECT_CONTACT_EMAIL}`} className="text-primary hover:underline">{PROJECT_CONTACT_EMAIL}</a></p>
        <p>방침이 바뀌면 이 페이지에 시행일과 함께 알려 드려요.</p>
      </Section>

      <p className="mt-12 text-[13px] text-muted"><WorkspaceReturn /></p>
    </div>
  );
}
