"""담당 B. 근거 검색 결과로 적합도와 앞에 둘 프로젝트 순위(TOP5)를 계산한다 (노션 12/18 career-matcher).

모델 없이 계산하므로 모델을 붙이지 않은 배포 서버에서도 화면(/jobs/[id]/match)에 나온다.
근거는 search 단계가 본인이 한 일만 남긴 것(supports)을 그대로 쓴다.
"""
from ..contracts import Evidence, Facts, Matching

TOP = 5
WEIGHT = {"필수": 2, "우대": 1}  # 필수 요건을 우대 요건보다 두 배로 친다


def project_of(ref: str) -> str | None:
    """"U1/P-03#2" -> "U1/P-03". 경력기술서 줄("U1/resume#4")은 프로젝트가 아니다."""
    source = ref.split("#")[0]
    return None if source.endswith("/resume") else source


def matching(facts: Facts, evidence: dict[str, list[Evidence]]) -> Matching:
    requirements = [(r, "필수") for r in facts["required"]] + [(r, "우대") for r in facts["preferred"]]
    rows = [
        {"requirement": r, "kind": kind, "refs": [row["ref"] for row in evidence.get(r, [])]}
        for r, kind in requirements
    ]

    def count(kind: str) -> list[int]:
        mine = [row for row in rows if row["kind"] == kind]
        return [sum(bool(row["refs"]) for row in mine), len(mine)]

    required, preferred = count("필수"), count("우대")
    total = WEIGHT["필수"] * required[1] + WEIGHT["우대"] * preferred[1]
    met = WEIGHT["필수"] * required[0] + WEIGHT["우대"] * preferred[0]

    projects: dict[str, dict] = {}
    for r, kind in requirements:
        for row in evidence.get(r, []):
            project = project_of(row["ref"])
            if project is None:
                continue
            entry = projects.setdefault(
                project, {"project": project, "title": row["title"], "requirements": [], "refs": [], "points": 0, "score": 0.0},
            )
            if r not in entry["requirements"]:
                entry["requirements"].append(r)
                entry["points"] += WEIGHT[kind]
            if row["ref"] not in entry["refs"]:
                entry["refs"].append(row["ref"])
            entry["score"] += row["score"]
    ranked = sorted(projects.values(), key=lambda p: (-p["points"], -p["score"], p["project"]))[:TOP]
    for entry in ranked:
        entry["score"] = round(entry["score"], 3)

    return {
        "fit": {"score": round(100 * met / total) if total else 0, "required": required, "preferred": preferred},
        "requirements": rows,
        "top_projects": ranked,
    }
