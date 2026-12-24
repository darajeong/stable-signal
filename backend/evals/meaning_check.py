"""AI 뜻 비교(app/steps/meaning.py)를 연습 문항으로 잰다 (12/24 형준).

문항: data/eval/meaning_pairs.jsonl. 지시문을 고치며 본 문항이라 독립 점수가 아니다. 독립 점수는 data/eval/holdout2/README.md.
실행: backend 폴더에서 (모델 비용이 든다. luna로 한 번에 약 $0.01)
    python -m evals.meaning_check --repeat 3
"""
import argparse
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from langchain.chat_models import init_chat_model

from app.config import Settings
from app.steps.extract import unchanged
from app.steps.meaning import same_job

FILE = Path(__file__).parents[2] / "data" / "eval" / "meaning_pairs.jsonl"


def facts(item: str) -> dict:
    return {"deadline": {"kind": "date", "value": "2027-01-10"}, "required": [item], "preferred": []}


def judge(model, row: dict) -> bool:
    if row["kind"] == "요건":
        return unchanged(model, facts(row["before"]), facts(row["after"]))
    return bool(same_job(model, row["title"], row["duties"], [row["role"]]))


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser()
    parser.add_argument("--repeat", type=int, default=1)
    args = parser.parse_args()
    settings = Settings()
    model = init_chat_model(settings.model_light or settings.model)
    rows = [json.loads(line) for line in FILE.read_text(encoding="utf-8").splitlines() if line.strip()]
    todo = [row for _ in range(args.repeat) for row in rows]
    with ThreadPoolExecutor(32) as pool:
        answers = list(pool.map(lambda row: judge(model, row), todo))
    wrong: dict[str, int] = {}
    for kind in ("요건", "직무"):
        for same in (True, False):
            mine = [(row, answer) for row, answer in zip(todo, answers) if row["kind"] == kind and row["same"] == same]
            right = sum(answer == same for _, answer in mine)
            print(f"{kind}, 정답 {'같다' if same else '다르다'}: {right}/{len(mine)}")
            for row, answer in mine:
                if answer != same:
                    name = f"{row['id']} 정답 {'같다' if same else '다르다'}: " + (f"{row['before']} / {row['after']}" if kind == "요건" else f"{row['role']} / {row['title']}")
                    wrong[name] = wrong.get(name, 0) + 1
    for name, count in wrong.items():
        print(f"  틀림 {count}/{args.repeat} {name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
