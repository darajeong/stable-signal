"""내 자료 RAG(app/career_rag.py): 근거가 없으면 충족이라고 하지 않고, 출처와 숫자는 서버가 다시 확인한다."""
from unittest.mock import Mock

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import career_rag as rag
from app.config import Settings
from app.main import create_app

DOCS = [
    {"id": "p-ott", "title": "OTT 콘텐츠 제휴 공동 프로모션", "text": "배경: 신작 구매가 2주 뒤 급감했다.\n한 일: CP 6곳과 할인 조건을 협상했다.\n성과: TVOD 매출 +38%"},
    {"id": "p-voc", "title": "VOC 기반 고객 경험 개선", "text": "한 일: 문의 1,200건을 유형별로 나눠 원인을 찾았다.\n성과: 결제 문의 30% 감소"},
    {"id": "profile", "kind": "프로필", "title": "프로필", "text": "자격증: ADsP(데이터분석 준전문가)\n어학: 영어 OPIc IH"},
]


def body(*texts, **more):
    return rag.MatchBody(requirements=[{"id": f"r{i}", "text": t} for i, t in enumerate(texts)], documents=DOCS, **more)


def fake(*answers):
    model = Mock()
    model.with_structured_output.return_value.invoke.side_effect = list(answers)
    return model


def verdict(number, status, refs, reason="이유예요."):
    return {"number": number, "status": status, "refs": refs, "reason": reason}


def test_no_evidence_is_never_met():
    """출처를 대지 못한 충족, 보여 주지 않은 출처를 댄 충족은 근거 없음으로 바뀐다."""
    model = fake({"items": [verdict(1, "충족", []), verdict(2, "충족", [999]), verdict(3, "충족", [102, 102])]})
    items = rag.match(body("수의사 면허를 가지신 분", "동물병원 근무 경험", "제휴 조건 협상 경험"), model, 0)["items"]
    assert [i["status"] for i in items] == ["근거 없음", "근거 없음", "충족"]
    assert [e["ref"] for e in items[2]["evidence"]] == ["p-ott#2"]
    assert items[0]["evidence"] == items[1]["evidence"] == []


def test_years_are_compared_by_code():
    model = fake({"items": [verdict(n, "충족", [102]) for n in (1, 2, 3)]})
    items = rag.match(body("제휴 경력 3년 이상", "제휴 경력 5년 이상", "제휴 경력 9년 이상", years=4.2), model, 0)["items"]
    assert [i["status"] for i in items] == ["충족", "부분 충족", "근거 없음"]
    assert "0.8년 모자라요" in items[1]["reason"]


@pytest.mark.parametrize("model", [None, "실패"])
def test_without_model_only_asks_to_check(model):
    """모델이 없거나 실패하면 충족이라고 하지 않는다."""
    if model:
        model = Mock()
        model.with_structured_output.return_value.invoke.side_effect = RuntimeError
    result = rag.match(body("수의사 면허를 가지신 분", "할인 조건 협상 경험"), model, 0)
    assert not result["ai"]
    assert [i["status"] for i in result["items"]] == ["근거 없음", "확인 필요"]


def test_missing_verdict_is_not_met():
    items = rag.match(body("할인 조건 협상 경험", "수의사 면허"), fake({"items": []}), 0)["items"]
    assert "충족" not in {i["status"] for i in items}


class Meaning:
    """뜻이 같은 말을 같은 방향으로 놓는 가짜 임베딩"""

    def embed_documents(self, texts):
        return [[1.0, 0.0] if "불편" in t or "문의" in t else [0.0, 1.0] for t in texts]


def test_meaning_search_finds_other_words():
    """'손님이 불편해하던 일'은 낱말이 겹치지 않아도 VOC 프로젝트를 찾는다."""
    rag._vectors.clear()
    rows = rag.chunks([rag.Doc(**d) for d in DOCS])
    query = ["손님이 불편해하던 일"]
    assert "p-voc" not in rag.top_docs(rag.search_many(rows, query)[0], 1)
    assert rag.top_docs(rag.search_many(rows, query, model=Meaning())[0], 1) == ["p-voc"]


