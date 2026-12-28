# 전체 메뉴 및 라우트 목록

| 대메뉴 | 하위 메뉴 | URL | 구현 |
|---|---|---|---|
| 랜딩페이지 | 서비스 소개 | `/` | 정상 |
| 로그인 | 회원가입 및 로그인 | `/login` | 시뮬레이션 인증 |
| 온보딩 | 기본 정보 설정 | `/onboarding` | 정상 (이름과 현재 상태 2단계, 건너뛰기 가능. 마치면 기능 안내 창이 열린다) |
| 홈 | 대시보드 | `/dashboard` | 정상 |
| MY 커리어 | 내 프로필 | `/career/profile` | 정상 (RHF + Zod) |
| MY 커리어 | 자료 등록 | `/career/documents` | 정상 (PDF·텍스트 본문 추출은 실제, 그 외는 시뮬레이션) |
| MY 커리어 | 프로젝트 보관함 | `/career/projects` | 정상 |
| MY 커리어 | 강점과 약점 | `/career/personality` | 규칙 기반 분석 |
| MY 커리어 | 추천 직무 | `/career/recommendations` | 정상 |
| 직무 탐색 | 공고 검색 | `/jobs` | 정상 (실제 공고가 먼저, 예시 공고는 `/jobs?tab=mock`. `?reco=1`이면 내 추천 직무만) |
| 직무 탐색 | 공고 분석 | `/jobs/analyze` | 정상 (JD 텍스트 파싱 실제, URL 수집은 미연결 안내. PDF는 쪽마다 글자인지 그림인지 보고, 그림인 쪽만 AI가 읽음) |
| 직무 탐색 | 직무 체험 | `/jobs/[id]/preview` | 정상 (AI 추론 표시) |
| 직무 탐색 | 적합도 분석 | `/jobs/[id]/match` | 정상 |
| 기업 분석 | 기업 검색 | `/companies` | 정상 (12개 밖의 회사는 DART에서 이름으로 찾기, `?q=`) |
| 기업 분석 | 기업 상세 | `/companies/[id]` | 정상 (`id`는 12개 이름표나 DART 고유번호 8자리. 최대 11개 탭, DART에 자료가 없는 탭은 뺌) |
| 기업 분석 | 재무 분석 | `/companies/[id]/finance` | 정상 |
| 기업 분석 | 공시 분석 | `/companies/[id]/disclosures` | 정상 (금융감독원 DART) |
| 기업 분석 | 심층 리포트 | `/companies/[id]/report` | 정상 (PDF 실제 다운로드, Notion 모의) |
| 지원서 스튜디오 | 문서 홈 | `/studio` | 정상 |
| 지원서 스튜디오 | 경력기술서 | `/studio/resume/write` | 정상 (한 화면: 공고 넣고 맞춰 쓰기, 문서에서 바로 고치기, PDF·Word·노션) |
| 지원서 스튜디오 | 문서 보관함에 저장한 경력기술서 열기 | `/studio/resume?doc=` | 정상. 저장한 문서가 없으면 경력기술서로 이동 |
| 지원서 스튜디오 | 자기소개서 | `/studio/cover-letter` | 규칙 기반 생성 |
| 지원서 스튜디오 | 소제목 생성 | `/studio/headlines` | 규칙 기반 생성 |
| 지원서 스튜디오 | 문서 보관함 | `/studio/documents` | 정상 |
| 면접 준비 | 면접 홈 | `/interview` | 정상 |
| 면접 준비 | 예상 질문 | `/interview/questions` | 정상 (57개) |
| 면접 준비 | AI 모의 면접 | `/interview/practice` | 텍스트 시뮬레이션 + 브라우저 음성 인식(지원 시) |
| 면접 준비 | 면접 복기 | `/interview/history` | 정상 |
| 지원 관리 | 지원 현황 | `/applications` | 정상 (칸반·리스트·캘린더) |
| 지원 관리 | 공고별 지원 준비 | `/applications/prepare` | 정상 (지원서를 쓰고 있는 공고와, 시그가 메일에서 고른 공고) |
| 지원 관리 | 공고별 지원 준비 › 고른 공고 하나 | `/jobs/mail?pick=…` | 정상 (로그인하고 메일 읽기·공고 고르기를 켠 사람만. 슬랙 단추가 여는 화면) |
| 지원 관리 | 공고별 지원 준비 › 예시 지원 건 | `/applications/[id]` | 정상 (12개 탭) |
| 지원 관리 | 처우 협의 | `/applications/offers` | 정상 (모의 발송) |
| 지원 관리 | 입사 준비 | `/applications/onboarding` | 정상 |
| MY & 설정 | 가치관 탐색 | `/my/values` | 정상 |
| MY & 설정 | 오늘의 면접 운세 | `/my/fortune` | 정상 (재미 콘텐츠) |
| MY & 설정 | 기업 궁합 | `/my/compatibility` | 정상 |
| MY & 설정 | 환경설정 | `/settings` | 정상 (연동은 모의) |
| AI 활동 | 처리 기록 | `/activity` | 정상 |
| AI 활동 | 승인 요청 | `/approvals` | 정상 |
| AI 활동 | (옛 주소) | `/outbox` | 시그 레이더의 승인 대기로 이동. 승인하고 남긴 기록은 요청마다 검토 패널에 있음 |
| 요금제 | 가격 안내 | `/pricing` | 정상 (결제 미연결) |
| 데모 | 이벤트 시뮬레이터 | `/demo` | 정상 |
| 기타 | 약관·개인정보·문의 | `/legal/[slug]` | 정상 |

사이드바의 "직무 체험 / 적합도 분석 / 기업 상세 …" 링크는 대표 데모 대상(LG전자, `lg-tvod`)으로 이동합니다. 다른 기업·공고는 검색·목록에서 들어갑니다.
