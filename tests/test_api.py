"""API integration tests for backend.main (fully mocked AI & Supabase)."""

from __future__ import annotations

import base64
import uuid

import pytest
from fastapi.testclient import TestClient

import backend.main as main_mod
from analyzer.gemini_client import CallMetrics, DomainValidationError, GeminiClientError
from tests.conftest import (
    make_image_bytes,
    make_valid_color_payload,
    make_valid_fashion_payload,
)


def test_health_endpoint(api_client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("GOOGLE_API_KEY", "k1")
    monkeypatch.setenv("GOOGLE_API_KEY_BACKUP", "k2")
    monkeypatch.delenv("SUPABASE_URL", raising=False)

    resp = api_client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["gemini_keys_configured"] == 2
    assert body["supabase_configured"] is False
    assert len(body["model_chain"]) == 4


def test_head_and_get_index(api_client: TestClient) -> None:
    assert api_client.head("/").status_code == 200
    resp = api_client.get("/")
    assert resp.status_code == 200
    assert "text/html" in resp.headers["content-type"]


def test_index_share_escapes_og_tags_and_validates_uuid(
    api_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    share_id = str(uuid.uuid4())
    monkeypatch.setattr(
        main_mod,
        "get_analysis",
        lambda aid: {
            "id": aid,
            "season_detail": '봄 웜"><script>alert(1)</script>',
            "one_line_conclusion": '결론 "테스트" <img src=x>',
            "report_image_url": 'https://cdn.example.com/a.png" onclick="evil()',
        },
    )

    resp = api_client.get(f"/?share={share_id}")
    assert resp.status_code == 200
    assert "<script>alert(1)</script>" not in resp.text
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in resp.text
    assert 'onclick="evil()' not in resp.text

    # Invalid UUID share parameter should NOT query DB or inject tags
    called = False

    def _should_not_call(_: str):
        nonlocal called
        called = True
        return None

    monkeypatch.setattr(main_mod, "get_analysis", _should_not_call)
    resp_invalid = api_client.get("/?share=not-a-uuid")
    assert resp_invalid.status_code == 200
    assert called is False


def test_api_analyze_success_logs_metrics_and_passes_gender(
    api_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    logged_calls: list[dict] = []
    saved_args: list[tuple[dict, str]] = []
    share_uuid = str(uuid.uuid4())

    def _fake_analyze(_img):
        return (
            make_valid_color_payload(),
            CallMetrics(endpoint="analyze", model_used="gemini-2.5-flash", model_index=0, attempts=1, latency_ms=120, status="success"),
        )

    def _fake_save(res, gender=""):
        saved_args.append((res, gender))
        return share_uuid

    monkeypatch.setattr(main_mod, "analyze_image_with_metrics", _fake_analyze)
    monkeypatch.setattr(main_mod, "save_analysis", _fake_save)
    monkeypatch.setattr(main_mod, "log_ai_call", lambda m: logged_calls.append(m))

    resp = api_client.post(
        "/api/analyze",
        files={"file": ("face.png", make_image_bytes(), "image/png")},
        data={"gender": "female"},
    )

    assert resp.status_code == 200
    data = resp.json()
    assert data["season_type"] == "spring_warm"
    assert data["share_id"] == share_uuid
    assert "image_quality" in data
    assert data["image_quality"]["is_acceptable"] is True
    assert saved_args[0][1] == "female"
    assert len(logged_calls) == 1
    assert logged_calls[0]["status"] == "success"


def test_api_analyze_rejects_corrupted_image_and_invalid_gender(api_client: TestClient) -> None:
    resp_corrupt = api_client.post(
        "/api/analyze",
        files={"file": ("broken.png", b"not-a-real-image", "image/png")},
    )
    assert resp_corrupt.status_code == 400
    assert "손상된 이미지" in resp_corrupt.json()["detail"]

    resp_gender = api_client.post(
        "/api/analyze",
        files={"file": ("face.png", make_image_bytes(), "image/png")},
        data={"gender": "../../etc/passwd"},
    )
    assert resp_gender.status_code == 400


def test_api_analyze_no_face_returns_422_and_quota_returns_429(
    api_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    logged_calls: list[dict] = []

    def _no_face(_img):
        err = DomainValidationError("사진에서 얼굴을 인식하지 못했습니다.")
        err.metrics = CallMetrics(endpoint="analyze", status="domain_error", error_type="no_face")  # type: ignore[attr-defined]
        raise err

    monkeypatch.setattr(main_mod, "analyze_image_with_metrics", _no_face)
    monkeypatch.setattr(main_mod, "log_ai_call", lambda m: logged_calls.append(m))

    resp = api_client.post(
        "/api/analyze",
        files={"file": ("face.png", make_image_bytes(), "image/png")},
    )
    assert resp.status_code == 422
    assert len(logged_calls) == 1
    assert logged_calls[0]["status"] == "domain_error"
    assert logged_calls[0]["error_type"] == "no_face"

    def _quota_err(_img):
        raise GeminiClientError(
            "429 RESOURCE_EXHAUSTED",
            metrics=CallMetrics(endpoint="analyze", status="error", error_type="QuotaError"),
        )

    monkeypatch.setattr(main_mod, "analyze_image_with_metrics", _quota_err)
    resp_429 = api_client.post(
        "/api/analyze",
        files={"file": ("face.png", make_image_bytes(), "image/png")},
    )
    assert resp_429.status_code == 429
    assert len(logged_calls) == 2
    assert logged_calls[1]["status"] == "error"
    assert logged_calls[1]["error_type"] == "QuotaError"

    def _unavailable_err(_img):
        raise GeminiClientError(
            "503 UNAVAILABLE",
            metrics=CallMetrics(endpoint="analyze", status="error", error_type="ServiceUnavailable"),
        )

    monkeypatch.setattr(main_mod, "analyze_image_with_metrics", _unavailable_err)
    resp_503 = api_client.post(
        "/api/analyze",
        files={"file": ("face.png", make_image_bytes(), "image/png")},
    )
    assert resp_503.status_code == 503
    assert len(logged_calls) == 3
    assert logged_calls[2]["error_type"] == "ServiceUnavailable"

    # Logging failure must never mask the HTTPException
    def _broken_logger(_m):
        raise RuntimeError("supabase unreachable")

    monkeypatch.setattr(main_mod, "log_ai_call", _broken_logger)
    resp_503_safe = api_client.post(
        "/api/analyze",
        files={"file": ("face.png", make_image_bytes(), "image/png")},
    )
    assert resp_503_safe.status_code == 503


def test_api_fashion_match_error_logs_metrics_before_http_exception(
    api_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    logged_calls: list[dict] = []
    monkeypatch.setattr(main_mod, "log_ai_call", lambda m: logged_calls.append(m))

    def _no_fashion(_img, _season):
        err = DomainValidationError("옷이나 패션 아이템을 인식하지 못했습니다.")
        err.metrics = CallMetrics(endpoint="fashion-match", status="domain_error", error_type="no_fashion")  # type: ignore[attr-defined]
        raise err

    monkeypatch.setattr(main_mod, "match_fashion_with_metrics", _no_fashion)
    resp_422 = api_client.post(
        "/api/fashion-match",
        files={"file": ("shirt.png", make_image_bytes(), "image/png")},
        data={"season_type": "spring_warm"},
    )
    assert resp_422.status_code == 422
    assert len(logged_calls) == 1
    assert logged_calls[0]["endpoint"] == "fashion-match"
    assert logged_calls[0]["status"] == "domain_error"

    def _service_err(_img, _season):
        raise GeminiClientError(
            "503 UNAVAILABLE",
            metrics=CallMetrics(endpoint="fashion-match", status="error", error_type="ServiceUnavailable"),
        )

    monkeypatch.setattr(main_mod, "match_fashion_with_metrics", _service_err)
    resp_503 = api_client.post(
        "/api/fashion-match",
        files={"file": ("shirt.png", make_image_bytes(), "image/png")},
        data={"season_type": "spring_warm"},
    )
    assert resp_503.status_code == 503
    assert len(logged_calls) == 2
    assert logged_calls[1]["status"] == "error"
    assert logged_calls[1]["error_type"] == "ServiceUnavailable"

    # Logging failure must never mask the HTTPException
    def _broken_logger(_m):
        raise RuntimeError("supabase down")

    monkeypatch.setattr(main_mod, "log_ai_call", _broken_logger)
    resp_503_safe = api_client.post(
        "/api/fashion-match",
        files={"file": ("shirt.png", make_image_bytes(), "image/png")},
        data={"season_type": "spring_warm"},
    )
    assert resp_503_safe.status_code == 503


def test_api_fashion_match_success_and_validation(
    api_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        main_mod,
        "match_fashion_with_metrics",
        lambda _img, _season: (
            make_valid_fashion_payload(),
            CallMetrics(endpoint="fashion-match", model_used="gemini-2.5-flash", model_index=0, attempts=1, status="success"),
        ),
    )
    monkeypatch.setattr(main_mod, "log_ai_call", lambda _: True)

    resp = api_client.post(
        "/api/fashion-match",
        files={"file": ("shirt.png", make_image_bytes(), "image/png")},
        data={"season_type": "spring_warm"},
    )
    assert resp.status_code == 200
    assert resp.json()["match_grade"] == "S"

    resp_bad = api_client.post(
        "/api/fashion-match",
        files={"file": ("shirt.png", make_image_bytes(), "image/png")},
        data={"season_type": "invalid_season"},
    )
    assert resp_bad.status_code == 400


def test_upload_report_image_validates_uuid_magic_bytes_and_size(
    api_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    valid_id = str(uuid.uuid4())
    png_bytes = make_image_bytes(size=(64, 64), fmt="PNG")
    png_b64 = "data:image/png;base64," + base64.b64encode(png_bytes).decode("ascii")

    monkeypatch.setattr(
        main_mod,
        "upload_report_image",
        lambda aid, _b: f"https://storage.example.com/reports/{aid}.png",
    )

    ok_resp = api_client.post(
        "/api/upload-report-image",
        json={"analysis_id": valid_id, "image_data": png_b64},
    )
    assert ok_resp.status_code == 200
    assert ok_resp.json()["ok"] is True

    # Invalid UUID
    assert (
        api_client.post(
            "/api/upload-report-image",
            json={"analysis_id": "../evil", "image_data": png_b64},
        ).status_code
        == 400
    )

    # Non-PNG magic bytes (JPEG masquerading)
    jpg_b64 = base64.b64encode(make_image_bytes(size=(64, 64), fmt="JPEG")).decode("ascii")
    resp_non_png = api_client.post(
        "/api/upload-report-image",
        json={"analysis_id": valid_id, "image_data": jpg_b64},
    )
    assert resp_non_png.status_code == 400
    assert "PNG" in resp_non_png.json()["detail"]

    # Exceeds 5MB limit
    huge_png = b"\x89PNG\r\n\x1a\n" + (b"\x00" * (5 * 1024 * 1024 + 10))
    huge_b64 = base64.b64encode(huge_png).decode("ascii")
    resp_huge = api_client.post(
        "/api/upload-report-image",
        json={"analysis_id": valid_id, "image_data": huge_b64},
    )
    assert resp_huge.status_code == 400
    assert "5MB" in resp_huge.json()["detail"]


def test_track_click_and_track_share_endpoints(
    api_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    clicks: list[dict] = []
    shares: list[dict] = []
    aid = str(uuid.uuid4())

    monkeypatch.setattr(main_mod, "track_product_click", lambda **kw: clicks.append(kw))
    monkeypatch.setattr(main_mod, "track_share_event", lambda **kw: shares.append(kw))

    r_click = api_client.post(
        "/api/track-click",
        json={
            "analysis_id": aid,
            "season_type": "spring_warm",
            "gender": "female",
            "brand": "롬앤",
            "name": "더쥬시래스팅틴트",
            "category": "립",
        },
    )
    assert r_click.status_code == 200
    assert clicks[0]["analysis_id"] == aid

    r_share = api_client.post(
        "/api/track-share",
        json={"analysis_id": aid, "channel": "kakao", "season_type": "spring_warm"},
    )
    assert r_share.status_code == 200
    assert shares[0]["channel"] == "kakao"
    assert shares[0]["analysis_id"] == aid

    # Invalid share channel
    assert (
        api_client.post("/api/track-share", json={"channel": "unknown"}).status_code == 400
    )


def test_products_quiz_palettes_and_cleanup_endpoints(
    api_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    assert api_client.get("/api/products/spring_warm?gender=female").status_code == 200
    assert api_client.get("/api/products/spring_warm?gender=../secrets").status_code == 400
    assert api_client.get("/api/products/invalid").status_code == 400

    quiz_resp = api_client.get("/api/quiz?count=3")
    assert quiz_resp.status_code == 200
    assert len(quiz_resp.json()["questions"]) == 3

    assert api_client.get("/api/palettes/spring_warm").status_code == 200
    assert api_client.get("/api/palettes/invalid").status_code == 400

    monkeypatch.setenv("CLEANUP_SECRET", "top-secret")
    monkeypatch.setattr(main_mod, "cleanup_old_report_images", lambda days: 4)
    assert api_client.get("/api/cleanup-reports?key=wrong").status_code == 403
    ok_cleanup = api_client.get("/api/cleanup-reports?key=top-secret&days=30")
    assert ok_cleanup.status_code == 200
    assert ok_cleanup.json() == {"deleted": 4}


def test_rate_limit_returns_429_with_retry_after_header(
    api_client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(main_mod, "track_share_event", lambda **_: True)
    for _ in range(30):
        resp = api_client.post("/api/track-share", json={"channel": "copy"})
        assert resp.status_code == 200

    blocked = api_client.post("/api/track-share", json={"channel": "copy"})
    assert blocked.status_code == 429
    assert "retry-after" in {k.lower() for k in blocked.headers}
