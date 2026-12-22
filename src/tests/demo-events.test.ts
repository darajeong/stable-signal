import { describe, expect, it } from "vitest";
import events from "../../data/events.json";
import { exampleTitle, MAIN_EXAMPLES, MORE_EXAMPLES } from "@/features/backend/demo-events";

const ids = (events as { event_id: string }[]).map((e) => e.event_id);

describe("시그 데모 예제 이름", () => {
  it("서버의 모든 예제에 쉬운 이름이 있다", () => {
    expect(ids.filter((id) => exampleTitle(id) === id || /JOB-|사건 \d|U\d/.test(exampleTitle(id)))).toEqual([]);
  });
  it("화면에 보이는 예제는 모두 서버에 있고 겹치지 않는다", () => {
    const shown = [...MAIN_EXAMPLES.map((e) => e.id), ...MORE_EXAMPLES];
    expect(shown.filter((id) => !ids.includes(id))).toEqual([]);
    expect(new Set(shown).size).toBe(shown.length);
  });
  it("서류 합격은 마감·공고 변경 뒤, 면접 전날 앞에 있다", () => {
    const at = (id: string) => MAIN_EXAMPLES.findIndex((e) => e.id === id);
    expect(at("U1-JOB-001-docpass")).toBeGreaterThan(at("U1-JOB-001-deadline"));
    expect(at("U1-JOB-001-docpass")).toBeGreaterThan(at("JOB-001-v2"));
    expect(at("U1-JOB-001-eve")).toBeGreaterThan(at("U1-JOB-001-docpass"));
  });
});
