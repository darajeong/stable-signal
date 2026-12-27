"""DART 연결(app/dart.py, app/dart_ai.py): 숫자는 원문 그대로, 없는 값은 None, 키는 오류에 남지 않는다. 실제 DART와 모델은 부르지 않는다."""
import io
import json
import zipfile
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient

from app import company_notes, dart, dart_ai
from app.config import Settings
from app.main import create_app

KEY = "k" * 40
E = 100_000_000


def account(sheet, name, *amounts, label="계정"):
    return {"rcept_no": "20260101000001", "sj_div": sheet, "account_id": name, "account_nm": label,
            **{field: str(int(a * E)) for field, a in zip(("thstrm_amount", "frmtrm_amount", "bfefrmtrm_amount"), amounts)}}


ROWS = [
    account("CIS", "ifrs-full_Revenue", 300, 200, 100), account("CIS", "dart_OperatingIncomeLoss", 30, -20, 10), account("CIS", "ifrs-full_ProfitLoss", 20, -30, 5),
    account("SCE", "ifrs-full_ProfitLoss", 999, 999, 999), account("BS", "ifrs-full_Assets", 500, 400, 300), account("BS", "ifrs-full_Liabilities", 200, 150, 100),
    account("BS", "ifrs-full_Equity", 300, 250, 999), account("CF", "-표준계정코드 미사용-", 7, 6, 5, label="유형자산의 취득"),
]
AUDIT = """<TITLE>주석</TITLE><P>(단위: 백만원)</P><TABLE>{rows}</TABLE>"""
TABLE = [("Ⅰ. 유동자산", "", "3,000", "2,000"), ("현금및현금성자산(주석4)", "1,200", "", "1,100", ""), ("자 산 총 계", "", "50,000", "40,000"), ("부 채 총 계", "", "20,000", "15,000"),
         ("자 본 총 계", "", "30,000", "25,000"), ("Ⅰ. 매출액", "21,26", "90,000", "80,000"), ("매출원가", "8,22,26", "60,000", "50,000"), ("Ⅱ. 영업손실", "", "1,000", "(2,000)"),
         ("Ⅲ. 법인세비용차감전순이익", "", "5,000", "4,000"), ("Ⅳ. 법인세비용", "17", "1,000", "-"), ("Ⅴ. 당기연결순이익", "", "4,000", "4,000"), ("II. 투자활동으로 인한 현금흐름", "", "(1,504)", "(1,589)")]


def audit(rows=TABLE):
    return AUDIT.format(rows="".join("<TR>" + "".join(f"<TD><P>{c}</P></TD>" for c in row) + "</TR>" for row in rows))


def packed(**files):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as box:
        for name, text in files.items():
            box.writestr(name + ".xml", text)
    return out.getvalue()


def api(answers):
    """answers(path, params) → dict나 bytes. None이면 DART의 '자료 없음'."""
    def fetch(path, params):
        assert params["crtfc_key"] == KEY
        found = answers(path, params)
        return found if isinstance(found, bytes) else json.dumps(found or {"status": "013"}).encode()
    return dart.Dart(KEY, fetch)


def test_statement_reads_three_years_and_drops_the_year_that_does_not_balance():
    made = api(lambda path, p: {"status": "000", "list": ROWS} if path.startswith("fnltt") and p["bsns_year"] == 2025 and p["reprt_code"] == "11011" and p["fs_div"] == "CFS" else None).statement("lg", "연결", 2025)
    assert [(y["year"], y["revenue"], y["operatingIncome"], y["netIncome"]) for y in made["years"]] == [(2024, 200, -20, -30), (2025, 300, 30, 20)]
    newest = made["years"][-1]
    assert (newest["cogs"], newest["grossProfit"], newest["opex"], newest["cash"], newest["capex"]) == (None, None, 270, None, 7)
    assert made["sources"] == [{"title": "사업보고서 (2025.12)", "no": "20260101000001", "years": [2024, 2025]}] and made["quarters"] == []


def test_costs_written_as_negative_numbers_become_plain_amounts():
    rows = [*ROWS, account("CIS", "ifrs-full_CostOfSales", -120, -80, -40), account("CIS", "dart_TotalSellingGeneralAdministrativeExpenses", -150, -140, -50)]
    made = api(lambda path, p: {"status": "000", "list": rows} if path.startswith("fnltt") and p["bsns_year"] == 2025 and p["reprt_code"] == "11011" and p["fs_div"] == "CFS" else None).statement("lg", "연결", 2025)
    assert [made["years"][-1][k] for k in ("cogs", "grossProfit", "sga")] == [120, 180, 150]


