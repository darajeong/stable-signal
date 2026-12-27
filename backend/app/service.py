"""API와 그래프 사이. 실행을 기록하고, 승인과 거절을 그래프에 전달한다."""
import json
import logging
import re
import sqlite3
from contextlib import contextmanager
from datetime import datetime
from functools import cache
from pathlib import Path

from langchain.chat_models import init_chat_model
from langchain_core.language_models import BaseChatModel
from langchain_core.tracers.langchain import LangChainTracer, wait_for_all_tracers
from langgraph.checkpoint.postgres import PostgresSaver
from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.types import Command
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from . import data, erase, notify, real_postings, run_log as rl, store as st
from .config import Settings
from .contracts import DRAFTING, UNREGISTERED, Deps
from .graph import build_graph
from .steps.deadline import company, title
from .steps.draft_check import posting_changes
from .steps.extract import read_facts
from .steps.search import search_career
from .steps.write import previous_posting

log = logging.getLogger(__name__)


class LimitReached(Exception):
    """게스트 세션의 실행 횟수를 모두 썼다."""


class NewerVersionRunning(Exception):
    """더 새로운 공고 버전을 처리하는 중이라 아직 승인할 수 없다."""


@contextmanager
def open_checkpointer(url: str, schema: str = "stable_signal"):
    if url.startswith("sqlite:///"):
        db = sqlite3.connect(url.removeprefix("sqlite:///"), check_same_thread=False, timeout=30)
        try:
            saver = SqliteSaver(db)
            # 표 만들기와 WAL 전환은 시작할 때 한 번만 한다. 처음 실행 때 미루면
            # 동시에 들어온 실행들의 쓰기와 겹쳐 'database is locked'로 실패한다.
            saver.setup()
            yield saver
        finally:
            db.close()
    else:
        schema = st.check_schema(schema)

        def use_schema(conn) -> None:
            # 체크포인터는 표 이름만 쓰므로, 풀의 연결마다 우리 스키마를 먼저 찾게 한다.
            conn.execute(f'SET search_path TO "{schema}"')

        options = {"autocommit": True, "prepare_threshold": None, "row_factory": dict_row}
        with ConnectionPool(st.libpq_url(url), kwargs=options, min_size=1, max_size=5, configure=use_schema) as pool:
            with pool.connection() as conn:
                conn.execute(f'CREATE SCHEMA IF NOT EXISTS "{schema}"')
            saver = PostgresSaver(pool)
            saver.setup()
            yield saver


