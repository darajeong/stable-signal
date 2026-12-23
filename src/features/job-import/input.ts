export const JOB_TEXT_LIMIT = 20_000;
export const JOB_FILE_LIMIT = 10 * 1024 * 1024;
export const JOB_PDF_PAGES = 30;
export const JOB_URL_LIMIT = 2_000;

export function isUrlOnly(text: string) {
  const trimmed = text.trim();
  return !!trimmed && trimmed.split(/\s+/).every(word =>
    /^(?:https?:\/\/|www\.|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:[/?#]|$))/i.test(word));
}

export function jobInputError(text: string) {
  const body = text.trim();
  if (isUrlOnly(body)) return "공고 링크가 아닌 공고 본문을 붙여넣거나, 지원하는 링크에서 공고를 불러와 주세요.";
  if (body.length < 20) return "공고 본문을 20자 이상 입력해 주세요. 주요 업무와 지원 요건을 포함하면 좋아요.";
  if (body.length > JOB_TEXT_LIMIT) return "공고 본문은 20,000자까지 분석할 수 있어요. 업무와 지원 요건을 중심으로 줄여 주세요.";
}

export function jobFileError(file: Pick<File, "size" | "name">) {
  if (!/\.(pdf|txt|md|png|jpe?g|webp)$/i.test(file.name)) return "PDF·그림(PNG·JPG·WEBP)·TXT·MD 파일만 첨부할 수 있어요.";
  if (!file.size) return "비어 있는 파일이에요. 공고 본문이 있는 파일을 선택해 주세요.";
  if (file.size > JOB_FILE_LIMIT) return "파일은 10MB까지 첨부할 수 있어요.";
}
