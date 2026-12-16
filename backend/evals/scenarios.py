"""필수 시나리오(S01~S07)를 터미널에서 돌려 정답과 비교한다 (노션 12/17 '터미널 테스트').

실행: backend 폴더에서
    python -m evals.scenarios                    # 전부. 모델 없이(임시 초안) 돌려 비용이 없다
    python -m evals.scenarios S01 S02 S04 S05    # 고른 것만
    python -m evals.scenarios S01 --live         # .env의 MODEL·MODEL_LIGHT로 실제 실행(비용 발생). 비용 장부도 출력한다
    python -m evals.scenarios S01 S02 --trace    # 모델 없이 돌리되 LangSmith에 기록한다(비용 없음). 평가 시트에 적을 실행 ID용

기록은 임시 SQLite에 남기고 끝나면 지운다. LangSmith에서는 실행 이름 '사건ID 사용자'(예: JOB-001-v2 U1)로 찾는다.
"""
import argparse
import json
import os
import sys
import tempfile
from pathlib import Path


def prepare(service, user_id: str, job_id: str, status: str, versions: list[int]) -> str:
    """지원 상태와 이미 처리한 버전을 맞춘 새 게스트 세션"""
    from app import data
    from app.steps.extract import read_facts

    session = service.store.create_session()
    service.store.set_application_status(session, user_id, job_id, status)
    for version in versions:
        row = {"session_id": session, "user_id": user_id, "job_id": job_id, "version": version, "application_status": status}
        text = data.posting(job_id, version)
        service.store.claim_seen(row, data.content_hash(text))
        service.store.save_seen(row, read_facts(text), material=True)
    return session


def run_scenario(service, scenario: dict) -> tuple[list[str], dict, list[dict]]:
    """시나리오를 순서대로 실행하고 (틀린 점, 마지막 실행, 이 시나리오의 실행 전부)를 돌려준다."""
    from app import data

    user, start, expect = scenario["user_id"], scenario["start"], scenario["expect"]
    job_id = data.events()[next(s["event_id"] for s in scenario["steps"] if "event_id" in s)]["job_id"]
    session = prepare(service, user, job_id, start["application_status"], start["processed_versions"])
    last, requests = None, {}
    for step in scenario["steps"]:
        if step["do"] == "send_event":
            last = service.execute(service.start(session, user, step["event_id"])["id"])
            requests.setdefault(step["event_id"], last["id"])
        elif step["do"] == "set_status":
            service.set_status(session, user, step["job_id"], step["status"])
        else:
            service.decide(session, requests[step["request_for"]], step["do"] == "approve")

    runs = service.store.runs(session, user)
    result = last["result"]
    actual = {
        "action": (result.get("decision") or {}).get("action"),
        "reason_code": (result.get("decision") or {}).get("reason_code"),
        "output": (result.get("draft") or {}).get("kind"),
        "missing": result.get("missing"),
        "pending_approvals": sum(run["status"] == "승인 대기" for run in runs),
        "outbox": len(service.store.outbox(session, user)),
        "request_status": runs[0]["status"] if runs else None,
    }
    failures = [f"{key}: 정답 {want}, 실제 {actual.get(key)}" for key, want in expect.items() if actual.get(key) != want]
    return failures, last, runs


def main(argv: list[str] | None = None) -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    parser.add_argument("ids", nargs="*", help="예: S01 S02. 비우면 전부")
    parser.add_argument("--live", action="store_true", help=".env의 모델로 실제 실행(비용 발생)")
    parser.add_argument("--trace", action="store_true", help="모델 없이 돌리되 LangSmith에 기록한다(비용 없음)")
    args = parser.parse_args(argv)
    if not (args.live or args.trace):
        os.environ["LANGSMITH_TRACING"] = "false"  # 모델 없는 연습 실행은 기록하지 않는다

    from app import data
    from app.config import Settings
    from app.service import Service

    scenarios = json.loads((data.DATA / "eval" / "scenarios.json").read_text(encoding="utf-8"))
    chosen = [s for s in scenarios if not args.ids or s["scenario_id"] in args.ids]
    if not chosen:
        print(f"없는 시나리오입니다: {', '.join(args.ids)}")
        return 1

    with tempfile.TemporaryDirectory() as folder:
        url = f"sqlite:///{(Path(folder) / 'scenarios.db').as_posix()}"
        settings = Settings(database_url=url) if args.live else Settings(database_url=url, model="", model_light="")
        service = Service(settings)
        print(f"모드: {'실제 모델 ' + settings.model + (' + ' + settings.model_light if settings.model_light else '') if service.model else '모델 없음(임시 초안, 비용 없음)'}")
        passed = 0
        try:
            for scenario in chosen:
                failures, last, runs = run_scenario(service, scenario)
                passed += not failures
                decision = last["result"].get("decision") or {}
                print(f"{'PASS' if not failures else 'FAIL'} {scenario['scenario_id']} {scenario['name']}: "
                      f"{decision.get('action')} {decision.get('reason_code')} / 상태 {last['status']}")
                print(f"    실행 ID {last['id']} (LangSmith 이름: {last['event_id']} {last['user_id']}), 이 시나리오의 실행 {len(runs)}건")
                for failure in failures:
                    print(f"    틀림 - {failure}")
                if usage := last["result"].get("usage"):
                    cost = "가격 모름" if usage["cost_usd"] is None else f"${usage['cost_usd']:.4f}"
                    print(f"    비용 장부: {usage['total_tokens']:,}토큰 / 상한 {usage['token_limit']:,} / {cost} / 역할 {usage['roles']}")
                    if usage["escalated"]:
                        print(f"    상위 모델 재실행: {usage['escalated']}")
        finally:
            service.close()
            if args.live or args.trace:
                from langchain_core.tracers.langchain import wait_for_all_tracers

                wait_for_all_tracers()  # 끝나기 전에 LangSmith로 다 보낸다

    print(f"SCENARIOS: {'PASS' if passed == len(chosen) else 'FAIL'} ({passed}/{len(chosen)})")
    return 0 if passed == len(chosen) else 1


if __name__ == "__main__":
    sys.exit(main())
