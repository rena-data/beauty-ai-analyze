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

    def limit(self, count: int) -> _FakeQuery:
        self._sink.append(("limit", count))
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


def test_get_observability_metrics_unconfigured(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(sb, "get_client", lambda: None)
    metrics = sb.get_observability_metrics(days=14)
    assert metrics == {
        "configured": False,
        "days": 14,
        "daily_health": [],
        "model_stats": [],
        "conversion_funnel": [],
    }
    assert sb.get_observability_metrics(days=0)["days"] == 1
    assert sb.get_observability_metrics(days=500)["days"] == 90


def test_get_observability_metrics_queries_views_and_handles_partial_failure(
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    class _ViewClient:
        def __init__(self, responses: dict[str, Any], failing: set[str] | None = None) -> None:
            self.ops: list[tuple[str, Any]] = []
            self._responses = responses
            self._failing = failing or set()

        def table(self, name: str) -> _FakeQuery:
            self.ops.append(("table", name))
            return _FakeQuery(
                self.ops,
                data=self._responses.get(name, []),
                fail=name in self._failing,
            )

    full_client = _ViewClient(
        {
            "v_ai_daily_health": [{"date": "2026-12-22", "total_calls": 10, "success_rate_pct": 90.0}],
            "v_ai_model_stats": [{"model_used": "gemini-2.5-flash", "total_calls": 10, "error_calls": 1}],
            "v_conversion_funnel": [{"date": "2026-12-22", "analyses_count": 8, "ctr_pct": 25.0}],
        }
    )
    monkeypatch.setattr(sb, "get_client", lambda: full_client)
    res = sb.get_observability_metrics(days=7)
    assert res["configured"] is True
    assert res["days"] == 7
    assert len(res["daily_health"]) == 1
    assert len(res["model_stats"]) == 1
    assert len(res["conversion_funnel"]) == 1
    assert [val for op, val in full_client.ops if op == "table"] == [
        "v_ai_daily_health",
        "v_ai_model_stats",
        "v_conversion_funnel",
    ]

    partial_client = _ViewClient(
        {"v_ai_daily_health": [{"date": "2026-12-22", "total_calls": 5}]},
        failing={"v_ai_model_stats", "v_conversion_funnel"},
    )
    monkeypatch.setattr(sb, "get_client", lambda: partial_client)
    prev_prop = sb.logger.propagate
    sb.logger.propagate = True
    try:
        with caplog.at_level(logging.WARNING, logger="beauty_ai.supabase"):
            partial = sb.get_observability_metrics(days=14)
    finally:
        sb.logger.propagate = prev_prop

    assert partial["configured"] is True
    assert len(partial["daily_health"]) == 1
    assert partial["model_stats"] == []
    assert partial["conversion_funnel"] == []
    assert len(caplog.records) >= 2