def test_statement_falls_back_to_the_audit_report_document():
    def answers(path, p):
        if path == "list.json" and p["pblntf_ty"] == "F":
            return {"status": "000", "list": [{"report_nm": f"{kind} ({y}.12)", "rcept_no": f"{y}{n}"} for y in (2025, 2024) for n, kind in enumerate(("연결감사보고서", "감사보고서"))]}
        if path == "document.xml":
            return packed(a="본문", a_00761=audit()) if p["rcept_no"] == "20250" else packed(a="붙임 문서가 없는 보고서")
        return None
    made = api(answers).statement("coupang", "연결", 2025)
    assert [(y["year"], y["revenue"], y["operatingIncome"], y["grossProfit"], y["tax"], y["cfi"]) for y in made["years"]] == [(2024, 800, -20, 300, 0, -15.89), (2025, 900, -10, 300, 10, -15.04)]


def test_a_table_whose_totals_do_not_match_is_not_used():
    assert dart.read_statement(audit([row if row[0] != "부 채 총 계" else ("부 채 총 계", "", "21,000", "15,000") for row in TABLE])) == []
    assert dart.read_statement(audit([row if row[0] != "Ⅳ. 법인세비용" else ("Ⅳ. 법인세비용", "17", "3,000", "-") for row in TABLE])) == []


def test_a_tax_written_in_parentheses_is_still_a_cost():
    normal = dart.read_statement(audit())
    assert normal[0]["tax"] == 10
    turned = dart.read_statement(audit([row if row[0] != "Ⅳ. 법인세비용" else (*row[:2], f"({row[2]})", *row[3:]) for row in TABLE]))
    assert turned == normal


def test_fourth_quarter_is_the_year_minus_nine_months():
    def rows(now, total):
        return {"status": "000", "list": [{"sj_div": "IS", "account_id": dart.ACCOUNTS[k][1], "account_nm": k, "thstrm_amount": str(now * E), "thstrm_add_amount": str(total * E)} for k in ("revenue", "operatingIncome", "netIncome")]}
    seen = {"11013": rows(10, 10), "11012": rows(20, 30), "11014": rows(30, 60)}
    client = api(lambda path, p: seen.get(p["reprt_code"]) if p["bsns_year"] == 2025 else None)
    made = client.quarters("lg", "연결", {2025: {"revenue": 100.0, "operatingIncome": 100.0, "netIncome": 100.0}}, 2025)
    assert [(q["label"], q["revenue"]) for q in made] == [("25.Q1", 10), ("25.Q2", 20), ("25.Q3", 30), ("25.Q4", 40)]


def test_rnd_keeps_only_years_that_match_the_written_ratio():
    table = "<TITLE>6. 주요계약 및 연구개발활동</TITLE><P>(단위 : 백만원)</P><TR><TD>연구개발비용 계</TD><TD>1,000</TD><TD>2,000</TD><TD>9,000</TD></TR><TR><TD>연구개발비 / 매출액 비율</TD><TD>5.0%</TD><TD>8.0%</TD><TD>8.0%</TD></TR>"
    assert dart.read_rnd(table, {2025: 200.0, 2024: 250.0, 2023: 300.0}) == [{"year": 2024, "value": 20.0}, {"year": 2025, "value": 10.0}]


def test_errors_never_carry_the_key():
    def broken(path, params):
        raise dart.DartError("DART에 연결하지 못했습니다(URLError).")
    for client in (dart.Dart(KEY, broken), api(lambda *_: {"status": "010", "message": f"등록되지 않은 키입니다 {KEY}"})):
        with pytest.raises(dart.DartError) as error:
            client._json("company.json", corp_code="1")
        assert KEY not in str(error.value)


def fake(*answers):
    model = Mock()
    model.with_structured_output.return_value.invoke.side_effect = list(answers)
    return model


SOURCE = "당사는 webOS 플랫폼 적용 브랜드를 넓히고 있습니다. 매출은 892,009억원입니다."


def test_ai_lines_without_a_real_quote_or_with_new_numbers_are_dropped():
    good, quote = {"text": "webOS를 넓혀요", "quote": "webOS 플랫폼 적용 브랜드를 넓히고"}, "webOS 플랫폼 적용 브랜드를"
    answer = {"summary": "매출은 892,009억원이에요. 직원은 3,500명이에요.", "points": [good, {"text": "지어낸 근거", "quote": "원문에 없는 문장을 근거로 댄다"}, {"text": "매출 77조", "quote": quote}], "job": "플랫폼 직무와 이어져요.", "interview": ["점유율 45%를 말해요", "webOS 확대를 말해요"]}
    made = dart_ai.filing_note("LG전자", {"title": "분기보고서", "date": "2026-11-16"}, SOURCE, fake(answer))
    assert made == {"summary": "매출은 892,009억원이에요.", "points": [good], "job": "플랫폼 직무와 이어져요.", "interview": ["webOS 확대를 말해요"]}


