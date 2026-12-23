import type { Metadata } from "next";

/**
 * 브라우저 탭 이름 "공고 검색 · Stable Signal".
 * 화면(page.tsx)이 브라우저에서 그리는 파일이라 metadata를 둘 수 없어서, 옆의 layout.tsx가 이름만 붙인다.
 * absolute로 적는 이유: 위 폴더의 layout이 이름을 정하면 뒤에 붙는 말(template)이 아래로 전해지지 않는다.
 */
export const pageTitle = (name: string): Metadata => ({ title: { absolute: `${name} · Stable Signal` } });
