"""계정 전체 삭제 (튜터 피드백 12/24). 한 계정의 자료가 어디에 있는지 여기 한 곳에 적는다.

새 표를 만들면 아래 다섯 중 하나에 꼭 넣는다. 빠뜨리면 tests/test_delete_account.py가 실패한다.
체크포인트와 구글 연결 끊기는 Service.delete_account가 맡는다.
"""
import logging
from datetime import datetime

from langsmith import Client
from langsmith.utils import LangSmithNotFoundError, get_env_var, get_tracer_project
from sqlalchemy import String, cast, delete, select, text
from sqlalchemy.exc import SQLAlchemyError
from urllib3.util import Retry

from . import store as st
from .my_slack import mark

log = logging.getLogger(__name__)

BY_RUN = {"run_events": "run_id", "approvals": "run_id"}
BY_SESSION = {"logins": "session_id", "applications": "session_id", "seen": "session_id", "runs": "session_id",
              "outbox": "session_id", "memories": "session_id", "sessions": "id"}
BY_ACCOUNT = {"careers": "user_id", "google_links": "owner", "reminders": "owner", "mail_notes": "owner", "mail_checks": "owner", "mail_readers": "owner", "naver_links": "owner",
              "pick_profiles": "owner", "mail_picks": "owner", "apply_readers": "owner", "apply_mails": "owner", "slack_links": "owner", "notion_links": "owner", "slack_alerts": "owner", "career_boxes": "owner", "career_opt_outs": "owner"}
# 내 슬랙으로 받는 계정의 줄은 앞에 계정 표시가 붙는다(my_slack.mark). 표시가 없는 줄은 팀 시연 키가 있는 브라우저의 임의 id라서,
# 화면이 계정을 지울 때 함께 지운다
BY_MARK = {"alert_watches": "id", "alerts": "person"}
NOT_BY_ACCOUNT = {
    "real_postings": "누구나 볼 수 있는 공고 원문. 누가 넣었는지는 적지 않는다",
    "company_readings": "AI가 공시 보고서를 읽고 정리한 글. 누가 열었는지는 적지 않는다",
    "real_checks": "그 공고를 마지막으로 읽은 때. real_postings와 같다",
}


def rows(engine, session_id: str, account_id: str) -> bool:
    """계정의 모든 줄과 Supabase 로그인 계정을 한 번에 지운다. 로그인 계정까지 지웠으면 True."""
    tables = st.meta.tables
    with engine.begin() as db:
        runs = select(tables["runs"].c.id).where(tables["runs"].c.session_id == session_id)
        for name, column in BY_RUN.items():
            db.execute(delete(tables[name]).where(tables[name].c[column].in_(runs)))
        for name, column in BY_SESSION.items():
            db.execute(delete(tables[name]).where(tables[name].c[column] == session_id))
        for name, column in BY_ACCOUNT.items():  # careers.user_id는 uuid 형식일 수 있어 글자로 비교한다
            db.execute(delete(tables[name]).where(cast(tables[name].c[column], String) == account_id))
        for name, column in BY_MARK.items():
            db.execute(delete(tables[name]).where(tables[name].c[column].startswith(mark(account_id), autoescape=True)))
        return _login(db, account_id)


def _login(db, account_id: str) -> bool:
    """Supabase 로그인 계정(이메일·이름). 우리 DB가 그 Supabase의 Postgres일 때만 된다.

    못 지워도 우리 표의 삭제는 되돌리지 않는다(begin_nested). 로그인 기록은 auth.users를 따라 함께 지워진다.
    """
    if db.dialect.name != "postgresql":
        return False
    try:
        with db.begin_nested():
            return db.execute(text("DELETE FROM auth.users WHERE id = CAST(:id AS uuid)"), {"id": account_id}).rowcount > 0
    except SQLAlchemyError as error:
        log.warning("로그인 계정 삭제 실패: %s", type(error).__name__)
        return False


def traces(account_id: str, since: datetime, run_id: str | None = None) -> bool:
    """LangSmith에 남은 이 계정의 실행 기록을 지워 달라고 한다. LangSmith는 몇 시간 안에 지운다.

    실행마다 계정 id를 태그로 붙이므로(Service._config) 태그로 찾는다. run_id는 아직 검색에 안 나올 수 있는 방금 끝난 실행.
    """
    if not get_env_var("API_KEY"):
        return True  # 기록을 보낸 적이 없다
    try:
        client = Client(timeout_ms=10_000, retry_config=Retry(total=1), auto_batch_tracing=False)
        project = str(client.read_project(project_name=get_tracer_project()).id)
        found = client.list_runs(project_id=project, is_root=True, filter=f'has(tags, "{account_id}")', start_time=since,
                                 select=["id", "name", "run_type", "start_time", "trace_id"])
        ids = sorted({str(run.trace_id) for run in found} | ({run_id} if run_id else set()))
        for at in range(0, len(ids), 1000):  # 한 번에 1000개까지
            client.request_with_retries("POST", "/runs/delete", request_kwargs={"json": {"session_id": project, "trace_ids": ids[at:at + 1000]}})
        return True
    except LangSmithNotFoundError:
        return True  # 프로젝트가 아직 없다
    except Exception as error:  # noqa: BLE001 - 기록을 못 지워도 계정 삭제는 끝난 것으로 답하고, 남은 것을 알린다
        log.warning("LangSmith 기록 삭제 실패: %s", type(error).__name__)
        return False