def test_written_amounts_become_eok_but_quotes_stay_as_they_are():
    row = {"text": "총 수익은 45,455,513백만원, 이익은 2,092,200,000,000원, 배송비는 3,500원, 매출은 1조 5,180억원이에요", "quote": "총 수익 45,455,513백만원", "n": [None, "150,000천원"]}
    assert dart_ai.in_eok(row) == {"text": "총 수익은 454,555억원, 이익은 20,922억원, 배송비는 3,500원, 매출은 1조 5,180억원이에요", "quote": "총 수익 45,455,513백만원", "n": [None, "1.5억원"]}


def test_segments_must_add_up_to_the_reported_revenue():
    xml = "<TITLE>4. 매출 및 수주상황</TITLE><P>HS 60 가전 MS 40 TV 내부거래 (5)</P>"
    table = {"found": True, "kind": "사업부문", "unit": "억원", "rows": [{"name": "HS", "amounts": ["60"]}, {"name": "MS", "amounts": ["40"]}, {"name": "내부거래", "amounts": ["(5)"]}]}
    assert dart_ai.segment_table(xml, {2025: 95.0}, fake(table)) == {"kind": "사업부문", "years": [2025], "rows": [{"name": "HS", "values": [60]}, {"name": "MS", "values": [40]}, {"name": "내부거래", "values": [-5]}]}
    assert dart_ai.segment_table(xml, {2025: 300.0}, fake(table, table)) is None


NAMES = [  # (이름, 영어 이름, 고유번호, 종목코드)
    ("삼성에스디에스", "SAMSUNG SDS CO.,LTD", "90000001", "018260"), ("삼성전자", "SAMSUNG ELECTRONICS CO,.LTD", "00126380", "005930"), ("삼성에스디에스협력", "", "90000002", " "),
    ("크래프톤", "KRAFTON, Inc.", "90000003", "259960"), ("크래프톤정글", "", "90000004", " "), ("SK하이닉스", "SK hynix Inc.", "00164779", "000660"), ("컬리", "Kurly Corp.", "90000005", " "), ("케이티앤지", "KT&amp;G", "90000006", "033780"),
]


def names_file(rows=NAMES):
    return packed(CORPCODE="<result>" + "".join(f"<list>\n<corp_code>{code}</corp_code>\n<corp_name>{name}</corp_name>\n<corp_eng_name>{english}</corp_eng_name>\n<stock_code>{stock}</stock_code>\n<modify_date>20260101</modify_date>\n</list>" for name, english, code, stock in rows) + "</result>")


def test_any_company_is_found_by_the_name_people_use():
    client = api(lambda path, p: names_file() if path == "corpCode.xml" else None)
    found = {word: [row["name"] for row in client.search(word)] for word in ("삼성SDS", "삼성 sds", "크래프톤", "(주)크래프톤", "krafton", "KT&G", "마켓컬리", "하이닉스", "없는회사", "", "S")}
    assert found == {"삼성SDS": ["삼성에스디에스", "삼성에스디에스협력"], "삼성 sds": ["삼성에스디에스", "삼성에스디에스협력"], "크래프톤": ["크래프톤", "크래프톤정글"], "(주)크래프톤": ["크래프톤", "크래프톤정글"],
                     "krafton": ["크래프톤"], "KT&G": ["케이티앤지"], "마켓컬리": ["컬리"], "하이닉스": ["SK하이닉스"], "없는회사": [], "": [], "S": []}
    assert client.search("삼성")[0] == {"id": "samsung", "name": "삼성전자", "stockCode": "005930"}  # 갖춰 둔 회사는 화면의 id로. 상장한 회사가 먼저
    assert (client.known("90000003"), client.known("99999999"), client.known("lg")) == (True, False, True)


