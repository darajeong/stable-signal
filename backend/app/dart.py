"""금융감독원 OpenDART 연결: 기업 검색·기업 분석 화면의 재무 숫자와 공시 (12/23 다라).

- 재무 숫자는 사업보고서의 재무제표(fnlttSinglAcntAll)를 그대로 읽는다. 그 자료가 없는 회사(쿠팡·배달의민족·당근)는
  공시 원문(감사보고서)의 재무제표 표를 읽고, 자산 = 부채 + 자본처럼 맞아야 할 식이 틀리면 그 해를 버린다.
- DART에 없는 값은 None이다. 다른 숫자로 채우지 않는다.
- 키는 주소에 붙는다. 그래서 오류 글과 기록에 주소를 남기지 않는다(DartError에는 이유만 적는다).
- 처음부터 자료를 갖춰 둔 회사는 CODES에 적힌 12곳이다. 그 밖의 회사는 이름으로 찾아(search) DART 고유번호 8자리로 연다.
- 받은 자료는 6시간, 회사 이름 목록은 하루 동안 다시 쓴다.
"""
import html
import io
import json
import re
import threading
import time
import urllib.parse
import urllib.request
import zipfile
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

URL = "https://opendart.fss.or.kr/api/"
KST = timezone(timedelta(hours=9))
CODES = {  # 화면의 회사 id → DART 고유번호
    "lg": "00401731", "samsung": "00126380", "naver": "00266961", "kakao": "00258801", "hyundai": "00164742", "skhynix": "00164779",
    "cjenm": "00265324", "coupang": "01019166", "toss": "01212921", "daangn": "01547845", "musinsa": "01137727", "baemin": "01063273",
}
MARKET = {"Y": "KOSPI", "K": "KOSDAQ", "N": "KONEX", "E": "비상장"}
KIND = {"A": "정기보고서", "B": "주요사항", "I": "거래소 공시", "F": "감사보고서"}
BASIS = {"연결": ("CFS", "_00761.xml"), "별도": ("OFS", "_00760.xml")}
KEEP = 6 * 3600  # 초
KEEP_NAMES = 24 * 3600
MAX_SAVED = 160  # 받아 둔 자료 수. 넘으면 오래된 것부터 버린다(회사 하나에 두 개)
OURS = {code: company for company, code in CODES.items()}

# 회사 이름 찾기: DART에는 '삼성에스디에스'처럼 영어 글자를 소리대로 적은 이름과 'SK하이닉스'처럼 그대로 적은 이름이 섞여 있다
SOUND = dict(zip("abcdefghijklmnopqrstuvwxyz&", "에이 비 씨 디 이 에프 지 에이치 아이 제이 케이 엘 엠 엔 오 피 큐 알 에스 티 유 브이 더블유 엑스 와이 제트 앤".split()))
KNOWN_AS = {  # 많이 부르는 이름 → 회사 이름
    "네이버": "naver", "토스": "비바리퍼블리카", "배달의민족": "우아한형제들", "배민": "우아한형제들", "당근": "당근마켓", "오늘의집": "버킷플레이스", "마켓컬리": "컬리",
    "지그재그": "카카오스타일", "요기요": "위대한상상", "배틀그라운드": "크래프톤", "현대차": "현대자동차", "기아차": "기아", "skt": "에스케이텔레콤", "하이닉스": "에스케이하이닉스",
}
# 한국표준산업분류(10차) 앞 두 자리. 회사 이름 옆에 업종으로 적는다
INDUSTRY = {
    "10": "식료품", "11": "음료", "12": "담배", "13": "섬유", "14": "의류", "15": "가방·신발", "16": "목재", "17": "종이", "18": "인쇄", "19": "석유정제", "20": "화학", "21": "제약", "22": "고무·플라스틱",
    "23": "유리·시멘트", "24": "철강·금속", "25": "금속가공", "26": "전자부품·통신장비", "27": "의료·정밀기기", "28": "전기장비", "29": "기계", "30": "자동차", "31": "조선·항공·철도", "32": "가구", "33": "기타 제조",
    "35": "전기·가스", "41": "건설", "42": "전문 공사", "45": "자동차 판매", "46": "도매", "47": "소매", "49": "육상 운송", "50": "해운", "51": "항공 운송", "52": "물류", "55": "숙박", "56": "외식",
    "58": "소프트웨어·출판", "59": "영상·음악 콘텐츠", "60": "방송", "61": "통신", "62": "IT 서비스", "63": "정보 서비스", "64": "금융", "65": "보험", "66": "금융 서비스", "68": "부동산", "70": "연구개발", "71": "전문 서비스",
    "72": "엔지니어링", "73": "전문 서비스", "74": "시설 관리", "75": "사업 지원", "76": "임대", "85": "교육", "86": "의료", "90": "공연·예술", "91": "스포츠·오락", "95": "수리", "96": "개인 서비스",
}

