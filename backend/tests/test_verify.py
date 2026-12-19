"""AI 재확인(steps/verify.py)을 가짜 모델로 확인한다. 실제 모델은 부르지 않는다.

실제 모델 결과는 evals/evidence_check.py --judge로 잰다(data/eval/evidence_rules.md 4차).
"""
from app import data
from app.steps.verify import Proof, confirm


def passage(ref: str, score: float = 1.0) -> dict:
    user = ref.split("/")[0]
    row = next(row for row in data.career(user) if row["ref"] == ref)
    return {**row, "score": score}


class FakeModel:
    """with_structured_output(Proof).invoke(...)만 흉내 낸다. 받은 메시지를 남긴다."""

    def __init__(self, refs=None, error=None):
        self.refs, self.error, self.messages = refs or [], error, None

    def with_structured_output(self, schema):
        assert schema is Proof
        return self

    def invoke(self, messages):
        self.messages = messages
        if self.error:
            raise self.error
        return Proof(refs=self.refs, reason="테스트")


def test_off_without_model():
    found = [passage("U1/P-06#2")]
    assert confirm(None, "A/B 테스트를 직접 설계한 경험", found) == found


def test_years_requirement_is_not_asked():
    model = FakeModel()
    found = [passage("U1/resume#1")]
    assert confirm(model, "데이터 분석 경력 2년 이상", found) == found
    assert model.messages is None


def test_rejected_passages_are_removed():
    # '웹 방문 기록 설계'의 낱말(설계·테스트·결과)만 겹쳐 A/B 테스트 근거로 남던 문단 (행동 사례 A04)
    model = FakeModel(refs=[])
    assert confirm(model, "A/B 테스트를 직접 설계하고 결과를 해석한 경험",
                   [passage("U1/P-06#2", 9.2), passage("U1/P-06#3", 7.6)]) == []


def test_whole_document_is_shown_and_better_paragraph_is_taken():
    # 후보는 배경 문단(#1)뿐이어도 같은 문서의 '한 일' 문단(#2)을 보고 고를 수 있다
    model = FakeModel(refs=["U1/P-04#2", "[U1/P-04#3]"])
    kept = confirm(model, "A/B 테스트를 직접 설계하고 결과를 해석한 경험", [passage("U1/P-04#1", 3.0)])
    assert [row["ref"] for row in kept] == ["U1/P-04#2", "U1/P-04#3"]
    assert all(row["score"] == 3.0 for row in kept)  # 새로 고른 문단은 그 문서 후보의 점수를 받는다
    shown = model.messages[1][1]
    assert "[U1/P-04#2]" in shown and "[U1/P-04#3]" in shown
    assert "[U1/P-06#2]" not in shown  # 후보 문서가 아닌 문서는 보여 주지 않는다


def test_refs_that_were_not_shown_are_dropped():
    # 보여 주지 않은 문서나 다른 사용자의 출처를 답하면 버린다
    model = FakeModel(refs=["U1/P-04#2", "U2/P-03#2", "U1/P-99#1"])
    kept = confirm(model, "A/B 테스트를 직접 설계하고 결과를 해석한 경험", [passage("U1/P-04#2")])
    assert [row["ref"] for row in kept] == ["U1/P-04#2"]


def test_resume_line_brings_its_project():
    # 이력서 요약 줄('상품 후기 분류 기준 정리')만 걸려도 이어진 프로젝트 문서를 함께 보여 준다
    model = FakeModel(refs=["U1/P-02#2"])
    kept = confirm(model, "비정형 텍스트 데이터를 분류한 경험", [passage("U1/resume#6")])
    assert [row["ref"] for row in kept] == ["U1/P-02#2"]
    assert "[U1/P-02#2]" in model.messages[1][1]


def test_model_error_keeps_rule_result():
    found = [passage("U1/P-04#2")]
    assert confirm(FakeModel(error=RuntimeError("timeout")), "A/B 테스트 경험", found) == found


# AI 근거 찾기(find, EVIDENCE_FALLBACK=1, 근거 판정 5차): 규칙이 세 번 다 못 찾은 요건만 전체 경력에서 고르게 한다.
from app.contracts import Deps  # noqa: E402
from app.steps.verify import find  # noqa: E402


def test_find_off_without_model():
    assert find(None, "BI 도구로 셀프서비스 리포팅 환경을 구축한 경험", "U1") == []


def test_find_shows_only_own_career_and_keeps_shown_refs():
    model = FakeModel(refs=["U1/P-05#2", "U2/P-05#2", "U1/없는#9"])
    found = find(model, "BI 도구로 셀프서비스 리포팅 환경을 구축한 경험", "U1")
    assert [row["ref"] for row in found] == ["U1/P-05#2"]  # 남의 경력·없는 출처는 버린다
    shown = model.messages[1][1]
    assert "[U1/P-05#2]" in shown and "[U1/resume#1]" in shown  # 본인 경력 전체(이력서 포함)
    assert "U2/" not in shown
    assert "전체" in model.messages[0][1]  # 검색 결과가 아니라 전체를 보여 준다고 알린다


def test_find_skips_years_and_survives_errors():
    model = FakeModel(refs=["U1/resume#1"])
    assert find(model, "데이터 분석 경력 2년 이상", "U1") == []
    assert model.messages is None
    assert find(FakeModel(error=RuntimeError("시간 초과")), "BI 대시보드 구축 경험", "U1") == []


def test_graph_asks_finder_only_after_last_search():
    from app.steps.search import search

    class Runtime:
        context = Deps(search=lambda user, query: [], invalid_reason=lambda *a: None, send=lambda *a: None,
                       finder=FakeModel(refs=["U1/P-05#2"]))

    state = {"user_id": "U1", "facts": {"required": ["BI 대시보드 구축 경험"], "preferred": []}}
    assert search({**state, "searches": 0}, Runtime())["missing"] == ["BI 대시보드 구축 경험"]  # 첫 검색에서는 묻지 않는다
    last = search({**state, "searches": 2}, Runtime())
    assert last["missing"] == [] and [r["ref"] for r in last["evidence"]["BI 대시보드 구축 경험"]] == ["U1/P-05#2"]
