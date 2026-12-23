export type Season = "spring" | "summer" | "autumn" | "winter";

/** 한국 날짜로 계절을 정한다. 겨울 12~2월, 봄 3~5월, 여름 6~8월, 가을 9~11월 */
export function seasonOf(time: number): Season {
  const month = new Date(time + 9 * 60 * 60 * 1000).getUTCMonth() + 1;
  return month >= 3 && month <= 5 ? "spring" : month >= 6 && month <= 8 ? "summer" : month >= 9 && month <= 11 ? "autumn" : "winter";
}
