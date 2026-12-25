import { describe, expect, it } from "vitest";
import type { BackendRun, BackendState, RealPosting } from "@/features/backend/client";
import { checkedAt, realPostingOf, realRunOf, runTitle, watchedOf } from "@/features/backend/real-postings";

const posting: RealPosting = { job_id: "R-1", version: 2, event_id: "R-1-v2", source: "real", company: "쿠팡", title: "분석가", url: "https://www.coupang.jobs/kr/jobs/7/?gh_jid=7", received_at: "", status: "작성 중" };
const run = (id: string, job_id: string, reason_code: string) => ({ id, job_id, event_id: `${job_id}-v1`, result: { decision: { reason_code } } }) as unknown as BackendRun;
const state = { real_postings: [posting], runs: [run("c", "R-1", "DUPLICATE_EVENT"), run("b", "JOB-010", "x"), run("a", "R-1", "MATERIAL_CHANGE")] } as unknown as BackendState;

describe("실제 공고 맡기기", () => {
  it("주소 모양이 달라도 보드와 번호가 같으면 같은 공고다", () => {
    expect(realPostingOf(state, "https://boards.greenhouse.io/coupang/jobs/7?gh_src=x")).toBe(posting);
    expect(realPostingOf(state, "https://boards.greenhouse.io/coupang/jobs/8")).toBeUndefined();
    expect(realPostingOf(state, "https://www.saramin.co.kr/1")).toBeUndefined();
  });
  it("같은 버전을 다시 보내 조용히 넘어간 기록 대신 판단한 기록을 보여 준다", () => {
    expect(realRunOf(state, posting)?.id).toBe("a");
    expect(realRunOf(state, undefined)).toBeUndefined();
  });
  it("실행 이름은 회사와 공고 제목이고, 옛 서버(목록 없음)에서는 번호다", () => {
    expect(runTitle(state, state.runs[0])).toBe("쿠팡 · 분석가");
    expect(runTitle(state, state.runs[1])).toBe("LG전자 새 공고가 올라왔어요");
    expect(runTitle({ runs: [] } as unknown as BackendState, state.runs[0])).toBe("R-1-v1");
  });
});

describe("지켜보는 공고", () => {
  const now = new Date("2026-12-26T00:00:00Z");
  const judged = (status: string, result: object = {}, version = 2, created_at = "2026-12-24T23:03:00Z") => ({ id: "x", job_id: "R-1", version, status, result, created_at }) as unknown as BackendRun;
  const bare = { decision: { action: "HOLD", reason_code: "NO_CAREER", reason: "저장된 경력이 없어요." } };
  const changes = [{ kind: "우대 → 필수", before: "SQL", after: "SQL 필수" }, { kind: "필수 추가", before: null, after: "영어" }];
  it.each([
    ["아침에 바뀐 점을 찾아 수정안을 써 뒀다", posting, judged("승인 대기", { changes }), "바뀜", "우대 → 필수: SQL 필수 외 1곳"],
    ["요건이 사라졌으면 사라진 요건을 말한다", posting, judged("승인 대기", { changes: [{ kind: "필수 삭제", before: "영어", after: null }] }), "바뀜", "필수 삭제: 영어"],
    ["처음 맡긴 공고의 수정안", posting, judged("승인 대기"), "승인 대기", "준비한 수정안이 있어요."],
    ["글자만 바뀌어 조용히 넘어갔다", posting, judged("완료", { decision: { action: "SILENT" } }), "그대로", "글이 조금 바뀌었지만 챙길 것은 없어요."],
    ["승인까지 끝났고 그 뒤로 그대로다", posting, judged("발송됨", { changes, decision: { action: "ACTION" } }), "그대로", "바뀐 곳이 없어요."],
    ["사람이 확인할 것이 있다", posting, judged("완료", { decision: { action: "HOLD", reason: "근거가 부족해요." } }), "확인 필요", "근거가 부족해요."],
    ["경력이 없는 계정에도 바뀐 점은 알린다", posting, judged("완료", { ...bare, changes }), "바뀜", "우대 → 필수: SQL 필수 외 1곳"],
    ["일주일이 지난 소식은 내린다", posting, judged("완료", { ...bare, changes }, 2, "2026-12-10T00:00:00Z"), "그대로", "바뀐 곳이 없어요. 바뀌면 여기에 알려 드릴게요."],
    ["새 버전을 아직 판단하지 못했다", posting, judged("발송됨", {}, 1), "확인 필요", "공고가 바뀌었는데 아직 판단하지 못했어요."],
    ["판단하다 실패했다", { ...posting, version: 1 }, judged("실패", {}, 1), "확인 필요", "판단하지 못했어요. 공고를 열어 다시 맡겨 주세요."],
    ["내려간 공고는 다른 무엇보다 먼저 말한다", { ...posting, closed: true }, judged("승인 대기"), "마감", "회사 채용 목록에서 내려갔어요."],
    ["등록만 하고 맡기지 않았다", posting, undefined, "맡기기 전", "공고를 열어 시그에게 맡겨 주세요."],
  ])("%s", (_, p, r, label, note) => expect(watchedOf(p, r, now)).toMatchObject({ label, note }));
  it("승인할 것이 있을 때만 수정안 버튼을 낸다", () => {
    expect(watchedOf(posting, judged("승인 대기", { changes })).waiting).toBe(true);
    expect(watchedOf(posting, judged("거절")).waiting).toBeUndefined();
    expect(watchedOf(posting, judged("완료", { ...bare, changes }), now).waiting).toBeUndefined();
  });
  it("확인한 때는 한국 시간으로, 옛 서버(값 없음)에서는 말하지 않는다", () => {
    expect(checkedAt({ checked_at: "2026-12-24T23:02:10+00:00" })).toBe("12월 25일 오전 8:02");
    expect(checkedAt(posting)).toBeNull();
  });
});
