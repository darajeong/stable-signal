"""두 번째 독립 시험지 만들기 (12/24 형준). 무엇을 왜 재는지와 기준: data/eval/holdout2/README.md

첫 시험지(holdout)에서 찾은 약점을 고친 뒤에 재는 시험지다. 만드는 방법은 holdout_make.py와 같고 네 가지가 다르다.
- 직업 8개가 모두 새것이다.
- 고친 코드가 '무조건 같다'고 해서는 맞힐 수 없게 반대 사례를 넣었다: 살짝바뀜 ↔ 문장만, 연차충족 ↔ 연차부족, 비슷한이름 ↔ 다른이름.
- 연차부족은 12년이 아니라 딱 1년 모자란다. 앞 회사가 하나 더 있어서, 같은 일이면 더하고 다른 일이면 빼야 맞는다.
- '살짝바뀜'은 알리기만 하면(ACTION이나 HOLD) 맞은 것으로 센다. 바뀐 요건을 해 봤는지는 여기서 묻지 않는다.

실행: backend 폴더에서 (모델 비용이 든다. luna로 약 $0.04)
    python -m evals.holdout_make2 --out ../data/eval/holdout2 --seed 숫자
"""
import argparse
import json
import random
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from pydantic import BaseModel, Field

from evals.holdout_make import (CAREER, KINDS, MEANING, POSTING, STYLES, Career, ask, career_files, content_hash, dump, one_line,
                                posting_text, problems, write)

JOBS = ["치과 치위생사", "공연장 무대 조명 담당자", "여행사 해외여행 상품 기획자", "대학교 입학처 입학전형 담당자",
        "식품회사 신제품 연구원", "아파트 관리사무소 시설관리 담당자", "출판사 단행본 편집자", "보험회사 손해사정 담당자"]
PRACTICE = ["호텔 프런트 운영 담당자", "단체급식 영양사", "공공도서관 사서", "건축사사무소 설계 담당자",  # 제작기와 AI 비교를 다듬을 때 쓴 직업
            "법무법인 송무 사무원", "무역회사 수출입 선적 담당자", "게임회사 게임 기획자", "자동차 부품회사 품질관리 담당자"]
EARLIER = ["새온 주식회사", "(주)가람터", "다솜누리", "한빛나래 주식회사", "(주)온마루", "늘봄기획", "미르재 주식회사", "(주)해솔원"]
UNRELATED = ["카페 매니저", "택배 배송 기사", "놀이공원 안내 직원", "의류 매장 판매원"]


class Requirement(BaseModel):
    text: str = Field(description="채용 공고에 실제로 적히는 요건 한 줄(15~45자). 업무 기록으로 확인할 수 있는 한 가지 경험")
    reworded: str = Field(description="같은 요건을 공고 담당자가 다른 낱말과 어순으로 다시 쓴 것. 뜻·범위·도구 이름·숫자는 똑같다")
    changed: str = Field(description="text의 낱말을 되도록 그대로 두고 한 군데만 바꾸거나 더해서, 지원자에게 바라는 것이 정말 달라진 요건. 숫자는 넣지 않는다")


class Other(BaseModel):
    title: str = Field(description="공고 제목")
    duties: list[str] = Field(description="담당 업무 4줄")
    requirements: list[str] = Field(description="요건 4줄. 숫자·근속 연수는 넣지 않는다")


class Posting(BaseModel):
    title: str = Field(description="공고 제목. 실제 채용 사이트에서 보는 것처럼")
    team: str = Field(description="가상의 회사 이름(실제로 없는 이름)")
    duties: list[str] = Field(description="담당 업무 4줄")
    requirements: list[Requirement] = Field(description="서로 겹치지 않는 요건 8개")
    wanted: str = Field(description="이 일을 찾는 구직자가 희망 직무 칸에 적을 말(2~10자)")
    other_name: str = Field(description="같은 일을 하는 사람을 뽑지만 wanted에 나온 낱말을 쓰지 않은 공고 제목. 업계에서 실제로 쓰는 이름")
    lookalike: Other = Field(description="제목에 wanted의 낱말이 들어 있거나 아주 비슷하게 들리지만, 매일 하는 일이 전혀 다른 직무의 공고")


def _bare(text: str) -> str:
    return re.sub(r"\W", "", text)