# 재무제표 계정: 표준 계정 이름(여러 개면 앞의 것부터)
ACCOUNTS = {
    "revenue": ("IS", "ifrs-full_Revenue"), "cogs": ("IS", "ifrs-full_CostOfSales"), "grossProfit": ("IS", "ifrs-full_GrossProfit"),
    "sga": ("IS", "dart_TotalSellingGeneralAdministrativeExpenses"), "opex": ("IS", "ifrs-full_OperatingExpense"),
    "operatingIncome": ("IS", "dart_OperatingIncomeLoss"), "pretaxIncome": ("IS", "ifrs-full_ProfitLossBeforeTax"),
    "tax": ("IS", "ifrs-full_IncomeTaxExpenseContinuingOperations"), "netIncome": ("IS", "ifrs-full_ProfitLoss"),
    "totalAssets": ("BS", "ifrs-full_Assets"), "currentAssets": ("BS", "ifrs-full_CurrentAssets"), "cash": ("BS", "ifrs-full_CashAndCashEquivalents"),
    "totalLiabilities": ("BS", "ifrs-full_Liabilities"), "currentLiabilities": ("BS", "ifrs-full_CurrentLiabilities"), "equity": ("BS", "ifrs-full_Equity"),
    "cfo": ("CF", "ifrs-full_CashFlowsFromUsedInOperatingActivities"), "cfi": ("CF", "ifrs-full_CashFlowsFromUsedInInvestingActivities"),
    "cff": ("CF", "ifrs-full_CashFlowsFromUsedInFinancingActivities"),
    "capex": ("CF", "ifrs-full_PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities"),
}
# 공시 원문의 표에서 읽을 때 쓰는 계정 이름
LABELS = {key: re.compile(rule) for key, rule in {
    "revenue": r"(매출액|영업수익|매출)$", "cogs": r"매출원가$", "grossProfit": r"매출총이익", "sga": r"판매비와(일반)?관리비$", "opex": r"영업비용$",
    "operatingIncome": r"영업(이익|손실|손익)", "pretaxIncome": r"법인세(비용)?차감전", "tax": r"법인세(비용|수익)(\(|$)", "netIncome": r"(연결|당기){0,2}순(이익|손실|손익)",
    "totalAssets": r"자산총계$", "currentAssets": r"유동자산$", "cash": r"현금및현금성자산$", "totalLiabilities": r"부채총계$", "currentLiabilities": r"유동부채$",
    "equity": r"자본총계$", "cfo": r"영업활동(으로인한)?(순)?현금흐름$", "cfi": r"투자활동(으로인한)?(순)?현금흐름$", "cff": r"재무활동(으로인한)?(순)?현금흐름$",
    "capex": r"유형자산의취득$",
}.items()}
AMOUNT = re.compile(r"\(?-?\d{1,3}(?:,\d{3})+\)?$")
EOK = 100_000_000


class DartError(Exception):
    """이유만 적는다. 키가 붙은 주소는 넣지 않는다."""


