/**
 * 공고가 찾는 경력과 견줄 내 총 경력. 적지 않았으면 0년이 아니라 모르는 것(null)이다.
 * 0년으로 보면 경력자인데 연수만 비워 둔 사람에게 '3년 부족'이라고 잘못 말하고, '경력 3년 이상' 공고가 모두 빠진다. 신입이라고 고른 사람만 0년이다.
 */
import type { CareerProfile } from "@/types";

export const knownYears = (p: Pick<CareerProfile, "totalYears" | "segment">): number | null => (p.totalYears > 0 ? p.totalYears : p.segment === "신입" ? 0 : null);
/** 총 경력을 몰라서 경력 요건을 견주지 못했을 때 */
export const NO_YEARS = "내 프로필에 총 경력이 없어 비교하지 못했어요";
export const ADD_YEARS = "내 프로필에 총 경력 적기";
