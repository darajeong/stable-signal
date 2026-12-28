/**
 * 화면 → 파이썬 백엔드 중계 (노션 12/17 다라 '사이트 → 백엔드 연결').
 *
 * 브라우저는 백엔드 주소를 모른다. 이 Route Handler(서버)가 BACKEND_URL로 그대로 넘기고 응답을 돌려준다.
 * - 서버에서 부르므로 CORS 설정이 필요 없다.
 * - BACKEND_URL은 서버 환경변수다(NEXT_PUBLIC_ 붙이지 않기). 개발 중에는 비워 두면 http://localhost:8000.
 * - 게스트 세션은 브라우저가 Authorization: Bearer <session_id>로 보내고, 여기서는 그대로 전달만 한다.
 * - 팀 시연 키(X-Demo-Key)도 그대로 전달만 한다. 백엔드가 DEMO_KEY와 맞을 때만 슬랙 시연 채널에 알린다.
 * - 백엔드 API.md에 있는 주소만 통과시킨다. 그 밖의 경로는 404.
 * - 실행 진행 기록(runs/{id}/stream, SSE)은 받은 만큼 바로 흘려보낸다. 백엔드가 50초 안에 닫고, 화면(EventSource)이
 *   Last-Event-ID로 이어서 다시 연결한다.
 * - 운세 생성, 내 자료 RAG, 화면의 AI 기능, 알림 메일 확인은 55초, 나머지는 25초까지 기다린다. Render 무료 서버는 잠에서 깨는 데 1분쯤 걸려서, 그동안은 502를 돌려주고
 *   화면(src/features/backend/client.ts wakeBackend)이 '서버 깨우는 중'을 띄우고 다시 부른다.
 *
 * - 내 노션 실제 자료(private/*, R1)는 로컬 개발(next dev)에서만 통과시킨다. 배포 사이트에서는 백엔드에 닿기 전에 404.
 *
 * 예) POST /api/backend/events → POST {BACKEND_URL}/events
 */
import type { NextRequest } from "next/server";

export const maxDuration = 60;

const ALLOWED = [
  /^health$/,
  /^sessions$/,
  /^sessions\/account$/, // 로그인: Supabase 토큰 → 24시간짜리 열쇠. DELETE는 로그아웃
  /^account$/,
  /^account\/consent$/,
  /^careers$/,
  /^careers\/[\w.-]{1,80}$/,
  /^applications\/add$/,
  /^fortune$/,
  /^rag\/(match|ask)$/, // 나와의 적합도 · AI 매니저 (backend/app/career_rag.py)
  /^ai\/[a-z]{1,20}$/, // 화면의 AI 기능 (backend/app/site_ai.py)
  /^dart\/([a-z]{1,20}|\d{8})(\/finance)?$/, // 기업 분석: 금융감독원 DART (backend/app/dart.py). dart/search는 회사 찾기
  /^state$/,
  /^events$/,
  /^slack\/check$/, // 시연 키와 슬랙 설정 확인 (backend/app/notify.py)
  /^slack\/(link|test)$/, // 내 슬랙 연결과 시험 알림 (backend/app/my_slack.py)
  /^my\/career$/, // 내 경험을 계정에 저장 (backend/app/my_career.py)
  /^notion\/(link|read|pages|write)$/, // 내 노션 연결, 읽기, 새 페이지 넣기 (backend/app/my_notion.py)
  /^alerts$/, // 매일 아침 자동 알림 (backend/app/daily.py). alerts/run은 GitHub Actions가 백엔드를 직접 부른다
  /^alerts\/(watch|now)$/,
  /^alerts\/watch\/[\w-]{8,64}$/,
  /^connections$/, // 구글·슬랙 연결과 예약 알림 (backend/app/reminders.py). reminders/run은 GitHub Actions가 직접 부른다
  /^google$/,
  /^google\/(start|connect|send)$/, // send: 인사팀에 보내는 메일을 본인 Gmail에서 보내기
  /^calendar$/, // 홈 캘린더와 구글 캘린더 (backend/app/google_link.py)
  /^calendar\/[\w-]{5,200}$/,
  /^mails$/, // 채용 사이트 알림 메일 (backend/app/alert_mails.py)
  /^mails\/check$/,
  /^mails\/naver$/, // 네이버 메일 연결 (backend/app/naver_mail.py)
  /^mails\/profile$/, // 메일 속 공고에서 하나 고르기 (backend/app/mail_pick.py)
  /^mails\/apply$/, // 지원한 회사가 보낸 메일 (backend/app/apply_mails.py)
  /^mails\/picks\/[0-9a-f-]{36}(\/slack)?$/,
  /^models$/, // 고를 수 있는 모델 (backend/app/models.py)
  /^reminders$/,
  /^reminders\/parse$/,
  /^reminders\/[0-9a-f-]{36}$/,
  /^memories$/, // 시그의 기억 (backend/app/store.py memories)
  /^memories\/[0-9a-f-]{36}$/,
  /^applications$/,
  /^outbox$/,
  /^reset$/,
  /^runs\/[\w-]+$/,
  /^runs\/[\w-]+\/decision$/,
  /^runs\/[\w-]+\/stream$/,
  /^postings\/[\w-]+$/,
];

