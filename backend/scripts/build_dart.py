"""기업 분석 화면이 쓰는 DART 자료를 새로 받아 src/data/dart/에 저장한다 (12/23 다라).

    cd backend
    .venv/Scripts/python.exe scripts/build_dart.py --jobs jobs.json          # 숫자와 공시 + ChatGPT 글
    .venv/Scripts/python.exe scripts/build_dart.py --only lg --no-ai         # 숫자와 공시만. 글은 있던 것을 그대로 둔다

backend/.env의 OPENDART_API_KEY와 MODEL(예: openai:gpt-6-luna)을 쓴다. 키는 저장하거나 찍지 않는다.
사이트는 이 파일을 먼저 보여 주고, 서버에 DART 키가 있으면 /dart/{회사}로 받은 최신 자료로 바꾼다.
회사는 두 가지다: 예제 공고가 있는 12곳(dart.CODES)과, 많이 찾는 회사(MORE). MORE는 공고 없이 읽는다.
--jobs: {"lg": {"name": "LG전자", "jobs": [{"title", "dept", "requirements": []}]}} 화면의 예제 공고(src/mocks/jobs.ts)를 옮긴 것.
"""
import argparse
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from langchain.chat_models import init_chat_model  # noqa: E402

from app import dart, dart_ai  # noqa: E402
from app.config import Settings  # noqa: E402

OUT = ROOT.parent / "src" / "data" / "dart"
# 많이 찾는 회사의 DART 고유번호. 화면에 보일 이름과 산업은 src/features/dart/data.ts의 NAMED에 적는다
MORE = ["00760971", "00261443", "00904672", "00126186", "00139834", "00159023", "00190321", "00231363", "00106641", "01026157", "01153956", "01381054", "00583424", "01204056", "00907864", "01515323", "01244601"]
SKIP = re.compile(r"기업설명회|소유상황|주주명부|주주총회소집|안내공시|자기주식|소각|배당|기준일|중대재해|풍문|지배구조보고서|지속가능경영|감사보고서제출|사외이사")  # 요약할 내용이 거의 없는 공시


def pick_filings(rows: list[dict]) -> list[dict]:
    """미리 요약해 둘 공시: 가장 최근 정기보고서(감사보고서) 2개와 그 밖의 공시 3개."""
    regular = [r for r in rows if r["kind"] in ("정기보고서", "감사보고서")][:2]
    return regular + [r for r in rows if r["kind"] in ("주요사항", "거래소 공시") and not SKIP.search(r["title"])][:3]


def build(api: dart.Dart, company: str, info: dict, model, fetch_ai: bool) -> dict:
    path = OUT / f"{company}.json"
    old = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    overview, finance = api.overview(company), api.finance(company)
    made = {"id": company, **overview, "finance": {basis: finance[basis] for basis in dart.BASIS}}
    revenue = {year["year"]: year["revenue"] for year in finance["연결"]["years"]}
    rows = overview["disclosures"]
    annual = made["report"]
    xml = api.document(annual["no"])
    made["rnd"] = dart.read_rnd(xml, revenue)
    if not fetch_ai:
        return {**made, **{key: old.get(key) for key in ("segments", "note")}, "filings": old.get("filings", {})}
    made["segments"] = dart_ai.segment_table(xml, revenue, model)
    made["note"] = dart_ai.company_note(info["name"], annual["title"], dart_ai.business_text(xml), info["jobs"], model)
    made["filings"] = {}
    for row in pick_filings(rows):
        try:
            made["filings"][row["no"]] = dart_ai.read_filing(api, info["name"], row, model)
        except dart.DartError:  # 원문 파일이 없는 공시도 있다. 화면에서는 DART 링크만 보여 준다
            continue
    return made


def build_more(api: dart.Dart, company: str, model, fetch_ai: bool) -> dict:
    """공고가 없는 회사: 기업 검색에서 직접 찾아 연 회사와 똑같이 읽는다."""
    path = OUT / f"{company}.json"
    old = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    overview, finance = api.overview(company), api.finance(company)
    read = dart_ai.read_company(api, company, model) if fetch_ai else None
    return more_row(company, overview, finance, read or old)


def more_row(company: str, overview: dict, finance: dict, read: dict) -> dict:
    return {"id": company, **overview, "finance": {basis: finance[basis] for basis in dart.BASIS}, **{key: read.get(key) for key in ("rnd", "segments", "note")}, "filings": {}}


def main_years(finance: dict) -> list[dict]:
    """연결을 먼저 보되, 별도가 더 새것이면 별도 (src/features/dart/data.ts mainStatement와 같다)."""
    last = {basis: max((year["year"] for year in finance[basis]["years"]), default=0) for basis in dart.BASIS}
    return finance["별도" if last["별도"] > last["연결"] else "연결"]["years"]


def index_row(row: dict) -> dict:
    """기업 검색 목록과 경쟁사 비교에 쓰는 요약."""
    keys = ("year", "revenue", "operatingIncome", "netIncome", "totalAssets", "totalLiabilities", "equity")
    note = row.get("note") or {}
    return {
        "id": row["id"], "fetchedAt": row["fetchedAt"], "market": row["profile"]["market"], "stockCode": row["profile"]["stockCode"],
        "employees": (row.get("employees") or {}).get("count"),
        "summary": note.get("summary", ""), "products": note.get("products", []), "years": [{key: year[key] for key in keys} for year in main_years(row["finance"])],
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--jobs", type=Path)
    parser.add_argument("--only", default="")
    parser.add_argument("--no-ai", action="store_true")
    parser.add_argument("--model", default="")
    options = parser.parse_args()
    settings = Settings()
    api = dart.Dart(settings.opendart_api_key)
    if not api.ready:
        sys.exit("backend/.env에 OPENDART_API_KEY가 없습니다.")
    ai = not options.no_ai
    if ai and not options.jobs:
        sys.exit("ChatGPT 글까지 새로 쓰려면 --jobs가 필요합니다.")
    model = init_chat_model(options.model or settings.model) if ai else None
    info = json.loads(options.jobs.read_text(encoding="utf-8")) if ai else {}
    wanted = options.only.split(",") if options.only else [*dart.CODES, *MORE]
    OUT.mkdir(parents=True, exist_ok=True)

    def one(company: str):
        try:
            row = build(api, company, info.get(company, {}), model, ai) if company in dart.CODES else build_more(api, company, model, ai)
        except Exception as error:  # noqa: BLE001 - 한 회사가 실패해도 나머지는 저장한다
            return company, f"실패 {type(error).__name__}: {str(error)[:120]}"
        (OUT / f"{company}.json").write_text(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
        note = row.get("note") or {}
        return company, f"공시 {len(row['disclosures'])} · 사업부 {len((row.get('segments') or {}).get('rows', []))} · 근거 있는 글 {sum(len(v) for v in note.values() if isinstance(v, list))} · 공시 요약 {len(row['filings'])}"

    with ThreadPoolExecutor(4) as pool:
        for company, result in pool.map(one, wanted):
            print(company, result, flush=True)
    rows = [json.loads((OUT / f"{company}.json").read_text(encoding="utf-8")) for company in [*dart.CODES, *MORE] if (OUT / f"{company}.json").exists()]
    (OUT / "index.json").write_text("[\n" + ",\n".join(json.dumps(index_row(row), ensure_ascii=False, separators=(",", ":")) for row in rows) + "\n]\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