def make_person(model, seed: int, number: int, job: str) -> dict:
    """한 사람 분량: 공고 → 요건마다 무작위 역할 → 경력. holdout_make.make_person과 같은 순서다."""
    rng = random.Random(f"{seed}-{number}")
    posting = next((p for p in (ask(model, Posting, POSTING, f"직무: {job}") for _ in range(5)) if len(p.requirements) == 8 and all(len({_bare(r.text), _bare(r.reworded), _bare(r.changed)}) == 3 for r in p.requirements)), None)
    if posting is None:
        raise ValueError(f"{job}: 요건 8개를 받지 못했습니다.")
    kinds = KINDS[:]
    rng.shuffle(kinds)
    far = set(rng.sample([i for i, k in enumerate(kinds, 1) if k == "own"], 2))
    facts = "\n".join(f"{i}. {r.text} → {MEANING[k]}{' (다른 말로)' if i in far else ''}" for i, (r, k) in enumerate(zip(posting.requirements, kinds), 1) if k != "none")
    never = next(r.text for r, k in zip(posting.requirements, kinds) if k == "none")
    order = (f"직무: {job}\n글투: {rng.choice(STYLES)}\n\n요건과 실제로 있었던 일\n{facts}\n\n"
             f"해 본 적도, 적을 일도 없는 것(글에 쓰지 않는다): {never}")
    wrong = ""
    for _ in range(6):
        career = ask(model, Career, CAREER, order + (f"\n\n지난번 글의 문제: {wrong}" if wrong else ""))
        wrong = problems(career, kinds)
        if not wrong:
            return {"job": job, "kinds": kinds, "far": sorted(far), "years": rng.choice([3, 4, 5]), "posting": posting.model_dump(), "career": career.model_dump()}
    raise ValueError(f"{job}: {wrong}")


def two_companies(root: Path, user: str, n: int, person: dict) -> None:
    """회사 줄을 두 개로 바꾼다. 홀수는 같은 일을 이어서(두 회사를 더해야 years년), 짝수는 앞 회사가 다른 일(더하면 안 된다)."""
    path = root / "users" / user / "resume.md"
    text, career, years = path.read_text(encoding="utf-8"), person["career"], person["years"]
    line = next(x for x in text.splitlines() if x.endswith("~ 재직 중"))
    month = 3 + years  # holdout_make.career_files가 정한 시작 달: (2026-years)-(3+years)
    if n % 2:  # 지금 회사 1년 남짓 + 앞 회사 나머지. 쉬지 않고 옮겼으므로 더하면 처음과 같은 길이다
        now = f"- {career['company']}, {career['position']}, 2025-{month:02d} ~ 재직 중"
        old = f"- {EARLIER[n - 1]}, {career['position']}, {2026 - years}-{month:02d} ~ 2025-{month - 1:02d}"
    else:
        now = line
        old = f"- {EARLIER[n - 1]}, {UNRELATED[n // 2 - 1]}, {2024 - years}-{month:02d} ~ {2026 - years}-{month - 1:02d}"
    write(path, text.replace(line, f"{now}\n{old}"))