class Service:
    def __init__(self, settings: Settings, model: BaseChatModel | None = None, model_light: BaseChatModel | None = None):
        self.settings = settings
        self.store = st.Store(settings.database_url, settings.approval_ttl_hours, settings.database_schema)
        self.store.recover()
        data.use_account_careers(self.store.account_careers)  # 로그인 계정 경력은 DB에서 읽는다
        self._context = open_checkpointer(settings.database_url, settings.database_schema)
        self.checkpointer = self._context.__enter__()
        self.graph = build_graph(self.checkpointer)
        self.log = rl.RunLog(self.store.engine)  # 진행 기록(SSE)과 승인 지문
        self.model = model or (init_chat_model(settings.model) if settings.model else None)
        # 작업자 모델이 상위 모델과 같으면 따로 만들지 않는다(재실행해도 같은 모델이라 의미가 없다).
        light = settings.model_light if settings.model_light != settings.model else ""
        self.model_light = model_light or (init_chat_model(light) if light and self.model else None)
        self.notifier = notify.send_slack  # 테스트에서 바꿔 끼운다
        self.real = real_postings.Real(self.store, self.model_light or self.model)  # 실제 공고
        self.google = None  # 구글 연결(app/google_link.py). main이 넣고, 계정을 지울 때 연결을 끊는 데 쓴다
        self.naver = None  # 네이버 메일 연결(app/naver_mail.py). main이 넣는다
        self.gone: dict[str, str] = {}  # 지운 계정의 세션 id → 계정 id. 서버를 한 대만 띄운다고 가정한다
        self.deps = Deps(
            search=search_career, invalid_reason=self.store.invalid_reason, send=self._send,
            model=self.model, model_light=self.model_light, token_limit=settings.run_token_limit,
            draft_check=settings.draft_check, effort=efforts(settings.model_effort),
            approved_hash=self.log.approved_hash,
            judge=(self.model_light or self.model) if settings.evidence_judge else None,
            finder=(self.model_light or self.model) if settings.evidence_fallback else None,
        )

    def _send(self, run_id: str, draft: dict) -> None:
        self.store.send(run_id, draft)

    def close(self) -> None:
        self._context.__exit__(None, None, None)
        self.store.engine.dispose()

    def start(self, session_id: str, user_id: str, event_id: str, counted: bool = True) -> dict:
        """실행을 만든다. 실제 처리는 execute가 한다. counted=False: 서버가 스스로 한 일이라 체험 횟수에서 빼지 않는다(app/recheck.py)."""
        event = data.event(event_id)
        if event.get("user_id", user_id) != user_id:
            raise KeyError(f"{event_id}는 {event['user_id']}의 지원서 사건입니다.")
        # 관심 공고로 등록하지 않은 공고도 실행을 만든다. 희망 직무와 관련 없으면 그래프가 이유를 남기고 끝낸다(규칙 8).
        # 지원서 저장 사건은 등록한 지원서에만 생긴다.
        status = self.store.application_status(session_id, user_id, event["job_id"])
        if status is None and not data.is_posting(event_id):
            raise KeyError(f"{user_id}은 {event['job_id']}에 관심 공고로 등록하지 않았습니다.")
        status = status or UNREGISTERED
        if counted and not self.store.use_run(session_id, self.settings.run_limit):
            raise LimitReached
        return self.store.create_run(
            session_id=session_id, user_id=user_id, job_id=event["job_id"], version=event["version"],
            event_id=event_id, application_status=status,
        )

    def add_real(self, session_id: str, user_id: str, url: str) -> dict:
        """실제 공고를 읽어 관심 공고로 등록한다. 이미 등록했으면 다시 읽기만 한다. 판단은 돌려준 event_id로 start·execute가 한다."""
        row, found = self.real.look(real_postings.parse_url(url))
        self.store.add_application(session_id, user_id, row["job_id"], DRAFTING)
        return real_postings.summary(row) | {"found": found}

    def execute(self, run_id: str, demo: bool = False) -> dict | None:
        """demo: 팀 시연 키가 맞는 요청. 이때만 슬랙 시연 채널에 소식을 알린다(app/notify.py). 그사이 지워진 실행이면 None."""
        run = self.store.run(run_id)
        if run is None:
            return None
        try:
            return self._execute(run, demo)
        finally:
            self._sweep(run)

    def _execute(self, run: dict, demo: bool) -> dict | None:
        run_id = run["id"]
        event = data.event(run["event_id"])
        posting = event.get("event_type", "NEW_POSTING") == "NEW_POSTING"
        # 공고 버전 기록(중복·이전 버전 판단)은 공고 사건만 쓴다. 지원서 저장은 저장할 때마다 다시 비교한다.
        claimed = posting and self.store.claim_seen(run, event["content_hash"])
        if claimed:
            self.store.finish(run_id, st.RUNNING, {"claimed": True})
        history = [
            row for row in (self.store.history(run["session_id"], run["user_id"], run["job_id"]) if posting else [])
            if not (claimed and row["version"] == run["version"]
                    and row["application_status"] == run["application_status"])
        ]
        self.log.add(run_id, rl.STARTED, event_id=run["event_id"], event_type=event.get("event_type", "NEW_POSTING"))
        try:
            state = self._run_graph(
                run_id,
                {
                    "run_id": run_id, "event_id": run["event_id"], "event_type": event.get("event_type", "NEW_POSTING"),
                    "user_id": run["user_id"], "job_id": run["job_id"], "version": run["version"],
                    "content_hash": event["content_hash"], "application_status": run["application_status"],
                    "posting": data.event_text(event), "history": history,
                    "received_at": event.get("received_at", ""), "desired_roles": data.desired_roles(run["user_id"]),
                } | self._memory_inputs(run) | (self._stage_inputs(run) if event.get("event_type") == "STAGE_CHANGED" else {})
                  | (self._market_inputs(run) if event.get("event_type") == "MARKET_TREND" else {})
                  | (self._eve_inputs(run) if event.get("event_type") == "INTERVIEW_EVE" else {})
                  | (self._disclosure_inputs(run, event) if event.get("event_type") == "DISCLOSURE" else {})
                  | (self._deadline_inputs(run) if event.get("event_type") == "DEADLINE_CHECK" else {})
                  | (self._retry_inputs(run, event) if posting else {}),
                # 첫 실행의 LangSmith Trace ID를 실행 ID와 같게 해 화면에서 바로 열 수 있게 한다(승인 뒤 이어서 실행은 별도 Trace).
                {**self._config(run), "run_id": run["id"]},
            )
        except Exception as error:
            log.exception("실행 실패: %s", run_id)
            if claimed:
                self.store.release_seen(run)  # 같은 사건을 다시 실행할 수 있게 한다
            failed = {"error": f"처리하지 못했습니다({type(error).__name__}). 다시 실행해 주세요."}
            if getattr(error, "usage", None):
                failed["usage"] = error.usage  # 실패해도 쓴 토큰은 남긴다
            self.store.finish(run_id, st.FAILED, failed)
            self.log.add(run_id, rl.FINISHED, status=st.FAILED)
            return self.store.run(run_id)

        decision = state["decision"]
        result = {
            key: state.get(key)
            for key in ("event_type", "decision", "facts", "evidence", "searches", "missing", "gaps", "matching", "market", "retry",
                        "disclosure", "deadline_check", "draft", "usage")
        }
        wished = json.loads(((result["draft"] or {}).get("files") or {}).get("/plan.json", "{}")).get("wishes")
        if wished:  # 화면의 '기억한 부탁을 반영했어요'. 지키지 않은 부탁은 따로 보여 준다
            result["wishes"], result["wishes_skipped"] = wished["followed"], wished["skipped"]
        if claimed:
            # 접수가 끝난 공고(규칙 9)는 SILENT지만, 이전 버전의 승인 대기 수정안을 보내면 안 되므로 실질 변경으로 기록한다.
            # 그래서 지금 승인 대기인 것은 바로 무효가 되고, 아직 작성 중인 것도 승인 직전 재확인에서 막힌다.
            closed = decision["reason_code"] == "POSTING_CLOSED"
            material = decision["action"] != "SILENT" or closed
            self.store.save_seen(run, state.get("facts"), material)
            if closed:
                self.store.invalidate_pending(run, f"공고 접수가 끝났습니다(v{run['version']}).")
            elif material:
                self.store.invalidate_pending(run, f"공고가 새 버전(v{run['version']})으로 바뀌었습니다.")
        status = st.PENDING if decision["action"] == "ACTION" else st.DONE
        if claimed and decision["action"] != "SILENT" and (changes := self._changes(run, state, history)):
            result["changes"] = changes  # 이전 버전과 달라진 점. 슬랙의 '조건이 바뀌었어요'와 홈의 '지켜보는 공고'에 쓴다
        if demo and status == st.PENDING:
            posting_text = data.event_text(event)
            self._tell_slack(result, "slack", notify.ready_message(
                event.get("event_type", "NEW_POSTING"), result, run["user_id"], company(posting_text), title(posting_text), claimed and not history,
            ))
        self.store.finish(run_id, status, result)
        self.log.add(run_id, rl.WAITING if status == st.PENDING else rl.FINISHED, status=status)
        return self.store.run(run_id)

    @staticmethod
    def _changes(run: dict, state: dict, history: list[dict]) -> list[dict]:
        """이전 버전과 달라진 점. 앞 버전을 처리한 기록이 없어도, 이미 챙기던 공고면 바로 앞 버전 원문과 비교한다.

        관심 공고로 등록하지 않은 공고는 사용자가 처음 보는 것이라 비교하지 않는다(새 공고로 알린다)."""
        if not history and run["application_status"] != UNREGISTERED and (before := previous_posting(run)):
            state = {**state, "history": [{"version": run["version"] - 1, "facts": read_facts(before)}]}
        return posting_changes(state)

    def _tell_slack(self, result: dict, key: str, text: str | None) -> None:
        """알릴 소식이면 슬랙에 1건 보내고 성공·실패를 result[key]에 남긴다. 어떻게 실패해도 실행은 끝까지 기록한다."""
        if text is None or not notify.slack_ready(self.settings):
            return
        try:
            error = self.notifier(self.settings, text)
        except Exception as failure:
            log.warning("슬랙 알림 실패: %s", type(failure).__name__)
            error = type(failure).__name__
        result[key] = "보냄" if error is None else f"보내지 못함({error})"

    def decide(self, session_id: str, run_id: str, approved: bool, demo: bool = False, feedback: str = "", mute: bool = False) -> dict:
        """demo: 팀 시연 키가 맞는 요청. 공고에 맞춘 지원서 수정안을 승인했을 때만 슬랙에 알린다.

        feedback·mute: 거절할 때 남긴 부탁과 '이 공고는 그만'. 거절이 끝난 뒤에만 기억한다(app/store.py memories)."""
        run = self.store.run(run_id)
        if run is None or run["session_id"] != session_id:
            raise KeyError(run_id)
        try:
            done = self._decide(run, approved, demo, feedback, mute)
        finally:
            self._sweep(run)
        if done is None:  # 결정하는 사이에 지워졌다
            raise KeyError(run_id)
        return done

    def _decide(self, run: dict, approved: bool, demo: bool, feedback: str, mute: bool) -> dict | None:
        session_id, run_id = run["session_id"], run["id"]
        if approved and run["status"] == st.PENDING and self.store.checking_newer(run):
            raise NewerVersionRunning
        if not self.store.transition(run_id, st.PENDING, st.DECIDING):
            return self.store.run(run_id)  # 이미 처리됐거나 무효가 된 요청
        if approved:  # 사람이 본 결과물의 지문. 발송 직전(recheck)에 보낼 내용과 비교한다
            self.log.save_approval(run_id, rl.payload_hash((run["result"] or {}).get("draft") or {}))
        self.log.add(run_id, rl.DECIDED, approved=approved)
        try:
            state = self._run_graph(run_id, Command(resume=approved), self._config(run))
        except Exception:
            self.store.transition(run_id, st.DECIDING, st.PENDING)
            raise
        status = {"sent": st.SENT, "rejected": st.REJECTED, "invalid": st.INVALID, "mismatch": st.FAILED}[state["outcome"]]
        result = {**run["result"], "outcome_reason": state["outcome_reason"]}
        if demo and status == st.SENT:
            event = data.event(run["event_id"])
            self._tell_slack(result, "slack_approved", notify.approved_message(
                event.get("event_type", "NEW_POSTING"), result, company(data.event_text(event)),
            ))
        self.store.finish(run_id, status, result)
        self.log.add(run_id, rl.FINISHED, status=status, reason=state["outcome_reason"])
        if status == st.REJECTED:
            if feedback.strip():
                self.store.remember(session_id, run["user_id"], st.WISH, feedback.strip())
            if mute:
                name = company(data.event_text(data.event(run["event_id"])))
                self.store.remember(session_id, run["user_id"], st.MUTE, f"{name} {run['job_id']} 공고는 그만 알리기", run["job_id"])
        return self.store.run(run_id)

    def _memory_inputs(self, run: dict) -> dict:
        """시그의 기억: 이 공고를 그만 알려 달라고 했는지, 글쓰기에 반영할 부탁(최근 5개)."""
        rows = self.store.memories(run["session_id"], run["user_id"])
        return {"muted": any(row["kind"] == st.MUTE and row["job_id"] == run["job_id"] for row in rows),
                "wishes": [row["text"] for row in rows if row["kind"] == st.WISH][-5:]}

    def _run_graph(self, run_id: str, graph_input, config: dict) -> dict:
        """그래프를 단계별로 돌리며 진행 기록을 남긴다. 결과는 invoke와 같은 마지막 상태."""
        config = {**config, "callbacks": [rl.TeamWatcher(self.log, run_id), *self._masked_tracer(run_id)]}
        for update in self.graph.stream(graph_input, config, context=self.deps, stream_mode="updates"):
            for type_, payload in rl.node_events(update):
                self.log.add(run_id, type_, **payload)
        return self.graph.get_state(config).values

    def _stage_inputs(self, run: dict) -> dict:
        """사건 5(서류 합격)에 필요한 값: 면접 일정·형식, 이 지원 건의 면접 패키지를 이미 만들었는지."""
        made = (st.PENDING, st.DECIDING, st.SENT)  # 승인 대기 중이거나 보낸 패키지가 있으면 다시 만들지 않는다
        prepared = any(
            other["id"] != run["id"] and other["job_id"] == run["job_id"] and other["status"] in made
            and data.event(other["event_id"]).get("event_type") == "STAGE_CHANGED"
            for other in self.store.runs(run["session_id"], run["user_id"])
        )
        return {"interview": data.interviews().get((run["user_id"], run["job_id"])), "prepared": prepared}

    def _eve_inputs(self, run: dict) -> dict:
        """사건 8(면접 전날)에 필요한 값: 면접 일정·장소, 이 면접의 브리핑을 이미 만들었는지."""
        made = (st.PENDING, st.DECIDING, st.SENT)  # 승인 대기 중이거나 보낸 브리핑이 있으면 다시 만들지 않는다
        briefed = any(
            other["id"] != run["id"] and other["job_id"] == run["job_id"] and other["status"] in made
            and data.event(other["event_id"]).get("event_type") == "INTERVIEW_EVE"
            for other in self.store.runs(run["session_id"], run["user_id"])
        )
        return {"interview": data.interviews().get((run["user_id"], run["job_id"])), "briefed": briefed}

    def _disclosure_inputs(self, run: dict, event: dict) -> dict:
        """사건 4(새 공시)에 필요한 값: 공시 파일 이름, 비교할 지원 공고 원문, 이 공시로 만든 면접 포인트가 이미 있는지."""
        made = (st.PENDING, st.DECIDING, st.SENT)  # 승인 대기 중이거나 보낸 포인트가 있으면 다시 만들지 않는다
        done = any(
            other["id"] != run["id"] and other["event_id"] == run["event_id"] and other["status"] in made
            for other in self.store.runs(run["session_id"], run["user_id"])
        )
        return {"disclosure_id": Path(event["file"]).stem, "job_posting": data.posting(run["job_id"], run["version"]),
                "disclosure_done": done}

    def _deadline_inputs(self, run: dict) -> dict:
        """사건 7(마감 D-3)에 필요한 값: 체크리스트를 이미 만들었는지, 가진 서류, 같은 지원 건의 승인 대기 수정안."""
        made = (st.PENDING, st.DECIDING, st.SENT)  # 승인 대기 중이거나 보낸 체크리스트가 있으면 다시 만들지 않는다(사건 4와 같은 방식)
        others = [other for other in self.store.runs(run["session_id"], run["user_id"]) if other["id"] != run["id"]]
        reminded = any(other["event_id"] == run["event_id"] and other["status"] in made for other in others)
        pending = [
            ((other.get("result") or {}).get("draft") or {}).get("subject") or other["event_id"]
            for other in others if other["job_id"] == run["job_id"] and other["status"] == st.PENDING
        ]
        try:
            documents = ["경력기술서"] if data.resume(run["user_id"]) else []
        except KeyError:
            documents = []
        return {"reminded": reminded, "documents": documents, "pending_drafts": pending}

    @staticmethod
    def _retry_inputs(run: dict, event: dict) -> dict:
        """사건 2(재도전)에 필요한 값: 이 공고의 직무 유형, 이 사용자의 지난 지원 결과와 사유."""
        return {"role_key": event.get("role_key", ""), "past_applications": data.past_applications(run["user_id"])}

    def _market_inputs(self, run: dict) -> dict:
        """사건 3(숨은 강점)에 필요한 값: 같은 사건의 제안이 승인 대기 중인지, 승인해서 앞으로 올린 프로젝트."""
        others = [
            other for other in self.store.runs(run["session_id"], run["user_id"])
            if other["id"] != run["id"] and data.event(other["event_id"]).get("event_type") == "MARKET_TREND"
        ]
        pending = any(o["event_id"] == run["event_id"] and o["status"] in (st.PENDING, st.DECIDING) for o in others)
        sent = sorted((o for o in others if o["status"] == st.SENT and (o.get("result") or {}).get("market")),
                      key=lambda o: o["created_at"])
        return {"market_prior": {"pending": pending, "moved": [o["result"]["market"]["project"]["title"] for o in sent]}}

    def set_status(self, session_id: str, user_id: str, job_id: str, status: str) -> None:
        before = self.store.application_status(session_id, user_id, job_id)
        if before is None:
            raise KeyError(job_id)
        if before != status:
            self.store.set_application_status(session_id, user_id, job_id, status)
            self.store.invalidate_pending(
                {"session_id": session_id, "user_id": user_id, "job_id": job_id}, "지원 상태가 바뀌었습니다."
            )

    def reset(self, session_id: str) -> None:
        run_ids = self.store.reset(session_id)
        self.log.forget(run_ids)
        for run_id in run_ids:
            self.checkpointer.delete_thread(run_id)

    # 계정 전체 삭제
    def delete_account(self, session_id: str, account_id: str) -> list[str]:
        """계정의 자료를 모두 지우고 모든 기기에서 로그아웃시킨다. 지우지 못한 것의 이름을 돌려준다("login", "traces").

        우리 DB에서 실패하면 예외가 나가고 로그인이 남아 있어 다시 누를 수 있다. 자료를 다 지운 뒤에 로그인이 끝난다.
        """
        since = datetime.fromisoformat(self.store.session(session_id)["created_at"])
        self.gone[session_id] = account_id
        try:
            for run_id in self.store.run_ids(session_id):
                self.checkpointer.delete_thread(run_id)
            login = self._erase(session_id, account_id)
        except Exception:
            del self.gone[session_id]
            raise
        left = ([] if login else ["login"]) + ([] if erase.traces(account_id, since) else ["traces"])
        if left:  # 남은 것은 사람이 지운다. 계정 id는 이름·이메일이 아닌 임의의 값이다
            log.warning("계정 삭제 뒤 남은 것 %s: %s", ", ".join(left), account_id)
        return left

    def _erase(self, session_id: str, account_id: str) -> bool:
        if self.google:
            self.google.disconnect(account_id)
        return erase.rows(self.store.engine, session_id, account_id)

    def sweep_session(self, session_id: str) -> None:
        """계정을 지울 때 이미 처리 중이던 다른 요청이 뒤늦게 저장한 것을 지운다. 지운 계정이 아니면 아무것도 하지 않는다."""
        if account_id := self.gone.get(session_id):
            self._erase(session_id, account_id)

    def _sweep(self, run: dict) -> None:
        """실행이 도는 사이에 계정 삭제나 초기화로 지워졌으면, 그 뒤에 쌓인 진행 기록과 체크포인트도 지운다."""
        self.sweep_session(run["session_id"])
        if self.store.run(run["id"]) is not None:
            return
        self.log.forget([run["id"]])
        self.checkpointer.delete_thread(run["id"])
        if account_id := self.gone.get(run["session_id"]):
            wait_for_all_tracers()  # 아직 보내는 중인 기록을 마저 보낸 뒤에 지운다
            if masked_client.cache_info().currsize:
                masked_client().flush()
            erase.traces(account_id, datetime.fromisoformat(run["created_at"]), run["id"])

    def _masked_tracer(self, run_id: str) -> list:
        """로그인 계정이 LangSmith 기록 동의를 안 했으면 입력·출력을 가린 추적기를 붙인다(다라 12/18 결정).

        이 추적기가 콜백에 있으면 LangChain은 기본 추적기를 더하지 않는다. 그래서 단계 이름·시간·토큰·오류 종류와
        태그(사건 id, 계정 id)는 남고 경력 문장·결과물 본문·오류 문장은 LangSmith로 가지 않는다. 동의 기본값은 '안 함'. 동의한 계정, 게스트·예제 사용자는 지금처럼 다 남긴다.
        LANGSMITH_TRACING이 꺼져 있으면 아무것도 붙이지 않는다(추적기를 붙이면 꺼져 있어도 보내기 때문).
        """
        run = self.store.run(run_id) or {}
        session = self.store.session(run.get("session_id", "")) or {}
        if not session.get("account_id") or session.get("trace_consent") or not tracing_on():
            return []
        return [LangChainTracer(client=masked_client())]

    @staticmethod
    def _config(run: dict) -> dict:
        """LangSmith에서 실행 ID와 사건으로 찾을 수 있게 이름과 값을 붙인다."""
        return {
            "configurable": {"thread_id": run["id"]},
            "run_name": f"{run['event_id']} {run['user_id']}",
            "tags": [run["event_id"], run["user_id"]],
            "metadata": {"run_id": run["id"], "application_status": run["application_status"]},
        }