def _download(path: str, params: dict) -> bytes:
    for attempt in range(3):
        try:
            with urllib.request.urlopen(f"{URL}{path}?{urllib.parse.urlencode(params)}", timeout=20) as response:
                return response.read()
        except Exception as error:  # noqa: BLE001
            reason = type(error).__name__
            time.sleep(0.5 * (attempt + 1))
    raise DartError(f"DART에 연결하지 못했습니다({reason}).") from None


def code_of(company: str) -> str:
    """화면의 회사 id나 DART 고유번호 8자리 → 고유번호."""
    return company if re.fullmatch(r"\d{8}", company) else CODES[company]


def name_key(text: str) -> str:
    """견줄 이름: 주식회사와 띄어쓰기를 빼고 영어 글자는 소리로. '삼성SDS'와 '삼성에스디에스'가 같아진다."""
    bare = re.sub(r"주식회사|유한책임회사|유한회사|\(주\)|\(유\)|㈜|[^0-9a-z가-힣&]", "", text.lower())
    return "".join(SOUND.get(letter, letter) for letter in bare)


def industry_of(code: str) -> str:
    return "게임" if code.startswith("5821") else "지주회사" if code.startswith("64992") else INDUSTRY.get(code[:2], "")


def eok(value) -> float | None:
    """원 → 억원. 빈칸은 None."""
    text = str(value or "").replace(",", "").strip()
    return round(int(text) / EOK, 2) if re.fullmatch(r"-?\d+", text) else None


def plain(xml: str) -> str:
    """공시 원문 → 글. 표 한 줄은 '칸 | 칸' 한 줄이 된다."""
    def row(match):
        return "\n" + " | ".join(cells(match.group(1))) + "\n"
    text = re.sub(r"<TR[^>]*>(.*?)</TR>", row, xml, flags=re.S)
    text = html.unescape(re.sub(r"<[^>]+>", "", re.sub(r"</(P|TITLE|SPAN)>|<BR\s*/?>", "\n", text)))
    return re.sub(r"\s*\n\s*", "\n", re.sub(r"[ \t\xa0\u3000]+", " ", text)).strip()


