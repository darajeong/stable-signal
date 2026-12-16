"""A08: 표현만 바뀐 요건은 같다고 보고, 뜻이 바뀐 요건은 다르다고 본다 (12/17 다라)"""
import copy

import pytest

from app import data
from app.steps.extract import read_facts, same_facts


@pytest.fixture(scope="module")
def v():
    return {version: read_facts(data.posting("JOB-001", version)) for version in (1, 2, 3, 4)}


def test_reworded_requirements_are_the_same(v):
    """v4는 '실무에서 SQL을 사용한 경험'처럼 문장만 바뀌었다(A08)."""
    assert same_facts(v[2], v[4])
    assert same_facts(v[2], v[3])  # 게시일만 다른 재게시


def test_moved_requirement_is_a_change(v):
    """v1 → v2: SQL이 우대에서 필수로 옮겨 가고 마감도 바뀌었다."""
    assert not same_facts(v[1], v[2])


@pytest.mark.parametrize("key, index, text", [
    ("required", 0, "데이터 분석 경력 3년 이상"),  # 숫자가 바뀜
    ("required", 1, "Python 실무 경험"),  # 기술이 바뀜
    ("preferred", 0, "대시보드 운영 경험"),  # 한글 낱말이 바뀜
])
def test_changed_meaning_is_a_change(v, key, index, text):
    changed = copy.deepcopy(v[2])
    changed[key][index] = text
    assert not same_facts(v[2], changed)


def test_order_does_not_matter(v):
    shuffled = copy.deepcopy(v[4])
    shuffled["required"].reverse()
    assert same_facts(v[2], shuffled)


def test_deadline_change_is_a_change(v):
    changed = copy.deepcopy(v[2])
    changed["deadline"] = {"kind": "date", "value": "2026-12-31"}
    assert not same_facts(v[2], changed)