def test_embedding_failure_falls_back_to_keywords():
    rag._vectors.clear()
    broken = Mock()
    broken.embed_documents.side_effect = RuntimeError
    rows = rag.chunks([rag.Doc(**d) for d in DOCS])
    assert rag.top_docs(rag.search_many(rows, ["할인 조건 협상"], model=broken)[0], 1) == ["p-ott"]


def test_embedding_cache_has_a_limit(monkeypatch):
    rag._vectors.clear()
    monkeypatch.setattr(rag, "CACHE", 3)
    model = Mock()
    model.embed_documents.side_effect = lambda texts: np.ones((len(texts), 2))
    rag.embed([f"글{i}" for i in range(5)], model)
    assert len(rag._vectors) == 3
    rag.embed(["글4"], model)  # 남아 있는 글은 다시 부르지 않는다
    assert model.embed_documents.call_count == 1


def test_judges_the_field_and_code_judges_the_years():
    """햇수가 모자라면 이유 앞에 몇 년 모자란지 코드가 적는다."""
    model = fake({"items": [verdict(1, "충족", [102], "제휴 협상을 했어요.")]})
    item = rag.match(body("제휴 경력 5년 이상", years=4.2), model, 0)["items"][0]
    assert (item["status"], item["reason"]) == ("부분 충족", "요구 경력 5년보다 0.8년 모자라요. 제휴 협상을 했어요.")


def answer(text, refs=(), **more):
    return {"answer": text, "refs": list(refs), "found": True, **more}


def question(text, **more):
    return rag.AskBody(question=text, documents=DOCS, **more)


def test_ask_returns_only_shown_sources():
    result = rag.ask(question("협상해 본 경험 있어?"), fake(answer("있어요. CP 6곳과 협상했어요.", [102, 7])), 0)
    assert result["ai"] and [r["ref"] for r in result["refs"]] == ["p-ott#2"]
    assert result["refs"][0]["title"] == "OTT 콘텐츠 제휴 공동 프로모션"
    assert result["unverified"] == []


def test_ask_rewrites_unknown_numbers_once():
    model = fake(answer("매출을 52% 늘렸어요.", [103]), answer("매출을 38% 늘렸어요.", [103]))
    result = rag.ask(question("매출 성과 알려줘"), model, 0)
    assert result["answer"] == "매출을 38% 늘렸어요." and result["unverified"] == []
    model = fake(*[answer("매출을 52% 늘렸어요.", [103])] * 2)
    assert rag.ask(question("매출 성과 알려줘"), model, 0)["unverified"] == ["52"]


def test_looks_at_the_rest_before_saying_no(monkeypatch):
    """찾기에서 빠진 경험에 답이 있으면 그 답을 쓰고, 거기에도 없으면 처음 답을 쓴다."""
    monkeypatch.setattr(rag, "ASK_DOCS", 1)
    monkeypatch.setattr(rag, "CAREER_DOCS", 1)
    no = {"answer": "찾지 못했어요.", "refs": [], "found": False}
    model = fake(no, answer("문의를 30% 줄였어요.", [102]))
    result = rag.ask(question("협상"), model, 0)
    assert result["answer"] == "문의를 30% 줄였어요." and [r["ref"] for r in result["refs"]] == ["p-voc#2"]
    shown = [call.args[0][1][1] for call in model.with_structured_output.return_value.invoke.call_args_list]
    assert "협상했다" in shown[0] and "협상했다" not in shown[1] and "30% 감소" in shown[1]
    assert rag.ask(question("협상"), fake(no, {**no, "answer": "여기에도 없어요."}), 0)["answer"] == "찾지 못했어요."


def test_rewrite_is_checked_against_the_career():
    """지원서에 적혀 있어도 경력에 없는 일은 빼고 다시 쓴다. 그래도 남으면 무엇이 확인되지 않았는지 돌려준다."""
    docs = [*DOCS, {"id": "resume", "kind": "지원서", "title": "지원서", "text": "항공권 제휴를 이끌었습니다.", "pin": True}]
    ask = rag.AskBody(question="요약문 고쳐 줘", documents=docs)
    first = answer("고쳤어요.", [101], rewrite="항공권 제휴를 이끌었습니다.")
    model = fake(first, {"unsupported": ["항공권 제휴"]}, answer("항공권은 자료에 없어 뺐어요.", [101, 103], rewrite="CP와 협상했습니다."), {"unsupported": []})
    result = rag.ask(ask, model, 0)
    assert (result["rewrite"], result["unsupported"]) == ("CP와 협상했습니다.", [])
    assert "지원서" not in {r["kind"] for r in result["refs"]} and result["refs"]
    calls = [c.args[0][1][1] for c in model.with_structured_output.return_value.invoke.call_args_list]
    assert "항공권" not in calls[1].split("검사할 문장")[0]  # 지원서 글은 대조할 근거에 넣지 않는다
    assert "- 항공권 제휴" in calls[2]
    stubborn = fake(first, {"unsupported": ["항공권 제휴"]}, first, {"unsupported": ["항공권 제휴"]})
    assert rag.ask(ask, stubborn, 0)["unsupported"] == ["항공권 제휴"]


