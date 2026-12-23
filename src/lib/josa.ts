/* ── 조사 바로잡기: '을(를)' '은(는)' 같은 표시를 앞 글자 받침에 맞춰 하나로 ── */
const DIGIT_BATCHIM = "0136780"; // 영 일 삼 육 칠 팔 (0=영)
/** 받침이 있으면 true, ㄹ 받침이면 'ㄹ', 알 수 없으면 null */
function batchimOf(ch: string): boolean | "ㄹ" | null {
  const c = ch.charCodeAt(0);
  if (c >= 0xac00 && c <= 0xd7a3) { const jong = (c - 0xac00) % 28; return jong === 0 ? false : jong === 8 ? "ㄹ" : true; }
  if (/[0-9]/.test(ch)) return ch === "1" || ch === "7" || ch === "8" ? "ㄹ" : DIGIT_BATCHIM.includes(ch);
  if (/[lL]/.test(ch)) return "ㄹ";
  if (/[mnMN]/.test(ch)) return true;
  if (/[A-Za-z%]/.test(ch)) return false;
  return null;
}
const JOSA: Record<string, [string, string, string?]> = { "을(를)": ["을", "를"], "은(는)": ["은", "는"], "이(가)": ["이", "가"], "과(와)": ["과", "와"], "(으)로": ["으로", "로", "로"], "(이)라는": ["이라는", "라는"], "(이)라고": ["이라고", "라고"] };
export function fixJosa(text: string): string {
  return text.replace(/(을\(를\)|은\(는\)|이\(가\)|과\(와\)|\(으\)로|\(이\)라는|\(이\)라고)/g, (m, _g, off: number) => {
    // 따옴표·괄호·공백은 건너뛰고 앞 글자를 본다
    let i = off - 1;
    while (i >= 0 && /['’"”』」〕)\]\s]/.test(text[i])) i--;
    const b = i >= 0 ? batchimOf(text[i]) : null;
    if (b === null) return m;
    const [yes, no, rieul] = JOSA[m];
    return b === "ㄹ" ? (rieul ?? yes) : b ? yes : no;
  });
}
