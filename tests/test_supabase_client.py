"""Unit tests for utils.supabase_client (observability logs, funnel tracking, warning logs)."""

from __future__ import annotations

import logging
from types import SimpleNamespace
from typing import Any

import pytest

import utils.supabase_client as sb


class _FakeQuery:
    def __init__(self, sink: list[tuple[str, Any]], data: Any = None, count: int | None = None, fail: bool = False) -> None:
        self._sink = sink
        self._data = data
        self._count = count
        self._fail = fail

    def insert(self, row: dict[str, Any]) -> _FakeQuery:
        self._sink.append(("insert", row))
        return self

    def select(self, *args: Any, **kwargs: Any) -> _FakeQuery:
        self._sink.append(("select", args))
        return self

    def update(self, row: dict[str, Any]) -> _FakeQuery:
        self._sink.append(("update", row))
        return self

    def eq(self, col: str, val: Any) -> _FakeQuery:
        self._sink.append(("eq", (col, val)))
        return self

    def lt(self, col: str, val: Any) -> _FakeQuery:
        self._sink.append(("lt", (col, val)))
        return self

    def gte(self, col: str, val: Any) -> _FakeQuery:
        self._sink.append(("gte", (col, val)))
        return self

    @property
    def not_(self) -> _FakeQuery:
        return self

    def is_(self, col: str, val: Any) -> _FakeQuery:
        self._sink.append(("is", (col, val)))
        return self

    def execute(self) -> Any:
        if self._fail:
            raise RuntimeError("db unavailable")
        return SimpleNamespace(data=self._data, count=self._count)


class _FakeClient:
    def __init__(self, data: Any = None, count: int | None = None, fail: bool = False) -> None:
        self.ops: list[tuple[str, Any]] = []
        self._data = data
        self._count = count
        self._fail = fail

    def table(self, name: str) -> _FakeQuery:
        self.ops.append(("table", name))
        return _FakeQuery(self.ops, data=self._data, count=self._count, fail=self._fail)


def test_log_ai_call_and_track_share_event(monkeypatch: pytest.MonkeyPatch) -> None:
    fake = _FakeClient(data=[{"id": 1}])
    monkeypatch.setattr(sb, "get_client", lambda: fake)

    assert sb.log_ai_call({"endpoint": "analyze", "model_used": "gemini-2.5-flash", "status": "success"}) is True
    assert sb.track_share_event("11111111-1111-1111-1111-111111111111", "kakao", "spring_warm") is True
    assert sb.track_product_click("spring_warm", "female", "롬앤", "틴트", "립", analysis_id="11111111-1111-1111-1111-111111111111") is True

    tables = [val for op, val in fake.ops if op == "table"]
    assert tables == ["ai_call_logs", "share_events", "product_clicks"]


def test_supabase_errors_log_warning_instead_of_silent_pass(
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    fake = _FakeClient(fail=True)
    monkeypatch.setattr(sb, "get_client", lambda: fake)

    # Temporarily allow propagation so caplog captures structured warning
    prev_prop = sb.logger.propagate
    sb.logger.propagate = True
    try:
        with caplog.at_level(logging.WARNING, logger="beauty_ai.supabase"):
            assert sb.save_analysis({"season_type": "spring_warm"}, gender="female") is None
            assert sb.log_ai_call({"endpoint": "analyze", "status": "error"}) is False
            assert sb.track_share_event(None, "copy") is False
            assert sb.get_today_analysis_count() is None
    finally:
        sb.logger.propagate = prev_prop

    assert len(caplog.records) >= 4


def test_get_today_analysis_count(monkeypatch: pytest.MonkeyPatch) -> None:
    fake = _FakeClient(data=[], count=42)
    monkeypatch.setattr(sb, "get_client", lambda: fake)
    assert sb.get_today_analysis_count() == 42