def test_passage_labels_are_removed_from_answers():
    result = rag.ask(question("강점"), fake(answer("협상이 강점이에요. [102][103] 문의도 줄였어요 [104, 105].", [102])), 0)
    assert result["answer"] == "협상이 강점이에요. 문의도 줄였어요." and result["unverified"] == []


def test_not_found_answer_does_not_promise_what_sig_cannot_do():
    """자료 밖 질문에 '알려 주시면 추천해 드릴게요'처럼 할 수 없는 일을 약속하면 서버가 그 문장을 빼고 시그가 하는 일을 적는다."""
    promise = {"answer": "자료에서 대전 맛집 정보는 찾지 못했어요. 원하는 동네나 음식 종류를 알려 주시면 추천 범위를 좁혀 드릴게요.", "refs": [], "found": False}
    result = rag.ask(question("대전 맛집 알려줘"), fake(promise, promise), 0)
    assert result["answer"] == "자료에서 대전 맛집 정보는 찾지 못했어요. " + rag.OUT_OF_SCOPE and result["found"] is False
    # 사용자가 자료를 더 적어 두라는 안내는 할 수 있는 일이라 남긴다
    hint = {"answer": "자료에서 토익 점수는 찾지 못했어요. 프로필 어학 칸에 적어 두면 다음부터 찾아 답해요.", "refs": [], "found": False}
    assert rag.ask(question("토익 점수 있어?"), fake(hint, hint), 0)["answer"] == hint["answer"]
    # 자료에서 찾은 답은 건드리지 않는다
    found = answer("있어요. CP 6곳과 협상했어요. 어느 공고인지 알려 주시면 맞춰 볼게요.", [102])
    assert rag.ask(question("협상해 본 경험 있어?"), fake(found), 0)["answer"] == found["answer"]
    assert rag.no_promise("음식 종류를 말씀해 주시면 골라 드릴게요.") == "내 자료에서 찾지 못했어요. " + rag.OUT_OF_SCOPE


def test_ask_prompt_says_sig_only_answers_from_materials():
    assert "할 수 없는 일을 해 주겠다고 하거나" in rag.ASK_PROMPT and "이직 준비와 상관없는 질문" in rag.ASK_PROMPT


def test_career_is_shown_even_when_postings_fill_the_ranking(monkeypatch):
    """공고만 가득한 질문에도 내 경험을 함께 보여 준다. 보고 있는 공고와 비교하거나 지원서를 고칠 때는 내 경험을 모두 본다."""
    monkeypatch.setattr(rag, "CAREER_DOCS", 1)
    jobs = [{"id": f"job{i}", "kind": "공고", "title": f"토스 공고 {i}", "text": "필수 요건: 토스 공고에 맞는 사람", "pin": i == 0} for i in range(8)]
    model = fake(answer("네", [101]), answer("네", [101]), answer("네", [101]))
    rag.ask(rag.AskBody(question="토스 공고 중 할인 협상 경험에 맞는 것", documents=[*jobs, *DOCS]), model, 0)
    resume = {"id": "resume", "kind": "지원서", "title": "지원서", "text": "요약", "pin": True}
    rag.ask(rag.AskBody(question="근거 없는 문장 찾아줘", documents=[resume, *DOCS]), model, 0)
    rag.ask(rag.AskBody(question="부족한 게 뭐야?", documents=[jobs[0], *DOCS]), model, 0)
    shown = [c.args[0][1][1] for c in model.with_structured_output.return_value.invoke.call_args_list]
    assert "할인 조건을 협상했다" in shown[0] and "ADsP" in shown[0]
    assert all(d["title"] in shown[1] and d["title"] in shown[2] for d in DOCS)


