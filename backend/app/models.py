"""설정 화면의 모델 고르기 (12/22 다라). 시그와 화면의 AI 기능에 쓸 모델과 생각의 깊이를 요청마다 고른다.

- 고를 수 있는 모델은 서버에 키가 있고 서버가 정해 둔 것만이다(MODEL_LIGHT, MODEL, MODEL_CHOICES). 목록에 없는 이름은 무시한다.
- 공고 사건을 처리하는 Deep Agents 팀은 바뀌지 않는다. 평가한 모델 그대로 쓴다.
"""
import os
import threading

from langchain.chat_models import init_chat_model
from langchain_core.language_models import BaseChatModel

from .steps.write import with_effort

PROVIDERS = {"openai": ("OpenAI (GPT)", "OPENAI_API_KEY"), "anthropic": ("Anthropic (Claude)", "ANTHROPIC_API_KEY"), "google_genai": ("Google (Gemini)", "GOOGLE_API_KEY")}
EFFORTS = ("low", "medium")  # high는 화면이 기다리는 55초를 넘길 수 있어 뺀다


class Models:
    def __init__(self, service):
        self.service, self.settings = service, service.settings
        self.made: dict[str, BaseChatModel] = {}
        self.lock = threading.Lock()

    def choices(self) -> list[str]:
        if self.service.model is None:
            return []
        names = [self.settings.model_light, self.settings.model, *self.settings.model_choices.split(",")]
        names = [name.strip() for name in names]
        return list(dict.fromkeys(name for name in names if (kind := name.partition(":")[0]) in PROVIDERS and os.environ.get(PROVIDERS[kind][1])))

    def listed(self) -> dict:
        names = self.choices()
        return {
            "providers": [{"id": key, "name": name, "ready": any(x.startswith(f"{key}:") for x in names)} for key, (name, _) in PROVIDERS.items()],
            "models": [{"id": name, "provider": name.partition(":")[0], "name": name.partition(":")[2],
                        "effort": "reasoning_effort" in getattr(type(self._get(name)), "model_fields", {})} for name in names],
            "efforts": list(EFFORTS),
        }

    def _get(self, name: str) -> BaseChatModel:
        if name == self.settings.model_light and self.service.model_light:
            return self.service.model_light
        if name == self.settings.model:
            return self.service.model
        with self.lock:
            return self.made.setdefault(name, self.made.get(name) or init_chat_model(name))

    def pick(self, name: str | None, effort: str | None) -> BaseChatModel | None:
        model = self._get(name) if name and name in self.choices() else self.service.model_light or self.service.model
        return with_effort(model, effort if effort in EFFORTS else None)
