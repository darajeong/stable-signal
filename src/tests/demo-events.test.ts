import { describe, expect, it } from "vitest";
import events from "../../data/events.json";
import { exampleTitle, MAIN_EXAMPLES, MORE_GROUPS } from "@/features/backend/demo-events";

const ids = (events as { event_id: string }[]).map((e) => e.event_id);

describe("시그 데모 예제 이름", () => {
  it("서버의 모든 예제에 쉬운 이름이 있다", () => {
    expect(ids.filter((id) => exampleTitle(id) === id || /JOB-|사건 \d|U\d/.test(exampleTitle(id)))).toEqual([]);
  });
  it("화면에 보이는 예제는 모두 서버에 있고 겹치지 않는다", () => {
    const shown = [...MAIN_EXAMPLES.map((e) => e.id), ...MORE_GROUPS.flatMap((g) => g.ids)];
    expect(shown.filter((id) => !ids.includes(id))).toEqual([]);
    expect(new Set(shown).size).toBe(shown.length);
  });
  it("서류 합격은 마감·공고 변경 뒤, 면접 전날 앞에 있다", () => {
    const at = (id: string) => MAIN_EXAMPLES.findIndex((e) => e.id === id);
    expect(at("U1-JOB-010-docpass")).toBeGreaterThan(at("U1-JOB-010-deadline"));
    expect(at("U1-JOB-010-docpass")).toBeGreaterThan(at("JOB-010-v2"));
    expect(at("U1-JOB-010-eve")).toBeGreaterThan(at("U1-JOB-010-docpass"));
  });
  it("공모전에 낸 README가 쓰는 무신사 예제가 같은 이름으로 남아 있다", () => {
    const more = MORE_GROUPS.flatMap((g) => g.ids).map(exampleTitle);
    expect(more).toEqual(expect.arrayContaining(["무신사 새 공고가 올라왔어요", "무신사 공고 조건이 바뀌었어요", "무신사 공고의 문장만 조금 바뀌었어요", "무신사 접수가 끝났어요", "무신사 마감이 3일 남았어요", "무신사 서류에 합격했어요", "내일이 무신사 면접이에요"]));
  });
});
