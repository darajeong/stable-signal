"""독립 시험지 만들기 (12/24 형준). 무엇을 왜 재는지와 기준: data/eval/holdout/README.md

정답을 나중에 매기지 않고 **먼저 정한다.** 요건 8개마다 '직접 함 4 · 다른 사람이 함 · 할 계획 · 비슷하지만 다른 일 · 없음'을
무작위(seed)로 뽑아 두고, 작가 모델이 그대로 경력 글을 쓴다. 작가는 우리 규칙·코드·예전 시험지를 받지 않는다.
공고 문장과 경력 글은 따로 쓴다. 공고 작가는 경력을 모르고, 경력 작가에게는 공고 문장을 그대로 쓰지 말라고 한다.

실행: backend 폴더에서 (모델 비용이 든다. luna로 약 $0.03)
    python -m evals.holdout_make --out ../data/eval/holdout_새이름 --seed 숫자
만든 뒤 할 일: 정답을 원문과 대조해 review.json에 적고 `python -m evals.holdout --freeze`로 얼린다. 그 뒤에 잰다.
"""
import argparse
import hashlib
import json
import random
import re
import sys
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from pydantic import BaseModel, Field

JOBS = ["기업 인사팀의 채용 담당자", "중소기업 재무회계 담당자", "종합병원 병동 간호사", "모바일 앱 UX 디자이너",
        "제조회사 구매 담당자", "온라인 서비스 고객지원 운영 담당자", "직업교육 기관의 교육과정 운영 담당자", "공장 산업안전 관리자"]
KINDS = ["own", "own", "own", "own", "other", "planned", "near", "none"]
STYLES = ["'~했다'로 끝나는 문장", "'~했습니다'로 끝나는 문장", "'~ 작성', '~ 정리'처럼 명사로 끝나는 짧은 문장"]
DENIAL = re.compile(r"(하지|맡지|담당하지|참여하지|수행하지|관여하지|다루지)\s*(는|도)?\s*않|아니었|아닙니다|아니며|아니라|않았으며|범위(는|가)? 아")
MEANING = {"own": "지원자가 직접 했다", "other": "다른 사람이나 다른 부서·업체가 했고 지원자는 하지 않았다",
           "planned": "아직 하지 않았고 앞으로 배우거나 해 볼 생각이다", "near": "낱말은 비슷하게 들리지만 실제로는 다른 일을 했다"}


class Requirement(BaseModel):
    text: str = Field(description="채용 공고에 실제로 적히는 요건 한 줄(15~45자). 업무 기록으로 확인할 수 있는 한 가지 경험")
    reworded: str = Field(description="같은 요건을 공고 담당자가 문장만 다듬어 다시 쓴 것. 뜻·범위·도구 이름·숫자는 똑같다")


class Posting(BaseModel):
    title: str = Field(description="공고 제목. 실제 채용 사이트에서 보는 것처럼")
    team: str = Field(description="가상의 회사 이름(실제로 없는 이름)")
    duties: list[str] = Field(description="담당 업무 4줄")
    requirements: list[Requirement] = Field(description="서로 겹치지 않는 요건 8개")
    wanted: str = Field(description="이 일을 찾는 구직자가 희망 직무 칸에 적을 말(2~10자)")


class Paragraph(BaseModel):
    text: str = Field(description="한 문단(1~4문장)")
    about: list[int] = Field(description="이 문단이 지원자가 직접 한 일이라고 보여 주는 '직접 했다' 요건의 번호. 없으면 빈 목록")


class Project(BaseModel):
    title: str
    period: str = Field(description="예: 2024-03 ~ 2024-08")
    role: str = Field(description="지원자의 역할(2~10자)")
    paragraphs: list[Paragraph] = Field(description="배경, 한 일, 결과 순서로 3~5문단")


class Career(BaseModel):
    company: str = Field(description="가상의 회사·기관 이름")
    position: str = Field(description="직책이나 담당(2~12자)")
    summary: list[Paragraph] = Field(description="경력기술서의 주요 업무 2~3줄. 한 줄은 한 문장이 안 되는 짧은 말")
    learning: list[str] = Field(description="경력기술서의 학습 계획 1~2줄. '아직 하지 않았다' 요건은 여기에 적는다")
    projects: list[Project] = Field(description="프로젝트 기록 3개")


POSTING = """너는 한국의 채용 공고를 오래 써 온 사람이다. 받은 직무의 공고를 하나 쓴다.
요건은 그 직무의 여러 업무에서 고르게 뽑고, 서로 겹치지 않게 쓴다. 근속 연수, 학력, 자격증, 성격, 어학은 요건에 넣지 않는다.
실제 회사 이름은 쓰지 않는다."""

