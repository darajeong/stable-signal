"""배포한 백엔드가 화면에서 부를 흐름대로 동작하는지 확인한다 (노션 12/17 '배포 URL 확인').

    cd backend
    .venv\\Scripts\\python scripts\\check_deploy.py https://<배포 주소>
    .venv\\Scripts\\python scripts\\check_deploy.py http://localhost:8000 --origin http://localhost:3000

키는 필요 없다. 게스트 세션을 하나 새로 만들어 사건 3개를 보낸다(체험 횟수 3회 사용).
- JOB-001-v1 → ACTION, 승인하면 모의 발송함 1건
- 같은 JOB-001-v1 한 번 더 → SILENT (중복)
- JOB-002-v1 → HOLD (마감 안내 없음)
서버에 MODEL이 들어 있으면 첫 사건에서 모델을 부르므로 비용이 든다(비용 장부를 출력한다).
무료 서버는 잠들어 있으면 깨어나는 데 1분쯤 걸린다. 그동안 /health를 다시 부른다.
"""
import argparse
import sys
import time

import httpx

FLOW = [
    ("JOB-001-v1", "ACTION", "NEW_RELEVANT_POSTING"),
    ("JOB-001-v1", "SILENT", "DUPLICATE_EVENT"),
    ("JOB-002-v1", "HOLD", "MISSING_REQUIRED_INFO"),
]


def wait_ready(client: httpx.Client, seconds: float = 120) -> bool:
    end = time.monotonic() + seconds
    while True:
        try:
            if client.get("/health").json().get("ok"):
                return True
        except (httpx.HTTPError, ValueError):
            pass
        if time.monotonic() > end:
            return False
        time.sleep(3)


def check(client: httpx.Client, origin: str, run_seconds: float = 300) -> list[tuple[str, bool, str]]:
    """확인 항목마다 (이름, 통과 여부, 설명)을 돌려준다."""
    results = []
    session = client.post("/sessions").json()["session_id"]
    auth = {"Authorization": f"Bearer {session}"}

    first = None
    for event, action, reason in FLOW:
        created = client.post("/events", json={"user_id": "U1", "event_id": event}, headers=auth)
        if created.status_code != 202:
            results.append((event, False, f"응답 {created.status_code}: {created.text[:200]}"))
            continue
        run_id = created.json()["id"]
        end = time.monotonic() + run_seconds
        run = client.get(f"/runs/{run_id}", headers=auth).json()
        while run["status"] == "처리 중" and time.monotonic() < end:
            time.sleep(1)
            run = client.get(f"/runs/{run_id}", headers=auth).json()
        decision = run["result"].get("decision") or {}
        got = (decision.get("action"), decision.get("reason_code"))
        detail = f"{got[0]} {got[1]} / 상태 {run['status']}"
        if usage := run["result"].get("usage"):
            detail += f" / 모델 {usage['total_tokens']:,}토큰, 추정 ${usage['cost_usd'] or 0:.4f}"
        results.append((event, got == (action, reason), detail))
        first = first or run_id

    if first:
        client.post(f"/runs/{first}/decision", json={"approved": True}, headers=auth)
        outbox = client.get("/outbox", params={"user_id": "U1"}, headers=auth).json()
        results.append(("승인 → 모의 발송함", len(outbox) == 1, f"{len(outbox)}건"))

    results.append(("세션 없이 읽기 막힘", client.get("/outbox", params={"user_id": "U1"}).status_code == 401, "401이어야 함"))

    def allowed(site: str) -> str | None:
        reply = client.options("/events", headers={"Origin": site, "Access-Control-Request-Method": "POST"})
        return reply.headers.get("access-control-allow-origin")

    results.append(("화면 주소 허용(CORS)", allowed(origin) == origin, origin))
    results.append(("다른 주소 막힘(CORS)", allowed("https://not-our-site.example") is None, "허용 헤더가 없어야 함"))
    results.append(("/docs", client.get("/docs").status_code == 200, "API 설명 화면"))
    return results


def main(argv: list[str] | None = None) -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    parser.add_argument("url", help="배포 주소. 예: https://stable-signal-api-9id9.onrender.com")
    parser.add_argument("--origin", default="https://stable-signal.vercel.app", help="허용돼야 하는 화면 주소")
    args = parser.parse_args(argv)

    with httpx.Client(base_url=args.url.rstrip("/"), timeout=60) as client:
        print(f"{args.url} 확인 중 (잠들어 있으면 깨어나는 데 1분쯤 걸립니다)")
        if not wait_ready(client):
            print("CHECK-DEPLOY: FAIL (/health가 응답하지 않습니다. Render의 Logs를 확인하세요)")
            return 1
        results = check(client, args.origin)

    for name, ok, detail in results:
        print(f"{'PASS' if ok else 'FAIL'} {name}: {detail}")
    passed = sum(ok for _, ok, _ in results)
    print(f"CHECK-DEPLOY: {'PASS' if passed == len(results) else 'FAIL'} ({passed}/{len(results)})")
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