// 로컬 전용 (튜터 규칙: 실제 경력 자료는 로컬에서만). 배포(production)에서는 막는다.
const LOCAL_ONLY = [/^private\/notes$/, /^private\/notes\/[\w-]+$/, /^private\/ask$/, /^private\/hidden$/];
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

function isLoopbackBackend(base: string | null): boolean {
  try {
    const url = new URL(base ?? "");
    return ["http:", "https:"].includes(url.protocol) && LOOPBACK.has(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function backendUrl(): string | null {
  const url = process.env.BACKEND_URL?.trim();
  if (url) return url.replace(/\/+$/, "");
  return process.env.NODE_ENV === "production" ? null : "http://localhost:8000";
}

async function forward(request: NextRequest, path: string[]): Promise<Response> {
  const joined = path.join("/");
  const localOnly = LOCAL_ONLY.some((re) => re.test(joined));
  const base = backendUrl();
  if (localOnly && (process.env.NODE_ENV !== "development" ||
    !LOOPBACK.has(request.nextUrl.hostname) || !isLoopbackBackend(base))) {
    return Response.json({ detail: "내 노션 자료는 로컬에서만 볼 수 있어요." }, { status: 404 });
  }
  if (!localOnly && !ALLOWED.some((re) => re.test(joined))) {
    return Response.json({ detail: "없는 주소입니다." }, { status: 404 });
  }
  if (!base) {
    return Response.json({ detail: "백엔드 주소(BACKEND_URL)가 설정되지 않았어요." }, { status: 503 });
  }

  const headers: Record<string, string> = { "content-type": "application/json" };
  const auth = request.headers.get("authorization");
  if (auth) headers.authorization = auth;
  const demoKey = request.headers.get("x-demo-key");
  if (demoKey) headers["x-demo-key"] = demoKey;
  for (const name of ["x-effort", "x-tone", "x-style"]) {
    const value = request.headers.get(name);
    if (value) headers[name] = value;
  }
  const lastEventId = request.headers.get("last-event-id");
  if (lastEventId) headers["last-event-id"] = lastEventId;
  const stream = /^runs\/[\w-]+\/stream$/.test(joined);

  try {
    const response = await fetch(`${base}/${joined}${request.nextUrl.search}`, {
      method: request.method,
      headers,
      body: request.method === "GET" || request.method === "DELETE" ? undefined : await request.text(),
      cache: "no-store",
      redirect: localOnly ? "error" : "follow",
      signal: AbortSignal.timeout(joined === "fortune" || joined.startsWith("rag/") || joined.startsWith("ai/") || joined === "notion/read" || joined === "notion/write" || joined === "reminders/parse" || joined === "mails/check" || stream ? 55_000 : 25_000),
    });
    if (stream && response.ok && response.body) {
      return new Response(response.body, {
        status: 200,
        headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no" },
      });
    }
    if (joined === "health" && response.status === 503) {
      return Response.json({ detail: "서버 준비 중" }, { status: 502 });
    }
    return new Response(await response.text(), {
      status: response.status,
      headers: { "content-type": response.headers.get("content-type") ?? "application/json", ...(localOnly ? { "cache-control": "no-store" } : {}) },
    });
  } catch {
    return Response.json({ detail: "백엔드에 연결하지 못했어요. 서버가 켜져 있는지 확인해 주세요." }, { status: 502 });
  }
}

type Ctx = { params: Promise<{ path: string[] }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  return forward(request, (await params).path);
}

export async function POST(request: NextRequest, { params }: Ctx) {
  return forward(request, (await params).path);
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  return forward(request, (await params).path);
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  return forward(request, (await params).path);
}
