import { describe, expect, it } from "vitest";
import { styleHeader } from "@/features/site-ai/client";

describe("문서 작성 스타일", () => {
  it("자기소개서와 경력기술서에만 보낸다", () => {
    expect(styleHeader("cover", "간결형")).toEqual({ "x-style": "short" });
    expect(styleHeader("resume", "스토리텔링")).toEqual({ "x-style": "story" });
    expect(styleHeader("feedback", "간결형")).toBeUndefined();
    expect(styleHeader("cover")).toBeUndefined();
  });
});
