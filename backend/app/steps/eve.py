"""형준. 사건 8 면접 전날: 면접 하루 전에 1페이지 브리핑을 준비할지 정한다.

노션 12/18 판단 규칙
- 면접이 잡혀 있고 브리핑이 없음 → ACTION: 공고 요건의 경력 근거를 찾고(search), 1페이지 브리핑을 쓴다(write)
  브리핑 = 기업 요약 + 예상 질문 5개와 내 경력 근거 + 오늘의 면접 운세
- 이미 브리핑을 만들었음 → SILENT
- 면접 시간이나 장소가 비어 있음 → HOLD (빠진 정보를 알려 준다)
아직 서류 합격 전이면 잡힌 면접이 없으므로 SILENT다.

브리핑은 모델 없이 규칙으로 만든다. 같은 입력이면 늘 같은 글이 나오고, 모델 없는 배포 서버에서도 똑같이 동작한다.
운세는 생년월일 같은 개인정보 없이 면접 날의 일진(날짜의 간지)만 쓴다. 재미로 보는 한마디이고 합격 여부를 점치지 않는다.
"""
import re

from lunar_python import Solar

from ..contracts import DOC_PASSED, State, decide
from .extract import read_facts

TIME = re.compile(r"(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}:\d{2})")
QUESTIONS = 5


def missing_time_place(interview: dict | None) -> list[str]:
    """면접 정보에서 비어 있는 항목 이름. 날짜만 있고 시각이 없어도 시간이 빈 것으로 본다."""
    interview = interview or {}
    missing = [] if TIME.search(str(interview.get("date") or "")) else ["면접 시간"]
    return missing + ([] if str(interview.get("place") or "").strip() else ["면접 장소"])


def eve(state: State) -> dict:
    status = state["application_status"]
    if status != DOC_PASSED:
        return decide("SILENT", 3, f"아직 서류 합격 전(지원 상태: {status})이라 잡힌 면접이 없습니다.", "NO_ACTION_NEEDED")
    if state.get("briefed"):
        return decide("SILENT", 1, "이 면접의 전날 브리핑을 이미 만들었습니다.", "INTERVIEW_BRIEFING_READY")
    missing = missing_time_place(state.get("interview"))
    if missing:
        reason = f"내일 면접인데 비어 있는 정보가 있습니다: {', '.join(missing)}. 안내 메일을 확인해 입력해 주세요."
        return {**decide("HOLD", 5, reason, "INTERVIEW_TIME_PLACE_MISSING"), "missing": missing}
    return {"facts": read_facts(state["posting"])}


# 오늘의 면접 운세: 면접 날 일진의 천간(10개)을 오행으로 묶어 면접 한마디를 고른다.
STEMS = dict(zip("甲乙丙丁戊己庚辛壬癸", "갑을병정무기경신임계"))
BRANCHES = dict(zip("子丑寅卯辰巳午未申酉戌亥", "자축인묘진사오미신유술해"))
ELEMENT = {"甲": "나무", "乙": "나무", "丙": "불", "丁": "불", "戊": "흙", "己": "흙", "庚": "쇠", "辛": "쇠", "壬": "물", "癸": "물"}
ADVICE = {
    "나무": "자라는 기운의 날이에요. 지난 경험에서 배운 점과 다음에 해 볼 일을 이어서 말해 보세요.",
    "불": "드러내는 기운의 날이에요. 가장 자신 있는 성과 하나를 첫 답변에서 먼저 꺼내 보세요.",
    "흙": "받쳐 주는 기운의 날이에요. 팀과 함께 일한 방식, 맡은 역할을 차분히 구분해 말해 보세요.",
    "쇠": "다듬는 기운의 날이에요. 성과를 말할 때 숫자와 기간을 한 문장에 함께 넣어 보세요.",
    "물": "흐르는 기운의 날이에요. 질문을 끝까지 듣고, 막히면 '정리해서 말씀드리면'으로 다시 시작해 보세요.",
}


def fortune(day: str) -> dict:
    """면접 날(YYYY-MM-DD)의 일진과 한마디. 같은 날이면 늘 같다."""
    year, month, date = (int(part) for part in day.split("-"))
    ganzhi = Solar.fromYmd(year, month, date).getLunar().getDayInGanZhi()
    element = ELEMENT[ganzhi[0]]
    return {"day": day, "ganzhi": f"{STEMS[ganzhi[0]]}{BRANCHES[ganzhi[1]]}({ganzhi})", "element": element, "advice": ADVICE[element]}


def briefing_template(state: State, general: list[str]) -> str:
    """모델 없이 만드는 1페이지 브리핑: 면접 정보, 기업 요약, 예상 질문 5개와 내 경력 근거, 오늘의 면접 운세."""
    interview = state.get("interview") or {}
    facts, evidence = state["facts"], state["evidence"]
    title = re.search(r"^# (.+?)\s*$", state["posting"], flags=re.M).group(1)
    company = re.search(r"^- 회사: ([^(\n]+)", state["posting"], flags=re.M)
    when = TIME.search(interview["date"])
    lines = [f"# 면접 전날 브리핑: {title}", "",
             f"- 면접: {when.group(0)} · {interview.get('format') or '형식 안내 없음'}", f"- 장소: {interview['place']}", ""]
    lines += ["## 기업 요약", f"- 회사: {company.group(1).strip() if company else '공고 참고'}"]
    lines += [f"- 필수 요건: \"{item}\"" for item in facts["required"]]
    lines += [f"- 우대 요건: \"{item}\"" for item in facts["preferred"]]
    lines += ["", f"## 예상 질문 {QUESTIONS}개와 내 경력 근거"]
    questions = []
    for requirement in facts["required"] + facts["preferred"]:
        found = evidence.get(requirement) or []
        basis = f"{found[0]['text']} [{found[0]['ref']}]" if found else "근거 없음 (경험이 있다면 오늘 한 줄로 정리해 두기)"
        questions.append((f"공고의 \"{requirement}\" 요건과 관련해 직접 해 본 일을 말해 주세요.", basis))
    top = (state.get("matching") or {}).get("top_projects") or []
    if top:  # 요건 질문 다음은 가장 잘 맞는 프로젝트의 역할 질문 (사건 5 면접 패키지와 같은 순서)
        refs = " ".join(f"[{ref}]" for ref in top[0].get("refs", [])[:2])
        questions.append((f"가장 성과가 컸던 프로젝트('{top[0]['title']}')에서 본인 역할은 무엇이었나요?", f"{top[0]['title']} {refs}".strip()))
    questions += [(text, "공고와 내 경력 요약을 바탕으로 답변 준비") for text in general]
    for number, (question, basis) in enumerate(questions[:QUESTIONS], 1):
        lines += [f"{number}. {question}", f"   - 내 경력 근거: {basis}"]
    luck = fortune(when.group(0)[:10])
    lines += ["", f"## 오늘의 면접 운세 (면접 날 {luck['day']} 기준, 재미로 보기)",
              f"- 일진: {luck['ganzhi']}일, {luck['element']}의 기운", f"- 한마디: {luck['advice']}",
              "- 합격 여부를 점치는 내용이 아니에요."]
    return "\n".join(lines).strip()
