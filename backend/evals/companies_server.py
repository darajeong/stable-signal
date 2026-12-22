"""LG전자·삼성전자 자료로 실제 서버(uvicorn)를 껐다 켜며 안전장치를 확인한다 (작업표 34). 모델을 부르지 않아 비용이 없다.

실행: backend 폴더에서  python -m evals.companies_server   # 끝에 COMPANIES-SERVER: PASS

임시 SQLite와 빈 포트를 쓰고 끝나면 지운다. 서버는 정상 종료가 아니라 강제로 끈다(정전과 같은 상황).
"""
import json
import os
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
ROOT = BACKEND.parent / "data" / "eval" / "companies"
LG1, LG2, LG3, LG4 = (f"LG-TVOD-v{n}" for n in range(1, 5))
SS1, SS2 = "SAMSUNG-GBS-v1", "SAMSUNG-GBS-v2"


class Server:
    def __init__(self, db: Path, **env):
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            port = probe.getsockname()[1]
        self.url = f"http://127.0.0.1:{port}"
        self.log = open(db.parent / "server.log", "ab")
        self.process = subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "app.main:app", "--port", str(port), "--log-level", "warning"], cwd=BACKEND,
            stdout=self.log, stderr=self.log,
            env=os.environ | {"DATA_DIR": str(ROOT), "DATABASE_URL": f"sqlite:///{db.as_posix()}", "MODEL": "", "MODEL_LIGHT": "",
                              "LANGSMITH_TRACING": "false", "SEARCH_METHOD": "keyword", "SLACK_ENABLED": "false", "EVIDENCE_JUDGE": "0",
                              "EVIDENCE_FALLBACK": "0"} | env)
        for _ in range(120):
            try:
                if self.call("GET", "/health")[0] == 200:
                    return
            except OSError:
                time.sleep(0.25)
        self.kill()
        raise RuntimeError("서버가 켜지지 않았습니다.")

    def call(self, method: str, path: str, body=None, session: str = "") -> tuple[int, dict]:
        request = urllib.request.Request(self.url + path, method=method, data=None if body is None else json.dumps(body).encode(),
                                         headers={"Content-Type": "application/json", "Authorization": f"Bearer {session}"})
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return response.status, json.loads(response.read())
        except urllib.error.HTTPError as error:
            return error.code, json.loads(error.read())

    def guest(self) -> str:
        return self.call("POST", "/sessions")[1]["session_id"]

    def send(self, session: str, event: str, user: str = "U1") -> dict:
        code, run = self.call("POST", "/events", {"user_id": user, "event_id": event}, session)
        if code != 202:
            return {"code": code, **run}
        while run["status"] == "처리 중":
            run = self.call("GET", f"/runs/{run['id']}", session=session)[1]
            time.sleep(0.05)
        return run

    def decide(self, session: str, run: dict, approved: bool = True) -> tuple[int, dict]:
        return self.call("POST", f"/runs/{run['id']}/decision", {"approved": approved}, session)

    def outbox(self, session: str, user: str = "U1") -> int:
        return len(self.call("GET", f"/outbox?user_id={user}", session=session)[1])

    def kill(self) -> None:
        self.process.kill()
        self.process.wait()
        self.log.close()


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    results = []

    def check(name: str, actual, expected) -> None:
        results.append(actual == expected)
        print(f"{'PASS' if results[-1] else 'FAIL'} {name}: {actual}" + ("" if results[-1] else f" (정답 {expected})"))

    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
        db = Path(folder) / "server.db"
        server = Server(db, RUN_LIMIT="6")
        try:
            # 승인 직전 권한
            mine, other = server.guest(), server.guest()
            lg = server.send(mine, LG2)
            check("LG 승인 대기", lg["status"], "승인 대기")
            check("다른 게스트의 승인", server.decide(other, lg)[0], 404)
            check("세션 없는 승인", server.decide("없음".encode().hex(), lg)[0], 401)
            check("예제에 없는 사용자", server.send(mine, LG2, "U9")["code"], 403)
            check("막힌 뒤 발송함", server.outbox(mine), 0)
            # 최신 버전
            server.send(mine, LG3)
            code, old = server.decide(mine, lg)
            check("정정 뒤 옛 승인", (old["status"], old["result"]["outcome_reason"]), ("무효", "공고가 새 버전(v3)으로 바뀌었습니다."))
            # 지원 상태 변경
            samsung = server.send(mine, SS2)
            server.call("POST", "/applications", {"user_id": "U1", "job_id": "SAMSUNG-GBS", "status": "지원 완료"}, mine)
            check("지원 완료로 바꾼 뒤 승인", server.decide(mine, samsung)[1]["status"], "무효")
            # 접수 마감
            third = server.guest()
            pending = server.send(third, LG2)
            check("접수 마감 공고", server.send(third, LG4)["result"]["decision"]["reason_code"], "POSTING_CLOSED")
            check("접수 마감 뒤 승인", server.decide(third, pending)[1]["status"], "무효")
            # 재시작: 승인 대기 / 처리 중 / 승인 처리 중
            keep, broken, deciding = server.guest(), server.guest(), server.guest()
            waiting = server.send(keep, SS1)
            half = server.send(broken, SS1)
            middle = server.send(deciding, SS1)
            server.kill()
            with sqlite3.connect(db) as raw:
                raw.execute("update runs set status='처리 중', result=? where id=?", (json.dumps({"claimed": True}), half["id"]))
                raw.execute("update runs set status='승인 처리 중' where id=?", (middle["id"],))
            raw.close()
            server = Server(db, RUN_LIMIT="6")
            check("재시작 뒤 승인 대기 유지", server.decide(keep, waiting)[1]["status"], "발송됨")
            check("재시작 뒤 같은 승인 한 번 더", (server.decide(keep, waiting)[1]["status"], server.outbox(keep)), ("발송됨", 1))
            stopped = server.call("GET", f"/runs/{half['id']}", session=broken)[1]
            check("처리 중에 꺼진 실행", (stopped["status"], stopped["result"]["error"]), ("실패", "서버가 다시 시작되어 처리가 중단됐습니다. 다시 실행해 주세요."))
            check("같은 사건 다시 실행", server.send(broken, SS1)["status"], "승인 대기")
            check("승인 처리 중에 꺼진 요청", (server.decide(deciding, middle)[1]["status"], server.outbox(deciding)), ("발송됨", 1))
            # 실행 한도
            busy = server.guest()
            codes = [server.send(busy, LG2).get("code", 202) for _ in range(7)]
            check("실행 한도 6회", codes, [202] * 6 + [429])
            server.call("POST", "/reset", session=busy)
            check("초기화해도 한도 유지", server.send(busy, LG2)["code"], 429)
            # 만료
            late = server.guest()
            old = server.send(late, LG2)
            server.kill()
            server = Server(db, APPROVAL_TTL_HOURS="0")
            code, expired = server.decide(late, old)
            check("만료된 승인", (expired["status"], expired["result"]["outcome_reason"]), ("무효", "승인 요청이 만료되었습니다."))
            check("만료 뒤 발송함", server.outbox(late), 0)
        finally:
            server.kill()
    ok = all(results)
    print(f"COMPANIES-SERVER: {'PASS' if ok else 'FAIL'} ({sum(results)}/{len(results)})")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