def test_answer_without_source_is_asked_once_more():
    """찾았다고 하면서 출처를 빠뜨리면 한 번만 다시 묻는다."""
    model = fake(answer("협상했어요.", []), answer("협상했어요.", [101]))
    result = rag.ask(question("협상"), model, 0)
    assert len(result["refs"]) == 1
    assert "refs가 비어" in model.with_structured_output.return_value.invoke.call_args_list[1].args[0][1][1]


def test_common_words_do_not_decide_the_search():
    assert rag.plain_query("비용을 아낀 경험 있어?") == "비용을 아낀"
    assert rag.plain_query("경험 있어?") == "경험 있어?"
    assert rag.plain_query("경험치 분석") == "경험치 분석"


def test_passage_numbers_are_not_known_numbers():
    """문단 번호 102는 자료에 적힌 숫자가 아니다."""
    assert rag.ask(question("협상"), fake(*[answer("102곳과 협상했어요.", [102])] * 2), 0)["unverified"] == ["102"]


def test_numbers_ignore_commas_and_single_digits():
    assert rag.unknown_numbers("문의 1200건, 3가지", "문의 1,200건") == []
    assert rag.unknown_numbers("전환율 5.5%", "전환율 3.1%") == ["5.5"]


def test_ask_shows_pinned_documents():
    """지금 보고 있는 공고는 낱말이 겹치지 않아도 모델에게 보여 준다."""
    docs = DOCS + [{"id": "job", "kind": "공고", "title": "카카오 · 마케팅", "text": "마감: 1월 4일", "pin": True}]
    model = fake(answer("네", [101]))
    rag.ask(rag.AskBody(question="협상", documents=docs), model, 0)
    assert "] 마감: 1월 4일" in model.with_structured_output.return_value.invoke.call_args.args[0][1][1]


def mail(n, title, text="공고 글: 제목만 알고 있음"):
    return {"id": f"mail:{n}", "kind": "공고", "title": f"{title} (메일로 온 공고)", "text": text, "pin": True}


MAILS = [mail(0, "가 · 데이터 분석가", "소식: 바뀜\n햇수 비교: 공고는 5년 이상, 사용자의 총 경력은 4.2년 → 0.8년 모자람"), mail(1, "나 · 용접공"),
         mail(2, "다 · 제휴 담당자", "햇수 비교: 공고는 3년 이상, 사용자의 총 경력은 4.2년 → 채움"), mail(3, "라 · 제휴 매니저"), mail(4, "마 · 마케터")]
# 문단 번호: 공고 101·103·104·105·106, 내 자료는 107부터


def picked(number, fit="맞음", refs=(107,), reason="제휴 경험과 이어져요."):
    return {"number": number, "fit": fit, "reason": reason, "refs": list(refs)}


def asked(*answers, question="메일로 온 공고 중에 나랑 맞는 거 골라줘", **more):
    model = fake(*answers)
    return rag.ask(rag.AskBody(question=question, documents=[*MAILS, *DOCS], pick=True, **more), model, 0), model.with_structured_output.return_value.invoke.call_args_list


def test_pick_orders_and_counts_by_code():
    """모델은 공고마다 판정만 한다. 햇수가 모자란 공고는 뒤로 보내고, 3개까지 이유를 쓰고, 나머지는 이름과 개수만 말한다."""
    result, calls = asked({"items": [picked(101), picked(103, "다름", ()), picked(104), picked(105, reason="제휴와 이어지지만 영어는 확인되지 않아요."), picked(106, "가까움")]})
    text = result["answer"]
    assert text.startswith("메일로 온 공고 5개 중 4개가") and "(메일로 온 공고)" not in text
    assert [line.split(":")[0] for line in text.splitlines() if line.startswith("•")] == ["• 다 · 제휴 담당자", "• 라 · 제휴 매니저", "• 마 · 마케터"]
    assert "경력 3년 이상 조건은 총 경력으로 채워요." in text and "이 밖에 '가 · 데이터 분석가'도 이어져요. 나머지 1개는 직무가 달라서 뺐어요." in text
    assert len(calls) == 1 and "101" in calls[0].args[0][1][1] and [r["doc_id"] for r in result["refs"]] == ["p-ott", "mail:2", "mail:3", "mail:4"]


