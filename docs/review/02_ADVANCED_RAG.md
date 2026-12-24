# STEP 04 — Advanced RAG 정적 조사

## 1. 조사 개요 및 범위

고정 기준 `487e60ea872c2317e24a8f16321056b1ad7a67d0`에서 B-01~B-10의 검색·근거·평가 경로를 정적 조사했다. 발표 자료 6쪽은 교수자가 전달한 ChatGPT Web 검수 결과([STEP 03 보고서](01_SERVICE_ARCHITECTURE.md))를 사용했으며 PDF를 직접 열람하지 않았다. 기존 실행값은 모두 `DOCUMENTED`, 소스 경로는 `CODE_VERIFIED`, 설계 결과에 대한 해석은 `INFERRED`, 확인 불가는 `NOT_VERIFIED`다. 새 `TEST_VERIFIED`·`LIVE_VERIFIED`는 없다. 아래 링크는 별도 표시가 없으면 고정 기준 SHA다. 실서비스·개인정보·실 사용자 입력·비용은 실행하거나 조회하지 않았다.

## 2. RAG 전체 아키텍처

```mermaid
flowchart LR
 EX[예제 경력과 공고 파일] --> PAR[문단 파싱 및 출처 ID]
 AC[계정 경력 DB 경로] --> PAR
 PAR --> KW[그래프 키워드 검색]
 EX --> IDX[예제 및 공개 문서 인덱스]
 IDX --> MEM[조건부 메모리 벡터 검색]
 KW --> EV[요건별 근거 판정]
 MEM --> HY[선택적 그래프 하이브리드]
 HY --> EV
 EV --> OUT[ACTION 또는 HOLD]
 DOC[화면 요청의 문서] --> SCREEN[별도 화면 RAG 검색 및 모델]
```

