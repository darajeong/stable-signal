import type { TarotCard } from "@/types";

export const VALUE_QUESTIONS: string[] = [
  "나 자신에게 자극을 주는 사람은 누구이며 어떤 점에 자극을 받나요?",
  "지금의 자신에게 가장 큰 영향을 주는 사람은 누구인가요?",
  "아버지의 삶에서 좋아하는 부분과 그렇지 않은 부분은 무엇인가요?",
  "어머니의 삶에서 영향을 받은 가치관은 무엇인가요?",
  "삶을 마친 후 주변 사람들에게 어떤 사람으로 기억되고 싶나요?",
  "가장 좋아하는 책은 무엇이며 어떤 점이 좋았나요?",
  "어떤 일에 감동하며 가장 감동했던 경험은 무엇인가요?",
  "80세의 나는 어떤 삶을 살고 어떤 가치를 추구하고 있을까요?",
  "존경하기 어려웠던 사람의 어떤 점이 그렇게 느껴지게 했나요?",
  "어린 시절 가장 기뻤던 일은 무엇인가요?",
  "인생의 중요한 결단에서 어떤 판단 기준을 가장 중요하게 생각했나요?",
  "다른 사람에게 가장 자랑할 수 있는 경험은 무엇인가요?",
  "가장 친한 친구의 어떤 점을 좋아하나요?",
  "가장 노력했던 경험과 그때의 동기부여는 무엇인가요?",
  "가장 좋아하는 브랜드와 그 이유는 무엇인가요?",
  "관심 있는 것들의 공통점은 무엇인가요?",
  "가장 용서하기 어려웠던 일은 무엇인가요?",
  "가장 큰 행복을 느낀 순간은 언제인가요?",
  "5년 후 반드시 실현되기를 바라는 것은 무엇인가요?",
  "중요한 결정을 내릴 때 어떠한 요소들을 고려하나요?",
  "직장이나 사생활에서 가장 자랑스럽게 생각하는 것은 무엇인가요?",
  "지금 시간을 의미 있게 사용하고 있나요?",
  "존경하는 사람들의 공통점은 무엇인가요?",
  "주변 사람들과 함께 나누고 싶은 것은 무엇인가요?",
  "최고의 상사는 누구였으며 어떤 행동이 인상적이었나요?",
  "가장 함께 일하기 어려웠던 상사의 행동은 무엇이었나요?",
  "앞으로의 인생에서 더 이상 필요하지 않은 것은 무엇인가요?",
  "화가 나거나 불만을 느끼는 상황은 주로 어떤 경우인가요?",
  "'이랬으면 좋겠다'고 생각하는 것 10가지를 적어보세요.",
  "우연히 일어난 일이 삶에 큰 영향을 준 경험이 있나요?",
];

/** 민감 가능성이 있는 질문 (가족·용서 등) — 기본값으로 지원서 활용 제외 */
export const SENSITIVE_QIDS = [3, 4, 9, 17, 26];

export const VALUE_LEXICON: { value: string; patterns: RegExp[]; desc: string }[] = [
  { value: "자율성", patterns: [/자율/, /스스로/, /주도/, /자유/, /맡겨/], desc: "스스로 판단하고 결정할 수 있는 환경을 중요하게 여깁니다." },
  { value: "안정성", patterns: [/안정/, /꾸준/, /예측/, /가족/, /오래/], desc: "예측 가능한 환경과 장기적인 기반을 중시합니다." },
  { value: "성장", patterns: [/성장/, /배우/, /배움/, /발전/, /새로운/, /도전/], desc: "배움과 역량 확장에서 동기를 얻습니다." },
  { value: "신뢰", patterns: [/신뢰/, /믿/, /약속/, /정직/, /솔직/], desc: "약속을 지키고 서로 믿을 수 있는 관계를 중요하게 여깁니다." },
  { value: "성취", patterns: [/성취/, /성과/, /결과/, /목표/, /해냈/, /1등|1위/], desc: "명확한 목표를 달성할 때 큰 만족을 느낍니다." },
  { value: "도전", patterns: [/도전/, /처음/, /모험/, /두려움/, /시도/], desc: "새로운 시도를 두려워하지 않습니다." },
  { value: "배려", patterns: [/배려/, /도와/, /돕/, /친절/, /따뜻/], desc: "주변 사람의 입장을 먼저 생각합니다." },
  { value: "상호 존중", patterns: [/존중/, /경청/, /수평/, /인정/], desc: "의견이 달라도 존중받는 관계를 중시합니다." },
  { value: "창의성", patterns: [/창의/, /아이디어/, /새롭/, /기발/, /만들/], desc: "새로운 것을 만들어내는 과정에서 즐거움을 느낍니다." },
  { value: "책임감", patterns: [/책임/, /끝까지/, /마무리/, /맡은/], desc: "맡은 일을 끝까지 해내는 것을 중요하게 생각합니다." },
  { value: "경제적 보상", patterns: [/연봉/, /돈/, /보상/, /경제/, /재정/], desc: "노력에 대한 합당한 보상을 중시합니다." },
  { value: "일과 삶의 균형", patterns: [/균형/, /여유/, /휴식/, /저녁/, /가족과/, /취미/], desc: "일 외의 삶도 함께 지키고 싶어 합니다." },
];

