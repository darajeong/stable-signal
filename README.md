# Stable Signal — High-Fidelity Interactive Prototype

> 당신의 경험을, 기업이 원하는 언어로. · 지원하기 전에, 먼저 일해보세요.

관심 직무의 신규·변경 채용공고를 감지하고, 경력기술서·지원 이력·기업 자료·변경 전후 공고를 근거로 개인 맞춤 지원 전략을 준비하는 AI 커리어 매니저의 **프런트엔드 프로토타입**입니다.
외부 API·API 키 없이 모든 주요 사용자 경험을 체험할 수 있고, `services/` 인터페이스만 교체하면 실제 백엔드(LangGraph, OpenDART 등)로 이어집니다.

> ⚠️ 실제 기업명을 사용하지만 **모든 채용공고·재무·공시·조직문화 데이터는 데모용 가상 데이터**입니다. 실제 지원·이메일 발송·결제는 일어나지 않습니다.

## 실행

```bash
npm install
cp .env.example .env.local   # 선택
npm run dev                  # http://localhost:3000
npm run build && npm start   # 프로덕션
npm test                     # 엔진·데이터·분석 단위 테스트 (vitest)
```

요구사항: Node.js 20.9 이상 (개발 환경 Node 22에서 검증). 첫 화면에서 **게스트로 서비스 체험하기**를 누르면 데모 사용자 정다라(가상)로 시작합니다.

## 기술 스택

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript · Tailwind CSS v4 · Radix UI 기반 shadcn 스타일 컴포넌트 · Lucide · Recharts · Zustand(persist) · TanStack Query · React Hook Form + Zod · Tiptap 3 · dnd-kit · date-fns · docx · jsPDF + html2canvas-pro · pdfjs-dist · idb-keyval · cmdk · sonner · Pretendard Variable(로컬 폰트)

> `motion` 패키지는 설치되어 있지만, 인터랙션은 150~250ms CSS 트랜지션으로 구현했습니다(번들 절약). 필요하면 바로 쓸 수 있습니다.

## 폴더 구조

```text
src/
├── app/
│   ├── (marketing)/      랜딩 · 로그인 · 요금제 · 약관
│   ├── onboarding/       4단계 온보딩
│   └── (app)/            앱 셸(사이드바·헤더·AI 패널·모바일 내비) 아래 전체 메뉴
├── components/
│   ├── ui/               Button · Badge · Card · Dialog · Sheet · Tabs · Switch · TagInput …
│   ├── layout/           AppShell · Sidebar · Header · AIPanel · CommandPalette(⌘K) · Marketing
│   ├── brand/            로고 SVG · 시그(Sig) 캐릭터 · 타로 카드 일러스트
│   ├── agents/           RunView(에이전트 실행 과정) · 승인 액션
│   ├── charts/           ChartCard(차트/표 전환·CSV) · 툴팁 · 검증된 팔레트
│   ├── companies/ jobs/ dashboard/ editor/
├── features/
│   ├── agent/            engine.ts(ACTION/SILENT/HOLD) · seed.ts · scenarios.ts(S01–S07)
│   ├── analysis.ts       JD 파싱 · 직무 분석 · 적합도 매칭
│   ├── resume.ts         경력기술서 생성·문장 단위 수정안·적용
│   ├── cover-letter.ts interview.ts personality.ts report.ts ai-chat.ts
├── services/
│   ├── interfaces/       JobService · CareerService · CompanyService · DartService · InterviewService …
│   ├── mock/             Mock 구현 (지연 시뮬레이션 포함)
│   └── api/              실제 API 구현체 자리 (NEXT_PUBLIC_DATA_MODE=api)
├── mocks/                기업 12 · 공고 36 · 사용자 3 · 프로젝트 · 공시 41 · 질문 57 · 타로 12 …
├── stores/               ui.ts · data.ts (사용자별 분리 저장)
├── types/ lib/ tests/
docs/                     PRD · 체크리스트 · QA 리포트 · 백엔드 가이드 · 라우트 목록
```

## 데이터와 상태

- **사용자별 분리**: `useData().byUser[userId]`에 프로필·프로젝트·지원 건·승인 요청·발송함·실행 기록을 따로 저장합니다(localStorage `ss-data-v1`). 업로드한 원본 파일은 IndexedDB에 저장합니다.
- **시드는 엔진 재생으로 생성**: 최초 실행 시 과거 공고 이벤트 30여 건을 실제 판단 엔진에 순서대로 흘려 보내 홈의 "AI가 준비한 작업", 처리 기록, 알림을 만듭니다. 하드코딩된 결과가 없습니다.
- **재무 Mock 데이터 정합성**: 매출−원가=매출총이익, −판관비=영업이익, 자산=부채+자본, 사업부 합계=매출, 분기 합계=연간이 테스트로 보장됩니다.

## 핵심 시나리오 빠르게 보기

1. `/` → 예시 공고 칩 클릭 → 에이전트 진행 화면 → 11개 탭 분석 결과
2. `/dashboard` → LG전자 행 `승인` → `/outbox`에 1건 (다시 눌러도 1건)
3. `/applications/app-dara-lg-tvod` → 공고 변경 배너 → `수정안 비교` → 문장별 적용/거절 → `문서에 반영` → 내보내기(PDF·Word)
4. `/demo` → `필수 시나리오 전체 실행` → 7/7 성공 / 자유 이벤트 발생기로 정정 공고 보내기
5. `/applications` 칸반에서 카드를 `서류 합격`으로 끌기 → 면접 패키지 승인 요청 생성

자세한 내용은 `docs/` 폴더를 참고하세요.

## 브라우저 스모크 테스트 (선택)

`scripts/smoke_routes.py`, `scripts/smoke_flows.py`는 Playwright(Python)로 전체 라우트 렌더링과 주요 흐름을 점검합니다. dev 서버를 `3100` 포트로 띄운 뒤 실행하세요 (`executable_path`는 환경에 맞게 수정).
