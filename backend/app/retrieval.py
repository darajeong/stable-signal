"""LangChain 임베딩으로 공고 버전·경력기술서를 색인하고, 에이전트가 부르는 읽기 전용 검색을 제공한다.

- 청크 ID: 공고 = JOB-…:v2:req-3, 경력기술서 = <user_key>:R-p2-s1 (원문 위치가 ID에 남는다)
- baseline 검색: 소유자만 거른 벡터 검색 / filtered 검색(Advanced RAG): 문서 종류·공고 ID·버전 메타데이터로 범위를 좁힌다
"""
from __future__ import annotations

import hashlib
import math

from langchain_core.embeddings import Embeddings

from app.config import Settings
from app.models import Evidence, JobVersion, Persona


class HashEmbeddings(Embeddings):
    """오프라인용 결정적 임베딩(글자 2-gram 해시). 의미 검색 품질은 낮지만 외부 호출·비용이 없다."""

    def __init__(self, dim: int = 256) -> None:
        self.dim = dim

    def _one(self, text: str) -> list[float]:
        v = [0.0] * self.dim
        t = "".join(text.lower().split())
        for i in range(len(t) - 1):
            h = int(hashlib.md5(t[i:i + 2].encode()).hexdigest()[:8], 16)
            v[h % self.dim] += 1.0
        n = math.sqrt(sum(x * x for x in v)) or 1.0
        return [x / n for x in v]

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return [self._one(t) for t in texts]

    def embed_query(self, text: str) -> list[float]:
        return self._one(text)


def make_embeddings(s: Settings) -> Embeddings:
    if not s.live:
        return HashEmbeddings()
    from langchain_openai import OpenAIEmbeddings

    return OpenAIEmbeddings(model=s.embedding_model, api_key=s.openai_api_key)


def job_chunks(v: JobVersion) -> list[dict]:
    """공고 한 버전을 요건 단위 청크로 나눈다. 요건 하나 = 판단 근거 하나."""
    out = []
    head = f"[{v.company}] {v.title} v{v.version}"
    for kind, reqs in (("필수", v.required), ("우대", v.preferred)):
        for r in reqs:
            out.append({"chunk_id": f"{v.job_id}:v{v.version}:{r.id}", "text": f"{head} {kind}요건: {r.text}"})
    for i, line in enumerate(v.responsibilities):
        out.append({"chunk_id": f"{v.job_id}:v{v.version}:resp-{i + 1}", "text": f"{head} 담당업무: {line}"})
    docs = ", ".join(v.documents) if v.documents else "(공고에 제출 서류 정보 없음)"
    out.append({"chunk_id": f"{v.job_id}:v{v.version}:docs", "text": f"{head} 제출서류: {docs}"})
    return [dict(c, owner="public", doc_type="job", job_id=v.job_id, version=v.version) for c in out]


def resume_chunks(user_key: str, p: Persona) -> list[dict]:
    return [{"chunk_id": f"{user_key}:{s.id}", "owner": user_key, "doc_type": "resume", "job_id": None, "version": None,
             "text": f"[{s.project}] {s.text}"} for s in p.resume]


def index(store, emb: Embeddings, chunks: list[dict]) -> int:
    if not chunks:
        return 0
    vecs = emb.embed_documents([c["text"] for c in chunks])
    return store.upsert_chunks([dict(c, embedding=v) for c, v in zip(chunks, vecs)])


class Retriever:
    def __init__(self, store, emb: Embeddings, s: Settings) -> None:
        self.store, self.emb, self.s = store, emb, s

    def search(self, query: str, user_key: str, doc_type: str | None = None, job_id: str | None = None,
               version: int | None = None, k: int | None = None) -> list[Evidence]:
        owners = ["public", user_key]
        filters = None
        if self.s.retrieval_mode == "filtered":
            filters = {"doc_type": doc_type, "job_id": job_id, "version": version}
        rows = self.store.search(self.emb.embed_query(query), owners, k or self.s.top_k, filters)
        return [Evidence(**r) for r in rows if r["score"] >= self.s.min_score]
