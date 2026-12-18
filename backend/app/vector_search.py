"""벡터 검색 (노션 12/16 공동 '검색기 하나로 합치기'의 기본 실험).

InMemoryVectorStore + OpenAIEmbeddings. 경력·지원서 조각(index_careers)과 공개 조각(공고·공시, user_id="public")을
저장소 하나에 넣고, 검색할 때 user_filter로 본인 조각과 공개 조각만 본다. 예제 자료가 작아서
처음 검색할 때 한 번 만들면 된다(조각 85개 임베딩, 몇 초).

- 임베딩 모델: .env의 OPENAI_EMBEDDING_MODEL (기본 text-embedding-3-small). OPENAI_API_KEY가 필요하다.
- 점수: 코사인 유사도. 경력·공고·공시가 같은 잣대라 섞어서 정렬해도 된다.
- 공고·공시(다라): public_chunks()에 index_postings의 조각을 더하면 같은 저장소에 들어간다.
  조각 metadata는 doc_type("posting"/"disclosure"), user_id="public", job_id, version, ref(또는 chunk_id), title.
"""
import os
from functools import cache

from langchain_core.documents import Document
from langchain_core.embeddings import Embeddings
from langchain_core.vectorstores import InMemoryVectorStore

from . import config  # noqa: F401  .env의 OPENAI_API_KEY를 먼저 올린다(터미널에서 바로 부를 때)
from . import index_careers, index_postings
from .contracts import Evidence


def default_embeddings() -> Embeddings:
    from langchain_openai import OpenAIEmbeddings

    return OpenAIEmbeddings(model=os.environ.get("OPENAI_EMBEDDING_MODEL") or "text-embedding-3-small")


def public_chunks() -> list[Document]:
    """모두에게 보이는 공고·공시 조각 (index_postings.py, 12/16 다라)."""
    return index_postings.build()


class VectorSearch:
    def __init__(self, embeddings: Embeddings | None = None, docs: list[Document] | None = None):
        self.store = InMemoryVectorStore(embeddings or default_embeddings())
        self.store.add_documents(docs if docs is not None else index_careers.build() + public_chunks())

    def search(self, user_id: str, query: str, doc_types: list[str], job_id: str | None = None,
               version: int | None = None, k: int = 3) -> list[Evidence]:
        """본인·공개 조각 중 doc_types에 드는 것만 본다. job_id·version은 공고 조각에만 건다."""
        mine = index_careers.user_filter(user_id)

        def keep(doc: Document) -> bool:
            meta = doc.metadata
            if not mine(doc) or meta.get("doc_type") not in doc_types:
                return False
            if meta["doc_type"] == "posting":
                return (job_id is None or meta.get("job_id") == job_id) and (version is None or meta.get("version") == version)
            return True

        found = self.store.similarity_search_with_score(query, k=k, filter=keep)
        return [
            {"ref": doc.metadata.get("ref") or doc.metadata.get("chunk_id") or doc.id,
             "title": doc.metadata.get("title") or doc.metadata.get("doc_id", ""),
             "text": doc.metadata.get("body", doc.page_content), "score": round(float(score), 3)}
            for doc, score in found
        ]


@cache
def vector_search() -> VectorSearch:
    """서버에서 함께 쓰는 저장소. 처음 부를 때 한 번 만든다."""
    return VectorSearch()