export const DEMO_VALUE_ANSWERS: Record<number, string> = {
  1: "스스로 일을 만들어서 끝까지 해내는 선배에게 자극을 받아요. 누가 시키지 않아도 주도적으로 움직이는 모습이 멋있어요.",
  5: "약속을 지키는 믿을 수 있는 사람으로 기억되고 싶어요.",
  11: "더 배우고 성장할 수 있는지를 가장 먼저 봤어요.",
  14: "KAIST 기업 분석 과정에서 1위를 했을 때. 새로운 분야를 끝까지 파고들었던 경험이에요.",
  19: "글로벌 플랫폼 사업에서 제휴를 리딩하는 성과를 내고 싶어요.",
  25: "결정을 맡겨주고 결과에 책임지게 해준 팀장님. 수평적으로 경청해주셨어요.",
  28: "약속이 지켜지지 않거나 정직하지 않을 때 화가 나요.",
};

/** 오리지널 타로 카드 12종 (Stable Signal 자체 디자인) */
export const TAROT: TarotCard[] = [
  { id: "signal", name: "신호", nameEn: "The Signal", motif: "antenna", meaning: "기다리던 소식이 도착하는 날", message: "작은 신호를 놓치지 마세요. 면접관의 질문 속 키워드가 당신의 경험과 이어져 있어요.", mission: "질문을 들은 뒤 핵심 단어 하나를 반복하며 답변 시작하기", color: "#818CF8", colorName: "인디고", keyword: "경청" },
  { id: "compass", name: "나침반", nameEn: "The Compass", motif: "compass", meaning: "방향이 선명해지는 날", message: "지원 동기를 한 문장으로 말할 수 있다면 오늘은 흔들리지 않아요.", mission: "지원 동기를 15초 안에 말해보기", color: "#38BDF8", colorName: "스카이 블루", keyword: "방향" },
  { id: "bridge", name: "다리", nameEn: "The Bridge", motif: "bridge", meaning: "경험과 기회가 연결되는 날", message: "과거 프로젝트와 회사의 과제를 연결하는 다리를 놓아보세요.", mission: "회사 이슈 1개를 내 프로젝트와 연결해 말하기", color: "#34D399", colorName: "민트", keyword: "연결" },
  { id: "lantern", name: "등불", nameEn: "The Lantern", motif: "lantern", meaning: "준비한 만큼 밝아지는 날", message: "어제 정리한 숫자 하나가 오늘의 등불이 돼요.", mission: "대표 성과 수치 3개 외우기", color: "#FBBF24", colorName: "골드", keyword: "준비" },
  { id: "orbit", name: "궤도", nameEn: "The Orbit", motif: "orbit", meaning: "리듬을 되찾는 날", message: "긴장되면 호흡을 4초 들이쉬고 4초 내쉬어요. 당신의 궤도로 돌아와요.", mission: "면접 직전 4-4 호흡 3회", color: "#A78BFA", colorName: "라벤더", keyword: "안정" },
  { id: "key", name: "열쇠", nameEn: "The Key", motif: "key", meaning: "결정적 한 마디가 문을 여는 날", message: "마지막 역질문이 문을 여는 열쇠예요.", mission: "준비한 역질문 2개 중 하나 꼭 하기", color: "#F472B6", colorName: "로즈", keyword: "역질문" },
  { id: "seed", name: "씨앗", nameEn: "The Seed", motif: "seed", meaning: "작은 시작이 큰 가능성이 되는 날", message: "완벽한 답보다 진솔한 경험이 더 깊게 남아요.", mission: "실패 경험 1개를 배운 점까지 말하기", color: "#4ADE80", colorName: "그린", keyword: "진솔함" },
  { id: "mirror", name: "거울", nameEn: "The Mirror", motif: "mirror", meaning: "나를 객관적으로 보는 날", message: "면접관의 관점에서 내 답변을 한 번 더 비춰보세요.", mission: "답변 녹음 후 1번 다시 듣기", color: "#94A3B8", colorName: "실버", keyword: "객관" },
  { id: "wave", name: "파도", nameEn: "The Wave", motif: "wave", meaning: "흐름을 타는 날", message: "예상 못 한 질문도 파도처럼 타고 넘을 수 있어요.", mission: "모르는 질문엔 '확인한 범위'부터 말하기", color: "#22D3EE", colorName: "시안", keyword: "유연함" },
  { id: "star", name: "별자리", nameEn: "The Constellation", motif: "star", meaning: "흩어진 경험이 하나로 이어지는 날", message: "당신의 경험들은 하나의 이야기로 이어져 있어요.", mission: "커리어를 3단계 스토리로 말하기", color: "#C9A24A", colorName: "샴페인 골드", keyword: "스토리" },
  { id: "tower", name: "등대", nameEn: "The Lighthouse", motif: "lighthouse", meaning: "흔들림 없이 중심을 지키는 날", message: "압박 질문에도 당신의 기준을 차분히 지켜요.", mission: "압박 질문 1개 미리 답해보기", color: "#F87171", colorName: "코랄", keyword: "중심" },
  { id: "sunrise", name: "새벽", nameEn: "The Dawn", motif: "sun", meaning: "새로운 시작의 기운이 오는 날", message: "오늘은 첫인상이 특히 빛나는 날이에요. 밝은 인사로 시작해요.", mission: "입장 후 첫 인사를 또렷하게", color: "#FB923C", colorName: "앰버", keyword: "첫인상" },
];
