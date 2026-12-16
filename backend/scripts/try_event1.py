"""사건 1(새 공고)을 터미널에서 한 번에 돌려 보는 확인용 스크립트. 서버를 켜지 않아도 된다.

실행: cd backend; .venv\\Scripts\\python scripts\\try_event1.py

순서 (발제 시나리오와 같음)
  1) U1에게 JOB-001 v1 도착        → ACTION  (새 공고, 근거 있음)
  2) 같은 공고 v2 도착(SQL 필수로)  → ACTION  (요건 변경) — v1 승인 요청은 무효
  3) v2를 한 번 더 보냄            → SILENT  (중복, S02)
  4) 마감 안내가 없는 JOB-002 도착  → HOLD    (정보 부족, S04)
  5) v2 승인을 두 번 누름           → 모의 발송함 1건 (S06)

backend/.env에 LANGSMITH_TRACING=true가 있으면 LangSmith stable-signal 프로젝트에 실행 기록이 남는다.
모델(MODEL)이 비어 있으면 Deep Agents 대신 임시 초안(template)을 만든다. 실제 메일은 보내지 않는다.
"""
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

from app.config import Settings  # noqa: E402  (.env를 먼저 읽는다)
from app.service import Service  # noqa: E402

LABEL = {"ACTION": "알림 보냄 (검토할 작업)", "SILENT": "조용히 종료 (알림 없음)", "HOLD": "보류 (확인 필요)"}


def send(service: Service, session: str, user: str, event_id: str) -> dict:
    run = service.start(session, user, event_id)
    return service.execute(run["id"])


def show(step: str, run: dict) -> None:
    decision = run["result"].get("decision") or {}
    action = decision.get("action", "?")
    print(f"\n{step}")
    print(f"  판단: {action} - {LABEL.get(action, '')}")
    print(f"  사유: {decision.get('reason_code')} · {decision.get('reason')}")
    print(f"  상태: {run['status']}")
    evidence = run["result"].get("evidence") or {}
    refs = sorted({row["ref"] for rows in evidence.values() for row in rows})
    if refs:
        print(f"  근거(LangChain 검색): {', '.join(refs)}")
    if run["result"].get("missing"):
        print(f"  부족한 정보: {', '.join(run['result']['missing'])}")
    draft = run["result"].get("draft")
    if draft:
        print(f"  결과물: {draft['kind']} ({'Deep Agents' if draft['made_by'] == 'agent' else '모델 없이 임시 초안'}) · {draft['subject']}")


def main() -> None:
    with tempfile.TemporaryDirectory() as folder:
        settings = Settings(database_url=f"sqlite:///{(Path(folder) / 'try.db').as_posix()}")
        service = Service(settings)
        try:
            session = service.store.create_session()
            print("사건 1: 새 공고 도착 — 사용자 U1 (가상), 공고 JOB-001 데이터 분석가")
            first = send(service, session, "U1", "JOB-001-v1")
            show("1) JOB-001 v1 도착", first)
            second = send(service, session, "U1", "JOB-001-v2")
            show("2) JOB-001 v2 도착 (SQL 우대 → 필수)", second)
            print(f"  v1 승인 요청 상태: {service.store.run(first['id'])['status']}")
            show("3) v2 한 번 더 도착", send(service, session, "U1", "JOB-001-v2"))
            show("4) JOB-002 도착 (마감 안내 없음)", send(service, session, "U1", "JOB-002-v1"))
            service.decide(session, second["id"], True)
            service.decide(session, second["id"], True)
            outbox = service.store.outbox(session, "U1")
            print(f"\n5) v2 승인 두 번 → 모의 발송함 {len(outbox)}건 (실제 메일 아님)")
            print("\n끝. LangSmith를 켜 두었다면 smith.langchain.com → Projects → stable-signal에서 실행 기록을 열어 보세요.")
        finally:
            service.close()


if __name__ == "__main__":
    main()
