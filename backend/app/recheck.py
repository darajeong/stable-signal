"""시그에게 맡긴 실제 공고를 매일 아침 스스로 다시 읽기 (12/24 형준).

사람이 '공고가 바뀌었는지 확인'을 누르지 않아도, 아침 8시(한국)가 지나면 서버가 하루에 한 번 한다.
1. 읽기: 로그인한 사람이 맡긴 공고를 공개 채용 API에서 다시 읽는다. 여러 사람이 맡긴 공고도 한 번만 읽는다.
2. 판단: 새 버전이 생겼거나 내려갔으면 맡긴 사람마다 시그의 판단을 돌린다. 버튼을 눌렀을 때와 같은 그래프라서
   글자만 바뀐 공고는 조용히 넘어가고, 요건이 바뀐 공고는 달라진 점과 수정안이 승인 대기로 남는다. 회사에 보내는 일은 없다.
3. 알림: 내 슬랙으로 받는 사람에게는 무엇이 바뀌었는지 알린다(my_alerts.py).

- 게스트 체험은 하지 않는다. 다시 오지 않는 브라우저의 공고까지 계속 읽게 되기 때문이다.
- 맡긴 뒤(또는 마지막으로 판단한 뒤) WATCH_DAYS가 지난 공고는 그만 본다.
- 스스로 한 판단은 그 사람의 체험 횟수에서 빼지 않는다. 대신 하루에 MAX_RUNS건까지만 하고 나머지는 다음 날 한다.
- 다 읽은 시각은 DB(real_checks)에 남긴다. 서버가 다시 켜져도 같은 날 또 읽지 않고, 끊긴 판단만 이어서 한다.
"""
import logging
import os
import threading
from datetime import UTC, date, datetime, timedelta

import httpx

from . import real_postings, store as st
from .daily import KST, MORNING

log = logging.getLogger(__name__)
WATCH_DAYS = 60
MAX_POSTINGS, MAX_RUNS = 200, 30  # 하루에 읽을 공고 수와 스스로 판단할 수
TRIES = 2  # 같은 버전의 판단이 실패하면 한 번만 더 한다
ROUNDS = 4  # 읽지 못한 공고가 있으면 30분 간격으로 하루 네 번까지


class Recheck:
    def __init__(self, service, also=(), tell=None):
        self.service = service
        self.tell = tell  # 스스로 판단한 결과를 그 사람에게 알리는 일(app/my_alerts.py의 tell_change)
        self.also = also  # 같은 아침에 이어서 할 일(app/alert_mails.py의 메일 확인)
        self.stop = threading.Event()
        self.thread: threading.Thread | None = None
        self.day: date | None = None  # 아래 두 값이 어느 날의 것인지
        self.done, self.rounds, self.judged = False, 0, 0

    def start(self) -> None:
        self.thread = threading.Thread(target=self._loop, name="recheck", daemon=True)
        self.thread.start()

    def close(self) -> None:
        self.stop.set()
        if self.thread:
            self.thread.join(timeout=5)

    def _loop(self) -> None:
        pause = 90.0  # 막 켜진 서버가 화면 요청과 아침 알림부터 하게 조금 뒤에 시작한다
        while not self.stop.wait(pause):
            pause = 300.0
            for work in (self.morning, *self.also):
                try:
                    done = work()
                except Exception as error:  # noqa: BLE001 - 확인은 멈추지 않는다
                    log.warning("아침 확인 실패: %s", type(error).__name__)
                    done = False
                if not done:
                    pause = 1800.0

    def morning(self, now: datetime | None = None) -> bool:
        """아침 8시가 지났고 오늘 아직 안 했으면 한 번 한다. 다시 할 것이 남았으면 False."""
        now = now or datetime.now(UTC)
        local = now.astimezone(KST)
        if self.day != local.date():
            self.day, self.done, self.rounds, self.judged = local.date(), False, 0, 0
        if self.done or local.hour < MORNING:
            return True
        count = self.run(now)
        self.rounds += 1
        ok = not count["missed"] and not count["failed"]
        self.done = ok or self.rounds >= ROUNDS
        return ok

    def run(self, now: datetime) -> dict:
        """{"read", "changed", "missed", "judged", "failed"}. 오늘 이미 읽은 공고는 다시 읽지 않는다."""
        store = self.service.store
        count = {"read": 0, "changed": 0, "missed": 0, "judged": 0, "failed": 0}
        kept: dict[tuple[str, str, str], list[dict]] = {}
        for run in store.kept_real_runs((now - timedelta(days=WATCH_DAYS)).isoformat()):
            kept.setdefault((run["session_id"], run["user_id"], run["job_id"]), []).append(run)
        jobs = list(dict.fromkeys(job_id for _, _, job_id in kept))
        if not jobs:
            return count

        eight = now.astimezone(KST).replace(hour=MORNING, minute=0, second=0, microsecond=0)
        checked = store.real_checked(jobs)
        due = [job_id for job_id in jobs if job_id not in checked or datetime.fromisoformat(checked[job_id]) < eight]
        due.sort(key=lambda job_id: checked.get(job_id, ""))  # 오래 못 본 공고부터
        for job_id in due[:MAX_POSTINGS]:
            if self.stop.is_set():
                return count
            before = store.real_latest(job_id)
            try:
                row, _ = self.service.real.look(real_postings.source_of(before), now)
            except Exception as error:  # noqa: BLE001 - 한 공고가 안 되어도 나머지는 본다
                log.warning("실제 공고 다시 읽기 실패 %s: %s", job_id, type(error).__name__)
                count["missed"] += 1
                continue
            count["read"] += 1
            count["changed"] += row["version"] > before["version"]

        latest = {job_id: store.real_latest(job_id)["version"] for job_id in jobs}
        for (session_id, user_id, job_id), runs in kept.items():
            # 이 사람이 이 버전을 이미 판단했으면(버튼으로 했어도) 넘어간다
            tried = [run["status"] for run in runs if run["version"] >= latest[job_id]]
            if any(status != st.FAILED for status in tried) or len(tried) >= TRIES:
                continue
            if self.stop.is_set() or self.judged >= MAX_RUNS:
                break
            self.judged += 1
            count["judged"] += 1
            count["failed"] += not self._judge(session_id, user_id, f"{job_id}-v{latest[job_id]}")
            stay_awake()
        if any(count.values()):
            log.info("맡긴 공고 아침 확인: %s", count)
        return count

    def _judge(self, session_id: str, user_id: str, event_id: str) -> bool:
        try:
            run = self.service.start(session_id, user_id, event_id, counted=False)
            done = self.service.execute(run["id"])
        except Exception as error:  # noqa: BLE001 - 한 사람 때문에 나머지가 멈추지 않게
            log.warning("바뀐 공고 판단 실패: %s", type(error).__name__)
            return False
        if done and done["status"] != st.FAILED and self.tell:
            try:
                self.tell(user_id, done)
            except Exception as error:  # noqa: BLE001 - 알리지 못해도 판단은 남아 있고 홈에 보인다
                log.warning("바뀐 공고 알림 실패: %s", type(error).__name__)
        return done is None or done["status"] != st.FAILED  # None: 그사이 계정이나 기록을 지웠다


def stay_awake() -> None:
    """판단이 여러 건이면 15분을 넘길 수 있다. 무료 서버가 그 사이 잠들지 않게 스스로를 부른다(reminders.py와 같다)."""
    if address := os.environ.get("RENDER_EXTERNAL_URL"):
        try:
            httpx.get(f"{address}/health", timeout=20)
        except httpx.HTTPError:
            pass
