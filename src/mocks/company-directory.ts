/**
 * 관심 기업 검색용 회사 이름 목록.
 * COMPANIES(공고·재무 데모 데이터가 있는 회사) 밖의 회사는 이름만 있어서 '공고 연결 전'으로 보여 준다.
 * 실제 운영에서는 DART 고유번호 목록(상장·비상장)으로 바꾼다.
 */
import { COMPANIES } from "@/mocks/companies";
import type { CatalogItem } from "@/mocks/catalog";

const OTHERS: [string, string, string[]?][] = [
  ["LG유플러스", "통신", ["엘지유플러스", "LGU+"]], ["KT", "통신", ["케이티"]], ["SK텔레콤", "통신", ["SKT", "에스케이텔레콤"]],
  ["LG CNS", "IT서비스", ["엘지씨엔에스"]], ["삼성SDS", "IT서비스", ["삼성에스디에스"]], ["현대오토에버", "IT서비스"],
  ["라인플러스", "IT·플랫폼", ["라인", "LINE"]], ["네이버웹툰", "콘텐츠", ["웹툰"]], ["카카오엔터테인먼트", "콘텐츠", ["카카오엔터"]],
  ["카카오뱅크", "핀테크"], ["카카오페이", "핀테크"], ["토스뱅크", "핀테크"], ["현대카드", "금융"], ["신한은행", "금융"], ["KB국민은행", "금융", ["국민은행"]], ["하나은행", "금융"],
  ["오늘의집", "이커머스", ["버킷플레이스"]], ["컬리", "이커머스", ["마켓컬리"]], ["에이블리", "이커머스"], ["29CM", "이커머스", ["이십구센티미터"]], ["11번가", "이커머스"], ["SSG닷컴", "이커머스", ["쓱닷컴"]],
  ["야놀자", "여행·플랫폼"], ["여기어때", "여행·플랫폼"], ["직방", "프롭테크"], ["쏘카", "모빌리티"], ["카카오모빌리티", "모빌리티"], ["리디", "콘텐츠", ["리디북스"]],
  ["넥슨", "게임"], ["엔씨소프트", "게임", ["NC소프트", "엔씨"]], ["넷마블", "게임"], ["크래프톤", "게임"], ["스마일게이트", "게임"],
  ["하이브", "엔터테인먼트", ["HYBE"]], ["SM엔터테인먼트", "엔터테인먼트", ["에스엠"]], ["JYP엔터테인먼트", "엔터테인먼트"], ["티빙", "미디어·OTT", ["TVING"]], ["왓챠", "미디어·OTT"], ["스튜디오드래곤", "미디어·콘텐츠"],
  ["CJ제일제당", "식품"], ["CJ대한통운", "물류"], ["아모레퍼시픽", "뷰티"], ["LG생활건강", "뷰티"], ["올리브영", "뷰티·리테일", ["CJ올리브영"]],
  ["롯데쇼핑", "리테일"], ["신세계", "리테일"], ["이마트", "리테일"], ["GS리테일", "리테일"], ["현대백화점", "리테일"],
  ["기아", "모빌리티"], ["현대모비스", "모빌리티"], ["LG화학", "화학"], ["LG에너지솔루션", "배터리", ["엘지엔솔"]], ["삼성SDI", "배터리"], ["SK이노베이션", "에너지"],
  ["포스코", "철강"], ["한화", "제조"], ["셀트리온", "바이오"], ["삼성바이오로직스", "바이오"], ["삼성물산", "건설·상사"],
];

/** 관심 기업 값: 데모 회사는 id, 그 밖의 회사는 'name:회사이름' */
export const nameKey = (name: string) => `name:${name.trim()}`;
export const isNameKey = (v: string) => v.startsWith("name:");
export function interestLabel(v: string) {
  return isNameKey(v) ? v.slice(5) : COMPANIES.find((c) => c.id === v)?.name ?? v;
}
/** 공고·분석 데이터가 연결된 회사인지 */
export const hasPostings = (v: string) => COMPANIES.some((c) => c.id === v);

/** 검색 목록: 데모 회사(공고 있음) + 이름만 있는 회사. key는 저장할 값 */
export const COMPANY_DIRECTORY: (CatalogItem & { key: string; linked: boolean })[] = [
  ...COMPANIES.map((c) => ({ name: c.name, group: c.industry, aliases: [c.id, c.ticker ?? ""].filter(Boolean), key: c.id, linked: true })),
  ...OTHERS.filter(([n]) => !COMPANIES.some((c) => c.name === n)).map(([name, group, aliases]) => ({ name, group, aliases, key: nameKey(name), linked: false })),
];