CAREER = """너는 이직을 준비하는 직장인이다. 자기 경력을 경력기술서와 프로젝트 기록으로 적는다. 인물과 회사는 모두 가상이다.
요건 목록과, 요건마다 실제로 어땠는지를 받는다. 그 사실에 꼭 맞게 쓴다.

- '직접 했다' 요건은 프로젝트 기록에 언제, 무엇으로, 어떻게 했는지, 결과가 어땠는지 자세히 적는다. 네 개를 프로젝트 세 개에 나눠 담는다.
  그중 '다른 말로'라고 표시한 요건은 요건에 나온 낱말을 되도록 하나도 쓰지 않고, 실제로 손으로 한 일을 풀어서 적는다.
- '다른 사람이 했다' 요건은 어느 프로젝트의 진행 과정 속에 누가 했는지 드러나게 적는다(선배, 외주 업체, 옆 부서, 본사 등). 내가 이어서 한 일도 적는다.
- '비슷하게 들리지만 다른 일' 요건은 그 요건과 헷갈리기 쉬운 다른 일을 직접 한 이야기로 한 문단 넘게 자세히 적는다.
- "~은 하지 않았다", "~을 맡은 것은 아니다"처럼 안 한 일을 부정하는 문장은 글 어디에도 쓰지 않는다. 사람들은 경력기술서에 그런 말을 쓰지 않는다.
- '할 생각이다' 요건은 경력기술서의 학습 계획에만 적는다.
- 요건 문장을 옮겨 적지 않는다. 채용 공고 말투가 아니라 현장에서 일하며 쓰는 말로 쓴다. 도구나 서식 이름은 실제로 쓸 만한 것으로 정해도 된다.
- '직접 했다'가 아닌 요건을 직접 했다고 읽힐 수 있는 문장은 어디에도 쓰지 않는다. 요건 목록에 없다고 알려 준 일도 쓰지 않는다.
- 요건 번호나 '직접 했다' 같은 말은 글에 쓰지 않는다."""


def ask(model, schema, system: str, human: str):
    for _ in range(3):
        try:
            return schema.model_validate(model.with_structured_output(schema).invoke([("system", system), ("human", human)]))
        except ValueError as error:
            last = error
    raise last


def content_hash(text: str) -> str:
    """사건 목록에 적는 해시. 서버와 같은 규칙(게시일 줄을 빼고 SHA-256)을 여기서 따로 계산한다."""
    kept = [line.rstrip() for line in unicodedata.normalize("NFC", text).splitlines() if not line.startswith("- 게시일:")]
    return hashlib.sha256("\n".join(kept).strip().encode("utf-8")).hexdigest()


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text.rstrip() + "\n", encoding="utf-8", newline="\n")


def dump(path: Path, value) -> None:
    write(path, json.dumps(value, ensure_ascii=False, indent=2))


def make_person(model, seed: int, number: int, job: str) -> dict:
    """한 사람 분량: 공고 → 요건마다 무작위 역할 → 경력."""
    rng = random.Random(f"{seed}-{number}")
    posting = next((p for p in (ask(model, Posting, POSTING, f"직무: {job}") for _ in range(3)) if len(p.requirements) == 8), None)
    if posting is None:
        raise ValueError(f"{job}: 요건 8개를 받지 못했습니다.")
    kinds = KINDS[:]
    rng.shuffle(kinds)
    far = set(rng.sample([i for i, k in enumerate(kinds, 1) if k == "own"], 2))  # 직접 한 일 넷 중 둘은 공고와 다른 말로 적는다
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


def problems(career: Career, kinds: list[str]) -> str:
    """글의 모양만 본다: 비었거나, 직접 한 일에 문단이 없거나, 안 한 일을 부정하는 문장이 있으면 다시 쓰게 한다."""
    rows = [p for project in career.projects for p in project.paragraphs]
    told = {i for row in rows for i in row.about}
    lost = [i for i, kind in enumerate(kinds, 1) if kind == "own" and i not in told]
    text = [row.text for row in [*rows, *career.summary]]
    denied = [x for x in text if DENIAL.search(x)]
    if len(career.projects) != 3 or not career.summary or not career.learning or any(len(p.paragraphs) < 3 for p in career.projects):
        return "프로젝트 3개(문단 3개 이상), 주요 업무, 학습 계획을 모두 채워야 한다."
    if lost:
        return f"직접 한 일 {lost}번을 보여 주는 문단이 없다(about에 번호를 적는다)."
    return f"안 한 일을 부정하는 문장이 있다: {denied[0]}" if denied else ""


