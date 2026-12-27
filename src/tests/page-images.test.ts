import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { blankRow, isImageFile, needsOcr } from "@/lib/page-images";
import { drawnOn } from "@/lib/pdf";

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

describe("PDF 쪽마다 글자로 읽을지 그림으로 읽을지", () => {
  const none = { picture: 0, wide: 0, paths: 0 }, words = "가상상점에서 서비스 기획자를 찾아요. ".repeat(20);
  it("글자만 있는 쪽은 브라우저에서 읽는다", () => {
    expect(needsOcr(words, none)).toBeNull();
    expect(needsOcr(words, { picture: 0.02, wide: 0, paths: 200 })).toBeNull(); // 로고와 표 줄
    expect(needsOcr("", none)).toBeNull(); // 빈 쪽
    expect(needsOcr("끝까지 읽어 주셔서 고맙습니다.", none)).toBeNull(); // 몇 줄 안 되는 마지막 쪽
  });
  it("메뉴 글자가 많아도 공고 본문이 그림이면 AI가 읽는다", () => expect(needsOcr(words, { picture: 0.4, wide: 0.4, paths: 0 })).toBe("better"));
  it("글자만으로는 알 수 없는 쪽은 꼭 AI가 읽는다", () => {
    expect(needsOcr("1", { picture: 0.9, wide: 0.9, paths: 0 })).toBe("must"); // 스캔
    expect(needsOcr("\uE001\uE002 ".repeat(30), none)).toBe("must"); // 글자표가 없어 깨진 글
    expect(needsOcr("", { ...none, paths: 400 })).toBe("must"); // 글자를 도형으로 바꾼 쪽
  });

  const seen = (rows: [number, unknown][]) => drawnOn({ fnArray: rows.map((r) => r[0]), argsArray: rows.map((r) => r[1]) }, OPS as never, [0, 0, 600, 800]);
  it("그림은 쪽 안에 보이는 넓이만 잰다", () => {
    const got = seen([[OPS.save, null], [OPS.transform, [600, 0, 0, 800, 0, 400]], [OPS.paintImageXObject, ["img", 900, 1240]], [OPS.restore, null], [OPS.transform, [60, 0, 0, 40, 0, 0]], [OPS.paintImageXObject, ["logo", 60, 40]]]);
    expect([got.wide, got.picture]).toEqual([0.5, 0.505]); // 위로 넘어간 절반과 작은 로고
    expect(seen([[OPS.transform, [600, 0, 0, 800, 0, 900]], [OPS.paintImageXObject, ["next", 1, 1]], [OPS.constructPath, null]])).toEqual({ picture: 0, wide: 0, paths: 1 });
  });
});

it("PDF를 푸는 도구는 설치된 pdfjs와 같은 버전이다", () => {
  const same = (mine: string, theirs: string) => readFileSync(`public/${mine}`).equals(readFileSync(`node_modules/pdfjs-dist/${theirs}`));
  expect(same("pdf.worker.min.mjs", "build/pdf.worker.min.mjs")).toBe(true);
  for (const kind of ["cmaps", "wasm"]) for (const name of readdirSync(`public/pdfjs/${kind}`)) expect([name, same(`pdfjs/${kind}/${name}`, `${kind}/${name}`)]).toEqual([name, true]);
});
