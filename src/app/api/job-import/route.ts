/**
 * GET /api/job-import?url=<채용 페이지 주소> → 공개 채용 API에서 공고 본문을 불러온다.
 *
 * - Greenhouse·Lever·Ashby·SmartRecruiters 공개 API만 쓴다(키 필요 없음, 화면 긁기 아님). 지원 주소 판단은 src/features/job-import/parse.ts.
 * - 요청 주소는 parse.ts가 직접 만든다. 사용자가 넣은 주소로 그대로 요청하지 않는다.
 * - 응답: { title, company, location, text, source, url }. 지원하지 않는 주소는 400, 공고가 없으면 404, API 오류는 502.
 */
import { JOB_TEXT_LIMIT, JOB_URL_LIMIT } from "@/features/job-import/input";
import type { NextRequest } from "next/server";
import { apiUrlFor, parseJobUrl, toImportedJob } from "@/features/job-import/parse";

export async function GET(request: NextRequest) {
  const pageUrl = request.nextUrl.searchParams.get("url") ?? "";
  if (pageUrl.length > JOB_URL_LIMIT) return Response.json({ detail: "주소는 2,000자까지 입력할 수 있어요." }, { status: 400 });
  const src = parseJobUrl(pageUrl);
  if (!src) {
    return Response.json({ detail: "Greenhouse·Lever·Ashby·SmartRecruiters 채용 페이지 주소만 불러올 수 있어요." }, { status: 400 });
  }
  try {
    const response = await fetch(apiUrlFor(src), {
      headers: { accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (response.status === 404) {
      return Response.json({ detail: "공고를 찾지 못했어요. 마감됐거나 주소가 다를 수 있어요." }, { status: 404 });
    }
    if (!response.ok) {
      return Response.json({ detail: "채용 사이트가 응답하지 않아요." }, { status: 502 });
    }
    const job = toImportedJob(src, await response.json(), pageUrl);
    if (!job.text.replace(/^\[.*\].*$/m, "").trim()) {
      return Response.json({ detail: "공고 본문이 비어 있어요." }, { status: 404 });
    }
    if (job.text.length > JOB_TEXT_LIMIT) return Response.json({ detail: "공고 본문이 20,000자를 넘어요. 필요한 문단을 복사해 주세요." }, { status: 422 });
    return Response.json(job);
  } catch {
    return Response.json({ detail: "채용 사이트에 연결하지 못했어요." }, { status: 502 });
  }
}
