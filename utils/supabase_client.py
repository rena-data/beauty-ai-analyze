"""Supabase 클라이언트 - 분석 통계, 관측성 로그, 전환 퍼널 추적, 리포트 스토리지."""

from __future__ import annotations

import os
from datetime import UTC, datetime, timedelta
from typing import Any

from supabase import create_client

from utils.logger import get_logger

logger = get_logger("beauty_ai.supabase")

_client: Any = None


def get_client() -> Any:
    global _client
    if _client is None:
        url = os.getenv("SUPABASE_URL")
        key = os.getenv("SUPABASE_KEY")
        if url and key:
            _client = create_client(url, key)
    return _client


def is_configured() -> bool:
    return bool(os.getenv("SUPABASE_URL") and os.getenv("SUPABASE_KEY"))


def save_analysis(result: dict[str, Any], gender: str = "") -> str | None:
    """분석 결과를 DB에 저장, 생성된 ID 반환."""
    client = get_client()
    if not client:
        return None
    try:
        row = {
            "season_type": result.get("season_type"),
            "season_detail": result.get("season_detail"),
            "confidence": result.get("confidence"),
            "undertone": result.get("undertone"),
            "season_rates": result.get("season_rates"),
            "face_analysis": result.get("face_analysis"),
            "draping_simulation": result.get("draping_simulation"),
            "best_colors": result.get("best_colors"),
            "worst_colors": result.get("worst_colors"),
            "styling": result.get("styling"),
            "one_line_conclusion": result.get("one_line_conclusion"),
            "gender": gender,
        }
        resp = client.table("analyses").insert(row).execute()
        if resp.data:
            return resp.data[0]["id"]
    except Exception as exc:
        logger.warning("supabase_save_analysis_failed", extra={"error": str(exc)})
    return None


def get_analysis(analysis_id: str) -> dict[str, Any] | None:
    """ID로 분석 결과 조회 (공유 URL용)."""
    client = get_client()
    if not client:
        return None
    try:
        resp = client.table("analyses").select("*").eq("id", analysis_id).execute()
        if resp.data:
            return resp.data[0]
    except Exception as exc:
        logger.warning(
            "supabase_get_analysis_failed",
            extra={"analysis_id": analysis_id, "error": str(exc)},
        )
    return None


def upload_report_image(analysis_id: str, image_bytes: bytes) -> str | None:
    """리포트 이미지를 Supabase Storage에 업로드, 공개 URL 반환."""
    client = get_client()
    if not client:
        return None
    try:
        path = f"reports/{analysis_id}.png"
        client.storage.from_("report-images").upload(
            path,
            image_bytes,
            file_options={"content-type": "image/png", "upsert": "true"},
        )
        res = client.storage.from_("report-images").get_public_url(path)
        client.table("analyses").update({"report_image_url": res}).eq("id", analysis_id).execute()
        return res
    except Exception as exc:
        logger.warning(
            "supabase_upload_report_image_failed",
            extra={"analysis_id": analysis_id, "error": str(exc)},
        )
        return None


def get_report_image_url(analysis_id: str) -> str | None:
    """분석 ID로 리포트 이미지 URL 조회."""
    client = get_client()
    if not client:
        return None
    try:
        resp = client.table("analyses").select("report_image_url").eq("id", analysis_id).execute()
        if resp.data and resp.data[0].get("report_image_url"):
            return resp.data[0]["report_image_url"]
    except Exception as exc:
        logger.warning(
            "supabase_get_report_image_url_failed",
            extra={"analysis_id": analysis_id, "error": str(exc)},
        )
    return None


def cleanup_old_report_images(days: int = 30) -> int:
    """N일 이상 지난 리포트 이미지를 Storage에서 삭제하고 URL을 null로 초기화."""
    client = get_client()
    if not client:
        return 0
    try:
        cutoff = (datetime.now(UTC) - timedelta(days=days)).isoformat()
        resp = (
            client.table("analyses")
            .select("id, report_image_url")
            .lt("created_at", cutoff)
            .not_.is_("report_image_url", "null")
            .execute()
        )

        if not resp.data:
            return 0

        deleted = 0
        for row in resp.data:
            path = f"reports/{row['id']}.png"
            try:
                client.storage.from_("report-images").remove([path])
            except Exception as exc:
                logger.warning(
                    "supabase_storage_remove_failed",
                    extra={"path": path, "error": str(exc)},
                )
            client.table("analyses").update({"report_image_url": None}).eq("id", row["id"]).execute()
            deleted += 1
        return deleted
    except Exception as exc:
        logger.warning("supabase_cleanup_old_reports_failed", extra={"error": str(exc)})
        return 0


def track_product_click(
    season_type: str,
    gender: str,
    brand: str,
    name: str,
    category: str = "",
    analysis_id: str | None = None,
) -> bool:
    """제품 클릭 추적 (전환 퍼널 연결용 analysis_id 포함)."""
    client = get_client()
    if not client:
        return False
    try:
        row: dict[str, Any] = {
            "season_type": season_type,
            "gender": gender,
            "product_brand": brand,
            "product_name": name,
            "product_category": category,
        }
        if analysis_id:
            row["analysis_id"] = analysis_id
        client.table("product_clicks").insert(row).execute()
        return True
    except Exception as exc:
        logger.warning("supabase_track_product_click_failed", extra={"error": str(exc)})
        return False


def track_share_event(
    analysis_id: str | None,
    channel: str,
    season_type: str = "",
) -> bool:
    """SNS 공유 이벤트 추적."""
    client = get_client()
    if not client:
        return False
    try:
        row: dict[str, Any] = {
            "channel": channel,
            "season_type": season_type,
        }
        if analysis_id:
            row["analysis_id"] = analysis_id
        client.table("share_events").insert(row).execute()
        return True
    except Exception as exc:
        logger.warning("supabase_track_share_event_failed", extra={"error": str(exc)})
        return False