def cells(row: str) -> list[str]:
    return [re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", cell))).strip() for cell in re.findall(r"<T[DEUH]\b[^>]*>(.*?)</T[DEUH]>", row, re.S)]


def sections(xml: str) -> list[tuple[str, str]]:
    """(제목, 원문 조각). 필요한 부분만 plain()으로 바꿔 쓴다."""
    found = [(re.sub(r"<[^>]+>|\s+", " ", m.group(1)).strip(), m.start()) for m in re.finditer(r"<TITLE[^>]*>(.*?)</TITLE>", xml, re.S)]
    ends = [start for _, start in found[1:]] + [len(xml)]
    return [(title, xml[start:end]) for (title, start), end in zip(found, ends)]


def _amount(cell: str) -> int:
    value = int(re.sub(r"[^\d]", "", cell))
    return -value if cell.startswith(("(", "-")) else value


def _two(values: list[str]) -> tuple[int, int] | None:
    """표 한 줄에서 (올해, 지난해). 주석 번호와 빈칸은 건너뛰고, '-'만 있는 해는 0으로 본다."""
    found = [(n, _amount(v)) for n, v in enumerate(values) if AMOUNT.fullmatch(v)]
    if len(found) >= 2:
        return found[0][1], found[1][1]
    if len(found) == 1 and "-" in values:
        return (found[0][1], 0) if found[0][0] < len(values) / 2 else (0, found[0][1])
    return None


def read_statement(xml: str) -> list[dict]:
    """감사보고서 원문의 재무제표 표 → [올해, 지난해]. 식이 맞지 않으면 빈 목록."""
    unit = re.search(r"단위\s*[:：]\s*(백만원|천원|원)", re.sub(r"<[^>]+>", "", xml))
    scale = {"원": 1, "천원": 1_000, "백만원": 1_000_000}[unit.group(1)] if unit else 1
    got: dict[str, tuple[int, int]] = {}
    for match in re.finditer(r"<TR[^>]*>(.*?)</TR>", xml, re.S):
        row = cells(match.group(1))
        if len(row) < 3:
            continue
        label = re.sub(r"\(주석?[^)]*\)|\s", "", row[0])
        label = re.sub(r"^[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩIVX\d().ㆍ·]+", "", label)
        for key, rule in LABELS.items():
            if key in got or not rule.match(label):
                continue
            two = _two(row[1:])
            if two is None:
                continue
            if "손실" in label and "이익" not in label and "손익" not in label:  # '영업손실 1,000'은 -1,000
                two = tuple(-abs(v) for v in two)
            got[key] = two
        if len(got) == len(LABELS):
            break
    years = []
    for n in (0, 1):
        year = {key: (round(got[key][n] * scale / EOK, 2) if key in got else None) for key in ACCOUNTS}
        if year["tax"] and not _adds_up(year) and _adds_up(turned := {**year, "tax": -year["tax"]}):
            year = turned  # 빼는 돈이라 세금을 괄호로 적은 회사(CJ올리브영)
        if not _balanced(year) or not (_adds_up(year) or "중단영업" in xml):
            return []
        years.append(_finish(year))
    return years


def read_rnd(xml: str, revenue: dict[int, float]) -> list[dict]:
    """사업보고서의 연구개발비용. 옆에 적힌 '매출액 비율'과 맞는 해만 쓴다(연결·별도 칸이 섞인 표를 거른다)."""
    body = next((part for title, part in sections(xml) if "연구개발활동" in title), "")
    rows = [cells(row) for row in re.findall(r"<TR[^>]*>(.*?)</TR>", body, re.S)]
    unit = re.search(r"단위\s*[:：]\s*(백만원|천원|억원|원)", plain(body))
    scale = {"원": 1, "천원": 1_000, "백만원": 1_000_000, "억원": EOK}[unit.group(1)] if unit else 1_000_000
    cost = next(([_amount(c) for c in row[1:] if AMOUNT.fullmatch(c)] for row in rows if row and re.match(r"연구개발비(용)?(총)?계", re.sub(r"\s", "", row[0]))), [])
    ratio = next(([float(c.rstrip("% ")) for c in row[1:] if re.fullmatch(r"\d+(\.\d+)?\s*%?", c)] for row in rows if row and "비율" in row[0]), [])
    last, made = max(revenue), []
    for n, (amount, share) in enumerate(zip(cost, ratio)):
        value, sales = round(amount * scale / EOK, 2), revenue.get(last - n)
        if sales and abs(value / sales * 100 - share) <= 0.2:
            made.append({"year": last - n, "value": value})
    return sorted(made, key=lambda row: row["year"])


def _near(a, *rest) -> bool:
    return None in (a, *rest) or abs(a - sum(rest)) <= max(1.0, abs(a) * 0.001)


def _balanced(year: dict) -> bool:
    """꼭 있어야 할 값이 있고, 자산 = 부채 + 자본인지."""
    need = ("revenue", "operatingIncome", "totalAssets", "totalLiabilities", "equity")
    return all(year[key] is not None for key in need) and _near(year["totalAssets"], year["totalLiabilities"], year["equity"])


def _adds_up(year: dict) -> bool:
    """세전이익 - 세금 = 순이익인지. 중단영업이 있으면 맞지 않으므로 표를 직접 읽었을 때만 본다."""
    return _near(year["netIncome"], year["pretaxIncome"], None if year["tax"] is None else -year["tax"])


def _finish(year: dict) -> dict:
    for cost in ("cogs", "sga", "capex"):  # 비용을 음수로 적은 보고서도 있다(무신사 2021년)
        if year[cost] is not None:
            year[cost] = abs(year[cost])
    if year["netIncome"] is None and None not in (year["pretaxIncome"], year["tax"]):
        year["netIncome"] = round(year["pretaxIncome"] - year["tax"], 2)
    if year["grossProfit"] is None and None not in (year["revenue"], year["cogs"]):
        year["grossProfit"] = round(year["revenue"] - year["cogs"], 2)
    if year["cogs"] is None:  # 매출원가를 나누지 않는 회사: 영업비용 = 영업수익 - 영업이익
        year["grossProfit"] = year["sga"] = None
        year["opex"] = year["opex"] or round(year["revenue"] - year["operatingIncome"], 2)
    return year


class Dart:
    def __init__(self, key: str, fetch: Callable[[str, dict], bytes] = _download):
        self.key, self.fetch = key.strip(), fetch
        self.saved: dict[tuple, tuple[float, object]] = {}
        self.lock = threading.Lock()

    @property
    def ready(self) -> bool:
        return bool(self.key)

    def _json(self, path: str, **params) -> dict:
        try:
            data = json.loads(self.fetch(path, {"crtfc_key": self.key, **params}))
        except ValueError:
            raise DartError("DART 응답을 읽지 못했습니다.") from None
        if data.get("status") == "013":  # 자료 없음
            return {}
        if data.get("status") != "000":
            raise DartError(f"DART 응답 코드 {str(data.get('status'))[:3]}")
        return data

    def _keep(self, name: tuple, make: Callable, keep: int = KEEP):
        with self.lock:
            at, value = self.saved.get(name, (0.0, None))
        if value is not None and time.time() - at < keep:
            return value
        value = make()
        with self.lock:
            self.saved.pop(name, None)
            self.saved[name] = (time.time(), value)
            for old in [key for key in self.saved if key != ("names",)][:-MAX_SAVED]:
                del self.saved[old]
        return value

    def has(self, company: str) -> bool:
        """이미 받아 둔 회사인지. 새로 받는 회사만 하루 횟수에 넣는다."""
        with self.lock:
            return any(time.time() - self.saved.get((kind, company), (0.0, None))[0] < KEEP for kind in ("overview", "finance"))

    # 회사 찾기 -----------------------------------------------------------------

    def names(self) -> str:
        """DART에 있는 모든 회사(11만여 곳). 한 줄에 하나씩 '견줄 이름|영어 이름|고유번호|종목코드|고친 날|이름'. 기억 공간을 아끼려고 글 하나로 둔다."""
        return self._keep(("names",), self._names, KEEP_NAMES)

    def _names(self) -> str:
        raw = self.fetch("corpCode.xml", {"crtfc_key": self.key})
        def field(block: str, name: str) -> str:
            found = re.search(rf"<{name}>(.*?)</{name}>", block, re.S)
            return re.sub(r"[|\s]+", " ", html.unescape(found[1])).strip() if found else ""
        lines, rest = [], ""
        try:
            with zipfile.ZipFile(io.BytesIO(raw)) as box, io.TextIOWrapper(box.open(box.namelist()[0]), "utf-8") as file:
                while chunk := file.read(1 << 18):  # 풀면 수십 MB라서 조금씩 읽는다
                    *blocks, rest = (rest + chunk).split("</list>")
                    for block in blocks:
                        name = field(block, "corp_name")
                        english = re.sub(r"[^0-9a-z]", "", field(block, "corp_eng_name").lower())
                        lines.append("|".join((name_key(name), english, field(block, "corp_code"), field(block, "stock_code"), field(block, "modify_date"), name)))
        except zipfile.BadZipFile:
            raise DartError("DART 회사 목록을 받지 못했습니다.") from None
        if not lines:
            raise DartError("DART 회사 목록을 읽지 못했습니다.")
        return "\n" + "\n".join(lines) + "\n"

    def search(self, text: str, limit: int = 12) -> list[dict]:
        """이름으로 회사 찾기. 이름이 같은 회사, 상장한 회사, 그 말로 시작하는 회사 순이다."""
        plain_text = re.sub(r"[^0-9a-z가-힣&]", "", text.lower())
        if len(plain_text) < 2:
            return []
        keys = {key for key in (name_key(text), name_key(KNOWN_AS.get(plain_text, ""))) if len(key) >= 2}
        english = re.sub(r"[^0-9a-z]", "", text.lower()) if re.fullmatch(r"[\x00-\x7f]{3,}", text.strip()) else ""
        names, found = self.names(), {}
        for word in filter(None, (*keys, english)):
            at = names.find(word)
            while at >= 0 and len(found) < 3000:
                start, end = names.rfind("\n", 0, at) + 1, names.find("\n", at)
                key, other, code, stock, day, name = names[start:end].split("|")
                if word in key or word in other:
                    exact = key in keys or (bool(english) and re.fullmatch(english + r"(coltd|inc|corp|corporation|ltd|co)*", other) is not None)
                    found[code] = (not exact, not stock, not key.startswith(word), len(key), -int(day or 0), {"id": OURS.get(code, code), "name": name, "stockCode": stock})
                at = names.find(word, end)
        return [row[-1] for row in sorted(found.values(), key=lambda row: (*row[:-1], row[-1]["name"]))[:limit]]

    def known(self, company: str) -> bool:
        return company in CODES or f"|{company}|" in self.names()

    # 화면이 부르는 것 ----------------------------------------------------------

    def overview(self, company: str) -> dict:
        """기업개황 + 직원 현황 + 최근 공시."""
        return self._keep(("overview", company), lambda: self._overview(company))

    def finance(self, company: str) -> dict:
        """연결·별도 재무제표. 연간 5년과 분기."""
        return self._keep(("finance", company), lambda: self._finance(company))

    def _overview(self, company: str) -> dict:
        code = code_of(company)
        now = datetime.now(KST)
        with ThreadPoolExecutor(5) as pool:
            info = pool.submit(self._json, "company.json", corp_code=code)
            staff = pool.submit(self.employees, company, now.year - 1)
            lists = {kind: pool.submit(self._json, "list.json", corp_code=code, bgn_de=f"{now.year - 2}0101", end_de=now.strftime("%Y%m%d"),
                                       pblntf_ty=kind, page_count=100) for kind in KIND}
            data, people = info.result(), staff.result()
            rows = [self._filing(row, kind) for kind, job in lists.items() for row in job.result().get("list", [])]
        rows.sort(key=lambda row: (row["date"], row["no"]), reverse=True)
        founded = data.get("est_dt", "")
        return {
            "fetchedAt": now.strftime("%Y-%m-%d"),
            "profile": {
                "corpName": data.get("corp_name", ""), "stockCode": (data.get("stock_code") or "").strip(), "market": MARKET.get(data.get("corp_cls", ""), "비상장"),
                "ceo": data.get("ceo_nm", ""), "address": data.get("adres", ""), "homepage": data.get("hm_url", ""),
                "founded": f"{founded[:4]}-{founded[4:6]}-{founded[6:8]}" if len(founded) == 8 else "", "fiscalMonth": int(data.get("acc_mt") or 12),
                "nameEn": data.get("corp_name_eng", ""), "industry": industry_of(data.get("induty_code") or ""),
            },
            "employees": people,
            "disclosures": rows[:80],
            "report": self._annual(rows),
        }

    @staticmethod
    def _annual(rows: list[dict]) -> dict | None:
        """한 해를 정리한 가장 최근 보고서. 같은 해면 사업보고서, 연결감사보고서, 감사보고서 순서다."""
        found = []
        for row in rows:
            made = re.search(r"(사업보고서|연결감사보고서|감사보고서) \((\d{4}\.\d{2})\)", row["title"])
            if made and row["kind"] in ("정기보고서", "감사보고서"):
                found.append((made[2], ("감사보고서", "연결감사보고서", "사업보고서").index(made[1]), row))
        best = max(found, key=lambda x: x[:2], default=None)  # 같으면 먼저 나온 것(나중에 고쳐 낸 것)
        return {key: best[2][key] for key in ("no", "title", "date")} if best else None

    @staticmethod
    def _filing(row: dict, kind: str) -> dict:
        title, day = re.sub(r"\s+", " ", row["report_nm"]).strip(), row["rcept_dt"]
        return {"no": row["rcept_no"], "title": title, "kind": KIND[kind], "fixed": "정정]" in title, "date": f"{day[:4]}-{day[4:6]}-{day[6:]}", "filer": row["flr_nm"]}

    def employees(self, company: str, year: int) -> dict | None:
        """사업보고서의 직원 현황. 합계 줄이 없는 회사도 있어 성별 줄을 더한다."""
        rows = self._json("empSttus.json", corp_code=code_of(company), bsns_year=year, reprt_code="11011").get("list", [])
        def number(value):
            text = str(value or "").replace(",", "").strip()
            return float(text) if re.fullmatch(r"\d+(\.\d+)?", text) else None
        total = [r for r in rows if r.get("fo_bbm") == "성별합계"] or [r for r in rows if "합계" not in str(r.get("fo_bbm"))]
        people = [(number(r.get("sm")), number(r.get("jan_salary_am"))) for r in total]
        count = sum(n for n, _ in people if n)
        if not count:
            return None
        pay = [(n, p) for n, p in people if n and p]
        return {"year": year, "count": int(count), "salary": round(sum(n * p for n, p in pay) / sum(n for n, _ in pay) / 10_000) if len(pay) == len(people) else None}

    # 재무제표 ------------------------------------------------------------------

    def _finance(self, company: str) -> dict:
        with ThreadPoolExecutor(2) as pool:
            made = {basis: pool.submit(self.statement, company, basis) for basis in BASIS}
            return {"fetchedAt": datetime.now(KST).strftime("%Y-%m-%d"), **{basis: job.result() for basis, job in made.items()}}

    def _accounts(self, company: str, year: int, basis: str, report: str = "11011") -> list[dict]:
        rows = self._json("fnlttSinglAcntAll.json", corp_code=code_of(company), bsns_year=year, reprt_code=report, fs_div=BASIS[basis][0]).get("list", [])
        for row in rows:
            row["account_id"] = re.sub(r"^ifrs_", "ifrs-full_", row["account_id"])
        return rows

    @staticmethod
    def _pick(rows: list[dict], key: str, field: str) -> float | None:
        sheet, account = ACCOUNTS[key]
        for name in ((sheet, "CIS") if sheet == "IS" else (sheet,)):
            for row in rows:
                if row["sj_div"] == name and row["account_id"] == account and eok(row.get(field)) is not None:
                    return eok(row[field])
        for row in rows:  # 표준 계정을 쓰지 않은 회사는 계정 이름으로 찾는다
            if row["sj_div"] in (sheet, "CIS" if sheet == "IS" else sheet) and LABELS[key].match(re.sub(r"\s|^[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ. ]+", "", row["account_nm"])) and eok(row.get(field)) is not None:
                return eok(row[field])
        return None

    def statement(self, company: str, basis: str, last: int | None = None) -> dict:
        last = last or datetime.now(KST).year - 1
        years: dict[int, dict] = {}
        sources = []

        def take(found: dict[int, dict], title: str, no: str):
            new = {y: v for y, v in found.items() if y not in years and last - 5 < y <= last}
            if new:
                years.update(new)
                sources.append({"title": title, "no": no, "years": sorted(new)})

        # 1. 재무제표 자료. 보고서 하나에 3년치가 들어 있다. 4년 전 자료가 없으면 3년 전 보고서에서 찾는다
        for year in (last, last - 3, last - 2):
            if all(y in years for y in ((year,) if year == last else (last - 3, last - 4))):
                continue
            rows = self._accounts(company, year, basis)
            found = {}
            for back, field in enumerate(("thstrm_amount", "frmtrm_amount", "bfefrmtrm_amount")):
                made = {key: self._pick(rows, key, field) for key in ACCOUNTS}
                if _balanced(made):
                    found[year - back] = _finish(made)
            take(found, f"사업보고서 ({year}.12)", rows[0]["rcept_no"] if rows else "")
        # 2. 없는 해는 감사보고서 원문에서 읽는다
        if len(years) < 5:
            for row in self._audits(company, basis, last):
                year = int(re.search(r"\((\d{4})\.", row["report_nm"]).group(1))
                if year in years and year - 1 in years or not last - 5 < year <= last:
                    continue
                try:
                    pair = read_statement(self.document(row["rcept_no"], BASIS[basis][1]))
                except DartError:  # 감사보고서가 붙어 있지 않은 보고서
                    continue
                take(dict(zip((year, year - 1), pair)), re.sub(r"\s+", " ", row["report_nm"]).strip(), row["rcept_no"])
        return {"basis": basis, "years": [{"year": y, **years[y]} for y in sorted(years)], "quarters": self.quarters(company, basis, years, last), "sources": sources}

    def _audits(self, company: str, basis: str, last: int) -> list[dict]:
        rows = []
        for kind in ("A", "F"):
            found = self._json("list.json", corp_code=code_of(company), bgn_de=f"{last - 4}0101", end_de=datetime.now(KST).strftime("%Y%m%d"), pblntf_ty=kind, page_count=100, last_reprt_at="Y")
            rows += found.get("list", [])
        name = "연결감사보고서" if basis == "연결" else "감사보고서"
        wanted = [r for r in rows if re.search(rf"(^|\])\s*({name}|사업보고서) \(", r["report_nm"])]
        return sorted(wanted, key=lambda r: re.search(r"\((\d{4}\.\d\d)", r["report_nm"]).group(1), reverse=True)

    def quarters(self, company: str, basis: str, years: dict[int, dict], last: int) -> list[dict]:
        """분기 실적. 4분기는 한 해 실적에서 3분기까지의 누적을 뺀다."""
        keys, made = ("revenue", "operatingIncome", "netIncome"), {}
        if not self._accounts(company, last, basis, "11013"):
            return []
        for year in (last, last + 1):
            for n, report in enumerate(("11013", "11012", "11014"), 1):
                rows = self._accounts(company, year, basis, report)
                if not rows:
                    continue
                for y, now, total in ((year, "thstrm_amount", "thstrm_add_amount"), (year - 1, "frmtrm_q_amount", "frmtrm_add_amount")):
                    if (y, n) not in made:
                        made[y, n] = {key: self._pick(rows, key, now) for key in keys}
                        if n == 3 and y in years:
                            before = {key: self._pick(rows, key, total) for key in keys}
                            made[y, 4] = {key: None if None in (before[key], years[y][key]) else round(years[y][key] - before[key], 2) for key in keys}
        return [{"label": f"{str(y)[2:]}.Q{n}", **made[y, n]} for y, n in sorted(made) if None not in made[y, n].values()]

    # 공시 원문 -----------------------------------------------------------------

    def document(self, no: str, suffix: str = "") -> str:
        """공시 원문(XML). suffix를 주면 붙임 문서(연결·별도 감사보고서)를, 아니면 본문을 읽는다."""
        raw = self.fetch("document.xml", {"crtfc_key": self.key, "rcept_no": no})
        try:
            files = zipfile.ZipFile(io.BytesIO(raw))
        except zipfile.BadZipFile:
            raise DartError("공시 원문을 받지 못했습니다.") from None
        names = sorted(files.namelist(), key=len)
        name = next((n for n in names if suffix and n.endswith(suffix)), None) if suffix else names[0]
        if name is None:
            raise DartError("붙임 문서가 없습니다.")
        data = files.read(name)
        try:
            return data.decode("utf-8")
        except UnicodeDecodeError:
            return data.decode("cp949", "replace")