그래프는 [service 83–89](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L83)의 `search_career`를 사용하며, 화면 RAG는 [career_rag 102–108, 158–182](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/career_rag.py#L102)의 별도 요청 기반 파이프라인이다. `search_evidence` 유틸리티의 선택 옵션과 그래프 진입점을 혼동하지 않는다.

## 3. 데이터 수집·전처리·Chunking

예제는 `data/users/<user>/resume.md`, 프로젝트 Markdown, 예제 공고·공시·제출 문서이며 계정 경력은 서비스가 DB 조회 함수를 연결한다 ([data 20–31, 92 이후](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/data.py#L20), [service 68–74](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L68)). 그래프용 파서는 front matter·제목을 제외하고 빈 줄 기준 블록, 전부 글머리표인 블록은 항목별로 분리한다. 고정 토큰 길이·오버랩은 없으므로 길이는 입력 문단에 의존한다. 표준 정규화는 경로별로 다르며 전역 의미 정규화는 확인하지 못했다. `doc_id#문단번호`가 출처이고 경력 metadata에는 owner, type, title, page, body가 있다 ([index_careers 28–44, 80–84](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/index_careers.py#L28)). 문서 편집으로 문단 번호가 바뀌면 기존 참조의 안정성에 영향이 있을 수 있다(INFERRED). 공고는 job/version을 포함한다 ([index_postings 27–35, 61–66](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/index_postings.py#L27)). 화면 RAG는 별도로 **비어 있지 않은 줄** 단위로 쪼갠다 ([career_rag 102–109](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/career_rag.py#L102)). 가상 데이터와 계정 경력 경로는 구분하되 실제 사용자 자료는 수집하지 않았다.

## 4. Embedding 및 Vector Store

[vector_search 24–64](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/vector_search.py#L24)는 기본 `text-embedding-3-small`을 설정으로 교체할 수 있게 하고, 첫 호출 시 `InMemoryVectorStore`에 예제 사용자 경력·지원서와 공고·공시를 적재한다. README 제안의 1536차원은 기본 모델 설계값이지 코드에서 모든 대체 모델의 차원을 강제한다는 뜻은 아니다 ([README 337–356](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L337)). 경력은 제목+본문을 임베딩하고 반환은 원문 body다. 코사인 유사도, 기본 k=3, owner/public 및 type·공고 버전 필터가 있다. 프로세스 캐시로 최초 생성 후 재사용하고 재시작 시 재생성한다. 계정 문서의 벡터 인덱싱·변경 증분 갱신은 현재 그래프 벡터 저장소에서 확인되지 않는다. owner 필터 코드만으로 전체 접근 통제 안전성을 증명하지 않는다.

화면 RAG는 별도 최대 2,000개의 텍스트 해시→정규화 벡터 프로세스 캐시를 사용하며 키가 없거나 `RAG_EMBEDDINGS=0`이면 키워드만 쓴다. 임베딩 실패도 키워드로 돌아간다 ([career_rag 114–142, 158–170](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/career_rag.py#L114)). 본문·질문 변경 시 새 해시로 계산되나 캐시의 모델 변경 무효화·멀티프로세스 일관성은 별도 확인 필요다.

## 5. BM25·Vector·Hybrid Search

```mermaid
flowchart TD
 Q[질의] --> K[BM25 양수 후보 전체]
 Q --> V[벡터 순위 전체]
 K --> G[그래프: 키워드 후보에 한해 RRF]
 V --> G
 G --> T[상위 3]
 Q --> WK[화면: 키워드 상위 20]
 Q --> WV[화면: 벡터 상위 20]
 WK --> U[화면: 후보 합집합 RRF]
 WV --> U
 U --> WT[화면 요청별 상위 k]
```

그래프 `KeywordRetriever`: 한글은 2글자, 영문·숫자는 단어 토큰; BM25 유사 식 k1=1.5, b=0.75, 본문 점수 양수일 때만 제목 가점, 기본 k=3, 점수 >0만 반환한다 ([search 17–60](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L17)). 빈 후보는 빈 결과다. 그래프 `retriever`는 `SEARCH_METHOD=hybrid`이면서 예제 사용자일 때만 하이브리드, 그 외 키워드다. 따라서 공용 `search_evidence`에서 `vector`를 지원하는 것과 **그래프에서 vector 단독 선택**은 다르다 ([search 146–160](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L146), [공용 검색 30–63](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/search.py#L30)).

그래프 하이브리드는 키워드 양수 후보와 별도로 벡터 순위를 계산하되 결과 집합은 **키워드 후보만** 순회한다. 점수는 `100*(1/(60+키워드 1-based 순위)+1/(60+벡터 1-based 순위))`; 벡터 순위가 없으면 첫 항만이다. 점수의 크기를 정규화·가중합하는 방식은 아니다. 키워드 후보가 없으면 벡터조차 부르지 않는다. 따라서 일반적인 독립 후보 합집합 RRF가 아니며 벡터 단독 문단은 기본 결과에 직접 추가되지 않는다. 다만 `SEARCH_EXPAND=1`이면 키워드에 잡힌 이력서 줄에 연결된 프로젝트 문단을 벡터 순위로 선택해 추가할 수 있어 이 예외를 구분한다 ([search 64–118](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L64)).

화면 RAG `search_many`는 키워드와 벡터 각 상위 20개를 독립 선택하고 전체 행 점수에 RRF를 더하므로 벡터 전용 후보도 결과가 된다. 기본 k=8, ask에서는 k=12; match는 상위 문단의 문서 4개, ask는 일반 문서 6개·경력 문서 3개 등을 별도 선택한다 ([career_rag 38–42, 158–182, 256–264, 365–380](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/career_rag.py#L158)). 별도 유사도 최소 임계값은 이 경로에서 확인되지 않았다.

## 6. Reranking 및 문단 확장

그래프 RRF는 후보의 순위 재정렬이다. 별도 cross-encoder reranker는 [검색 비교 실험](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/search_comparison.md#L49)에 기록되지만 현재 그래프 기본 배포 경로의 채택으로 볼 수 없다. 문단 확장은 이력서 줄과 프로젝트 텍스트 토큰 중첩 0.5 이상인 연결을 사용한다. 부모와 선택한 상세 문단을 유지하고 최종 k로 자르며 연결 오류와 다른 후보의 밀림이 가능하다. 화면 `plain_query`의 불용 표현 제거, 그래프 `rewrite`의 일반어 제거·고정 동의어 사전은 LLM 쿼리 생성이 아니다.

## 7. 근거 검색·재검색·검증

```mermaid
flowchart TD
 Q[필수 및 우대 요건] --> K[원문 검색 상위 3]
 K --> S[규칙 supports]
 S --> J{재확인 활성화 및 후보 존재}
 J -->|예| L[LLM 문서별 근거 선택]
 J -->|아니오 또는 오류| R[규칙 결과]
 L --> M{근거 부족}
 R --> M
 M -->|최대 두 번| X[일반어 제거 후 동의어 확장]
 X --> K
 M -->|마지막 시도 및 설정| F[LLM 전체 경력 탐색]
 F --> O[필수 및 우대 결과]
```

[search 186–193, 295–324](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L295), [MAX_RESEARCH=2](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/contracts.py#L15). 최초 검색과 재검색 두 번까지 각 미해결 요건을 처리한다. `EVIDENCE_JUDGE`·`EVIDENCE_FALLBACK` 기본값은 false이며 모델 설정 시 각각 후보 문서 재확인·최종 전체 경력 탐색을 호출한다 ([config 26–28](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/config.py#L26), [verify 55–115](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/verify.py#L55)). 후보가 없거나 연차 요건이면 재확인을 건너뛰고, 모델 오류·형식 오류 시 규칙 결과로 계속한다. 선택 출처는 제공된 문단 범위로 제한한다. LLM 선택은 의미 검사의 시도이며 정확성 보증은 아니다.

## 8. Hallucination 통제 구조

```mermaid
flowchart TD
 E[검색된 출처] --> A{출처가 허용 목록에 존재하는가}
 A -->|아니오| H[초안 출처 오류 및 HOLD 경로]
 A -->|예| B[요건과의 어휘 규칙 및 선택적 LLM 판단]
 B --> C[결과물 숫자 경력기간 출처 검사 및 수정 시도]
 C --> D{일반 공고의 필수 근거 누락}
 D -->|예| H
 D -->|아니오| ACT[ACTION 후 승인 대기]
```

도식은 핵심 논리 요약이다. 실제 순서는 요건 근거 누락 판단이 초안 작성보다 앞서며 사건 2·4·5·8은 필수 근거가 비어도 누락을 적고 진행하는 예외가 있다 ([search 318–324](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L318)). **A 출처 존재**는 `check_refs` 허용 ID 확인, **B 관련성**은 검색 순위·어휘 겹침 및 선택적 모델 선택, **C 주장 뒷받침**은 규칙·모델 검사와 수정 시도로 서로 다르다. ID 검증은 의미나 진실성을 증명하지 않는다 ([write 552–570](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L552)). `supports`는 다른 팀·미래 표현의 일부 정규식, 도구·핵심어와 경력기간 줄을 검사하나 모든 표현을 포괄하지 않는다 ([search 196–208, 260–292](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L260)). 생성 결과 검사·복구 루프와 숫자·기간 관련 검사가 있으나 실패 시 처리 및 모델 의미 판단의 보장은 별도 검증 대상이다 ([draft_check 354–382](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/draft_check.py#L354), [career_rag 352–434](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/career_rag.py#L352)).

## 9. 검색 기술 구현 매트릭스

| 기술 | 구현 여부 | 기본 활성화 | 실제 적용 경로 | 근거 코드 | 한계 |
| --- | --- | --- | --- | --- | --- |
| BM25 유사 키워드 | 구현 | 그래프 기본 | 요건→자기 경력, k=3, 양수 | [search 17–60](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L17) | 어휘 불일치 |
| 벡터 단독 | 구현 | 아니오 | 공용 search_evidence; k=3 코사인 | [search 46–54](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/search.py#L46) | 그래프 기본 retriever의 vector 단독 경로 아님; 임베딩 필요 |
| 그래프 hybrid RRF | 구현 | 아니오 | 예제 사용자 키워드 후보 순위 결합 | [search 67–93](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L67) | 벡터 전용 후보 배제; 확장 예외 별도 |
| 화면 hybrid RRF | 구현 | 키와 설정에 의존 | 요청 문서 독립 후보 합집합 | [career_rag 158–182](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/career_rag.py#L158) | 캐시·모델 실패 시 키워드 fallback |
| 쿼리 확장 | 규칙 구현 | 재검색 시 | 원문→일반어 제거→사전 동의어 | [search 164–193](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L164) | 사전 범위 제한; 최대 두 번 재검색 |
| 부모·자식 문단 확장 | 구현 | 아니오 | 그래프 hybrid·`SEARCH_EXPAND=1` | [search 95–143](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L95) | 휴리스틱 연결 0.5, 상세 문단 오연결 가능 |
| 별도 cross-encoder | 실험 기록 | 아니오 | 비교 실험 | [비교 49–63](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/search_comparison.md#L49) | 운영 경로 채택 확인 안 됨 |
| LLM 재확인·추가 탐색 | 구현 | 둘 다 꺼짐 | 요건별 confirm / 마지막 find | [verify 55–115](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/verify.py#L55) | 모델 오류 시 규칙 fallback; 토큰 비용 |
| pgvector | 제안 | 아니오 | README 설계 | [README 337–356](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L337) | 현 그래프 벡터 저장소 아님 |

## 10. 기존 평가 결과 및 신뢰성

Hit@3은 정답 문단이 상위 3개 안에 든 질의 수 / 정답 문단 있는 질의 수다. [hit_at_3.md](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/hit_at_3.md#L1)는 12/18 질문 27개(경력 20·공고 7), 방법별 1회이며 실험용 독립 후보 RRF를 다룬다. [search_comparison.md](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/search_comparison.md#L1)는 12/18 그래프 안전판 및 행동 25개를 별도 측정한다. 당시 기본 BM25는 8/20, 이후 제목 낱말 개선 후 기본 그래프 9/20은 [evidence_rules 123–132](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/evidence_rules.md#L123)와 README의 12/19 기록이다. 측정 시점·코드가 다른 결과를 동일 실행의 전후로 단정하지 않는다. 실험별 정확한 SHA가 문서에 없으면 미기록이다.

`evidence_questions`의 dev·confirm·confirm2·indep 계열은 고정/독립을 시도했으나 작성자·가상 경력 공유, 앞선 결과 확인 및 반복 사용이 한계다. confirm 실패 후 이를 dev로 돌렸다는 기록은 투명한 분리 사례이나 완전히 외부 독립 평가는 아니다 ([evidence_rules 11–24, 37–56](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/evidence_rules.md#L11)). 평가 스크립트가 gold ref와 상위 결과를 비교한다는 정적 근거는 [graph_hit_at_3 19–28](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/evals/graph_hit_at_3.py#L19), [evidence_check 55–63](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/evals/evidence_check.py#L55)이다. 실행 결과의 실제 재현성은 미검증이다.

## 11. 평가 결과 매트릭스

모든 수치는 `DOCUMENTED`, 독립 재실행 아님. 각 행의 모델·버전 미기록은 추정하지 않는다.

| 평가 ID | 데이터셋 | 고유 문항 수 | 반복 횟수 | 평가 방식 | 측정 지표 | 기록 결과 | 증거 분류 | 한계 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| E01 | retrieval_questions + posting_questions, 12/18 | 20+7 | 방법별 1 | BM25·임베딩 small·실험 RRF; gold 문단 | Hit@3 | 경력 필터 벡터 10/20, 실험 RRF 9/20 | DOCUMENTED | 실험용 RRF, SHA 미기록; [기록](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/hit_at_3.md#L1) |
| E02 | 같은 경력 20, 12/18 | 20 | 방법별 1 | 그래프 안전판; 임베딩 small | Hit@3 | 벡터 10/20; 안전판 제목 10/20, +확장 12/20; 당시 키워드 8/20 | DOCUMENTED | 25개 행동 사례도 사용; SHA 미기록; [기록](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/search_comparison.md#L10) |
| E03 | 같은 경력 20, 12/19 기록 | 20 | 문서상 1회, 상세 재현 미확인 | 기본 그래프 BM25 | Hit@3 | 9/20 | DOCUMENTED | 이전 8/20과 시점·구현 차이; [README](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L223) |
| E04 | evidence_questions confirm2, 12/18 | 40=없는 24+있는 16 | 1 | 규칙 전후, 정답 사전 정의 | 거짓 근거·HOLD | 17/24→5/24, 있는 경험 HOLD 1/16 | DOCUMENTED | 팀 작성 가상 경력, SHA 미기록; [기록](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/evidence_rules.md#L54) |
| E05 | indep / indep2 / indep3, 12/18~19 | 각각 48, indep2 1 제외 | 각 1 | 규칙·선택적 judge/fallback | 거짓 근거·정답 문단 | indep 9/24 거짓 근거, 설정별 수치는 기록 참조 | DOCUMENTED | 다른 모델 작성이라도 같은 가상 경력; 결과를 본 세트 재사용 여부 구분; [기록](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/evidence_rules.md#L90) |
| E06 | career_rag A/B, 12/21 | 검색 20/12, 요건 26/20, 질문 12/8 | 판단·답변 각 3 | 가상 A/B, luna+small, 프로젝트 gold | 검색·판단·답변 | 판단 78/78·57/60, 출처 24/24·15/15 | DOCUMENTED | A로 코드 개선, B는 결과를 보고 고치지 않았다고 기록; SHA 미기록; [기록](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/career_rag.md#L1) |
| E07 | 화면 RAG 표현 변경, 12/21 `c584528` 기록 | 32 | 2 | luna, 응답·출처·없는 경험 정답 | 질문 정답 | 64/64, 자료 없는 숫자 0/64 | DOCUMENTED | 이전 검색 실험 문항 재사용; 순수 Hit@3 아님; [기록](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/rag_live.md#L1) |
| E08 | indep 3묶음, 12/21 `c584528` 기록 | 없는 경험 71, 있는 경험 72 | 각 1 | 기존 묶음 재측정, judge+fallback | 거짓 근거·정답 문단 | 0/71, 70/72, HOLD 1/72 | DOCUMENTED | 이전에 본 세트; 기존 모델 호출 결과; [기록](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/rag_live.md#L20) |
| E09 | 행동 사례, 같은 설정 | 30 | 2 | 판단·규칙과 ACTION 근거 gold 비교 | 판단·근거 | 60/60, 16/18 | DOCUMENTED | 동일 A04 근거 오류 두 번; [기록](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/rag_live.md#L33) |

발표 6쪽의 64/64 및 없는 경험 생성 0건은 STEP 03-B에서 전달된 발표 주장이다. 64/64 행의 기록이 직접 밝힌 부정 지표는 **자료에 없는 숫자 0/64**이며, 없는 경험에 대한 답변 여부는 해당 평가의 정답 정의에 포함된다. 이를 모든 유형의 환각 0건이나 순수 검색 Hit@3으로 확대하지 않는다. [rag_live 15–18, 56–59](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/rag_live.md#L15)는 같은 문항을 이전에 검색 평가에 사용했고 모두 가상 경력이라고 밝힌다. 후속 수정 측정에서는 155/156도 기록된다 ([rag_live 37–54](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/rag_live.md#L37)).

## 12. 비용 및 성능 구조

키워드·문단 규칙만 쓰면 모델 호출 없이 검색 가능하다. 벡터 인덱스 최초 생성은 문서 임베딩, 벡터 질의는 질의 임베딩을 필요로 하며 화면 캐시는 프로세스별이다. judge는 후보가 있는 요건별, finder는 마지막 실패 요건별 호출이므로 질의와 요건 수에 따라 증가한다. 초안 생성·선택적 검사/수정도 모델을 호출한다. [write 309–327](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L309)의 `track`은 작성 경로 내부, 화면 RAG의 `track`은 [career_rag 256–270, 415–428](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/career_rag.py#L256)에 존재한다. 그래프 검색의 judge/finder와 임베딩이 같은 실행별 상한·비용 장부에 전부 포함되는지는 이 범위에서 확인되지 않으며 포함을 가정하지 않는다. [evidence_check 74–103](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/evals/evidence_check.py#L74)는 별도 평가 시 모델 사용량을 기록한다. 검색 부족에 재검색과 선택적 LLM 보완이 대응하는 구조는 코드로 확인되나, 각각의 품질 기여·전체 비용 및 실제 호출 횟수는 미측정이다.

## 13. pgvector 전환 타당성

```mermaid
flowchart LR
 subgraph NOW[현재 코드]
 A[예제 문서] --> B[첫 호출 임베딩]
 B --> C[프로세스 메모리 벡터]
 end
 subgraph PLAN[README 제안: 미구현]
 D[계정 경력 저장] --> E[변경 문단 임베딩]
 E --> F[(Postgres pgvector)]
 F --> G[user_id 조건 및 벡터 순위]
 end
```

[README 337–356](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L337)의 제안은 지속 저장·계정 단위 인덱싱·재시작 재임베딩 감소를 목표로 한다. 계정 격리·삭제 전파·RLS·인덱스 마이그레이션·차원/모델 버전 관리 및 운영 비용 검증이 선행돼야 한다. 벡터 저장소만 바꿔도 품질이 개선된다고 단정할 수 없다.

## 14. 주요 기술적 강점

- RAG-001, RAG-003, RAG-005는 각각 사용자별 문단 참조, 후보 정책의 명시적 설계, 실패/보류를 포함한 단계적 근거 확인을 보여 준다. 교육용으로 결과와 한계를 함께 논의할 수 있다.
- 팀은 검색뿐 아니라 행동 판단 안전과 잘못된 근거를 따로 계측하려 했고 실패 사례를 기록했다(RAG-008). 이 기록의 재현성·독립성은 별도 확인이 필요하다.

## 15. 주요 한계 및 개선 권고

공통 기준 SHA와 정적 방법은 1절과 같다. 다음은 실제 확인·영향·권고이며 우선순위는 검토자의 잠정 판단이다.

- **RAG-001 / B-01,B-02 / CODE_VERIFIED / P2 (강점):** 문단별 사용자·출처 메타데이터와 public 필터가 구현돼 있다 ([index 32–44, 66–84](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/index_careers.py#L32)). 추적이 쉬우나 문단 이동 시 ID 안정성·접근 경계는 추가 확인해야 한다. 권고: 불변 ID·문서 버전을 평가한다.
- **RAG-002 / B-02,B-03 / CODE_VERIFIED, INFERRED / P2:** 문단 길이 상한·중첩 없이 제목을 붙여 임베딩하며 메모리 캐시가 재시작 시 사라진다 ([data 20–31](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/data.py#L20), [vector 35–38, 62–65](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/vector_search.py#L35)). 긴 문단과 재색인 비용이 문제일 수 있다. 권고: 길이 분포·청크 대안·인덱스 갱신 측정.
- **RAG-003 / B-04,B-05 / CODE_VERIFIED, INFERRED / P1 (강점과 한계):** 그래프는 키워드 후보 내 RRF를 적용한다 ([search 67–93](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L67)). 무관한 벡터 후보에 대한 안전판이나 확장 꺼짐 시 어휘 불일치 후보 회복을 제한한다. 권고: 독립 후보 합집합과 현 정책을 안전성 지표까지 비교한다.
- **RAG-004 / B-04,B-05 / CODE_VERIFIED / P2:** 화면 RAG의 독립 후보 합집합 RRF는 그래프와 다르다 ([career_rag 158–182](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/career_rag.py#L158)). 영향: 한 화면의 지표를 다른 경로에 일반화할 수 없다. 권고: 경로별 설정·지표를 명시한다.
- **RAG-005 / B-07 / CODE_VERIFIED / P1 (강점과 한계):** 규칙·재검색·선택적 judge/finder, 필수/우대 구분이 있다 ([search 295–324](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/search.py#L295)). 예외 사건은 필수 근거 없이도 진행하고 모델 실패 시 규칙 결과를 유지한다. 권고: 사건별 허용 위험·실패 정책을 평가한다.
- **RAG-006 / B-07 / CODE_VERIFIED, INFERRED / P1:** 출처 ID 허용 확인과 의미·주장 뒷받침은 서로 다른 검사다 ([write 552–570](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L552), [verify 55–77](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/verify.py#L55)). 유효 ID도 잘못된 주장에 인용될 수 있다. 권고: 문장 단위 지지 여부·숫자·기간의 별도 gold 평가를 마련한다.
- **RAG-007 / B-06,B-08,B-09 / DOCUMENTED / P1:** 표현 변경 64/64는 검색기 Hit@3이 아니며 이전 문항을 재사용했고 16/18 근거 오류가 남았다 ([rag_live 13–18, 33–35](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/rag_live.md#L13)). 영향: 일반화와 단계별 효과를 확정할 수 없다. 권고: 미공개 독립 gold와 단계별 ablation을 마련한다.
- **RAG-008 / B-06,B-09 / DOCUMENTED / P2 (강점):** 실험에 검색 성능과 행동 안전, 부정 사례와 실패를 함께 기록했다 ([search_comparison 10–41](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/data/eval/search_comparison.md#L10)). 단, 일부 실험의 고정 SHA는 미기록이다. 권고: 환경·데이터 해시·설정·분모를 실행별로 남긴다.
- **RAG-009 / B-03,B-10 / CODE_VERIFIED, DOCUMENTED / P2:** 예제 메모리 벡터와 pgvector 제안은 별개다 ([vector 35–64](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/vector_search.py#L35), [README 337–356](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/README.md#L337)). 계정별 영속 검색·변경 동기화는 미구현 범위다. 권고: 격리·삭제·갱신 검증 후 단계 도입.
- **RAG-010 / B-08 / CODE_VERIFIED, NOT_VERIFIED / P2:** 작성과 화면 모델의 `track`은 확인했으나 검색 judge/finder 및 임베딩을 포함하는 단일 실행별 비용 상한은 확인하지 못했다 ([service 83–89](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/service.py#L83), [write 309–327](https://github.com/darajeong/stable-signal/blob/487e60ea872c2317e24a8f16321056b1ad7a67d0/backend/app/steps/write.py#L309)). 영향: 총 비용을 과소평가할 가능성. 권고: 임베딩·재확인·작성·수정 전체 계측을 검토한다.

## 16. 개선 권고 매트릭스

| Finding ID | 현재 문제 | 개선 방안 | 기대 효과 | 구현 부담 | 운영 비용 | 검증 방법 | 우선순위 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| RAG-001 | ID 안정성·격리 미검증 | 버전·불변 ID와 사용자 필터 점검 | 인용 추적·격리 | 중 | 저장 증가 | 문서 편집·교차 사용자 가상 사례 | P2 |
| RAG-002 | 가변 문단·재색인 | 청크 길이·overlap 대조 및 캐시 무효화 | 문맥·재현성 | 중 | 인덱스 증가 | 동일 독립 질의 recall·인용 비교 | P2 |
| RAG-003 | 그래프 후보 제한 | 독립 BM25·벡터 합집합 RRF 또는 가중 융합 실험 | 누락 회복 가능 | 중 | 임베딩·검색 증가 | Hit@k와 거짓 근거·HOLD 함께 비교 | P1 |
| RAG-004 | 서로 다른 경로 해석 혼동 | 경로별 설정·후보·결과 기록 | 진단 가능성 | 낮음 | 로그 소량 | 경로별 동일 입력 가상 실험 | P2 |
| RAG-005 | 실패 시 규칙 유지 및 예외 | 선택적 모델 호출·단계적 fallback·사건별 실패 정책 | 위험과 비용 균형 | 중 | 모델 호출 변동 | 오류 주입·사건별 기대 행동 | P1 |
| RAG-006 | ID 존재와 지지 혼동 | 문장 단위 근거·숫자·기간 검증 | 허위 인용 감소 | 높음 | 평가 또는 모델 비용 | 독립 gold·반례 수동 채점 | P1 |
| RAG-007 | 평가 재사용 | 개발·보류·독립 gold 분리 | 일반화 측정 | 중 | 평가 인력 | 소스 중복·누출 감사 및 블라인드 채점 | P1 |
| RAG-008 | 실험 버전 미기록 | 데이터 해시·SHA·설정 자동 기록 | 재현성 | 낮음 | 저장 소량 | 기록만으로 환경 재구성 | P2 |
| RAG-009 | 비영속 벡터 | pgvector 및 사용자 metadata filter를 조건부 도입 | 재시작·계정 검색 개선 가능 | 높음 | DB·인덱스·임베딩 | 격리·삭제·품질·지연 비교 | P2 |
| RAG-010 | 전체 비용 계측 미확인 | 검색·임베딩·검증·작성 통합 장부·상한 | 비용 가시성 | 중 | 계측 저장 | mock 모델 호출별 합산 확인 | P2 |

별도 cross-encoder, query expansion, parent-child retrieval은 성능·안전·비용 실험을 통과할 때만 채택한다. 현재의 부모-자식 휴리스틱은 RAG-002/003에 포함해 연결 오류를 측정한다.

## 17. 교육적 활용 가치

실제 적용 개념은 문단별 출처, BM25, 제목 문맥 임베딩, RRF, 사용자 필터, 부모-자식 유사 보강, query rewrite, 근거 재확인·fallback이다. 단순 벡터 검색을 넘어 검색 실패와 ACTION/HOLD·허위 근거의 trade-off를 함께 기록한 점이 강의 사례 후보다. 추가 학습은 후보 합집합·교차 인코더, 평가 누출, 인용의 존재/관련/지지 차이, 모델별 비용과 영속 색인 운영이다. 강의 원본과 독자성 비교는 H 영역으로 이관한다.

## 18. B-01~B-10 판정

| ID | 판정 | 사유 |
| --- | --- | --- |
| B-01 | PARTIAL | 예제·계정 입력 경로 확인, 전처리 전수·실 데이터 미검증. RAG-001 |
| B-02 | PARTIAL | 문단·ID·필터 확인, 편집 후 안정성·격리 실행 미검증. RAG-001/002 |
| B-03 | PARTIAL | 모델·색인·캐시 확인, 실제 호출·차원 및 갱신 검증 미실행. RAG-002/009 |
| B-04 | PASS | 그래프·화면·공용 검색의 후보와 순위 차이를 정적으로 식별. RAG-003/004 |
| B-05 | PASS | RRF 재정렬·문단 보강과 실험용 cross-encoder를 구분. RAG-003/004 |
| B-06 | PARTIAL | 기록·일부 데이터 분리 확인, 독립성·실험 재현 미검증. RAG-007/008 |
| B-07 | PARTIAL | 존재·관련·지지 검사와 한계 확인, 사실성 실행 검증 없음. RAG-005/006 |
| B-08 | PARTIAL | 검색 지표와 결과 지표를 구분, 인과·비용 기여 미확인. RAG-007/010 |
| B-09 | PASS | 9/20과 10/20·12/20의 기록·시점·방식을 구분; 재실행 PASS가 아님. RAG-007/008 |
| B-10 | PARTIAL | 현 메모리 구현과 pgvector 제안 비교, 효과·격리 미측정. RAG-009 |

## 19. 후속 검증 후보 및 미검증 사항

- 키 없는 오프라인 검색: `cd backend; python -m evals.graph_hit_at_3`은 설치된 의존성·예제 데이터 필요, 목표는 기록된 기본 Hit@3 재현·질문별 실패 확인, 모델 비용 0 예상. 실행 전 환경과 데이터 해시를 고정하고 재현값을 별도 기록한다.
- 격리·오류 주입: `cd backend; python -m pytest tests/test_search_evidence.py tests/test_sources.py`는 설치된 pytest 및 의존성·가상 데이터 필요, 의도는 필터·출처 테스트의 확인. 테스트 통과는 전체 보안·의미 보장을 뜻하지 않는다. API 키 없는 설정과 외부 호출 차단을 사전 확인한다. 예상 모델 비용 0.
- 모델 실험: `python -m evals.evidence_check --split indep2 --judge --fallback` 및 `python -m evals.career_rag --repeat 3`은 모델·키가 필요하고 유료다. 교수자 사전 승인 후 비용 상한·독립 데이터·노출 범위를 먼저 확정한다. 기존 indep2 재사용만으로 독립성 증명은 불가하다.
- 벡터/pgvector 비교는 별도 환경·임베딩 비용·DB 변경 승인 필요. LIVE·외부 Trace·실 사용자 데이터는 이번에 조회하지 않았다. 제안된 검증 명령은 실행하지 않았다. 품질 인과·전체 토큰 상한·배포 설정·보안 격리·프롬프트 주입과 각 시점의 정확한 실험 SHA는 미검증이다.

## 20. 종합 결론

이 구현은 그래프와 화면 RAG의 서로 다른 후보 정책, 단계적 근거 보완과 행동 안전을 함께 볼 수 있는 교육 사례다. 그래프 하이브리드의 RRF는 키워드 후보 제한을 유지하고 화면 RAG의 RRF는 독립 후보를 합친다. 기존 점수들은 서로 다른 단계·표본·설정의 문서 기록이며, 실 사용자 일반화나 재실행 성공을 입증하지 않는다. 독립 gold, 출처 지지 평가와 전체 호출 비용 계측이 후속 우선 과제다.