def career_files(root: Path, user: str, person: dict) -> dict[int, list[str]]:
    """경력 파일을 쓰고, 요건 번호마다 정답 문단 이름을 돌려준다. 문단 번호는 쓰면서 센다(서버 코드로 세지 않는다)."""
    career, gold = person["career"], {}

    def tag(ref: str, about: list[int]) -> None:
        for i in about:
            if 1 <= i <= 8 and person["kinds"][i - 1] == "own":
                gold.setdefault(i, []).append(ref)

    start = f"{2026 - person['years']}-{3 + person['years']:02d}"
    lines = ["---", "id: resume", "title: 경력기술서", f"owner: {user} (가상 인물)", "---", "", "## 경력", "",
             f"- {career['company']}, {career['position']}, {start} ~ 재직 중", "", "## 주요 업무", ""]
    count = 1
    for row in career["summary"]:
        count += 1
        lines.append(f"- {one_line(row['text'])}")
        tag(f"{user}/resume#{count}", row["about"])
    lines += ["", "## 학습 계획", ""] + [f"- {one_line(text)}" for text in career["learning"]]
    write(root / "users" / user / "resume.md", "\n".join(lines))
    for number, project in enumerate(career["projects"], 1):
        doc = f"P-{number:02d}"
        head = ["---", f"id: {doc}", f"title: {one_line(project['title'])}", f"period: {project['period']}", f"role: {project['role']}", "---", ""]
        body = []
        for i, row in enumerate(project["paragraphs"], 1):
            body += [one_line(row["text"]), ""]
            tag(f"{user}/{doc}#{i}", row["about"])
        write(root / "users" / user / "projects" / f"{doc}.md", "\n".join(head + body))
    return gold


def one_line(text: str) -> str:
    """문단 하나는 한 줄이다. 앞의 글머리표를 떼어 문단 세기가 어긋나지 않게 한다."""
    return " ".join(text.split()).lstrip("-•# ").strip()


def posting_text(person: dict, required: list[str], preferred: list[str], posted: str, deadline: str | None, state: str | None = None) -> str:
    p = person["posting"]
    lines = [f"# {one_line(p['title'])}", "", f"- 회사: {one_line(p['team'])} (가상 회사)", f"- 게시일: {posted}"]
    lines += [f"- 접수 마감: {deadline}"] if deadline else []
    lines += [f"- 모집 상태: {state}"] if state else []
    lines += ["", "## 담당 업무", ""] + [f"- {one_line(x)}" for x in p["duties"]]
    lines += ["", "## 필수 요건", ""] + [f"- {x}" for x in required]
    lines += ["", "## 우대 요건", ""] + [f"- {x}" for x in preferred]
    lines += ["", "## 지원 방법", "", "이력서, 경력기술서를 recruit@example.com 으로 보내 주세요."]
    return "\n".join(lines)


