"""공개 API. 요청마다 게스트 세션을 확인하고, 다른 세션의 자료는 찾을 수 없는 것으로 답한다."""
from contextlib import asynccontextmanager
from typing import Annotated, Literal

from fastapi import BackgroundTasks, Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from . import data, notify
from .fortune import FortuneInput, interpret
from .config import Settings
from .service import LimitReached, NewerVersionRunning, Service


class RunEvent(BaseModel):
    user_id: str
    event_id: str


class ChangeStatus(BaseModel):
    user_id: str
    job_id: str
    status: Literal["작성 중", "지원 완료", "지원 포기"]


class Decide(BaseModel):
    approved: bool


def get_service(request: Request) -> Service:
    return request.app.state.service


ServiceDep = Annotated[Service, Depends(get_service)]


def get_session(service: ServiceDep, authorization: Annotated[str, Header()] = "") -> str:
    session_id = authorization.removeprefix("Bearer ")
    if not service.store.session(session_id):
        raise HTTPException(401, "게스트 세션이 없습니다. 새로 시작해 주세요.")
    return session_id


SessionDep = Annotated[str, Depends(get_session)]


def create_app(settings: Settings | None = None, model=None) -> FastAPI:
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.service = Service(settings, model)
        yield
        app.state.service.close()

    app = FastAPI(title="취업 준비 에이전트", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware, allow_origins=settings.allowed_origins.split(","),
        allow_methods=["GET", "POST"], allow_headers=["Authorization", "Content-Type", "X-Demo-Key"],
    )

    @app.get("/health")
    def health():
        return {"ok": True}

    @app.post("/sessions")
    def create_session(service: ServiceDep):
        return {"session_id": service.store.create_session()}

    @app.post("/fortune")
    def fortune(body: FortuneInput, service: ServiceDep, session_id: SessionDep):
        model = service.model_light or service.model
        if model is not None and not service.store.use_run(session_id, settings.run_limit):
            raise HTTPException(429, "체험 횟수를 모두 사용했습니다.")
        try:
            return interpret(body, model, settings.run_token_limit)
        except Exception:
            raise HTTPException(502, "운세를 완성하지 못했어요. 다시 시도해 주세요.") from None

    @app.get("/state")
    def read_state(user_id: str, service: ServiceDep, session_id: SessionDep):
        applications = service.store.applications(session_id, user_id)
        if not applications:
            raise HTTPException(404, "없는 사용자입니다.")
        jobs = {row["job_id"] for row in applications}
        return {
            "applications": applications,
            "events": [
                {key: event[key] for key in ("event_id", "job_id", "version", "source", "received_at")}
                for event in data.events().values() if event["job_id"] in jobs
            ],
            "runs": service.store.runs(session_id, user_id),
            "outbox": service.store.outbox(session_id, user_id),
            "runs_used": service.store.session(session_id)["runs_used"],
            "run_limit": settings.run_limit,
            "has_model": service.model is not None,
        }

    @app.get("/runs/{run_id}")
    def read_run(run_id: str, service: ServiceDep, session_id: SessionDep):
        """실행 하나. 처리 중이면 화면이 이 주소를 다시 읽는다."""
        run = service.store.run(run_id)
        if not run or run["session_id"] != session_id:
            raise HTTPException(404, "없는 실행입니다.")
        return {key: value for key, value in run.items() if key != "session_id"}

    @app.get("/outbox")
    def read_outbox(user_id: str, service: ServiceDep, session_id: SessionDep):
        return service.store.outbox(session_id, user_id)

    @app.post("/events", status_code=202)
    def run_event(body: RunEvent, tasks: BackgroundTasks, service: ServiceDep, session_id: SessionDep):
        """처리를 시작하고 바로 답한다. 화면은 /state를 다시 읽어 결과를 확인한다."""
        try:
            run = service.start(session_id, body.user_id, body.event_id)
        except KeyError:
            raise HTTPException(404, "없는 공고이거나 관심 공고가 아닙니다.") from None
        except LimitReached:
            raise HTTPException(429, f"체험 횟수 {settings.run_limit}회를 모두 사용했습니다.") from None
        tasks.add_task(service.execute, run["id"])
        return run

    @app.post("/applications")
    def change_status(body: ChangeStatus, service: ServiceDep, session_id: SessionDep):
        try:
            service.set_status(session_id, body.user_id, body.job_id, body.status)
        except KeyError:
            raise HTTPException(404, "관심 공고가 아닙니다.") from None
        return {"ok": True}

    @app.post("/runs/{run_id}/decision")
    def decide(
        run_id: str, body: Decide, service: ServiceDep, session_id: SessionDep,
        x_demo_key: Annotated[str | None, Header()] = None,
    ):
        """승인·거절. 팀 시연 키(X-Demo-Key)로 승인하면 슬랙 시연 채널에도 알린다."""
        try:
            return service.decide(session_id, run_id, body.approved, notify.is_demo_request(settings, x_demo_key))
        except KeyError:
            raise HTTPException(404, "없는 승인 요청입니다.") from None
        except NewerVersionRunning:
            raise HTTPException(409, "공고의 새 버전을 확인하고 있습니다. 끝난 뒤 다시 결정해 주세요.") from None

    @app.post("/reset")
    def reset(service: ServiceDep, session_id: SessionDep):
        service.reset(session_id)
        return {"ok": True}

    @app.get("/postings/{event_id}")
    def read_posting(event_id: str, _: SessionDep):
        event = data.events().get(event_id)
        if not event:
            raise HTTPException(404, "없는 공고입니다.")
        return {"event_id": event_id, "text": data.posting(event["job_id"], event["version"])}

    return app


app = create_app()
