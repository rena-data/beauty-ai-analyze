"""Unit and API tests for A/B prompt version tagging, admin period/CSV UI, and mobile sticky CTA."""

from __future__ import annotations

from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient

import utils.supabase_client as sb
from analyzer.gemini_client import (
    DEFAULT_PROMPT_VERSION,
    PROMPT_VERSION,
    CallMetrics,
    get_prompt_version,
)

ROOT = Path(__file__).resolve().parent.parent


class TestPromptVersionTagging:
    def test_default_prompt_version_and_env_override(
        self,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        monkeypatch.delenv("BEAUTY_PROMPT_VERSION", raising=False)
        assert DEFAULT_PROMPT_VERSION == "v2.1"
        assert PROMPT_VERSION == "v2.1"
        assert get_prompt_version() == "v2.1"

        default_metrics = CallMetrics(endpoint="analyze", status="success")
        assert default_metrics.prompt_version == "v2.1"
        assert default_metrics.to_dict()["prompt_version"] == "v2.1"

        monkeypatch.setenv("BEAUTY_PROMPT_VERSION", "v2.2-exp-a")
        assert get_prompt_version() == "v2.2-exp-a"
        exp_metrics = CallMetrics(endpoint="analyze", status="success")
        assert exp_metrics.prompt_version == "v2.2-exp-a"
        assert exp_metrics.to_dict()["prompt_version"] == "v2.2-exp-a"

    def test_health_endpoint_includes_prompt_version(
        self,
        api_client: TestClient,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        monkeypatch.delenv("BEAUTY_PROMPT_VERSION", raising=False)
        resp = api_client.get("/health")
        assert resp.status_code == 200
        assert resp.json()["prompt_version"] == "v2.1"

        monkeypatch.setenv("BEAUTY_PROMPT_VERSION", "v2.3-canary")
        resp_override = api_client.get("/health")
        assert resp_override.status_code == 200
        assert resp_override.json()["prompt_version"] == "v2.3-canary"

    def test_log_ai_call_sends_prompt_version_and_handles_missing_column(
        self,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        inserted_rows: list[dict[str, Any]] = []

        class _Query:
            def __init__(self, reject_prompt_version: bool = False) -> None:
                self._reject = reject_prompt_version
                self._row: dict[str, Any] = {}

            def insert(self, row: dict[str, Any]) -> _Query:
                self._row = dict(row)
                return self

            def execute(self) -> Any:
                if self._reject and "prompt_version" in self._row:
                    raise RuntimeError(
                        "PGRST204: Could not find the 'prompt_version' column of 'ai_call_logs' in the schema cache"
                    )
                inserted_rows.append(self._row)
                return SimpleNamespace(data=[{"id": 1}])

        class _Client:
            def __init__(self, reject_prompt_version: bool = False) -> None:
                self._reject = reject_prompt_version

            def table(self, name: str) -> _Query:
                assert name == "ai_call_logs"
                return _Query(reject_prompt_version=self._reject)

        # Case 1: Schema supports prompt_version
        monkeypatch.setattr(sb, "get_client", lambda: _Client(reject_prompt_version=False))
        ok = sb.log_ai_call(
            {
                "endpoint": "analyze",
                "model_used": "gemini-2.5-flash",
                "status": "success",
                "prompt_version": "v2.2-b",
            }
        )
        assert ok is True
        assert len(inserted_rows) == 1
        assert inserted_rows[0]["prompt_version"] == "v2.2-b"

        # Case 2: Legacy DB schema lacks prompt_version column -> graceful retry without column
        inserted_rows.clear()
        monkeypatch.setattr(sb, "get_client", lambda: _Client(reject_prompt_version=True))
        ok_legacy = sb.log_ai_call(
            {
                "endpoint": "analyze",
                "model_used": "gemini-2.5-flash",
                "status": "success",
                "prompt_version": "v2.2-b",
            }
        )
        assert ok_legacy is True
        assert len(inserted_rows) == 1
        assert "prompt_version" not in inserted_rows[0]
        assert inserted_rows[0]["endpoint"] == "analyze"


class TestAdminPeriodSelectorAndCsvExport:
    def test_admin_page_contains_period_toggles_and_csv_export(
        self,
        api_client: TestClient,
    ) -> None:
        resp = api_client.get("/admin")
        assert resp.status_code == 200
        body = resp.text

        # Period toggle buttons (7일 / 14일 / 30일)
        assert 'id="period-toggle"' in body
        assert 'data-days="7"' in body
        assert 'data-days="14"' in body
        assert 'data-days="30"' in body
        assert ">7일<" in body
        assert ">14일<" in body
        assert ">30일<" in body

        # CSV export button & formula-injection escaping
        assert 'id="export-csv-btn"' in body
        assert "⬇️ CSV 내보내기" in body
        assert "escapeCsvCell" in body
        assert "[=+-@" in body or "/^[=+\\-@\\t\\r]/" in body
        assert "[Daily AI Health]" in body
        assert "[Top Clicked Products]" in body
        assert "innerHTML" not in body

        # Stale-response & AbortController race-condition guard
        assert "activeRequestId" in body
        assert "reqId !== activeRequestId" in body
        assert "reqId === activeRequestId" in body
        assert "AbortController" in body
        assert "AbortError" in body


class TestMobileStickyCtaBar:
    def test_index_css_and_js_wire_mobile_sticky_cta(
        self,
        api_client: TestClient,
    ) -> None:
        resp = api_client.get("/")
        assert resp.status_code == 200
        html_body = resp.text

        assert 'id="mobile-sticky-cta"' in html_body
        assert 'id="mobile-cta-story-btn"' in html_body
        assert 'id="mobile-cta-fashion-btn"' in html_body
        assert 'id="mobile-cta-share-btn"' in html_body
        assert "📱 9:16 카드 저장" in html_body
        assert "👗 옷 매칭" in html_body
        assert "🔗 결과 공유" in html_body

        css_text = (ROOT / "frontend" / "css" / "style.css").read_text(encoding="utf-8")
        assert ".mobile-sticky-cta" in css_text
        assert "body.has-mobile-cta" in css_text

        js_text = (ROOT / "frontend" / "js" / "app.js").read_text(encoding="utf-8")
        assert "#mobile-cta-story-btn" in js_text
        assert "#mobile-cta-fashion-btn" in js_text
        assert "#mobile-cta-share-btn" in js_text
        assert "saveOrShareExecutiveSummary" in js_text
        assert 'switchToTab("fashion-match")' in js_text
        assert "openShareModal" in js_text
        assert "setMobileStickyCtaVisible" in js_text
