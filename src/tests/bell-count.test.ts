import { describe, expect, it } from "vitest";
import { bellCount } from "@/features/agent/briefing";
import type { ApprovalRequest, Notification } from "@/types";

const approvals = ["a", "b", "c"].map((id) => ({ id }) as ApprovalRequest);
const note = (focus: string | null, read: boolean): Notification => ({ id: `n-${focus}`, userId: "u", at: "2026-12-22T00:00:00Z", title: "알림", body: "", read, kind: focus ? "ACTION" : "일정", href: focus ? `/inbox?tab=approvals&focus=${focus}` : undefined });

describe("종 숫자", () => {
  it("알림을 다 읽어도 승인할 일이 남으면 그 수를 보여 준다", () => expect(bellCount(["a", "b", "c"].map((x) => note(x, true)), approvals, approvals)).toBe(3));
  it("같은 일은 한 번만 센다", () => expect(bellCount([note("a", false), note("b", true), note(null, false)], approvals, approvals)).toBe(4));
  it("모두 처리하고 읽었으면 0", () => expect(bellCount([note("a", true)], approvals, [])).toBe(0));
});
