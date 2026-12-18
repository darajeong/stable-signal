"""다라 · 검색 비교 Hit@3 (evals/hit_at_3.py) — 질문 파일이 맞는지, 개선이 기본보다 나쁘지 않은지."""
from app.search import _public_rows
from evals.hit_at_3 import is_mixed, load_questions, run_local


def test_posting_questions_point_at_real_paragraphs():
    rows = {row["ref"]: row for row in _public_rows("posting")}
    posting = [q for q in load_questions() if q["kind"] == "posting"]
    assert len(posting) == 7
    for q in posting:
        for gold in q["gold"]:
            row = rows[gold["ref"]]
            assert (row["job_id"], row["version"]) == (q["job_id"], q["version"]), q["question_id"]
            assert gold["quote"] in row["text"], q["question_id"]


def test_improved_is_not_worse_and_never_mixed():
    results = run_local(load_questions(), ["키워드", "키워드+필터"])  # 벡터는 OpenAI 키가 필요해서 테스트에서는 키워드만
    base, improved = results["키워드"]["rows"], results["키워드+필터"]["rows"]
    assert sum(r["hit"] for r in improved) >= sum(r["hit"] for r in base)
    assert not any(r["mixed"] for r in improved)  # 개선은 질문한 종류·버전만 찾는다
    assert all(b["hit"] <= i["hit"] for b, i in zip(base, improved))  # 개선에서 새로 놓친 질문이 없다


def test_mixed_rule():
    career = {"kind": "career", "user_id": "U1"}
    posting = {"kind": "posting", "job_id": "JOB-001", "version": 2}
    assert not is_mixed(["U1/P-03#2", "U1/resume#1"], career)
    assert is_mixed(["U1/P-03#2", "JOB-001/v2#11"], career)
    assert not is_mixed(["JOB-001/v2#11", "JOB-001/v2#12"], posting)
    assert is_mixed(["JOB-001/v2#11", "JOB-001/v3#11"], posting)
