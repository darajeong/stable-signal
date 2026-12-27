/**
 * GET /api/real-jobs → 회사들이 공개한 한국 근무 공고 목록 (공고 검색 › 실제 공고).
 *
 * 한 시간에 한 번만 새로 읽는다. 그 사이에 여는 사람은 저장해 둔 목록을 바로 받고,
 * 한 시간이 지난 뒤 처음 오는 요청이 있을 때 뒤에서 새로 읽어 바꿔 둔다. 낮에는 GitHub 예약(reminders.yml)이 한 시간마다 부른다.
 */
import { BOARDS } from "@/features/real-jobs/boards";
import { readBoards } from "@/features/real-jobs/read";

export const dynamic = "force-static";
export const revalidate = 3600;
export const maxDuration = 60;

export async function GET() {
  const result = await readBoards();
  // 여러 곳을 못 읽었으면 오류로 끝낸다. 그러면 Next.js가 지난번 목록을 계속 보여 주고 다음에 다시 읽는다.
  // 배포할 때(build)는 지난번 목록이 없으니 읽은 만큼만 쓴다.
  if (result.failed.length > BOARDS.length / 3 && process.env.NEXT_PHASE !== "phase-production-build") throw new Error("채용 목록을 충분히 읽지 못했어요.");
  return Response.json(result);
}
