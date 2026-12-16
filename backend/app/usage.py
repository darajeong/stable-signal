"""모델 사용량 기록과 토큰 상한.

실행 하나가 쓴 토큰을 모델별로 모으고(비용 장부), 상한을 넘으면 그 자리에서 멈춘다.
LangSmith 기록이 끊기지 않도록 호출 설정의 callbacks를 바꾸지 않고, 콜백 훅으로 끼워 넣는다.
"""
from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar

from langchain_core.callbacks import UsageMetadataCallbackHandler
from langchain_core.tracers.context import register_configure_hook

# 100만 토큰당 달러(입력, 출력). 추정치다. 표에 없는 모델은 비용을 비워 둔다.
# 모델 이름이 이 이름으로 시작하면 같은 값을 쓴다(예: 날짜가 붙은 이름).
PRICES = {
    "gpt-6-luna": (0.10, 0.50),
    "claude-sonnet-5-5": (2.0, 10.0),
    "claude-opus-5-5": (4.0, 20.0),
}


class TokenLimitExceeded(RuntimeError):
    """실행 하나가 쓸 수 있는 토큰을 넘었다."""


class TokenBudget(UsageMetadataCallbackHandler):
    raise_error = True  # 상한을 넘으면 예외를 올려 실행을 멈춘다

    def __init__(self, limit: int):
        super().__init__()
        self.limit = limit

    @property
    def total(self) -> int:
        return sum(usage.get("total_tokens", 0) for usage in self.usage_metadata.values())

    def on_llm_end(self, response, **kwargs) -> None:
        super().on_llm_end(response, **kwargs)
        if self.limit and self.total > self.limit:
            raise TokenLimitExceeded(f"토큰 상한({self.limit:,})을 넘었습니다: {self.total:,}")

    def report(self) -> dict:
        by_model = {
            name: {
                "input": usage.get("input_tokens", 0),
                "output": usage.get("output_tokens", 0),
                "total": usage.get("total_tokens", 0),
            }
            for name, usage in self.usage_metadata.items()
        }
        return {"by_model": by_model, "total_tokens": self.total, "token_limit": self.limit, "cost_usd": cost(by_model)}


def price(model_name: str) -> tuple[float, float] | None:
    matches = [name for name in PRICES if model_name.startswith(name)]
    return PRICES[max(matches, key=len)] if matches else None


def cost(by_model: dict[str, dict]) -> float | None:
    """알려진 가격으로 계산한 달러. 가격을 모르는 모델이 하나라도 있으면 None."""
    total = 0.0
    for name, usage in by_model.items():
        rates = price(name)
        if rates is None:
            return None
        total += (usage["input"] * rates[0] + usage["output"] * rates[1]) / 1_000_000
    return round(total, 6)


def label(model) -> str:
    """기록에 남길 모델 이름"""
    return getattr(model, "model_name", None) or getattr(model, "model", None) or type(model).__name__


_budget: ContextVar[TokenBudget | None] = ContextVar("stable_signal_token_budget", default=None)
register_configure_hook(_budget, inheritable=True)


@contextmanager
def track(limit: int) -> Iterator[TokenBudget]:
    """이 블록 안의 모든 모델 호출(하위 에이전트 포함)을 한 예산으로 센다."""
    budget = TokenBudget(limit)
    token = _budget.set(budget)
    try:
        yield budget
    finally:
        _budget.reset(token)