def test_pick_says_the_missing_years_and_nothing_without_proof():
    """모자란 햇수는 코드가 적는다. 내 자료에서 근거를 대지 못했거나 공고 문단만 근거로 댄 것은 맞는다고 하지 않는다."""
    others = [picked(103, "다름", ()), picked(104, refs=()), picked(105, refs=(105,)), picked(106, "다름", ())]
    assert "다만 경력 5년 이상을 찾는데 총 경력이 0.8년 모자라요." in asked({"items": [picked(101), *others]})[0]["answer"]
    assert asked({"items": [picked(101, "다름", ()), *others]})[0]["answer"] == "메일로 온 공고 5개를 봤는데, 희망 직무나 해 온 일과 이어지는 공고는 없어요."


def test_pick_asks_again_once_for_missed_postings():
    full = [picked(n, "다름", ()) for n in (101, 103, 104, 105, 106)]
    result, calls = asked({"items": [picked(104)]}, {"items": [*full[:2], picked(104), *full[3:]]})
    assert "5개 중 1개" in result["answer"] and len(calls) == 2 and "나 · 용접공" in calls[1].args[0][1][1].split("주의:")[1]
    result, calls = asked({"items": [picked(104)]}, {"items": [picked(104)]})
    assert "4개는 판단하지 못했어요" in result["answer"] and len(calls) == 2
    result, _ = asked({"items": [*full[:4], picked(106, reason="성과가 77% 늘었어요.")]}, {"items": [*full[:4], picked(106, reason="성과가 77% 늘었어요.")]})
    assert result["unverified"] == ["77"]


def test_mail_rules_only_when_mails_are_sent():
    """메일 공고가 없는 질문에는 쓰던 지시문 그대로. 골라 달라는 표시만 있고 메일 공고가 없으면 평소처럼 답한다."""
    model = fake(answer("네", [101]), answer("네", [101]))
    rag.ask(rag.AskBody(question="협상 경험 있어?", documents=DOCS, pick=True), model, 0)
    rag.ask(rag.AskBody(question="가 공고 나랑 맞아?", documents=[*MAILS, *DOCS]), model, 0)
    system = [c.args[0][0][1] for c in model.with_structured_output.return_value.invoke.call_args_list]
    assert system[0] == rag.ASK_PROMPT and system[1] == rag.ASK_PROMPT + rag.MAIL_PROMPT


@pytest.fixture
def client(tmp_path):
    model = fake(answer("있어요.", [102]), RuntimeError("비밀 내용"), answer("네", [101]))
    settings = Settings(database_url=f"sqlite:///{tmp_path}/test.db", model="", model_light="", rag_limit=3)
    with TestClient(create_app(settings, model)) as client:
        yield client


def test_api(client):
    ask = {"question": "협상 경험 있어?", "documents": DOCS}
    assert client.post("/rag/ask", json=ask).status_code == 401
    session = client.post("/sessions").json()["session_id"]
    client.headers["Authorization"] = f"Bearer {session}"
    assert client.post("/rag/ask", json={**ask, "question": "  "}).status_code == 422
    assert client.post("/rag/ask", json={**ask, "documents": DOCS * 2}).status_code == 422  # 같은 문서 id
    huge = [{"id": f"d{i}", "title": "글", "text": "가" * 6000} for i in range(11)]
    assert client.post("/rag/ask", json={**ask, "documents": huge}).status_code == 422
    assert client.post("/rag/ask", json=ask).json()["refs"][0]["doc_id"] == "p-ott"
    failed = client.post("/rag/ask", json=ask)
    assert failed.status_code == 502 and "비밀" not in failed.text
    assert client.post("/rag/ask", json=ask).status_code == 200
    assert client.post("/rag/ask", json=ask).status_code == 429
    match = {"documents": DOCS, "requirements": [{"id": "r0", "text": "협상 경험"}]}
    assert client.post("/rag/match", json=match).status_code == 429  # 두 기능이 같은 횟수를 쓴다
    assert client.get("/state", params={"user_id": "U1"}).json()["runs_used"] == 0  # 체험 횟수는 줄지 않는다
