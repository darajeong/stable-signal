/** 글을 파일로 내려받는다(브라우저 안에서만, 서버로 보내지 않는다). */
export function downloadText(filename: string, text: string, type = "text/markdown;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** 결과물 제목으로 파일 이름을 만든다. 파일 이름에 못 쓰는 글자는 빼고 길이를 줄인다. */
export function markdownName(subject: string | undefined): string {
  const base = (subject ?? "").replace(/[\\/:*?"<>|[\]]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return `${base || "결과물"}.md`;
}
