"""결과물 맨 아래 '## 출처' 절을 서버가 만든다 (다라 12/18, 문길래 STAGE 4 S4-4, 형준 리뷰 반영).

- [인용] 본문에 쓴 출처 전부. 결과물은 출처 검사를 통과해야 승인 요청이 되므로 다 실제 경력이다(사건 4는 공시 문단도).
- [참고] 이번 실행에서 찾았지만(그래프 검색, 에이전트의 search_my_career) 본문에 쓰지 않은 경력 문단.
- 둘 다 없으면 한 줄만 쓴다.
- 출처 이름에는 대괄호를 붙이지 않는다. 대괄호는 '본문에서 인용한 출처'를 세는 표시(REF)라서 [참고]까지 세지 않게 한다.
- 모델이 스스로 쓴 '## 출처'는 출처 검사 전에 지운다(strip_sources). 그래서 출처 절에만 적은 가짜 출처로 HOLD가 나지 않는다.
  본문 문장에 출처가 하나도 없으면 지금처럼 HOLD다.
붙이는 곳: write() 끝(에이전트·템플릿), 사건 8 briefing(), 사건 3 market.draft().
사건 6(일관성)과 사건 7(마감 체크리스트)에는 붙이지 않는다. 경력 문단이 아니라 이미 낸 지원서·공고를 근거로 쓰는 결과물이라
'경력 출처'([인용]/[참고])가 맞지 않기 때문이다. 화면의 .md 다운로드 버튼은 모든 결과물에 있다.
출처 절은 승인 요청 전에 본문에 붙는다. 승인 화면에 보이는 본문 = 보내는 본문(payload_hash)이 그대로 지켜진다.
"""
import re
from collections.abc import Iterable

from .. import data

# 출처 이름: 예제 사용자 "U1/P-03#2" 또는 로그인 계정 "<uuid>/resume#3". 지원서 조각(submissions/…)은 출처로 받지 않는다.
REF = re.compile(r"\[((?:U\d+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/[\w.-]+#\d+)\]")
# 공시 문단 출처: "disclosures/D-001_related#5" (index_postings.py의 조각 이름). 사건 4 면접 포인트에 붙인다.
DISCLOSURE_REF = re.compile(r"\[(disclosures/[\w.-]+#\d+)\]")

HEADING = "## 출처"
NONE = "- 근거로 쓴 경력 자료가 없어요."
MAX_EXTRA = 10  # [참고]는 많아도 이만큼만
_HEAD = re.compile(r"^(#{1,6})\s*(.*)$")


def strip_sources(body: str) -> str:
    """모델이 쓴 '출처' 절을 지운다. 본문 문장에 붙은 출처는 그대로 둔다.

    같은 단계나 더 큰 제목이 나오면 멈춘다(형준 #70 리뷰): 질문마다 '### 출처'를 달아도 '### 질문 2'는 남는다.
    """
    out, level = [], 0
    for line in body.splitlines():
        head = _HEAD.match(line)
        if head and level and len(head.group(1)) <= level:
            level = 0
        if head and head.group(2).startswith("출처"):
            level = len(head.group(1))
            continue
        if not level:
            out.append(line)
    return "\n".join(out).rstrip()


def _unique(refs: Iterable[str]) -> list[str]:
    return list(dict.fromkeys(refs))


def sources_section(body: str, user_id: str, found: Iterable[str] = ()) -> str:
    """출처 절 글. found는 이번 실행에서 찾은 경력 출처 이름(순서대로, 겹쳐도 된다)."""
    try:
        titles = {row["ref"]: row["title"] for row in data.career(user_id)}
    except KeyError:
        titles = {}
    cited_career = _unique(REF.findall(body))
    cited_disclosure = _unique(DISCLOSURE_REF.findall(body))
    extra = [ref for ref in _unique(found) if ref in titles and ref not in cited_career][:MAX_EXTRA]
    lines = [HEADING]
    lines += [f"- [인용] {ref} · {titles.get(ref, '경력 자료')}" for ref in cited_career]
    lines += [f"- [인용] {ref} · 공시 문단" for ref in cited_disclosure]
    if not cited_career:
        lines.append(NONE if not cited_disclosure else "- 본문에 인용한 경력 자료는 없어요.")
    lines += [f"- [참고] {ref} · {titles[ref]}" for ref in extra]
    return "\n".join(lines)


def with_sources(body: str, user_id: str, found: Iterable[str] = ()) -> str:
    """모델이 쓴 출처 절을 지우고 서버가 만든 출처 절을 붙인 본문."""
    body = strip_sources(body)
    return f"{body}\n\n{sources_section(body, user_id, found)}"


def evidence_refs(evidence: dict | None) -> list[str]:
    """그래프 검색이 찾은 근거의 출처 이름 (state["evidence"]: 요건 -> 근거 목록)."""
    return [row["ref"] for rows in (evidence or {}).values() for row in rows]