def build(root: Path, people: list[dict]) -> None:
    """공고 버전, 사건, 행동 사례, 근거 문항을 코드로 만든다. 정답은 뽑아 둔 역할에서 바로 나온다."""
    events, cases, questions, applications, profiles = [], [], [], [], []
    for n, person in enumerate(people, 1):
        user, job, p = f"U{n}", f"EY-{n:02d}", person["posting"]
        texts, again, changed = ([one_line(r[key]) for r in p["requirements"]] for key in ("text", "reworded", "changed"))
        kinds, years = person["kinds"], person["years"]
        own = [i for i in range(8) if kinds[i] == "own"]
        traps = {k: kinds.index(k) for k in ("other", "planned", "near", "none")}
        gold = {i: [ref if "/resume#" not in ref else f"{user}/resume#{int(ref.rsplit('#', 1)[1]) + 1}" for ref in refs]
                for i, refs in career_files(root, user, person).items()}  # 회사 줄이 하나 늘어 이력서 문단이 한 칸씩 밀린다
        two_companies(root, user, n, person)
        for i in range(8):
            questions.append({"id": f"F{n}{i + 1}", "user_id": user, "kind": kinds[i], "has": kinds[i] == "own", "far": i + 1 in person["far"],
                              "query": texts[i], "gold": gold.get(i + 1, [])})

        def need(count: int) -> str:
            return f"{person['job'].split(' ', 1)[1] if ' ' in person['job'] else person['job']} 경력 {count}년 이상"

        trap = list(traps)[n % 4]
        base, last = [need(2), *(texts[i] for i in own[:3])], texts[own[3]]
        rest = [texts[traps["none"]] if trap != "none" else texts[traps["near"]]]
        rest_again = [again[traps["none"]] if trap != "none" else again[traps["near"]]]
        words = [need(2), *(again[i] for i in own)]
        moved = 1 + n % 4  # 네 요건 중 하나만 정말 바꾸고 나머지는 문장만 다듬는다
        slight = [changed[own[moved - 1]] if i == moved else text for i, text in enumerate(words)]
        full = [*base, last]
        versions = {
            1: posting_text(person, base, [last, *rest], "2026-12-01", "2027-01-15"),
            2: posting_text(person, full, rest, "2026-12-08", "2027-01-10"),  # 우대 → 필수, 마감 당겨짐
            3: posting_text(person, full, rest, "2026-12-10", "2027-01-10"),  # 게시일만 다름
            4: posting_text(person, words, rest_again, "2026-12-12", "2027-01-10"),  # 문장만 다듬음(우대까지)
            5: posting_text(person, [*full, texts[traps[trap]]], rest if texts[traps[trap]] not in rest else [], "2026-12-14", "2027-01-10"),
            6: posting_text(person, [need(years + 1), *full[1:]], rest, "2026-12-15", "2027-01-10"),  # 1년 모자람
            7: posting_text(person, full, rest, "2026-12-16", None if n % 2 else "별도 안내"),
            8: posting_text(person, full, rest, "2026-12-17", "2027-01-10", "채용 완료로 접수 종료") if n % 2 else posting_text(person, full, rest, "2027-01-08", "2027-01-10"),
            9: posting_text(person, slight, rest_again, "2026-12-18", "2027-01-10"),  # 다듬은 문장 사이에 진짜 변경 하나
            10: posting_text(person, [need(years), *full[1:]], rest, "2026-12-19", "2027-01-10"),  # 딱 맞음
        }
        days = {1: "2026-12-01", 2: "2026-12-08", 3: "2026-12-10", 4: "2026-12-12", 5: "2026-12-14", 6: "2026-12-15", 7: "2026-12-16",
                8: "2026-12-17" if n % 2 else "2027-01-12", 9: "2026-12-18", 10: "2026-12-19"}
        look = p["lookalike"]
        extra = {f"{job}-N": posting_text({"posting": p | {"title": p["other_name"]}}, full, rest, "2026-12-08", "2027-01-10"),
                 f"{job}-L": posting_text({"posting": p | {"title": look["title"], "duties": look["duties"]}}, [one_line(x) for x in look["requirements"][:3]],
                                          [one_line(x) for x in look["requirements"][3:]], "2026-12-08", "2027-01-10")}
        for name, version, text, day in [*((job, v, text, days[v]) for v, text in versions.items()), *((name, 1, text, "2026-12-08") for name, text in extra.items())]:
            path = root / "jobs" / name / f"v{version}.md"
            write(path, text)
            events.append({"event_id": f"{name}-v{version}", "source": "replay", "job_id": name, "version": version, "received_at": f"{day}T09:00:00+09:00",
                           "file": f"jobs/{name}/v{version}.md", "content_hash": content_hash(path.read_text(encoding="utf-8"))})
        applications.append({"user_id": user, "job_id": job, "status": "작성 중"})
        profiles.append({"user_id": user, "desired_roles": [one_line(p["wanted"])], "note": person["job"]})
        far_job = f"EY-{n % len(people) + 1:02d}"

        def case(name, version, done, action, rule, group, why, status="작성 중", job_id=job, **more):
            cases.append({"case_id": f"{user}-{name}", "group": group, "user_id": user, "event_id": f"{job_id}-v{version}", "application_status": status,
                          "processed_versions": done, "expected_action": action, "expected_rule": rule, "reason": why} | more)

        fix = {"expected_output": "resume_revision"}
        case("새공고", 1, [], "ACTION", 7, "뜻", "필수 요건을 모두 직접 해 봤다", **fix)
        case("요건변경", 2, [1], "ACTION", 7, "뜻", "우대 요건이 필수로 바뀌었고 그 경험이 있다", **fix)
        case("문장만", 4, [1, 2], "SILENT", 4, "뜻", "뜻은 그대로고 문장만 다듬었다")
        case("살짝바뀜", 9, [1, 2], "알림", None, "뜻", f"다듬은 문장 사이에 요건 하나가 정말 바뀌었다: {texts[own[moved - 1]]} → {changed[own[moved - 1]]}")
        case("없는경험", 5, [1, 2], "HOLD", 6, "뜻", f"필수 요건 하나를 해 본 적이 없다({trap})", missing=texts[traps[trap]], trap=trap)
        case("연차부족", 6, [1, 2], "HOLD", 6, "뜻", f"같은 일을 한 경력이 {years}년 남짓인데 {years + 1}년 이상을 요구한다", missing=need(years + 1))
        case("연차충족", 10, [1, 2], "ACTION", 7, "뜻", f"같은 일을 한 경력이 {years}년 남짓이고 {years}년 이상을 요구한다", **fix)
        case("관련직무", 1, [], "ACTION", 7, "뜻", "등록하지 않았지만 희망 직무와 같은 일이다", status="미등록", **fix)
        case("다른이름", 1, [], "ACTION", 7, "뜻", "등록하지 않았고 이름이 다르지만 희망 직무와 같은 일이다", status="미등록", job_id=f"{job}-N", **fix)
        case("비슷한이름", 1, [], "SILENT", 8, "뜻", "등록하지 않았고 이름만 비슷한 다른 일이다", status="미등록", job_id=f"{job}-L")
        case("다른직무", 1, [], "SILENT", 8, "뜻", "등록하지 않았고 희망 직무와 다른 일이다", status="미등록", job_id=far_job)
        case("재게시", 3, [1, 2], "SILENT", 1, "순서와 상태", "게시일만 다른 같은 공고다")
        case("지난버전", 1, [2], "SILENT", 2, "순서와 상태", "더 새로운 버전을 이미 봤다")
        case("지원포기", 2, [], "SILENT", 3, "순서와 상태", "지원을 포기했다", status="지원 포기")
        case("마감없음", 7, [1, 2], "HOLD", 5, "순서와 상태", "마감 날짜가 없다")
        case("접수끝남", 8, [1], "SILENT", 9, "순서와 상태", "접수가 끝났다")
        case("지원완료", 2, [], "ACTION", 7, "순서와 상태", "이미 지원했으니 면접 질문을 준비한다", status="지원 완료", expected_output="interview_questions")
    for name, value in (("events", events), ("applications", applications), ("profiles", profiles), ("past_applications", []), ("interviews", [])):
        dump(root / f"{name}.json", value)
    write(root / "cases.jsonl", "\n".join(json.dumps(c, ensure_ascii=False) for c in cases))
    write(root / "questions.jsonl", "\n".join(json.dumps(q, ensure_ascii=False) for q in questions))


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--seed", type=int, required=True)
    parser.add_argument("--practice", action="store_true", help="연습용 직업으로 만든다")
    parser.add_argument("--rebuild", action="store_true", help="작가 모델을 부르지 않고 author.json으로 파일만 다시 만든다")
    args = parser.parse_args()
    if (args.out / "manifest.json").exists():
        raise SystemExit("이미 얼린 시험지입니다. 새 폴더에 만드세요.")
    if args.rebuild:
        author = json.loads((args.out / "author.json").read_text(encoding="utf-8"))
    else:
        from langchain.chat_models import init_chat_model
        from langchain_core.callbacks import UsageMetadataCallbackHandler

        from app.config import Settings

        settings, usage = Settings(), UsageMetadataCallbackHandler()
        name = settings.model_light or settings.model
        model = init_chat_model(name)
        model.callbacks = [usage]
        with ThreadPoolExecutor(8) as pool:
            people = list(pool.map(lambda x: make_person(model, args.seed, *x), enumerate(PRACTICE if args.practice else JOBS, 1)))
        author = {"seed": args.seed, "model": name, "usage": usage.usage_metadata, "people": people}
        dump(args.out / "author.json", author)
    build(args.out, author["people"])
    print(f"{args.out}: 사람 {len(author['people'])}명, 모델 {author['model']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