def test_only_real_companies_open_and_one_reading_serves_everyone(tmp_path, monkeypatch):
    report = {"rcept_no": "20260301000001", "report_nm": "사업보고서 (2025.12)", "rcept_dt": "20260301", "flr_nm": "크래프톤"}
    notice = {**report, "rcept_no": "20260501000001", "report_nm": "단일판매ㆍ공급계약체결", "rcept_dt": "20260501"}

    def answers(path, p):
        if path == "corpCode.xml":
            return names_file()
        if path == "company.json":
            return {"status": "000", "corp_name": "(주)크래프톤", "corp_name_eng": "KRAFTON, Inc.", "corp_cls": "Y", "stock_code": "259960", "induty_code": "58211", "est_dt": "20070326", "acc_mt": "12"}
        if path == "list.json" and p.get("pblntf_ty") in ("A", "I"):
            return {"status": "000", "list": [report if p["pblntf_ty"] == "A" else notice]}
        return None
    monkeypatch.setattr(dart, "_download", lambda path, params: api(answers).fetch(path, params))
    monkeypatch.setattr(dart.Dart.__init__, "__defaults__", (dart._download,))
    wrote = Mock(return_value={"no": report["rcept_no"], "note": {"summary": "게임을 만들어요."}, "segments": None, "rnd": []})
    monkeypatch.setattr(dart_ai, "read_company", wrote)
    with TestClient(create_app(Settings(database_url=f"sqlite:///{(tmp_path / 'a.db').as_posix()}", model="", opendart_api_key=KEY), model=Mock())) as http:
        assert [row["id"] for row in http.get("/dart/search", params={"q": "크래프톤"}).json()["companies"]] == ["90000003", "90000004"]
        assert [http.get(f"/dart/{code}").status_code for code in ("99999999", "1234", "nope")] == [404, 404, 404]
        made = http.get("/dart/90000003").json()
        assert (made["profile"]["industry"], made["profile"]["nameEn"], made["report"]["title"], made["read"]) == ("게임", "KRAFTON, Inc.", "사업보고서 (2025.12)", None)
        assert http.get("/dart/90000003/finance").json()["연결"]["years"] == []  # 재무제표가 없는 회사도 열린다
        head = {"Authorization": f"Bearer {http.post('/sessions').json()['session_id']}"}
        first, second = (http.post("/ai/company", json={"company": "90000003"}, headers=head).json() for _ in range(2))
        assert first == second and first["ai"] and wrote.call_count == 1
        assert http.get("/dart/90000003").json()["read"]["note"] == {"summary": "게임을 만들어요."}
        # 서버가 다시 켜져도 남아 있고, 새 보고서가 나오면 옛 글은 쓰지 않는다
        kept = company_notes.CompanyNotes(http.app.state.service.store.engine)
        assert kept.get("90000003", report["rcept_no"])["note"] and kept.get("90000003", "20270301000001") is None and kept.get("90000004", "1") is None
        assert http.post("/ai/company", json={"company": "lg"}, headers=head).status_code == 422


def test_endpoints_need_a_key_and_a_known_company(tmp_path, monkeypatch):
    def client(key):
        return TestClient(create_app(Settings(database_url=f"sqlite:///{(tmp_path / 'a.db').as_posix()}", model="", opendart_api_key=key)))
    with client("") as http:
        assert (http.get("/dart/lg").status_code, http.get("/dart/nope").status_code, http.get("/dart/lg/finance").status_code) == (503, 404, 503)
    monkeypatch.setattr(dart.Dart, "_overview", lambda self, company: {"disclosures": []})
    monkeypatch.setattr(dart.Dart, "_finance", Mock(side_effect=dart.DartError("DART 응답 코드 020")))
    with client(f" {KEY}\n") as http:
        assert http.get("/dart/lg").json() == {"disclosures": []}
        failed = http.get("/dart/lg/finance")
        assert failed.status_code == 502 and KEY not in failed.text
        head = {"Authorization": f"Bearer {http.post('/sessions').json()['session_id']}"}
        assert http.post("/ai/filing", json={"company": "lg", "name": "LG전자", "no": "20260101000001"}, headers=head).json() == {"ai": False}
        assert http.post("/ai/filing", json={"company": "lg", "name": "LG전자", "no": "../x"}, headers=head).status_code == 422


def test_the_newest_yearly_report_is_read():
    """연결감사보고서를 더 내지 않는 회사는 그 뒤에 나온 감사보고서를 읽는다. 같은 해면 사업보고서와 연결을 먼저 본다."""
    def row(title, kind="감사보고서"):
        return {"no": title, "title": title, "kind": kind, "date": "2026-04-14"}
    old = [row("연결감사보고서 (2023.12)"), row("감사보고서 (2023.12)")]
    assert dart.Dart._annual([row("감사보고서 (2025.12)"), *old])["title"] == "감사보고서 (2025.12)"
    assert dart.Dart._annual(old)["title"] == "연결감사보고서 (2023.12)"
    yearly = [row("분기보고서 (2026.09)", "정기보고서"), row("[기재정정]사업보고서 (2025.12)", "정기보고서"), row("사업보고서 (2025.12)", "정기보고서")]
    assert dart.Dart._annual(yearly)["title"] == "[기재정정]사업보고서 (2025.12)"
    assert dart.Dart._annual([row("분기보고서 (2026.09)", "정기보고서")]) is None