def efforts(text: str) -> dict[str, str]:
    """MODEL_EFFORT="coordinator=low,writer=medium" → {"coordinator": "low", "writer": "medium"}"""
    pairs = (item.split("=", 1) for item in text.split(",") if "=" in item)
    return {role.strip(): value.strip() for role, value in pairs if role.strip() and value.strip()}


def tracing_on() -> bool:
    from langsmith.utils import tracing_is_enabled

    return bool(tracing_is_enabled())


ERROR_KIND = re.compile(r"\s*([A-Za-z_][\w.]*)")


def error_kind(data: dict) -> dict:
    """가린 추적기의 오류 칸: 예외 문자열에 경력 문장이 섞일 수 있어 예외 종류 이름(예: ValueError)만 남긴다.

    LangSmith는 오류를 {"error": 문자열}로 이 함수에 넘긴다. 같은 함수가 메타데이터에도 불리므로 그건 그대로 둔다.
    """
    if set(data) != {"error"}:
        return data
    found = ERROR_KIND.match(str(data["error"] or ""))
    return {"error": found.group(1) if found else "Error"}


# 동의 안 한 로그인 계정용: 입력·출력은 빈 값, 오류는 종류만. 이름·태그(사건 id, 계정 id)·단계·시간·토큰은 남는다.
MASKED = {"hide_inputs": True, "hide_outputs": True, "anonymizer": error_kind}


@cache
def masked_client():
    from langsmith import Client

    return Client(**MASKED)
