"""공개 API. 요청마다 게스트 세션을 확인하고, 다른 세션의 자료는 찾을 수 없는 것으로 답한다."""
import json
import os
import time
from contextlib import asynccontextmanager
from typing import Annotated, Literal

from fastapi import BackgroundTasks, Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from . import data, notify, private_notes, store as st
from .fortune import FortuneInput, interpret
from .config import Settings
from .service import LimitReached, NewerVersionRunning, Service


class RunEvent(BaseModel):
    user_id: str
    event_id: str


class ChangeStatus(BaseModel):
    user_id: str
    job_id: str
    status: Literal["작성 중", "지원 완료", "서류 합격", "지원 포기"]


class Decide(BaseModel):
    approved: bool


class AskNotes(BaseModel):
    question: str = Field(min_length=1, max_length=300)
    kinds: list[Literal["resume", "interview", "project"]] = []


class HideNotes(BaseModel):
    ids: list[str] = Field(max_length=500)
    hidden: bool


def get_service(request: Request) -> Service:
    return request.app.state.service


ServiceDep = Annotated[Service, Depends(get_service)]


def get_session(service: ServiceDep, authorization: Annotated[str, Header()] = "") -> str:
    session_id = authorization.removeprefix("Bearer ")
    if not service.store.session(session_id):
        raise HTTPException(401, "게스트 세션이 없습니다. 새로 시작해 주세요.")
    return session_id


SessionDep = Annotated[str, Depends(get_session)]

STREAM_SECONDS = 50  # 화면 중계(Vercel) 한 번 요청 한도 60초보다 짧게
STREAM_POLL = 0.5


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
        allow_methods=["GET", "POST"], allow_headers=["Authorization", "Content-Type", "X-Demo-Key", "Last-Event-ID"],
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
        return {
            "applications": applications,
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
        return {"event_id": event_id, "text": data.event_text(event)}

    # 내 노션 실제 자료(R1). 로컬에서 PRIVATE_NOTES=true일 때만 열린다. 배포 서버는 항상 404.
    def require_notes() -> None:
        if not private_notes.enabled():
            raise HTTPException(404, "내 노션 자료는 로컬에서만 볼 수 있어요.")

    @app.get("/private/notes")
    def list_notes(_: SessionDep):
        require_notes()
        return {"documents": private_notes.documents(), "has_model": app.state.service.model is not None}

    @app.get("/private/notes/{doc_id}")
    def read_note(doc_id: str, _: SessionDep):
        require_notes()
        doc = private_notes.document(doc_id)
        if not doc:
            raise HTTPException(404, "없는 자료입니다.")
        return doc

    @app.post("/private/hidden")
    def hide_notes(body: HideNotes, _: SessionDep):
        """자료를 숨기거나 다시 보이게 한다. 숨긴 자료는 검색·질문·대시보드에 쓰지 않는다(발표 때 고르기)."""
        require_notes()
        return {"hidden": sorted(private_notes.set_hidden(body.ids, body.hidden))}

    @app.post("/private/ask")
    def ask_notes(body: AskNotes, service: ServiceDep, _: SessionDep):
        require_notes()
        try:
            return private_notes.ask(body.question, body.kinds, service.model, settings.run_token_limit)
        except Exception:
            raise HTTPException(502, "답을 만들지 못했어요. 다시 시도해 주세요.") from None

    return app


app = create_app()