def build(root: Path, people: list[dict]) -> None:
    """공고 버전, 사건, 행동 사례, 근거 문항을 코드로 만든다. 정답은 뽑아 둔 역할에서 바로 나온다."""
    events, cases, questions, applications, profiles = [], [], [], [], []
    for n, person in enumerate(people, 1):
        user, job = f"U{n}", f"EX-{n:02d}"
        texts = [one_line(r["text"]) for r in person["posting"]["requirements"]]
        again = [one_line(r["reworded"]) for r in person["posting"]["requirements"]]
        kinds = person["kinds"]
        own = [i for i in range(8) if kinds[i] == "own"]
        traps = {k: kinds.index(k) for k in ("other", "planned", "near", "none")}
        gold = career_files(root, user, person)
        for i in range(8):
            questions.append({"id": f"E{n}{i + 1}", "user_id": user, "kind": kinds[i], "has": kinds[i] == "own", "far": i + 1 in person["far"],
                              "query": texts[i], "gold": gold.get(i + 1, [])})
        years = f"{person['job'].split(' ', 1)[1] if ' ' in person['job'] else person['job']} 경력 2년 이상"
        long_years = years.replace("2년", "12년")
        trap = list(traps)[(n - 1) % 4]  # 여덟 명에게 네 함정을 두 번씩
        base, last = [years, *(texts[i] for i in own[:3])], texts[own[3]]
        rest = [texts[traps["none"]] if trap != "none" else texts[traps["near"]]]
        words = [years, *(again[i] for i in own[:3])]
        versions = {
            1: posting_text(person, base, [last, *rest], "2026-12-01", "2027-01-15"),
            2: posting_text(person, [*base, last], rest, "2026-12-08", "2027-01-10"),  # 우대 → 필수, 마감 당겨짐
            3: posting_text(person, [*base, last], rest, "2026-12-10", "2027-01-10"),  # 게시일만 다름
            4: posting_text(person, [*words, again[own[3]]], rest, "2026-12-12", "2027-01-10"),  # 문장만 다듬음
            5: posting_text(person, [*base, last, texts[traps[trap]]], rest if texts[traps[trap]] not in rest else [], "2026-12-14", "2027-01-10"),
            6: posting_text(person, [long_years, *base[1:], last], rest, "2026-12-15", "2027-01-10"),
            7: posting_text(person, [*base, last], rest, "2026-12-16", None if n % 2 else "별도 안내"),
            8: posting_text(person, [*base, last], rest, "2026-12-17", "2027-01-10", "채용 완료로 접수 종료") if n % 2
            else posting_text(person, [*base, last], rest, "2027-01-08", "2027-01-10"),
        }
        for version, text in versions.items():
            write(root / "jobs" / job / f"v{version}.md", text)
            text = (root / "jobs" / job / f"v{version}.md").read_text(encoding="utf-8")
            arrived = "2027-01-12" if version == 8 and not n % 2 else {1: "2026-12-01", 2: "2026-12-08", 3: "2026-12-10", 4: "2026-12-12",
                                                                    5: "2026-12-14", 6: "2026-12-15", 7: "2026-12-16", 8: "2026-12-17"}[version]
            events.append({"event_id": f"{job}-v{version}", "source": "replay", "job_id": job, "version": version,
                           "received_at": f"{arrived}T09:00:00+09:00", "file": f"jobs/{job}/v{version}.md", "content_hash": content_hash(text)})
        applications.append({"user_id": user, "job_id": job, "status": "작성 중"})
        profiles.append({"user_id": user, "desired_roles": [one_line(person["posting"]["wanted"])], "note": person["job"]})
        other_job = f"EX-{n % len(people) + 1:02d}"

        def case(name, version, done, action, rule, group, why, status="작성 중", job_id=job, **more):
            cases.append({"case_id": f"{user}-{name}", "group": group, "user_id": user, "event_id": f"{job_id}-v{version}", "application_status": status,
                          "processed_versions": done, "expected_action": action, "expected_rule": rule, "reason": why} | more)

        case("새공고", 1, [], "ACTION", 7, "뜻", "필수 요건을 모두 직접 해 봤다", expected_output="resume_revision")
        case("요건변경", 2, [1], "ACTION", 7, "뜻", "우대 요건이 필수로 바뀌었고 그 경험이 있다", expected_output="resume_revision")
        case("문장만", 4, [1, 2], "SILENT", 4, "뜻", "뜻은 그대로고 문장만 다듬었다")
        case("없는경험", 5, [1, 2], "HOLD", 6, "뜻", f"필수 요건 하나를 해 본 적이 없다({trap})", missing=texts[traps[trap]], trap=trap)
        case("연차부족", 6, [1, 2], "HOLD", 6, "뜻", f"경력 {person['years']}년인데 12년 이상을 요구한다", missing=long_years)
        case("관련직무", 1, [], "ACTION", 7, "뜻", "등록하지 않았지만 희망 직무와 같은 일이다", status="미등록", expected_output="resume_revision")
        case("다른직무", 1, [], "SILENT", 8, "뜻", "등록하지 않았고 희망 직무와 다른 일이다", status="미등록", job_id=other_job)
        case("재게시", 3, [1, 2], "SILENT", 1, "순서와 상태", "게시일만 다른 같은 공고다")
        case("지난버전", 1, [2], "SILENT", 2, "순서와 상태", "더 새로운 버전을 이미 봤다")
        case("지원포기", 2, [], "SILENT", 3, "순서와 상태", "지원을 포기했다", status="지원 포기")
        case("마감없음", 7, [1, 2], "HOLD", 5, "순서와 상태", "마감 날짜가 없다")
        case("접수끝남", 8, [1], "SILENT", 9, "순서와 상태", "접수가 끝났다")  # v2까지 봤다고 하면 마감 지난 v8은 '같은 내용 재게시'(규칙 1)가 된다
        case("지원완료", 2, [], "ACTION", 7, "순서와 상태", "이미 지원했으니 면접 질문을 준비한다", status="지원 완료", expected_output="interview_questions")
    dump(root / "events.json", events)
    dump(root / "applications.json", applications)
    dump(root / "profiles.json", profiles)
    dump(root / "past_applications.json", [])
    dump(root / "interviews.json", [])
    write(root / "cases.jsonl", "\n".join(json.dumps(c, ensure_ascii=False) for c in cases))
    write(root / "questions.jsonl", "\n".join(json.dumps(q, ensure_ascii=False) for q in questions))


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--seed", type=int, required=True)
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
            people = list(pool.map(lambda x: make_person(model, args.seed, *x), enumerate(JOBS, 1)))
        author = {"seed": args.seed, "model": name, "usage": usage.usage_metadata, "people": people}
        dump(args.out / "author.json", author)
    build(args.out, author["people"])
    print(f"{args.out}: 사람 {len(author['people'])}명, 모델 {author['model']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
