"""공개 API. 요청마다 세션(게스트 또는 로그인 계정)을 확인하고, 다른 세션의 자료는 찾을 수 없는 것으로 답한다.

쓸 수 있는 사용자 id는 Access 하나로 정한다(형준 12/18): 게스트는 예제 사용자(U1~U4)만, 로그인 계정 세션은 자기 계정 id만.
"""
import json
import logging
import os
import re
import time
from collections.abc import Callable, Iterator
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta
from functools import partial
from typing import Annotated, Literal

from fastapi import BackgroundTasks, Depends, FastAPI, Header, HTTPException, Path, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, ValidationError

from . import alert_mails, apply_mails, auth, career_rag, company_notes, daily, dart, dart_ai, data, google_link, mail_pick, models, my_alerts, my_career, my_notion, my_slack, naver_mail, notify, private_notes, real_postings, recheck, reminders, site_ai, store as st
from .fortune import FortuneInput, interpret
from .config import Settings
from .service import LimitReached, NewerVersionRunning, Service

log = logging.getLogger(__name__)


class RunEvent(BaseModel):
    user_id: str
    event_id: str


class ChangeStatus(BaseModel):
    user_id: str
    job_id: str
    status: Literal["작성 중", "지원 완료", "서류 합격", "지원 포기"]


class AddApplication(BaseModel):
    job_id: str = Field(max_length=40)
    status: Literal["작성 중", "지원 완료", "서류 합격", "지원 포기"] = "작성 중"


class AddReal(BaseModel):
    user_id: str
    url: str = Field(min_length=8, max_length=2000)
    watch: bool = False  # 변경 알림 켜기: 등록하고 바로 지켜본다(app/recheck.py)


class AccountLogin(BaseModel):
    access_token: str = Field(min_length=1, max_length=4096)


class Consent(BaseModel):
    trace: bool


class ReadFiling(BaseModel):
    company: str = Field(max_length=20)
    name: str = Field(max_length=40)
    no: str = Field(pattern=r"^\d{14}$")  # DART 접수번호


class ReadCompany(BaseModel):
    company: str = Field(pattern=r"^\d{8}$")  # DART 고유번호


MAX_CAREER_DOCS = 30
MAX_CAREER_CHARS = 20_000


