"""담당 B. 사건 6 일관성 경보: 지원서를 저장하면 같은 프로젝트를 다른 지원서와 비교한다.

- 같은 프로젝트인지는 프로젝트 이름(경력 기록의 title)으로 정한다. 모델은 쓰지 않는다.
- 숫자(18.2%, 3명, 2주 같은 수치와 단위)는 정규식으로 뽑아 비교한다.
- 모두 같으면 SILENT(CONSISTENCY_OK).
- 다르면 원본 경력 기록에서 어느 값이 맞는지 찾는다. 원본에 있으면 ACTION(CONSISTENCY_CONFLICT)으로
  원본과 다른 지원서의 수정안을 만들고, 원본에서도 못 찾으면 HOLD(CONSISTENCY_SOURCE_MISSING).
- 승인하면 수정안을 모의 발송함에 '수정 완료'로 한 건 남긴다. 실제 지원서 파일은 고치지 않는다.
"""
import json
import re

from .. import data
from ..contracts import Draft, Evidence, State, decide

# 숫자 + 단위. 기간 표기(2025-05 같은 날짜)는 빼고 수치만 본다.
NUMBER = re.compile(r"(?<![\d.-])\d+(?:[.,]\d+)?\s?(?:%|%p|명|건|개|배|억|만|천|원|주|일|개월|시간|분|초)")


def numbers(text: str) -> list[str]:
    return [value.replace(" ", "") for value in NUMBER.findall(text)]


def project_of(paragraph: str, titles: set[str]) -> str | None:
    """지원서 문단이 어느 프로젝트 이야기인지. 문단이 프로젝트 이름으로 시작해야 한다."""
    head = paragraph.split(":", 1)[0]
    return next((title for title in sorted(titles, key=len, reverse=True) if head.startswith(title)), None)


def compare(saved_id: str, submissions: dict[str, str], career: list[dict]) -> dict:
    """saved_id 지원서와 같은 사용자의 다른 지원서를 비교한다. 모델 없이 계산하는 순수 함수.

    submissions: {"JOB-003": 지원서 원문, ...}, career: data.career(user_id) 행 목록.
    돌려주는 값: {"items": 서로 다른 프로젝트 목록, "checked": 비교한 프로젝트 수}
    """
    titles = {row["title"] for row in career}
    by_doc = {
        doc_id: {project: paragraph for paragraph in data.paragraphs(text) if (project := project_of(paragraph, titles))}
        for doc_id, text in submissions.items()
    }
    items, checked = [], 0
    for project, paragraph in by_doc.get(saved_id, {}).items():
        mine = numbers(paragraph)
        for other_id, projects in by_doc.items():
            if other_id == saved_id or project not in projects:
                continue
            checked += 1
            theirs = numbers(projects[project])
            only_mine = [n for n in mine if n not in theirs]
            only_theirs = [n for n in theirs if n not in mine]
            if not only_mine and not only_theirs:
                continue
            source = [row for row in career if row["title"] == project and any(n in row["text"] for n in only_mine + only_theirs)]
            in_source = {n for row in source for n in numbers(row["text"])}
            if set(only_theirs) & in_source and not set(only_mine) & in_source:
                wrong_doc, wrong_text, wrong, right = saved_id, paragraph, only_mine, only_theirs
            elif set(only_mine) & in_source and not set(only_theirs) & in_source:
                wrong_doc, wrong_text, wrong, right = other_id, projects[project], only_theirs, only_mine
            else:
                wrong_doc = None
            item = {
                "project": project, "docs": [saved_id, other_id],
                "values": {saved_id: only_mine, other_id: only_theirs},
                "source": [{"ref": row["ref"], "title": row["title"], "text": row["text"]} for row in source],
            }
            if wrong_doc:
                fixed = wrong_text
                for old, new in zip(wrong, right):
                    fixed = fixed.replace(old, new, 1)
                item.update({"fix_doc": wrong_doc, "before": wrong_text, "after": fixed, "right": right, "wrong": wrong})
            items.append(item)
    return {"items": items, "checked": checked}


def consistency(state: State) -> dict:
    user_id, saved_id = state["user_id"], state["job_id"]
    found = compare(saved_id, data.submissions(user_id), data.career(user_id))
    items = found["items"]
    if not items:
        reason = f"다른 지원서와 같은 프로젝트 {found['checked']}건을 비교했고 수치가 모두 같습니다."
        return decide("SILENT", 4, reason, "CONSISTENCY_OK")
    evidence = {item["project"]: [Evidence(score=1.0, **row) for row in item["source"]] for item in items}
    unknown = [item for item in items if "fix_doc" not in item]
    if unknown:
        missing = [f"{item['project']}: {' vs '.join('/'.join(v) for v in item['values'].values())}" for item in unknown]
        reason = "지원서끼리 수치가 다른데 원본 경력 기록에서 어느 값이 맞는지 찾지 못했습니다."
        return {**decide("HOLD", 6, reason, "CONSISTENCY_SOURCE_MISSING"), "missing": missing, "evidence": evidence}
    reason = f"같은 프로젝트 {len(items)}건이 지원서마다 다르게 적혀 있어 원본 기록 기준으로 수정안을 만들었습니다."
    return {**decide("ACTION", 7, reason, "CONSISTENCY_CONFLICT"), "evidence": evidence, "draft": draft(state, items)}


def draft(state: State, items: list[dict]) -> Draft:
    lines = ["같은 프로젝트를 지원서마다 다른 수치로 적었어요. 원본 경력 기록 기준으로 고친 문장이에요.", ""]
    for item in items:
        a, b = item["docs"]
        lines += [
            f"## {item['project']}",
            f"- {a} 지원서: {', '.join(item['values'][a])}",
            f"- {b} 지원서: {', '.join(item['values'][b])}",
            f"- 원본 기록: {', '.join(item['right'])} [{item['source'][0]['ref']}]",
            "",
            f"{item['fix_doc']} 지원서 수정 전: {item['before']}",
            f"{item['fix_doc']} 지원서 수정 후: {item['after']} [{item['source'][0]['ref']}]",
            "",
        ]
    lines.append("승인하면 수정 완료로 기록해요. 다른 지원서와 원본 기록은 바꾸지 않아요.")
    docs = sorted({item["fix_doc"] for item in items})
    return Draft(
        kind="resume_revision", made_by="template", recipient=f"{state['user_id'].lower()}@example.com",
        subject=f"[일관성 경보] {', '.join(docs)} 지원서 수치 수정안", body="\n".join(lines),
        files={"/work/consistency.json": json.dumps(items, ensure_ascii=False, indent=2)},
    )
