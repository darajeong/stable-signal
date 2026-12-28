/**
 * 올린 공고 파일의 글 다듬기 (12/28 다라).
 * 채용 사이트 화면을 PDF로 저장하면 첫 줄이 공고 제목이 아니라 사이트 메뉴이고, 쪽마다 인쇄 시각과 주소가 찍힌다.
 */
import type { PostingSortAi } from "@/features/site-ai/client";

const SITE = /\s*[|_\-–·]\s*(?:잡코리아|사람인|원티드|인크루트|잡플래닛|점핏|로켓펀치|리멤버|링크드인|jobkorea|saramin|wanted|linkedin)\s*$/i;
/** 인쇄한 쪽 맨 위: '26. 12. 23. 오후 4:05 페이지 제목' */
const PRINTED = /^\d{2,4}\. ?\d{1,2}\. ?\d{1,2}\. ?(?:오전|오후) ?\d{1,2}:\d{2}\s+(.+)$/;
/** 인쇄한 쪽 맨 아래: '주소 3/9' */
const FOOTER = /^https?:\/\/\S+\s+\d+\s?\/\s?\d+$/;

export interface PageName { company?: string; title: string }
/** 채용 사이트의 페이지 제목이나 저장한 파일 이름에서 회사와 공고 제목. 채용 사이트 이름이 없으면 믿지 않는다 */
export function pageName(raw: string): PageName | null {
  const name = raw.normalize("NFC").replace(/\.(?:pdf|png|jpe?g|webp|txt|md)$/i, "").replace(/\s*\(\d+\)$/, "").trim();
  if (!SITE.test(name)) return null;
  let title = name.replace(SITE, "").replace(/\s*\(D-\d+\)$/i, "").replace(/\s*채용\s?공고$/, "").trim();
  let company = title.match(/^(.{1,40}?)\s*채용\s*-\s*(?=\S)/)?.[1];
  if (company) title = title.replace(/^.{1,40}?\s*채용\s*-\s*/, "");
  const tag = title.match(/^\[([^\]]{1,40})\]\s*(.+)$/);
  if (tag && (company ? tag[1].trim() === company : !/신입|경력|인턴|정규|계약|채용|모집|급구/.test(tag[1]))) { company = tag[1].trim(); title = tag[2]; }
  return title ? { ...(company && { company }), title } : null;
}

/** 쪽마다 찍힌 인쇄 시각·주소 줄을 빼고, 거기 적힌 페이지 제목을 돌려준다 */
export function withoutPrintMarks(text: string): { text: string; page: PageName | null } {
  let page: PageName | null = null;
  const kept = text.split(/\r?\n/).filter((line) => {
    const l = line.trim(), head = l.match(PRINTED);
    if (head) page ??= pageName(head[1]);
    return !head && !FOOTER.test(l);
  });
  return { text: kept.join("\n").replace(/\n{3,}/g, "\n\n").trim(), page };
}

/** 이 줄 위는 나눠 적은 것, 아래는 파일에서 읽은 글 그대로다. parseJD는 위만 읽는다 */
export const FULL_TEXT = "── 파일에서 읽은 글 전체 ──";
export const sortedPart = (text: string) => { const [top, rest] = text.split(FULL_TEXT); return rest !== undefined && top.trim() ? top : text; };
export const fullPart = (text: string) => text.split(FULL_TEXT)[1]?.trim() || text;

/** 회사·제목·업무·필수·우대를 맨 위에 적고, 읽은 글은 그 아래에 둔다. 못 나눴으면 회사와 제목만 앞에 붙인다 */
export function tidyPosting(text: string, page: PageName | null, sorted: PostingSortAi | null): string {
  const company = page?.company || sorted?.company, title = page?.title || sorted?.title;
  const top = [company && `[회사] ${company}`, title && `[공고명] ${title}`].filter(Boolean).join("\n");
  const jobs = sorted?.positions ?? [], many = jobs.length > 1;
  // 직무가 여럿인 공고는 어느 직무의 요건인지 줄마다 적는다
  const part = (head: string, key: "responsibilities" | "required" | "preferred") => {
    const rows = [...new Set(jobs.flatMap((job) => job[key].map((x) => `- ${many && job.name ? `${job.name}: ` : ""}${x}`)))];
    return rows.length ? `${head}\n${rows.join("\n")}` : "";
  };
  const parts = [part("주요 업무", "responsibilities"), part("자격 요건", "required"), part("우대 사항", "preferred")].filter(Boolean);
  return parts.length ? [top, ...parts, `${FULL_TEXT}\n${text}`].filter(Boolean).join("\n\n") : [top, text].filter(Boolean).join("\n\n");
}