def _is_missing_prompt_version_column_error(exc: Exception) -> bool:
    """Return True when DB error indicates `prompt_version` column does not exist yet."""
    msg = str(exc).lower()
    if "prompt_version" not in msg:
        return False
    return any(
        token in msg
        for token in ("column", "schema", "pgrst204", "42703", "does not exist", "could not find")
    )


def log_ai_call(metrics: dict[str, Any]) -> bool:
    """AI 호출 관측성 로그 기록 (BackgroundTasks 비동기 실행용)."""
    client = get_client()
    if not client:
        return False
    prompt_version = (
        str(metrics.get("prompt_version") or "").strip()
        or os.getenv("BEAUTY_PROMPT_VERSION", "").strip()
        or "v2.1"
    )
    row: dict[str, Any] = {
        "endpoint": metrics.get("endpoint", "unknown"),
        "model_used": metrics.get("model_used"),
        "model_index": metrics.get("model_index", -1),
        "key_slot": metrics.get("key_slot", 0),
        "attempts": metrics.get("attempts", 0),
        "latency_ms": metrics.get("latency_ms", 0),
        "status": metrics.get("status", "error"),
        "error_type": metrics.get("error_type"),
        "prompt_version": prompt_version,
    }
    try:
        client.table("ai_call_logs").insert(row).execute()
        return True
    except Exception as exc:
        if _is_missing_prompt_version_column_error(exc):
            fallback_row = {k: v for k, v in row.items() if k != "prompt_version"}
            try:
                client.table("ai_call_logs").insert(fallback_row).execute()
                logger.info(
                    "supabase_log_ai_call_fallback_without_prompt_version",
                    extra={"prompt_version": prompt_version},
                )
                return True
            except Exception as fallback_exc:
                logger.warning("supabase_log_ai_call_failed", extra={"error": str(fallback_exc)})
                return False
        logger.warning("supabase_log_ai_call_failed", extra={"error": str(exc)})
        return False


def get_today_analysis_count() -> int | None:
    """UTC 기준 오늘 누적 분석 건수 조회 (선택적 일일 한도 훅용)."""
    client = get_client()
    if not client:
        return None
    try:
        today_start = datetime.now(UTC).replace(
            hour=0, minute=0, second=0, microsecond=0
        ).isoformat()
        resp = (
            client.table("analyses")
            .select("id", count="exact")
            .gte("created_at", today_start)
            .execute()
        )
        if getattr(resp, "count", None) is not None:
            return int(resp.count)
        return len(resp.data or [])
    except Exception as exc:
        logger.warning("supabase_today_count_failed", extra={"error": str(exc)})
        return None


def get_observability_metrics(days: int = 14) -> dict[str, Any]:
    """운영자 관측성 대시보드용 뷰 메트릭 조회.

    `v_ai_daily_health`, `v_ai_model_stats`, `v_conversion_funnel` 뷰를 조회하며
    Supabase 미설정 또는 개별 뷰 조회 실패 시 경고 로그를 남기고 빈 리스트 기본값을 반환한다.
    """
    safe_days = max(1, min(int(days), 90))
    metrics: dict[str, Any] = {
        "configured": False,
        "days": safe_days,
        "daily_health": [],
        "model_stats": [],
        "conversion_funnel": [],
    }
    client = get_client()
    if not client:
        return metrics

    metrics["configured"] = True
    views = (
        ("daily_health", "v_ai_daily_health", safe_days),
        ("model_stats", "v_ai_model_stats", 20),
        ("conversion_funnel", "v_conversion_funnel", safe_days),
    )
    for key, view_name, limit in views:
        try:
            resp = client.table(view_name).select("*").limit(limit).execute()
            metrics[key] = list(resp.data or [])
        except Exception as exc:
            logger.warning(
                "supabase_observability_query_failed",
                extra={"view": view_name, "error": str(exc)},
            )
            metrics[key] = []

    return metrics


def get_recent_product_clicks(
    days: int = 14,
    page_size: int = 1000,
    max_pages: int = 50,
) -> list[dict[str, Any]]:
    """최근 N일간 제품 클릭 이벤트를 페이지네이션으로 전량 조회 (Admin CTR 분석용).

    Supabase 미설정 또는 조회 실패 시 경고 로그를 남기고 현재까지 조회된 결과(또는 빈 리스트)를 반환한다.
    """
    client = get_client()
    if not client:
        return []
    safe_days = max(1, min(int(days), 90))
    safe_page_size = max(1, min(int(page_size), 1000))
    safe_max_pages = max(1, min(int(max_pages), 200))
    since = (datetime.now(UTC) - timedelta(days=safe_days)).isoformat()

    rows: list[dict[str, Any]] = []
    try:
        for page in range(safe_max_pages):
            offset = page * safe_page_size
            resp = (
                client.table("product_clicks")
                .select(
                    "analysis_id, season_type, gender, product_brand, product_name, product_category, clicked_at"
                )
                .gte("clicked_at", since)
                .order("id")
                .range(offset, offset + safe_page_size - 1)
                .execute()
            )
            batch = list(resp.data or [])
            rows.extend(batch)
            if len(batch) < safe_page_size:
                break
        else:
            logger.warning(
                "supabase_recent_product_clicks_truncated",
                extra={"days": safe_days, "fetched": len(rows), "max_pages": safe_max_pages},
            )
        return rows
    except Exception as exc:
        logger.warning("supabase_recent_product_clicks_failed", extra={"error": str(exc)})
        return []
