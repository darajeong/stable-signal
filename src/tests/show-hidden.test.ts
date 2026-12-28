import { expect, it } from "vitest";
import { TOUR, TOUR_TITLE } from "@/components/tour/feature-tour";
import { ensureSeed, showHidden, useData, type UserData } from "@/stores/data";

const d = (archived: boolean[], more: Partial<UserData> = {}) => ({ projects: archived.map((x, i) => ({ id: `p${i}`, archived: x })), ...more }) as unknown as UserData;
const hidden = (x: UserData) => x.projects.map((p) => !!p.archived);

it("모두 숨겨진 채로 남은 내 프로젝트는 한 번만 다시 보여 준다", () => {
  const back = showHidden("me-1", d([true, true, true]));
  expect(hidden(back)).toEqual([false, false, false]);
  const again = { ...back, projects: back.projects.map((p) => ({ ...p, archived: true })) };
  expect(hidden(showHidden("me-1", again))).toEqual([true, true, true]); // 그 뒤에 직접 모두 숨긴 것은 그대로 둔다
});
it("일부만 숨긴 것과 게스트의 예시는 건드리지 않는다", () => {
  expect(hidden(showHidden("me-1", d([true, false])))).toEqual([true, false]);
  expect(hidden(showHidden("dara", d([true, true])))).toEqual([true, true]);
  useData.setState({ currentUserId: "me-new", isGuest: false });
  ensureSeed();
  expect(useData.getState().byUser["me-new"].shownAgain).toBe(true);
});
it("안내 창 제목의 숫자는 실제 기능 수와 같다", () => {
  expect(TOUR_TITLE).toBe("Stable Signal 핵심 기능 7가지");
  expect(TOUR).toHaveLength(7);
});
