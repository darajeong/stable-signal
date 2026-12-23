import { expect, it } from "vitest";
import { blankRow, isImageFile } from "@/lib/page-images";

const picture = (rows: number[][]) => new Uint8ClampedArray(rows.flat().flatMap((v) => [v, v, v, 255]));

it("긴 공고 그림은 글자가 없는 줄에서 자른다", () => {
  const text = [255, 0, 255], blank = [255, 250, 255];
  expect(blankRow(picture([blank, text, blank, text]), 3, 4)).toBe(3);
  expect(blankRow(picture([text, text]), 3, 2)).toBe(2); // 빈 줄이 없으면 맨 아래에서 자른다
});

it("그림 파일만 그림으로 본다", () => {
  expect(["공고.PNG", "a.jpeg", "b.webp"].every((name) => isImageFile({ name }))).toBe(true);
  expect(isImageFile({ name: "공고.pdf" })).toBe(false);
});
