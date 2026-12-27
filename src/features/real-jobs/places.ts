/** 근무지 글 → 시·도. 회사마다 'Gyeonggi-do', 'Yongin', '판교'처럼 다르게 적어서 한 이름으로 모은다 */
export const PLACES = ["서울", "경기", "인천", "부산", "대구", "대전", "광주", "울산", "세종", "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주"] as const;
/** 회사가 시·도를 적지 않은 공고 */
export const NO_PLACE = "한국";

/** 시·도 이름. 이것이 적혀 있으면 도시 이름보다 먼저 믿는다 */
const NAMES: [string, RegExp][] = [
  ["경기", /경기|gyeonggi/i], ["서울", /서울|seoul/i], ["인천", /인천|incheon/i], ["부산", /부산|busan/i], ["대구", /대구|daegu/i], ["대전", /대전|daejeon/i],
  ["울산", /울산|ulsan/i], ["세종", /세종(?!대로)|sejong(?!-?daero)/i], ["강원", /강원|gangwon/i], ["충북", /충북|충청북도|chungcheongbuk|chungbuk/i], ["충남", /충남|충청남도|chungcheongnam|chungnam/i],
  ["전북", /전북|전라북도|jeollabuk|jeonbuk/i], ["전남", /전남|전라남도|jeollanam|jeonnam/i], ["경북", /경북|경상북도|gyeongsangbuk|gyeongbuk/i], ["경남", /경남|경상남도|gyeongsangnam|gyeongnam/i],
  ["제주", /제주|jeju/i], ["광주", /광주|gwangju/i],
];
const CITIES: [string, RegExp][] = [
  ["경기", /판교|성남|분당|용인|양지|수원|화성|동탄|평택|안양|군포|하남|이천|고양|일산|파주|김포|부천|광명|시흥|안산|안성|의왕|오산|여주|남양주|과천|pangyo|seongnam|bundang|yongin|suwon|hwaseong|dongtan|pyeongtaek|\banyang|gunpo|\bhanam|\bicheon|goyang|\bpaju|gimpo|bucheon|gwangmyeong|siheung|\bansan|anseong|\bosan\b|gwacheon/i],
  ["서울", /성수|강남|역삼|여의도|마곡|gangnam|yongsan|songpa|seocho|yeouido|\bmapo|jongno/i],
  ["인천", /송도|영종|songdo/i], ["충북", /청주|충주|음성군|진천|오창|cheongju|chungju|eumseong|jincheon/i], ["충남", /천안|목천|아산시?|당진|서산|cheonan|\basan\b|dangjin|seosan/i],
  ["전북", /전주|익산|군산|jeonju|\biksan|gunsan/i], ["전남", /여수|순천|광양|yeosu|suncheon|gwangyang/i], ["경북", /구미|포항|경주|상주시|김천|\bgumi\b|pohang|gyeongju|sangju|gimcheon/i],
  ["경남", /창원|김해|거제|진주|양산시|changwon|gimhae|geoje|\bjinju|\byangsan/i], ["강원", /춘천|원주|강릉|chuncheon|wonju|gangneung/i],
];
const first = (rules: [string, RegExp][], text: string) => rules.find(([, words]) => words.test(text))?.[0];

/** 근무지 → 제목 순서로 찾는다. 근무지에 'South Korea'만 적고 제목에 '(인천4센터)'라고 적는 회사가 있다 */
export const placeOf = (location: string, title = "") => {
  // '광주 1센터'는 광주광역시인지 경기도 광주시인지 알 수 없어서 짐작하지 않는다
  const [spot, name] = [location, title.replace(/(?<!전라)광주\s*\d/g, "")].map((text) => first(NAMES, text) ?? first(CITIES, text));
  return spot ?? name ?? NO_PLACE;
};

export const IN_KOREA = new RegExp(`${/korea|한국|대한민국/.source}|${[...NAMES, ["", /판교|성남|분당|성수|용인|수원|pangyo|seongnam|bundang|yongin|suwon/] as const].map(([, words]) => words.source).join("|")}`, "i");