class Career(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    body: str = Field(min_length=1, max_length=MAX_CAREER_CHARS)


class Decide(BaseModel):
    approved: bool
    feedback: str = Field(default="", max_length=200)  # 거절할 때 남긴 부탁. 시그가 기억했다가 다음 글에 반영한다
    mute: bool = False  # 거절하며 '이 공고는 그만 알려 주세요'를 골랐는지


class NewMemory(BaseModel):
    user_id: str
    text: str = Field(min_length=2, max_length=200)


class GoogleStart(BaseModel):
    redirect_uri: str = Field(pattern=r"^https?://[^\s?#]{1,200}/settings/google$")
    state: str = Field(pattern=r"^[\w-]{16,100}$")
    mail: bool = False  # 메일 읽기까지 허락받을지 (app/alert_mails.py)


class GoogleFinish(BaseModel):
    redirect_uri: str = Field(pattern=r"^https?://[^\s?#]{1,200}/settings/google$")
    code: str = Field(min_length=1, max_length=2000)


class NaverLink(BaseModel):
    name: str = Field(min_length=1, max_length=100)  # 네이버 아이디
    password: str = Field(min_length=1, max_length=100)  # 애플리케이션 비밀번호


class SlackLink(BaseModel):
    url: str = Field(min_length=1, max_length=300)


class NotionLink(BaseModel):
    token: str = Field(min_length=1, max_length=300)


class NotionPage(BaseModel):
    url: str = Field(min_length=1, max_length=1000)


class NotionLine(BaseModel):
    tag: Literal["h1", "h2", "h3", "p", "li"]
    text: str = Field(max_length=6000)


class NotionNew(BaseModel):
    parent: str = Field(pattern=r"^[0-9a-f]{32}$")
    title: str = Field(min_length=1, max_length=200)
    lines: list[NotionLine] = Field(min_length=1, max_length=2000)


class AskNotes(BaseModel):
    question: str = Field(min_length=1, max_length=300)
    kinds: list[Literal["resume", "interview", "project"]] = []


class HideNotes(BaseModel):
    ids: list[str] = Field(max_length=500)
    hidden: bool


def get_service(request: Request) -> Service:
    return request.app.state.service


ServiceDep = Annotated[Service, Depends(get_service)]


def get_key(authorization: Annotated[str, Header()] = "") -> str:
    """요청이 들고 온 열쇠. 게스트는 세션 id, 로그인 계정은 로그인할 때 받은 열쇠다."""
    return authorization.removeprefix("Bearer ")


KeyDep = Annotated[str, Depends(get_key)]


def get_session(service: ServiceDep, key: KeyDep) -> Iterator[str]:
    session_id = service.store.open_session(key)
    if not session_id:
        raise HTTPException(401, "세션이 없거나 로그인이 끝났습니다. 다시 시작해 주세요.")
    try:
        yield session_id
    finally:  # 이 요청을 처리하는 사이에 계정을 지웠으면, 이 요청이 저장한 것도 지운다
        service.sweep_session(session_id)


SessionDep = Annotated[str, Depends(get_session)]


class Access:
    """이 세션이 쓸 수 있는 사용자 id. 엔드포인트마다 따로 막지 않고 여기 한 곳에서 정한다."""

    def __init__(self, session_id: str, session: dict):
        self.session_id = session_id
        self.account_id: str | None = session.get("account_id")
        self.trace_consent = bool(session.get("trace_consent"))

    def user(self, requested: str | None = None) -> str:
        """요청한 사용자 id를 확인해 돌려준다. 계정 세션은 토큰으로 정한 자기 id만, 게스트는 예제 사용자만."""
        if self.account_id:
            if requested and requested != self.account_id:
                raise HTTPException(403, "다른 계정의 자료는 볼 수 없습니다.")
            return self.account_id
        if not requested or not data.is_example_user(requested):
            raise HTTPException(403, "게스트는 예제 사용자(U1~U4)만 쓸 수 있습니다. 내 자료는 로그인해서 써 주세요.")
        return requested

    def account(self) -> str:
        if not self.account_id:
            raise HTTPException(403, "로그인한 계정만 쓸 수 있습니다.")
        return self.account_id


def get_access(service: ServiceDep, session_id: SessionDep) -> Access:
    return Access(session_id, service.store.session(session_id))


AccessDep = Annotated[Access, Depends(get_access)]

NAVER_TRIES, NAVER_TRIES_ALL = 10, 300  # 하루에 네이버 연결을 해 볼 수 있는 횟수(계정마다, 모두). 남의 비밀번호를 맞혀 보는 데 쓰이지 않게 한다
SLACK_TESTS, SLACK_TESTS_ALL = 10, 300  # 하루에 보낼 수 있는 시험 알림(계정마다, 모두)
NEW_COMPANIES = 400  # 하루에 DART에서 새로 받을 횟수(모두, 회사 하나에 두 번). 회사 하나에 DART를 30번쯤 부르고, DART의 하루 한도는 2만 번이다
STREAM_SECONDS = 50  # 화면 중계(Vercel) 한 번 요청 한도 60초보다 짧게
STREAM_POLL = 0.5


def create_app(settings: Settings | None = None, model=None) -> FastAPI:
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.service = Service(settings, model)
        app.state.slack = my_slack.MySlack(settings, app.state.service.store.engine)
        app.state.career = my_career.MyCareer(settings, app.state.service.store.engine)
        app.state.companies = company_notes.CompanyNotes(app.state.service.store.engine)
        app.state.notion = my_notion.MyNotion(settings, app.state.service.store.engine)
        app.state.daily = daily.Daily(app.state.service, slack=app.state.slack)
        app.state.daily.start()
        app.state.models = models.Models(app.state.service)
        app.state.service.google = google_link.Google(settings, app.state.service.store.engine)
        app.state.service.naver = naver_mail.NaverMail(settings, app.state.service.store.engine)
        app.state.mails = alert_mails.AlertMails(app.state.service)
        app.state.mails.tell = partial(my_alerts.tell_mails, app.state.daily)
        app.state.picks = app.state.mails.picks = mail_pick.Picks(app.state.service, app.state.slack)
        app.state.apply = app.state.mails.apply = apply_mails.ApplyMails(app.state.service, app.state.slack)
        app.state.recheck = recheck.Recheck(app.state.service, also=(app.state.mails.rounds,), tell=partial(my_alerts.tell_change, app.state.daily))  # 맡긴 실제 공고와 알림 메일을 스스로 확인한다
        app.state.recheck.start()
        app.state.reminders = reminders.Reminders(app.state.service, app.state.service.google, app.state.slack)
        app.state.reminders.start()
        yield
        app.state.daily.close()
        app.state.recheck.close()
        app.state.reminders.close()
        app.state.slack.close()
        app.state.notion.close()
        app.state.service.close()

    app = FastAPI(title="취업 준비 에이전트", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware, allow_origins=settings.allowed_origins.split(","),
        allow_methods=["GET", "POST", "PUT", "DELETE"], allow_headers=["Authorization", "Content-Type", "X-Demo-Key", "X-Model", "X-Effort", "X-Tone", "X-Style", "Last-Event-ID"],
    )

    @app.get("/health")
    def health():
        return {"ok": True, "login": auth.login_ready(settings)}

    @app.post("/sessions")
    def create_session(service: ServiceDep):
        return {"session_id": service.store.create_session()}

    # 로그인 계정 (다라 12/18). 로그인이 꺼져 있어도(SUPABASE_URL 없음) 게스트·예제 체험은 그대로 된다.
    @app.post("/sessions/account")
    def account_session(body: AccountLogin, service: ServiceDep):
        """Supabase access token을 확인하고 그 계정을 여는 새 열쇠를 준다. 계정 id는 토큰으로만 정한다.

        열쇠는 LOGIN_TTL_HOURS 뒤에 끝난다. 화면이 게스트 세션과 같은 자리에 쓰도록 이름은 session_id 그대로 둔다.
        """
        try:
            user = auth.verify(settings, body.access_token)
        except auth.LoginOff:
            raise HTTPException(503, "로그인이 아직 켜져 있지 않습니다. 게스트로 체험해 주세요.") from None
        except auth.BadToken:
            raise HTTPException(401, "로그인 정보를 확인하지 못했습니다. 다시 로그인해 주세요.") from None
        except auth.LoginDown:
            raise HTTPException(502, "로그인 확인 서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.") from None
        session_id = service.store.account_session(user["id"])
        session = service.store.session(session_id)
        key, expires_at = service.store.start_login(session_id, settings.login_ttl_hours)
        return {"session_id": key, "expires_at": expires_at, "user_id": user["id"], "email": user["email"],
                "trace_consent": session.get("trace_consent")}

    @app.delete("/sessions/account")
    def end_account_session(service: ServiceDep, key: KeyDep):
        """로그아웃. 들고 온 열쇠를 서버에서 없앤다. 이미 끝난 열쇠여도 결과가 같으므로 똑같이 답한다."""
        service.store.end_login(key)
        return {"ok": True}

    @app.get("/account")
    def read_account(access: AccessDep):
        return {"user_id": access.account(), "trace_consent": access.trace_consent}

    @app.delete("/account")
    def delete_account(service: ServiceDep, access: AccessDep):
        """계정 전체 삭제. 되돌릴 수 없다. left는 지우지 못한 것: login(Supabase 로그인 계정), traces(LangSmith 기록)."""
        return {"ok": True, "left": service.delete_account(access.session_id, access.account())}

    @app.post("/account/consent")
    def set_consent(body: Consent, service: ServiceDep, access: AccessDep):
        """LangSmith에 실행 내용까지 남길지. false면 단계·시간·토큰만 남기고 입력·출력은 가린다."""
        access.account()
        service.store.set_trace_consent(access.session_id, body.trace)
        return {"trace_consent": body.trace}

    @app.get("/careers")
    def list_careers(service: ServiceDep, access: AccessDep):
        return service.store.account_careers(access.account())

    @app.put("/careers/{doc_id}")
    def save_career(doc_id: str, body: Career, service: ServiceDep, access: AccessDep):
        """경력 문서 하나 저장. doc_id는 출처 이름에 들어가서 data.DOC_ID 규칙(영문·숫자·_ . -)만 받는다."""
        user_id = access.account()
        if not data.DOC_ID.fullmatch(doc_id):
            raise HTTPException(422, "문서 id에는 영문, 숫자, _ . - 만 쓸 수 있습니다(80자까지).")
        docs = {row["doc_id"] for row in service.store.account_careers(user_id)}
        if doc_id not in docs and len(docs) >= MAX_CAREER_DOCS:
            raise HTTPException(422, f"경력 문서는 {MAX_CAREER_DOCS}개까지 저장할 수 있습니다.")
        service.store.save_career(user_id, doc_id, body.title, body.body)
        return {"ok": True, "doc_id": doc_id}

    @app.delete("/careers/{doc_id}")
    def delete_career(doc_id: str, service: ServiceDep, access: AccessDep):
        if not service.store.delete_career(access.account(), doc_id):
            raise HTTPException(404, "없는 경력 문서입니다.")
        return {"ok": True}

    @app.post("/applications/add")
    def add_application(body: AddApplication, service: ServiceDep, access: AccessDep):
        """로그인 계정의 관심 공고 등록. 예제 공고(data/jobs)에 있는 공고만 받는다."""
        user_id = access.account()
        if body.job_id not in {event["job_id"] for event in data.events().values()}:
            raise HTTPException(404, "없는 공고입니다.")
        added = service.store.add_application(access.session_id, user_id, body.job_id, body.status)
        return {"ok": True, "added": added}

    @app.post("/fortune")
    def fortune(body: FortuneInput, service: ServiceDep, session_id: SessionDep):
        model = service.model_light or service.model
        if model is not None and not service.store.use_run(session_id, settings.run_limit):
            raise HTTPException(429, "체험 횟수를 모두 사용했습니다.")
        try:
            return interpret(body, model, settings.run_token_limit)
        except Exception:
            raise HTTPException(502, "운세를 완성하지 못했어요. 다시 시도해 주세요.") from None

    def chosen_model(request: Request, x_model: Annotated[str | None, Header()] = None, x_effort: Annotated[str | None, Header()] = None):
        """설정 화면에서 고른 모델. 고르지 않았거나 목록에 없으면 기본 모델(app/models.py)."""
        return request.app.state.models.pick(x_model, x_effort)

    ChosenModel = Annotated[object, Depends(chosen_model)]

    @app.get("/models")
    def list_models(request: Request, _: SessionDep):
        return request.app.state.models.listed()

    rag_limit = career_rag.DailyLimit(settings.rag_limit, settings.rag_limit_total)

    @app.post("/rag/match")
    def rag_match(body: career_rag.MatchBody, model: ChosenModel, session_id: SessionDep):
        """공고 요건마다 화면이 보낸 내 경험에서 근거를 찾아 판단한다. 보낸 글은 저장하지 않는다."""
        if not rag_limit.use(session_id):
            raise HTTPException(429, "오늘 쓸 수 있는 AI 분석 횟수를 모두 썼어요. 내일 다시 쓸 수 있어요.")
        return career_rag.match(body, model, settings.run_token_limit, career_rag.embeddings())

    @app.post("/rag/ask")
    def rag_ask(body: career_rag.AskBody, model: ChosenModel, session_id: SessionDep, x_tone: Annotated[str | None, Header()] = None):
        """AI 매니저: 화면이 보낸 내 경험·공고·기업 글에서 찾아 출처와 함께 답한다. 보낸 글은 저장하지 않는다."""
        if not rag_limit.use(session_id):
            raise HTTPException(429, "오늘 쓸 수 있는 AI 질문 횟수를 모두 썼어요. 내일 다시 쓸 수 있어요.")
        try:
            if model is not None and x_tone in models.TONES:
                model = models.Toned(model, x_tone)
            return career_rag.ask(body, model, settings.run_token_limit, career_rag.embeddings())
        except Exception:
            raise HTTPException(502, "답을 만들지 못했어요. 다시 시도해 주세요.") from None

    ai_limit = career_rag.DailyLimit(settings.rag_limit, settings.rag_limit_total)
    out_mail_limit = career_rag.DailyLimit(20, 500)  # 화면에서 직접 보내는 메일
    naver_limit = career_rag.DailyLimit(NAVER_TRIES, NAVER_TRIES_ALL)
    slack_test_limit = career_rag.DailyLimit(SLACK_TESTS, SLACK_TESTS_ALL)

    # 기업 분석: 금융감독원 DART (app/dart.py). 회사는 화면의 id나 DART 고유번호로 연다. 받은 자료는 6시간 다시 쓴다
    filings = dart.Dart(settings.opendart_api_key)
    filing_notes: dict[str, dict] = {}
    new_companies = career_rag.DailyLimit(NEW_COMPANIES, NEW_COMPANIES)

    def dart_company(company: str) -> str:
        if not re.fullmatch(r"[a-z]{1,20}|\d{8}", company) or company.isalpha() and company not in dart.CODES:
            raise HTTPException(404, "없는 회사입니다.")
        if not filings.ready:
            raise HTTPException(503, "DART 키가 설정되지 않았어요.")
        if company in dart.CODES or filings.has(company):
            return company
        try:
            if not filings.known(company):
                raise HTTPException(404, "없는 회사입니다.")
        except dart.DartError as error:
            raise HTTPException(502, str(error)) from None
        if not new_companies.use("all"):
            raise HTTPException(429, "오늘은 새 회사를 더 불러올 수 없어요. 내일 다시 찾아 주세요.")
        return company

    @app.get("/dart/search")
    def dart_search(q: Annotated[str, Query(max_length=40)] = ""):
        """회사 이름으로 찾기. DART에 자료를 낸 모든 회사에서 찾는다."""
        if not filings.ready:
            raise HTTPException(503, "DART 키가 설정되지 않았어요.")
        try:
            return {"companies": filings.search(q)}
        except dart.DartError as error:
            raise HTTPException(502, str(error)) from None

    @app.get("/dart/{company}")
    def dart_overview(company: str, request: Request):
        """기업개황, 직원 현황, 최근 공시 목록."""
        try:
            made = filings.overview(dart_company(company))
            if company in dart.CODES:
                return made
            report = made["report"]
            return {**made, "read": request.app.state.companies.get(company, report["no"]) if report else None}
        except dart.DartError as error:
            raise HTTPException(502, str(error)) from None

    @app.get("/dart/{company}/finance")
    def dart_finance(company: str):
        """연결·별도 재무제표. 연간 5년과 분기."""
        try:
            return filings.finance(dart_company(company))
        except dart.DartError as error:
            raise HTTPException(502, str(error)) from None

    @app.post("/ai/filing")
    def read_filing(body: ReadFiling, model: ChosenModel, session_id: SessionDep):
        """공시 하나의 원문을 DART에서 받아 AI가 읽고 정리한다. 그 회사 공시 목록에 있는 접수번호만 받는다."""
        company = dart_company(body.company)
        if model is None:
            return {"ai": False}
        try:
            filing = next((row for row in filings.overview(company)["disclosures"] if row["no"] == body.no), None)
            if filing is None:
                raise HTTPException(404, "없는 공시입니다.")
            if body.no not in filing_notes:
                if not ai_limit.use(session_id):
                    raise HTTPException(429, "오늘 쓸 수 있는 AI 횟수를 모두 썼어요. 내일 다시 쓸 수 있어요.")
                filing_notes[body.no] = dart_ai.read_filing(filings, body.name, filing, model, settings.run_token_limit)
            return {"ai": True, **filing_notes[body.no]}
        except HTTPException:
            raise
        except Exception as error:  # noqa: BLE001 - 주소(키)가 섞이지 않게 종류만 남긴다
            log.warning("공시 읽기 실패: %s", type(error).__name__)
            raise HTTPException(502, "공시를 읽지 못했어요. 다시 시도해 주세요.") from None

    @app.post("/ai/company")
    def read_company(body: ReadCompany, request: Request, model: ChosenModel, session_id: SessionDep):
        """처음부터 갖춰 두지 않은 회사의 사업보고서를 AI가 읽고 정리한다. 이미 정리한 회사는 그대로 돌려준다."""
        company = dart_company(body.company)
        if model is None:
            return {"ai": False}
        try:
            report = filings.overview(company)["report"]
            if report is None:
                raise HTTPException(404, "읽을 보고서가 없는 회사예요.")
            kept = request.app.state.companies
            if (note := kept.get(company, report["no"])) is None:
                if not ai_limit.use(session_id):
                    raise HTTPException(429, "오늘 쓸 수 있는 AI 횟수를 모두 썼어요. 내일 다시 쓸 수 있어요.")
                note = dart_ai.read_company(filings, company, model, settings.run_token_limit)
                kept.put(company, note)
            return {"ai": True, **note}
        except HTTPException:
            raise
        except Exception as error:  # noqa: BLE001 - 주소(키)가 섞이지 않게 종류만 남긴다
            log.warning("보고서 읽기 실패: %s", type(error).__name__)
            raise HTTPException(502, "보고서를 읽지 못했어요. 다시 시도해 주세요.") from None

    @app.post("/ai/{task}")
    def run_site_ai(task: str, body: dict, model: ChosenModel, session_id: SessionDep, x_style: Annotated[str | None, Header()] = None, x_effort: Annotated[str | None, Header()] = None):
        """화면의 AI 기능(app/site_ai.py). 보낸 글은 저장하지 않는다. 모델이 없으면 {"ai": false}."""
        if task not in site_ai.TASKS:
            raise HTTPException(404, "없는 AI 기능입니다.")
        try:
            checked = site_ai.TASKS[task][0].model_validate(body)
        except ValidationError:  # 보낸 글이 오류 내용에 섞여 나가지 않게 이유만 짧게 알린다
            raise HTTPException(422, "보낸 글이 너무 길거나 형식이 맞지 않아요.") from None
        if model is not None and not ai_limit.use(session_id):
            raise HTTPException(429, "오늘 쓸 수 있는 AI 횟수를 모두 썼어요. 내일 다시 쓸 수 있어요.")
        if task in site_ai.QUICK and x_effort not in models.EFFORTS:  # 설정에서 깊이를 고른 사람은 고른 대로 쓴다
            model = models.with_effort(model, "low")
        if model is not None and x_style in models.STYLES:
            model = models.Styled(model, x_style)
        try:
            return site_ai.run(task, checked, model, settings.run_token_limit)
        except Exception as error:  # noqa: BLE001 - 화면은 기본 결과로 돌아간다
            log.warning("화면 AI 실패 %s: %s", task, type(error).__name__)
            raise HTTPException(502, "AI가 결과를 완성하지 못했어요. 다시 시도해 주세요.") from None

    @app.get("/state")
    def read_state(user_id: str, service: ServiceDep, access: AccessDep):
        user_id, session_id = access.user(user_id), access.session_id
        applications = service.store.applications(session_id, user_id)
        if not applications and not access.account_id:  # 로그인 계정은 처음엔 지원 건이 없다
            raise HTTPException(404, "없는 사용자입니다.")
        real = [row for row in applications if data.is_real(row["job_id"])]
        checked = service.store.real_checked([row["job_id"] for row in real]) if real else {}
        return {
            "applications": [row for row in applications if not data.is_real(row["job_id"])],
            "real_postings": [real_postings.summary(service.store.real_latest(row["job_id"]), checked.get(row["job_id"])) | {"status": row["status"]}
                              for row in real],
            # 공고 사건은 등록하지 않은 공고까지 모두 보여 준다(희망 직무와 무관한 공고를 보내 볼 수 있게, 규칙 8).
            # 지원서 저장 사건은 그 사용자 것만.
            "events": [
                {**{key: event[key] for key in ("event_id", "job_id", "version", "source", "received_at")},
                 "event_type": event.get("event_type", "NEW_POSTING"), **({"to": event["to"]} if "to" in event else {})}
                for event in data.events().values()
                if event.get("user_id", user_id) == user_id
            ],
            "runs": service.store.runs(session_id, user_id),
            "outbox": service.store.outbox(session_id, user_id),
            "memories": service.store.memories(session_id, user_id),  # 시그의 기억
            "runs_used": service.store.session(session_id)["runs_used"],
            "run_limit": settings.run_limit,
            "has_model": service.model is not None,
            # LangSmith 프로젝트 주소(브라우저 주소창에서 복사). 있으면 화면이 실행마다 Trace 링크를 만든다: {주소}/r/{실행 ID}
            "langsmith_url": os.environ.get("LANGSMITH_PROJECT_URL", "").rstrip("/") or None,
        }

    @app.get("/runs/{run_id}")
    def read_run(run_id: str, service: ServiceDep, session_id: SessionDep):
        """실행 하나. 처리 중이면 화면이 이 주소를 다시 읽는다."""
        run = service.store.run(run_id)
        if not run or run["session_id"] != session_id:
            raise HTTPException(404, "없는 실행입니다.")
        return {key: value for key, value in run.items() if key != "session_id"}

    @app.get("/runs/{run_id}/stream")
    def stream_run(
        run_id: str, service: ServiceDep, session_id: SessionDep, after: int = 0,
        last_event_id: Annotated[str | None, Header()] = None,
    ):
        """실행 진행 기록을 SSE로 흘려 보낸다(노션 12/18 ②, 강의 S4-2).

        한 줄: id(seq) / event(종류) / data(JSON). 연결이 끊기면 ?after=마지막 seq(또는 Last-Event-ID)로 이어 받는다.
        승인 대기나 끝에 닿으면 닫는다. 중계 서버 제한 때문에 최대 STREAM_SECONDS만 열어 두고, 화면이 다시 연결한다.
        """
        run = service.store.run(run_id)
        if not run or run["session_id"] != session_id:
            raise HTTPException(404, "없는 실행입니다.")
        if last_event_id and last_event_id.isdigit():
            after = max(after, int(last_event_id))

        def events():
            seq, deadline = after, time.monotonic() + STREAM_SECONDS
            yield "retry: 2000\n\n"
            while True:
                rows = service.log.since(run_id, seq)
                for row in rows:
                    seq = row["seq"]
                    data_ = json.dumps({**row["payload"], "seq": seq, "at": row["created_at"]}, ensure_ascii=False)
                    yield f"id: {seq}\nevent: {row['type']}\ndata: {data_}\n\n"
                status = (service.store.run(run_id) or {}).get("status")
                if not rows and status not in (st.RUNNING, st.DECIDING):
                    yield f"event: end\ndata: {json.dumps({'status': status, 'seq': seq}, ensure_ascii=False)}\n\n"
                    return
                if time.monotonic() > deadline:
                    return
                if not rows:
                    time.sleep(STREAM_POLL)

        return StreamingResponse(events(), media_type="text/event-stream",
                                 headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

    @app.get("/outbox")
    def read_outbox(user_id: str, service: ServiceDep, access: AccessDep):
        return service.store.outbox(access.session_id, access.user(user_id))

    @app.post("/events", status_code=202)
    def run_event(
        body: RunEvent, tasks: BackgroundTasks, service: ServiceDep, access: AccessDep,
        x_demo_key: Annotated[str | None, Header()] = None,
    ):
        """처리를 시작하고 바로 답한다. 화면은 /state를 다시 읽어 결과를 확인한다.

        팀 시연 키(X-Demo-Key)로 보낸 사건은 준비가 끝나면 슬랙 시연 채널에도 소식을 알린다(app/notify.py).
        """
        try:
            run = service.start(access.session_id, access.user(body.user_id), body.event_id)
        except KeyError:
            raise HTTPException(404, "없는 공고이거나 관심 공고가 아닙니다.") from None
        except LimitReached:
            raise HTTPException(429, f"체험 횟수 {settings.run_limit}회를 모두 사용했습니다.") from None
        tasks.add_task(service.execute, run["id"], notify.is_demo_request(settings, x_demo_key))
        return run

    # 실제 공고 (app/real_postings.py). 돌려준 event_id를 /events로 보내면 시그가 판단한다.
    @app.post("/postings/real")
    def add_real_posting(body: AddReal, tasks: BackgroundTasks, service: ServiceDep, access: AccessDep):
        """Greenhouse·Lever·Ashby·SmartRecruiters 채용 주소의 공고를 읽어 관심 공고로 등록한다. 이미 등록한 공고면 달라졌는지 본다.

        watch: 공고 검색의 '변경 알림'. 매일 아침 다시 읽는 것은 로그인한 사람의 공고뿐이라 게스트에게는 켜 주지 않는다.
        """
        user_id = access.account() if body.watch else access.user(body.user_id)
        try:
            real_postings.parse_url(body.url)
        except real_postings.BadUrl:
            raise HTTPException(422, "Greenhouse·Lever·Ashby·SmartRecruiters 채용 페이지 주소만 읽을 수 있어요.") from None
        if not ai_limit.use(access.session_id):
            raise HTTPException(429, "오늘 쓸 수 있는 AI 횟수를 모두 썼어요. 내일 다시 쓸 수 있어요.")
        try:
            made = service.add_real(access.session_id, user_id, body.url)
        except real_postings.Gone:
            raise HTTPException(404, "공고를 찾지 못했어요. 마감됐거나 주소가 다를 수 있어요.") from None
        except Exception as error:  # noqa: BLE001 - 바깥 사이트 오류는 종류만 남긴다
            log.warning("실제 공고 읽기 실패: %s", type(error).__name__)
            raise HTTPException(502, "채용 사이트에서 공고를 읽지 못했어요. 잠시 뒤 다시 해 주세요.") from None
        if body.watch:  # 아침 확인은 판단한 기록이 있는 공고를 다시 읽는다. 알림을 켠 것이라 체험 횟수에서 빼지 않는다
            tasks.add_task(service.execute, service.start(access.session_id, user_id, made["event_id"], counted=False)["id"])
        return made

    @app.delete("/postings/real")
    def drop_real_posting(job_id: str, service: ServiceDep, access: AccessDep):
        """지켜보기를 그만둔다. 이미 준비한 글과 기록은 남고, 매일 아침 다시 읽지 않는다."""
        if not data.is_real(job_id):
            raise HTTPException(404, "없는 공고입니다.")
        service.store.drop_application(access.session_id, access.account(), job_id)
        return {"ok": True}

    @app.get("/slack/check")
    def check_slack(_: SessionDep, x_demo_key: Annotated[str | None, Header()] = None):
        """이 브라우저의 시연 키가 맞는지, 슬랙 알림이 켜져 있는지. 슬랙에는 아무것도 보내지 않는다."""
        return notify.check(settings, x_demo_key)

    # 매일 아침 스스로 확인하는 슬랙 알림 (app/daily.py)
    def alert_owner(request: Request, access: AccessDep, x_demo_key: Annotated[str | None, Header()] = None) -> str | None:
        """알림이 갈 곳. 내 슬랙을 연결한 계정이면 그 계정 id(시연 키가 있어도 팀 채널로 보내지 않는다), 아니면 None(팀 채널)."""
        if access.account_id and request.app.state.slack.status(access.account_id)["on"]:
            return access.account_id
        if not notify.is_demo_request(settings, x_demo_key):
            raise HTTPException(403, "내 슬랙을 연결했거나 팀 시연 키가 있는 브라우저만 쓸 수 있습니다.")
        return None

    OwnerDep = Annotated[str | None, Depends(alert_owner)]

    @app.post("/alerts/watch")
    def save_watch(body: daily.SaveWatch, request: Request, owner: OwnerDep, tasks: BackgroundTasks):
        """이 브라우저가 지켜볼 것(마감일, 면접일, 희망 직무)을 저장하고, 오늘 아직 안 보낸 소식이 있으면 뒤에서 확인한다.

        내 슬랙으로 받는 계정은 본인이 켤 때(agree)부터 저장한다. 켜지 않았으면 저장하지 않고 ok가 false다.
        """
        saved = request.app.state.daily.save(body.id, body.watch, owner, body.agree)
        if saved:
            tasks.add_task(request.app.state.daily.run, force=body.check, owner=owner)
        return {"ok": saved}

    @app.delete("/alerts/watch/{watch_id}")
    def remove_watch(watch_id: str, request: Request, owner: OwnerDep):
        request.app.state.daily.remove(watch_id, owner)
        return {"ok": True}

    @app.get("/alerts")
    def list_alerts(id: str, request: Request, owner: OwnerDep):
        """슬랙으로 보낸 알림. id는 브라우저가 만든 id. 내 슬랙으로 받는 계정이면 어느 브라우저에서든 그 계정에 보낸 것 전부(고른 공고, 지원 결과·면접 메일, 예약한 알림까지)."""
        state = request.app.state
        ready, rows = not state.slack.status(owner)["error"] if owner else notify.slack_ready(settings), state.daily.listed(id, owner)
        if owner:
            for place in (state.picks, state.apply, state.reminders):
                rows += place.sent(owner, daily.LISTED)
            rows = sorted(rows, key=lambda row: datetime.fromisoformat(row["created_at"]), reverse=True)[:daily.LISTED]
        return {"slack": ready, "alerts": rows}

    @app.post("/alerts/now")
    def tell_now(body: daily.TellNow, request: Request, owner: OwnerDep):
        """화면에서 서류 합격으로 바꾸거나 지원서 수정안을 승인한 순간. 같은 지원 건은 한 번만 보낸다(이미 보냈으면 null)."""
        if not owner and not notify.slack_ready(settings):
            return {"slack": None}
        return {"slack": request.app.state.daily.tell_now(body, owner)}

    @app.post("/alerts/run")
    def run_alerts(request: Request):
        """매일 아침 GitHub Actions가 부른다. 이미 보낸 소식은 다시 보내지 않고 건수만 돌려주므로 키가 없어도 된다."""
        return request.app.state.daily.run(gap=300)

    # 말로 예약하는 알림 (app/reminders.py)과 구글 연결 (app/google_link.py)
    @app.get("/connections")
    def connections(request: Request, access: AccessDep, x_demo_key: Annotated[str | None, Header()] = None):
        owner = access.account_id or access.session_id
        mine = request.app.state.slack.status(owner) | {"alerts": bool(request.app.state.daily.agreed_at(owner))}
        # alerts: 저절로 오는 알림을 내 슬랙으로 받겠다고 켰는지
        # slack: 이 브라우저에서 슬랙을 고를 수 있는지. 내 슬랙을 연결했으면 내 슬랙으로, 아니면 팀 시연 키가 있을 때 팀 채널로 간다
        return {"google": request.app.state.reminders.google.status(owner), "slack": mine["on"] or notify.check(settings, x_demo_key)["slack"] == "ready", "my_slack": mine}

    @app.put("/slack/link")
    def link_slack(body: SlackLink, request: Request, access: AccessDep):
        """내 슬랙 연결. 확인 메시지를 하나 보내 보고, 슬랙이 받아 주면 저장한다. 주소는 다시 돌려주지 않는다."""
        try:
            return request.app.state.slack.connect(access.account(), body.url)
        except my_slack.SlackError as error:
            raise HTTPException(422, str(error)) from None

    @app.post("/slack/test")
    def test_slack(request: Request, access: AccessDep):
        """내 슬랙으로 시험 알림 하나. 메일에서 고른 공고가 오는 모양 그대로 보낸다."""
        owner = access.account()
        if not request.app.state.slack.status(owner)["on"]:
            raise HTTPException(409, "슬랙이 연결되어 있지 않아요. 먼저 내 슬랙을 연결해 주세요.")
        if not slack_test_limit.use(owner):
            raise HTTPException(429, "오늘은 시험 알림을 더 보낼 수 없어요. 내일 다시 해 주세요.")
        if request.app.state.slack.send(owner, mail_pick.sample(settings.site_url)):
            raise HTTPException(502, "슬랙으로 보내지 못했어요. 연결 상태를 확인하고 다시 해 주세요.")
        return {"ok": True}

    @app.delete("/slack/link")
    def unlink_slack(request: Request, access: AccessDep):
        request.app.state.slack.disconnect(access.account())
        request.app.state.daily.forget(access.account())
        return {"ok": True}

    # 내 경험을 계정에 저장 (app/my_career.py)
    @app.get("/my/career")
    def read_my_career(request: Request, access: AccessDep, rev: int = 0):
        """계정에 저장한 내 경험. rev가 지금 판과 같으면 내용은 빼고 준다."""
        return request.app.state.career.read(access.account(), rev)

    @app.put("/my/career")
    def save_my_career(body: my_career.Career, request: Request, access: AccessDep, first: bool = False):
        """first는 알림을 보고 넘어갔거나 직접 켤 때만. 409: 다른 기기가 먼저 저장했다(받아서 합친 뒤 다시). 404: 꺼져 있다."""
        owner, career = access.account(), request.app.state.career
        if not career.ready:
            raise HTTPException(503, "계정에 저장하기는 아직 준비 중이에요.")
        try:
            return career.save(owner, body, first)
        except my_career.Conflict:
            raise HTTPException(409, "다른 기기에서 먼저 저장했어요.") from None
        except my_career.Off:
            raise HTTPException(404, "계정에 저장하기가 꺼져 있어요.") from None
        except my_career.TooBig:
            raise HTTPException(413, "내용이 너무 많아서 저장하지 못했어요.") from None

    @app.delete("/my/career")
    def forget_my_career(request: Request, access: AccessDep):
        """끄기. 계정에 저장한 것을 바로 지우고, 저장하지 않기로 한 것을 기억한다. 기기에 있는 것은 그대로다."""
        request.app.state.career.stop(access.account())
        return {"ok": True}

    # 내 노션 읽기와 쓰기 (app/my_notion.py)
    @app.get("/notion/link")
    def notion_status(request: Request, access: AccessDep):
        return request.app.state.notion.status(access.account())

    @app.put("/notion/link")
    def link_notion(body: NotionLink, request: Request, access: AccessDep):
        """노션이 토큰을 받아 주면 잠가서 저장한다. 토큰은 다시 돌려주지 않는다."""
        try:
            return request.app.state.notion.connect(access.account(), body.token)
        except my_notion.NotionError as error:
            raise HTTPException(422, str(error)) from None

    @app.delete("/notion/link")
    def unlink_notion(request: Request, access: AccessDep):
        request.app.state.notion.disconnect(access.account())
        return {"ok": True}

    @app.post("/notion/read")
    def read_notion(body: NotionPage, request: Request, access: AccessDep):
        """허락한 노션 페이지의 글. 저장하지 않는다. 못 읽으면 200과 이유를 돌려주고 화면이 무엇을 할지 알려 준다."""
        try:
            return {"ok": True, **request.app.state.notion.read(access.account(), body.url)}
        except my_notion.NotionError as error:
            return {"ok": False, "code": error.code, "reason": str(error)}

    @app.get("/notion/pages")
    def notion_pages(request: Request, access: AccessDep):
        """경력기술서를 넣을 수 있는, 허락한 페이지 목록."""
        try:
            return {"ok": True, "pages": request.app.state.notion.places(access.account())}
        except my_notion.NotionError as error:
            return {"ok": False, "code": error.code, "reason": str(error)}

    @app.post("/notion/write")
    def write_notion(body: NotionNew, request: Request, access: AccessDep):
        """고른 페이지 아래에 새 페이지로 넣는다. 화면에서 단추를 눌렀을 때만 부른다."""
        try:
            return {"ok": True, **request.app.state.notion.write(access.account(), body.parent, body.title, [line.model_dump() for line in body.lines])}
        except my_notion.NotionError as error:
            return {"ok": False, "code": error.code, "reason": str(error)}

    @app.post("/google/start")
    def google_start(body: GoogleStart, request: Request, access: AccessDep):
        google = request.app.state.reminders.google
        if not google.ready:
            raise HTTPException(503, "서버에 구글 연결 키가 아직 없어요.")
        if body.mail:
            access.account()  # 게스트의 메일은 읽지 않는다
            if not google.mail_ready:
                raise HTTPException(503, "메일 읽기는 아직 준비 중이에요.")
        return {"url": google.url(body.redirect_uri, body.state, body.mail)}

    @app.post("/google/connect")
    def google_connect(body: GoogleFinish, request: Request, access: AccessDep):
        google = request.app.state.reminders.google
        if not google.ready:
            raise HTTPException(503, "서버에 구글 연결 키가 아직 없어요.")
        owner = access.account_id or access.session_id
        before = google.status(owner)
        try:
            linked = google.connect(owner, body.code, body.redirect_uri, mail=bool(access.account_id))
        except google_link.GoogleError as error:
            raise HTTPException(400, str(error)) from None
        if not linked["mail"] or linked["email"] != before["email"]:  # 메일 읽기를 껐거나 다른 메일함으로 바꿨다
            request.app.state.mails.forget(owner, "gmail")
        if linked["mail"] and not (before["mail"] and linked["email"] == before["email"]):
            request.app.state.mails.fresh.add(owner)
        return linked

    @app.post("/google/send")
    def google_send(body: google_link.OutMail, request: Request, access: AccessDep):
        """지원 상세에서 쓴 메일을 본인 Gmail로 보낸다. 내용은 저장하거나 로그에 남기지 않는다."""
        google, owner = request.app.state.reminders.google, access.account()
        if not google.status(owner)["gmail"]:
            raise HTTPException(409, "Gmail이 연결되어 있지 않아요. 환경설정 › 연동에서 연결해 주세요.")
        if not out_mail_limit.use(owner):
            raise HTTPException(429, "오늘 보낼 수 있는 메일을 모두 보냈어요. 내일 다시 보낼 수 있어요.")
        try:
            google.send_mail(owner, body.to, body.subject, body.body)
        except google_link.GoogleError as error:
            raise HTTPException(502, str(error)) from None
        return {"ok": True}

    @app.delete("/google")
    def google_disconnect(request: Request, access: AccessDep):
        owner = access.account_id or access.session_id
        request.app.state.reminders.google.disconnect(owner)
        return left_mailbox(request, owner, "gmail")

    # 채용 사이트 알림 메일 읽기 (app/alert_mails.py)
    def left_mailbox(request: Request, owner: str, name: str) -> dict:
        """메일함 하나를 끊은 뒤. 거기서 찾은 것을 지우고, 남은 메일함이 없으면 고르기도 끈다. on: 아직 읽는 메일함이 있는지."""
        request.app.state.mails.forget(owner, name)
        if on := bool(request.app.state.mails.boxes(owner)):
            return {"ok": True, "on": on}
        request.app.state.picks.stop(owner)
        request.app.state.apply.stop(owner)
        return {"ok": True, "on": False}

    def mails_shown(request: Request, owner: str) -> dict:
        """pick: 내 경력과 비교해 고른 결과(app/mail_pick.py). apply: 지원한 회사가 보낸 메일(app/apply_mails.py)."""
        slack = {"slack": request.app.state.slack.status(owner)["on"]}
        return request.app.state.mails.listed(owner) | {"pick": request.app.state.picks.listed(owner) | slack, "apply": request.app.state.apply.listed(owner) | slack}

    @app.get("/mails")
    def list_mails(request: Request, access: AccessDep, tasks: BackgroundTasks):
        """읽어 둔 것을 바로 보여 준다. 마지막 확인이 10분보다 오래됐으면 새 메일을 뒤에서 읽는다(checking)."""
        owner, mails = access.account(), request.app.state.mails
        got = mails_shown(request, owner)
        if got["on"] and not got["checking"] and mails.stale(owner):
            tasks.add_task(mails.look, owner)
            tasks.add_task(request.app.state.picks.run, owner)  # 고르기를 켜지 않은 사람이면 아무 일도 하지 않는다
            got["checking"] = True
        return got

    @app.post("/mails/check")
    def check_mails(request: Request, access: AccessDep, tasks: BackgroundTasks):
        """지금 확인. 새로 온 알림 메일만 읽고, 확인한 뒤의 목록을 돌려준다. 공고 고르기는 뒤에서 이어서 한다(pick.working)."""
        owner, mails = access.account(), request.app.state.mails
        if not mails.boxes(owner):
            raise HTTPException(409, "메일 읽기가 켜져 있지 않아요. 환경설정 › 연동에서 켜 주세요.")
        if not ai_limit.use(access.session_id):
            raise HTTPException(429, "오늘 쓸 수 있는 AI 횟수를 모두 썼어요. 내일 다시 쓸 수 있어요.")
        try:
            mails.check(owner, by_hand=True)
        except alert_mails.TooSoon:
            raise HTTPException(429, "방금 확인했어요. 1분 뒤에 다시 눌러 주세요.") from None
        return pick_later(request, owner, tasks)

    @app.delete("/mails")
    def stop_mails(request: Request, access: AccessDep):
        """Gmail 읽기만 끈다. Gmail에서 읽어 둔 소식도 지운다. 메일 보내기와 캘린더, 네이버 메일은 그대로다."""
        owner = access.account()
        request.app.state.mails.google.stop_mail(owner)
        return left_mailbox(request, owner, "gmail")

    @app.put("/mails/naver")
    def link_naver(body: NaverLink, request: Request, access: AccessDep, tasks: BackgroundTasks):
        """네이버가 받아 준 앱 비밀번호만 잠가서 저장한다(다시 돌려주지 않는다). 메일은 뒤에서 읽는다(checking)."""
        owner, mails = access.account(), request.app.state.mails
        if not naver_limit.use(owner):
            raise HTTPException(429, "오늘은 더 시도할 수 없어요. 내일 다시 해 주세요.")
        before = mails.naver.status(owner)["email"]
        try:
            linked = mails.naver.connect(owner, body.name, body.password)
        except naver_mail.NaverError as error:
            raise HTTPException(422, str(error)) from None
        if before and before != linked["email"]:
            mails.forget(owner, "naver")
        mails.fresh.add(owner)
        tasks.add_task(mails.first, owner)
        tasks.add_task(request.app.state.picks.run, owner)
        return mails_shown(request, owner) | {"checking": True}

    @app.delete("/mails/naver")
    def unlink_naver(request: Request, access: AccessDep):
        owner = access.account()
        request.app.state.mails.naver.disconnect(owner)
        return left_mailbox(request, owner, "naver")

    # 메일 속 공고에서 내 경력과 가장 잘 맞는 하나 고르기 (app/mail_pick.py)
    def pick_later(request: Request, owner: str, tasks: BackgroundTasks, before=None) -> dict:
        """답을 먼저 보내고 비교는 뒤에서 한다. 여러 통이면 1분을 넘길 수 있어서 화면은 다시 물어 결과를 받는다."""
        got = mails_shown(request, owner)
        if got["on"] and got["pick"]["on"]:
            tasks.add_task(request.app.state.picks.run, owner, before=before)
            got["pick"]["working"] = True
        return got

    @app.put("/mails/profile")
    def save_profile(body: mail_pick.Profile, request: Request, access: AccessDep, tasks: BackgroundTasks, first: bool = False):
        """비교에 쓸 경력 요약을 맡긴다. first는 본인이 동의하고 켤 때만이고, 그 뒤에는 바뀐 내용만 새로 고친다."""
        owner, picks = access.account(), request.app.state.picks
        if not picks.ready:
            raise HTTPException(503, "공고 고르기는 아직 준비 중이에요.")
        if not request.app.state.mails.boxes(owner):
            raise HTTPException(409, "읽을 메일함을 먼저 연결해 주세요.")
        on = picks.listed(owner)["on"]
        if not first and not on:
            raise HTTPException(409, "공고 고르기가 꺼져 있어요.")
        picks.save(owner, body)
        return pick_later(request, owner, tasks, before=None if on else request.app.state.mails.look) if first else mails_shown(request, owner)

    @app.delete("/mails/profile")
    def remove_profile(request: Request, access: AccessDep):
        """끄기. 맡긴 경력 요약과 고른 기록을 바로 지운다. 공고 소식 읽기는 그대로다."""
        request.app.state.picks.stop(access.account())
        return {"ok": True}

    # 지원한 회사가 보낸 메일 (app/apply_mails.py)
    @app.put("/mails/apply")
    def start_apply(request: Request, access: AccessDep, tasks: BackgroundTasks):
        """본인이 동의하고 켰다. 최근 메일부터 뒤에서 읽는다(checking)."""
        owner, mails, apply = access.account(), request.app.state.mails, request.app.state.apply
        if not apply.ready:
            raise HTTPException(503, "지원 결과·면접 메일 읽기는 아직 준비 중이에요.")
        if not mails.boxes(owner):
            raise HTTPException(409, "읽을 메일함을 먼저 연결해 주세요.")
        apply.start(owner)
        mails.fresh.add(owner)
        tasks.add_task(mails.first, owner)
        return mails_shown(request, owner) | {"checking": True}

    @app.delete("/mails/apply")
    def stop_apply(request: Request, access: AccessDep):
        """끄기. 찾아 둔 것을 바로 지운다. 채용 사이트 소식은 그대로다."""
        request.app.state.apply.stop(access.account())
        return {"ok": True}

    @app.get("/mails/picks/{pick_id}")
    def read_pick(pick_id: str, request: Request, access: AccessDep):
        """슬랙 단추로 들어온 화면에 보일 공고 하나."""
        try:
            return request.app.state.picks.one(access.account(), pick_id)
        except KeyError:
            raise HTTPException(404, "이 공고 기록을 찾지 못했어요. 60일이 지났거나 다른 계정으로 받은 알림일 수 있어요.") from None

    @app.post("/mails/picks/{pick_id}/slack")
    def send_pick(pick_id: str, request: Request, access: AccessDep):
        owner = access.account()
        if not request.app.state.slack.status(owner)["on"]:
            raise HTTPException(409, "슬랙이 연결되어 있지 않아요. 환경설정 › 연동에서 연결해 주세요.")
        try:
            return {"slack": request.app.state.picks.send_again(owner, pick_id)}
        except KeyError:
            raise HTTPException(404, "이 공고 기록을 찾지 못했어요.") from None

    # 홈 캘린더와 구글 캘린더 잇기 (app/google_link.py). 읽은 일정은 저장하지 않고 화면으로만 넘긴다
    def google_calendar(request: Request, access: AccessDep):
        google, owner = request.app.state.reminders.google, access.account_id or access.session_id
        if not google.status(owner)["calendar"]:
            raise HTTPException(409, "구글 캘린더가 연결되어 있지 않아요.")

        def use(work):
            try:
                return work(google, owner)
            except google_link.GoogleError as error:
                raise HTTPException(502, str(error)) from None
        return use

    CalendarDep = Annotated[Callable, Depends(google_calendar)]
    EventId = Annotated[str, Path(pattern=r"^[\w-]{5,200}$")]

    @app.get("/calendar")
    def read_calendar(start: date, end: date, calendar: CalendarDep):
        if not timedelta(0) <= end - start <= timedelta(days=62):
            raise HTTPException(422, "두 달 안의 기간만 볼 수 있어요.")
        return calendar(lambda google, owner: google.events(owner, start, end))

    @app.post("/calendar")
    def add_calendar_event(body: google_link.HomeEvent, calendar: CalendarDep):
        return {"id": calendar(lambda google, owner: google.save_event(owner, body))}

    @app.put("/calendar/{event_id}")
    def change_calendar_event(event_id: EventId, body: google_link.HomeEvent, calendar: CalendarDep):
        return {"id": calendar(lambda google, owner: google.save_event(owner, body, event_id))}

    @app.delete("/calendar/{event_id}")
    def remove_calendar_event(event_id: EventId, calendar: CalendarDep):
        calendar(lambda google, owner: google.remove_event(owner, event_id))
        return {"ok": True}

    @app.post("/reminders/parse")
    def parse_reminder(body: reminders.ParseBody, model: ChosenModel, session_id: SessionDep):
        """말에서 할 일과 시각을 읽는다. 예약은 하지 않는다."""
        if model is not None and not ai_limit.use(session_id):
            raise HTTPException(429, "오늘 쓸 수 있는 AI 횟수를 모두 썼어요. 내일 다시 쓸 수 있어요.")
        try:
            return reminders.parse(body, model, settings.run_token_limit)
        except Exception as error:  # noqa: BLE001
            log.warning("알림 읽기 실패: %s", type(error).__name__)
            raise HTTPException(502, "알림을 읽지 못했어요. 다시 말해 주세요.") from None

    @app.get("/reminders")
    def list_reminders(request: Request, access: AccessDep):
        return request.app.state.reminders.listed(access.account_id or access.session_id)

    @app.post("/reminders")
    def create_reminder(body: reminders.NewReminder, request: Request, access: AccessDep, x_demo_key: Annotated[str | None, Header()] = None):
        now = reminders.datetime.now(reminders.UTC)
        if not now < body.at < now + reminders.timedelta(days=366):
            raise HTTPException(422, "앞으로 1년 안의 시각만 예약할 수 있어요.")
        owner, book = access.account_id or access.session_id, request.app.state.reminders
        if "slack" in body.channels and not request.app.state.slack.status(owner)["on"] and notify.check(settings, x_demo_key)["slack"] != "ready":
            raise HTTPException(403, "슬랙이 연결되어 있지 않아요. 환경설정 › 연동에서 연결해 주세요.")
        linked = book.google.status(owner)
        if any(not linked[name] for name in ("gmail", "calendar") if name in body.channels):
            raise HTTPException(409, "구글이 연결되어 있지 않아요. 환경설정 › 연동에서 연결해 주세요.")
        try:
            return book.create(owner, body)
        except reminders.TooMany:
            raise HTTPException(422, f"예약은 {reminders.MAX_WAITING}개까지 할 수 있어요.") from None
        except google_link.GoogleError as error:
            raise HTTPException(502, str(error)) from None

    @app.delete("/reminders/{reminder_id}")
    def cancel_reminder(reminder_id: str, request: Request, access: AccessDep):
        try:
            return request.app.state.reminders.cancel(access.account_id or access.session_id, reminder_id)
        except KeyError:
            raise HTTPException(404, "이미 보냈거나 없는 알림입니다.") from None

    @app.post("/reminders/run")
    def run_reminders(request: Request):
        """GitHub Actions가 한 시간마다 부른다. 시각이 된 것만 보내고 건수만 돌려주므로 키가 없어도 된다."""
        return {"ok": True, **request.app.state.reminders.run()}

    @app.post("/applications")
    def change_status(body: ChangeStatus, service: ServiceDep, access: AccessDep):
        try:
            service.set_status(access.session_id, access.user(body.user_id), body.job_id, body.status)
        except KeyError:
            raise HTTPException(404, "관심 공고가 아닙니다.") from None
        return {"ok": True}

    @app.post("/runs/{run_id}/decision")
    def decide(
        run_id: str, body: Decide, service: ServiceDep, session_id: SessionDep,
        x_demo_key: Annotated[str | None, Header()] = None,
    ):
        """승인·거절. 팀 시연 키로 공고에 맞춘 지원서 수정안을 승인하면 슬랙에 '지원서가 완성됐어요'를 알린다."""
        try:
            return service.decide(session_id, run_id, body.approved, notify.is_demo_request(settings, x_demo_key), body.feedback, body.mute)
        except KeyError:
            raise HTTPException(404, "없는 승인 요청입니다.") from None
        except NewerVersionRunning:
            raise HTTPException(409, "공고의 새 버전을 확인하고 있습니다. 끝난 뒤 다시 결정해 주세요.") from None

    @app.post("/memories")
    def add_memory(body: NewMemory, service: ServiceDep, access: AccessDep):
        """시그에게 직접 부탁을 남긴다. 다음 결과물부터 반영한다."""
        user_id, text = access.user(body.user_id), body.text.strip()
        if len(text) < 2:
            raise HTTPException(422, "기억할 내용을 적어 주세요.")
        service.store.remember(access.session_id, user_id, st.WISH, text)
        return service.store.memories(access.session_id, user_id)

    @app.delete("/memories/{memory_id}")
    def forget_memory(memory_id: str, user_id: str, service: ServiceDep, access: AccessDep):
        if not service.store.forget(access.session_id, access.user(user_id), memory_id):
            raise HTTPException(404, "이미 지웠거나 없는 기억입니다.")
        return {"ok": True}

    @app.post("/reset")
    def reset(service: ServiceDep, session_id: SessionDep):
        service.reset(session_id)
        return {"ok": True}

    @app.get("/postings/{event_id}")
    def read_posting(event_id: str, _: SessionDep):
        try:
            event = data.event(event_id)
        except KeyError:
            raise HTTPException(404, "없는 공고입니다.") from None
        return {"event_id": event_id, "text": data.event_text(event)}

    # 내 노션 실제 자료(R1). 로컬에서 PRIVATE_NOTES=true일 때만 열린다. 배포 서버는 항상 404.
    def require_notes(request: Request) -> None:
        if not request.client or request.client.host not in {"127.0.0.1", "::1"} or not private_notes.enabled():
            raise HTTPException(404, "내 노션 자료는 로컬에서만 볼 수 있어요.")

    @app.get("/private/notes")
    def list_notes(request: Request, _: SessionDep):
        require_notes(request)
        return {"documents": private_notes.documents(), "has_model": False}

    @app.get("/private/notes/{doc_id}")
    def read_note(doc_id: str, request: Request, _: SessionDep):
        require_notes(request)
        doc = private_notes.document(doc_id)
        if not doc:
            raise HTTPException(404, "없는 자료입니다.")
        return doc

    @app.post("/private/hidden")
    def hide_notes(body: HideNotes, request: Request, _: SessionDep):
        """자료를 숨기거나 다시 보이게 한다. 숨긴 자료는 검색·질문·대시보드에 쓰지 않는다(발표 때 고르기)."""
        require_notes(request)
        return {"hidden": sorted(private_notes.set_hidden(body.ids, body.hidden))}

    @app.post("/private/ask")
    def ask_notes(body: AskNotes, request: Request, _: SessionDep):
        require_notes(request)
        try:
            return private_notes.ask(body.question, body.kinds)
        except Exception:
            raise HTTPException(502, "답을 만들지 못했어요. 다시 시도해 주세요.") from None

    return app


app = create_app()
