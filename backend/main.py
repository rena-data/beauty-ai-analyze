"""Beauty AI Analyze - FastAPI Backend."""

from __future__ import annotations

import asyncio
import base64
import hmac
import html
import io
import json
import os
import random
import sys
import uuid
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any

import httpx
from dotenv import load_dotenv
from fastapi import BackgroundTasks, FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, UnidentifiedImageError

# Project root
ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
load_dotenv(ROOT / ".env")

from analyzer.color_analyzer import analyze_image_with_metrics  # noqa: E402
from analyzer.fashion_matcher import match_fashion_with_metrics  # noqa: E402
from analyzer.gemini_client import (  # noqa: E402
    MODEL_CHAIN,
    DomainValidationError,
    GeminiClientError,
    KeyRotator,
    get_prompt_version,
)
from analyzer.schemas import VALID_SEASONS  # noqa: E402
from utils.affiliate import (  # noqa: E402
    COUPANG_PARTNER_BASE_URL,
    SUPPORTED_AFFILIATE_STORES,
    AffiliateClickStore,
    build_affiliate_url,
    build_store_affiliate_url,
    enrich_product_catalog,
    summarize_click_ctr,
)
from utils.billing import (  # noqa: E402
    get_pricing_catalog,
    verify_stylebook_unlock,
)
from utils.ctr_reranker import (  # noqa: E402
    ClickCountCache,
    aggregate_click_counts,
    attach_stable_product_ids,
    rerank_products_by_ctr,
)
from utils.image_utils import assess_image_quality, resize_for_analysis  # noqa: E402
from utils.logger import get_logger  # noqa: E402
from utils.product_media import (  # noqa: E402
    enrich_catalog_media,
    is_naver_shopping_configured,
)
from utils.rate_limiter import RateLimiter, check_daily_limit, get_client_ip  # noqa: E402
from utils.supabase_client import (  # noqa: E402
    cleanup_old_report_images,
    get_analysis,
    get_observability_metrics,
    get_recent_product_clicks,
    get_today_analysis_count,
    log_ai_call,
    save_analysis,
    track_product_click,
    track_share_event,
    upload_report_image,
)
from utils.supabase_client import is_configured as supabase_is_configured  # noqa: E402
from utils.virtual_fitting import (  # noqa: E402
    evaluate_virtual_fitting,
    get_presets_payload,
    recommend_body_preset,
    run_virtual_tryon,
)

logger = get_logger("beauty_ai.api")

app = FastAPI(title="Beauty AI Analyze API")

# --- CORS: 허용 도메인 제한 ---
ALLOWED_ORIGINS = [
    "https://beauty-ai-analyze.onrender.com",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST", "HEAD", "OPTIONS"],
    allow_headers=["Content-Type", "X-Admin-Key"],
)

VALID_GENDERS = frozenset({"", "female", "male"})
VALID_SHARE_CHANNELS = frozenset({"kakao", "threads", "x", "facebook", "copy"})
VALID_IMAGE_CONTENT_TYPES = frozenset({"image/jpeg", "image/png", "image/webp"})
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_REPORT_IMAGE_BYTES = 5 * 1024 * 1024
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"

_limiter = RateLimiter()
_click_count_cache = ClickCountCache(ttl_seconds=300.0)
_affiliate_click_store = AffiliateClickStore(max_events=5000)


async def _get_cached_season_click_counts(season_type: str) -> dict[str, int]:
    """Return cached per-season click counts, refreshing from Supabase on TTL miss."""
    if not supabase_is_configured():
        return {}
    cached = _click_count_cache.get(season_type)
    if cached is not None:
        return cached
    try:
        click_rows = await asyncio.to_thread(get_recent_product_clicks, 30)
        for s_key in VALID_SEASONS:
            _click_count_cache.set(
                s_key,
                aggregate_click_counts(click_rows, season_type=s_key),
            )
        return _click_count_cache.get(season_type) or {}
    except Exception as exc:
        logger.warning("ctr_rerank_click_fetch_failed", extra={"error": str(exc)})
        return {}


def _is_valid_uuid(value: str) -> bool:
    try:
        uuid.UUID(value)
        return True
    except (ValueError, AttributeError, TypeError):
        return False


def _validate_gender(gender: str) -> str:
    cleaned = (gender or "").strip().lower()
    if cleaned not in VALID_GENDERS:
        raise HTTPException(status_code=400, detail=f"잘못된 성별 값입니다: {gender}")
    return cleaned


def _open_uploaded_image(contents: bytes) -> Image.Image:
    try:
        image = Image.open(io.BytesIO(contents))
        image.load()
        return image
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        logger.warning("invalid_uploaded_image", extra={"error": str(exc)})
        raise HTTPException(
            status_code=400,
            detail="유효하지 않거나 손상된 이미지 파일입니다.",
        ) from exc


def _check_rate_limit(
    request: Request,
    endpoint: str,
    max_requests: int,
    window_seconds: int,
) -> None:
    ip = get_client_ip(request)
    key = f"{ip}:{endpoint}"
    decision = _limiter.check(key, max_requests, window_seconds)
    if not decision.allowed:
        raise HTTPException(
            status_code=429,
            detail="요청이 너무 많습니다. 잠시 후 다시 시도해주세요.",
            headers={"Retry-After": str(decision.retry_after)},
        )


def _prepare_image_sync(contents: bytes) -> tuple[Image.Image, dict[str, Any]]:
    image = _open_uploaded_image(contents)
    quality = assess_image_quality(image)
    resized = resize_for_analysis(image)
    return resized, quality.model_dump()


async def _log_ai_call_safe(metrics: Any) -> None:
    """Persist AI call metrics before raising HTTPException.

    FastAPI drops injected BackgroundTasks when an endpoint raises HTTPException,
    so error/rejection telemetry must be awaited safely before raising.
    """
    if metrics is None:
        return
    try:
        payload = metrics.to_dict() if hasattr(metrics, "to_dict") else dict(metrics)
        await asyncio.to_thread(log_ai_call, payload)
    except Exception as exc:
        logger.warning("ai_call_log_failed", extra={"error": str(exc)})


# Serve frontend
FRONTEND = ROOT / "frontend"
if FRONTEND.exists():
    app.mount("/static", StaticFiles(directory=str(FRONTEND)), name="static")


@app.get("/health")
async def health() -> dict[str, Any]:
    """서비스 상태 및 핵심 의존성 구성 여부 확인."""
    rotator = KeyRotator()
    return {
        "status": "ok",
        "gemini_keys_configured": rotator.key_count(),
        "supabase_configured": supabase_is_configured(),
        "model_chain": MODEL_CHAIN,
        "prompt_version": get_prompt_version(),
    }


@app.head("/")
async def head_index() -> HTMLResponse:
    """UptimeRobot 등 헬스체크용 HEAD 요청 허용."""
    return HTMLResponse("")


@app.get("/")
async def index(share: str = ""):
    if not share or not _is_valid_uuid(share):
        return FileResponse(str(FRONTEND / "index.html"))

    # 공유 URL → 동적 OG 메타태그 삽입
    analysis = await asyncio.to_thread(get_analysis, share)
    if not analysis:
        return FileResponse(str(FRONTEND / "index.html"))

    season_detail = html.escape(str(analysis.get("season_detail") or "퍼스널컬러"), quote=True)
    conclusion = html.escape(
        str(analysis.get("one_line_conclusion") or "AI 퍼스널컬러 무료 진단 받아보세요!"),
        quote=True,
    )
    raw_image_url = str(analysis.get("report_image_url") or "")
    safe_image_url = (
        html.escape(raw_image_url, quote=True)
        if raw_image_url.startswith(("https://", "http://"))
        else ""
    )
    safe_share_id = html.escape(share, quote=True)
    share_url = f"https://beauty-ai-analyze.onrender.com/?share={safe_share_id}"

    raw_html = (FRONTEND / "index.html").read_text(encoding="utf-8")
    og_tags = f"""
    <meta property="og:title" content="나의 퍼스널컬러는 {season_detail}!">
    <meta property="og:description" content="{conclusion}">
    <meta property="og:url" content="{share_url}">
    <meta name="twitter:title" content="나의 퍼스널컬러는 {season_detail}!">
    <meta name="twitter:description" content="{conclusion}">"""
    if safe_image_url:
        og_tags += f"""
    <meta property="og:image" content="{safe_image_url}">
    <meta property="og:image:width" content="800">
    <meta property="og:image:height" content="1200">
    <meta name="twitter:image" content="{safe_image_url}">
    <meta name="twitter:card" content="summary_large_image">"""

    raw_html = raw_html.replace("</head>", og_tags + "\n</head>", 1)
    return HTMLResponse(raw_html)


@app.post("/api/analyze")
async def api_analyze(
    request: Request,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    gender: str = Form(""),
):
    """이미지 업로드 → 퍼스널컬러 + 얼굴 인상 분석."""
    _check_rate_limit(request, "analyze", max_requests=10, window_seconds=60)
    clean_gender = _validate_gender(gender)

    if not await asyncio.to_thread(check_daily_limit, get_today_analysis_count):
        raise HTTPException(
            status_code=429,
            detail="일일 무료 분석 한도에 도달했습니다. 내일 다시 시도해주세요.",
        )

    if file.content_type not in VALID_IMAGE_CONTENT_TYPES:
        raise HTTPException(400, "지원하지 않는 이미지 형식입니다.")

    contents = await file.read()
    if len(contents) > MAX_UPLOAD_BYTES:
        raise HTTPException(400, "파일 크기가 10MB를 초과합니다.")

    resized, quality_report = await asyncio.to_thread(_prepare_image_sync, contents)

    try:
        result, metrics = await asyncio.to_thread(analyze_image_with_metrics, resized)
        background_tasks.add_task(log_ai_call, metrics.to_dict())

        analysis_id = await asyncio.to_thread(save_analysis, result, clean_gender)
        if analysis_id:
            result["share_id"] = analysis_id
        result["image_quality"] = quality_report
        return result
    except DomainValidationError as exc:
        await _log_ai_call_safe(getattr(exc, "metrics", None))
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except HTTPException:
        raise
    except GeminiClientError as exc:
        await _log_ai_call_safe(getattr(exc, "metrics", None))
        msg = str(exc)
        if "429" in msg or "RESOURCE_EXHAUSTED" in msg:
            raise HTTPException(429, "API 일일 사용량을 초과했습니다. 잠시 후 다시 시도해주세요.") from exc
        if "503" in msg or "UNAVAILABLE" in msg:
            raise HTTPException(503, "AI 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.") from exc
        raise HTTPException(500, "분석 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.") from exc
    except Exception as exc:
        logger.error("api_analyze_unexpected_error", extra={"error": str(exc)})
        msg = str(exc)
        if "GOOGLE_API_KEY" in msg:
            raise HTTPException(
                503,
                "AI 분석 API 키(GOOGLE_API_KEY)가 설정되지 않았습니다. 로컬 실행 시 .env 파일에 GOOGLE_API_KEY를 추가해 주세요.",
            ) from exc
        if "429" in msg or "RESOURCE_EXHAUSTED" in msg:
            raise HTTPException(429, "API 일일 사용량을 초과했습니다. 잠시 후 다시 시도해주세요.") from exc
        if "503" in msg or "UNAVAILABLE" in msg:
            raise HTTPException(503, "AI 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.") from exc
        raise HTTPException(500, "분석 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.") from exc


@app.post("/api/fashion-match")
async def api_fashion_match(
    request: Request,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    season_type: str = Form("spring_warm"),
):
    """옷 사진 업로드 → 퍼스널컬러 매칭 분석."""
    _check_rate_limit(request, "fashion-match", max_requests=10, window_seconds=60)
    if season_type not in VALID_SEASONS:
        raise HTTPException(400, f"잘못된 시즌 타입: {season_type}")
    if file.content_type not in VALID_IMAGE_CONTENT_TYPES:
        raise HTTPException(400, "지원하지 않는 이미지 형식입니다.")

    contents = await file.read()
    if len(contents) > MAX_UPLOAD_BYTES:
        raise HTTPException(400, "파일 크기가 10MB를 초과합니다.")

    resized, _ = await asyncio.to_thread(_prepare_image_sync, contents)

    try:
        result, metrics = await asyncio.to_thread(match_fashion_with_metrics, resized, season_type)
        background_tasks.add_task(log_ai_call, metrics.to_dict())
        return result
    except DomainValidationError as exc:
        await _log_ai_call_safe(getattr(exc, "metrics", None))
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except GeminiClientError as exc:
        await _log_ai_call_safe(getattr(exc, "metrics", None))
        msg = str(exc)
        if "429" in msg or "RESOURCE_EXHAUSTED" in msg:
            raise HTTPException(429, "API 일일 사용량을 초과했습니다. 잠시 후 다시 시도해주세요.") from exc
        if "503" in msg or "UNAVAILABLE" in msg:
            raise HTTPException(503, "AI 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.") from exc
        raise HTTPException(500, "매칭 분석 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.") from exc
    except Exception as exc:
        logger.error("api_fashion_match_unexpected_error", extra={"error": str(exc)})
        msg = str(exc)
        if "429" in msg or "RESOURCE_EXHAUSTED" in msg:
            raise HTTPException(429, "API 일일 사용량을 초과했습니다. 잠시 후 다시 시도해주세요.") from exc
        if "503" in msg or "UNAVAILABLE" in msg:
            raise HTTPException(503, "AI 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.") from exc
        raise HTTPException(500, "매칭 분석 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.") from exc


@app.get("/api/share/{analysis_id}")
async def get_shared_analysis(analysis_id: str):
    """공유 URL로 분석 결과 조회."""
    if not _is_valid_uuid(analysis_id):
        raise HTTPException(400, "올바르지 않은 분석 ID 형식입니다.")
    result = await asyncio.to_thread(get_analysis, analysis_id)
    if not result:
        raise HTTPException(404, "분석 결과를 찾을 수 없습니다.")
    return result


@app.post("/api/upload-report-image")
async def api_upload_report_image(request: Request, data: dict[str, Any]):
    """클라이언트에서 생성한 리포트 이미지를 Supabase Storage에 업로드."""
    _check_rate_limit(request, "upload-report", max_requests=10, window_seconds=60)
    analysis_id = str(data.get("analysis_id", "")).strip()
    image_data = str(data.get("image_data", "")).strip()
    if not analysis_id or not image_data:
        raise HTTPException(400, "analysis_id와 image_data가 필요합니다.")
    if not _is_valid_uuid(analysis_id):
        raise HTTPException(400, "올바르지 않은 analysis_id 형식입니다.")

    try:
        if "," in image_data:
            image_data = image_data.split(",", 1)[1]
        image_bytes = base64.b64decode(image_data, validate=True)
    except Exception as exc:
        raise HTTPException(400, "이미지 데이터가 올바르지 않습니다.") from exc

    if len(image_bytes) > MAX_REPORT_IMAGE_BYTES:
        raise HTTPException(400, "리포트 이미지 크기가 5MB를 초과합니다.")
    if not image_bytes.startswith(PNG_MAGIC):
        raise HTTPException(400, "PNG 형식의 리포트 이미지만 업로드할 수 있습니다.")

    url = await asyncio.to_thread(upload_report_image, analysis_id, image_bytes)
    return {"ok": bool(url), "image_url": url or ""}


@app.post("/api/track-click")
async def api_track_click(
    request: Request,
    background_tasks: BackgroundTasks,
    data: dict[str, Any],
):
    """제품 클릭 추적."""
    _check_rate_limit(request, "track-click", max_requests=30, window_seconds=60)
    clean_gender = _validate_gender(str(data.get("gender", "")))
    raw_analysis_id = data.get("analysis_id")
    analysis_id: str | None = None
    if raw_analysis_id:
        candidate = str(raw_analysis_id).strip()
        if _is_valid_uuid(candidate):
            analysis_id = candidate

    background_tasks.add_task(
        track_product_click,
        season_type=str(data.get("season_type", "")),
        gender=clean_gender,
        brand=str(data.get("brand", "")),
        name=str(data.get("name", "")),
        category=str(data.get("category", "")),
        analysis_id=analysis_id,
    )
    return {"ok": True}


@app.post("/api/track-share")
async def api_track_share(
    request: Request,
    background_tasks: BackgroundTasks,
    data: dict[str, Any],
):
    """SNS 공유 이벤트 추적."""
    _check_rate_limit(request, "track-share", max_requests=30, window_seconds=60)
    channel = str(data.get("channel", "")).strip().lower()
    if channel not in VALID_SHARE_CHANNELS:
        raise HTTPException(400, f"지원하지 않는 공유 채널입니다: {channel}")

    raw_analysis_id = data.get("analysis_id")
    analysis_id: str | None = None
    if raw_analysis_id:
        candidate = str(raw_analysis_id).strip()
        if not _is_valid_uuid(candidate):
            raise HTTPException(400, "올바르지 않은 analysis_id 형식입니다.")
        analysis_id = candidate

    season_type = str(data.get("season_type", "")).strip()
    if season_type and season_type not in VALID_SEASONS:
        season_type = ""

    background_tasks.add_task(
        track_share_event,
        analysis_id=analysis_id,
        channel=channel,
        season_type=season_type,
    )
    return {"ok": True}


@app.get("/api/products/{season_type}")
async def get_products(season_type: str, gender: str = ""):
    """시즌별 뷰티/패션 제품 추천 (gender: female, male, 빈값=유니섹스)."""
    if season_type not in VALID_SEASONS:
        raise HTTPException(400, f"잘못된 시즌 타입: {season_type}")
    clean_gender = _validate_gender(gender)

    data_dir = ROOT / "data"
    beauty_file = f"beauty_products_{clean_gender}.json" if clean_gender else "beauty_products.json"
    fashion_file = f"fashion_products_{clean_gender}.json" if clean_gender else "fashion_products.json"

    beauty_path = data_dir / beauty_file
    if not beauty_path.exists():
        beauty_path = data_dir / "beauty_products.json"
    fashion_path = data_dir / fashion_file
    if not fashion_path.exists():
        fashion_path = data_dir / "fashion_products.json"

    with open(beauty_path, encoding="utf-8") as f:
        beauty = json.load(f)
    with open(fashion_path, encoding="utf-8") as f:
        fashion = json.load(f)

    beauty_season = beauty.get(season_type, {})
    fashion_season = fashion.get(season_type, {})

    if is_naver_shopping_configured():
        beauty_season, fashion_season = await asyncio.gather(
            asyncio.to_thread(enrich_catalog_media, beauty_season, "beauty"),
            asyncio.to_thread(enrich_catalog_media, fashion_season, "fashion"),
        )

    click_counts = await _get_cached_season_click_counts(season_type)

    beauty_enriched = attach_stable_product_ids(
        enrich_product_catalog(beauty_season, season_type=season_type),
        season_type=season_type,
        product_type="beauty",
    )
    fashion_enriched = attach_stable_product_ids(
        enrich_product_catalog(fashion_season, season_type=season_type),
        season_type=season_type,
        product_type="fashion",
    )

    return {
        "beauty": rerank_products_by_ctr(beauty_enriched, click_counts, season_type),
        "fashion": rerank_products_by_ctr(fashion_enriched, click_counts, season_type),
    }


@app.get("/api/affiliate/link")
async def get_affiliate_link(
    url: str,
    source: str | None = None,
    medium: str = "recommendation",
    campaign: str = "personal_color",
    content: str | None = None,
) -> dict[str, Any]:
    """아웃바운드 제품 URL에 안전한 UTM 파라미터 및 선택적 제휴 파트너 링크 적용."""
    try:
        affiliate_url = build_affiliate_url(
            url,
            source=source,
            medium=medium,
            campaign=campaign,
            content=content,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {
        "url": affiliate_url,
        "partner_enabled": affiliate_url.startswith(COUPANG_PARTNER_BASE_URL + "?"),
    }


@app.get("/api/affiliate/store-link")
async def get_store_affiliate_link(
    store: str,
    q: str,
    season_type: str = "",
    product_id: str = "",
) -> dict[str, Any]:
    """올리브영/무신사/쿠팡 파트너스 제휴 링크 생성 (환경변수 미설정 시 직링크 폴백)."""
    clean_season = (season_type or "").strip()
    if clean_season and clean_season not in VALID_SEASONS:
        raise HTTPException(status_code=400, detail=f"잘못된 시즌 타입: {season_type}")
    try:
        return build_store_affiliate_url(
            store=store,
            query_or_url=q,
            season_type=clean_season,
            product_id=product_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/affiliate/click")
async def api_affiliate_click(
    request: Request,
    background_tasks: BackgroundTasks,
    data: dict[str, Any],
) -> dict[str, Any]:
    """아웃바운드 제휴 클릭 텔레메트리 기록 및 CTR 스토어 갱신."""
    _check_rate_limit(request, "affiliate-click", max_requests=60, window_seconds=60)

    store = str(data.get("store") or "").strip().lower()
    if store not in SUPPORTED_AFFILIATE_STORES:
        raise HTTPException(
            status_code=400,
            detail=f"지원하지 않는 제휴 스토어입니다: {store or '(empty)'}",
        )

    product_id = str(data.get("product_id") or "").strip()
    if not product_id or len(product_id) > 120:
        raise HTTPException(
            status_code=400,
            detail="유효한 product_id(1~120자)가 필요합니다.",
        )

    season_type = str(data.get("season_type") or "").strip()
    if season_type and season_type not in VALID_SEASONS:
        raise HTTPException(status_code=400, detail=f"잘못된 시즌 타입: {season_type}")

    raw_analysis_id = data.get("analysis_id")
    analysis_id: str | None = None
    if raw_analysis_id:
        candidate = str(raw_analysis_id).strip()
        if not _is_valid_uuid(candidate):
            raise HTTPException(status_code=400, detail="올바르지 않은 analysis_id 형식입니다.")
        analysis_id = candidate

    target_url = str(data.get("target_url") or "").strip()
    if target_url:
        try:
            target_url = build_affiliate_url(
                target_url,
                campaign=season_type or "personal_color",
                content=product_id,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    brand = str(data.get("brand") or "").strip()[:80]
    name = str(data.get("name") or "").strip()[:120]
    category = str(data.get("category") or "").strip()[:40]
    clean_gender = _validate_gender(str(data.get("gender") or ""))

    recorded = _affiliate_click_store.record(
        store=store,
        product_id=product_id,
        season_type=season_type,
        analysis_id=analysis_id,
        target_url=target_url,
        brand=brand,
        name=name,
        category=category,
    )

    logger.info(
        "affiliate_click_tracked",
        extra={
            "event_id": recorded["event_id"],
            "store": store,
            "product_id": product_id,
            "season_type": season_type,
            "brand": brand,
            "category": category,
            "analysis_id": analysis_id,
        },
    )

    if brand or name:
        background_tasks.add_task(
            track_product_click,
            season_type=season_type,
            gender=clean_gender,
            brand=brand or store,
            name=name or product_id,
            category=category or store,
            analysis_id=analysis_id,
        )

    return {
        "ok": True,
        "event_id": recorded["event_id"],
        "store": store,
        "product_id": product_id,
        "store_clicks": recorded["store_clicks"],
        "product_clicks": recorded["product_clicks"],
        "total_clicks": recorded["total_clicks"],
    }


@app.get("/api/billing/pricing")
async def api_billing_pricing() -> dict[str, Any]:
    """투명한 KRW 요금제(프리미엄 스타일 북 PDF & B2B 위젯 SaaS) 조회."""
    return get_pricing_catalog()


@app.post("/api/billing/stylebook/unlock")
async def api_stylebook_unlock(
    request: Request,
    data: dict[str, Any],
) -> dict[str, Any]:
    """₩2,900 프리미엄 스타일 북 PDF 잠금 해제 (Toss/PortOne 검증 스텁 + BEAUTY2026 데모 쿠폰)."""
    _check_rate_limit(request, "stylebook-unlock", max_requests=20, window_seconds=60)

    season_type = str(data.get("season_type") or "").strip()
    if season_type not in VALID_SEASONS:
        raise HTTPException(status_code=400, detail=f"잘못된 시즌 타입: {season_type}")

    raw_analysis_id = data.get("analysis_id")
    analysis_id: str | None = None
    if raw_analysis_id:
        candidate = str(raw_analysis_id).strip()
        if not _is_valid_uuid(candidate):
            raise HTTPException(status_code=400, detail="올바르지 않은 analysis_id 형식입니다.")
        analysis_id = candidate

    raw_amount = data.get("amount_krw")
    amount_krw: int | None = None
    if raw_amount is not None and raw_amount != "":
        try:
            amount_krw = int(raw_amount)
        except (TypeError, ValueError) as exc:
            raise HTTPException(status_code=400, detail="amount_krw는 정수여야 합니다.") from exc

    try:
        result = verify_stylebook_unlock(
            season_type=season_type,
            coupon_code=str(data.get("coupon_code") or ""),
            provider=str(data.get("provider") or ""),
            order_id=str(data.get("order_id") or ""),
            payment_key=str(data.get("payment_key") or ""),
            amount_krw=amount_krw,
            analysis_id=analysis_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    logger.info(
        "stylebook_unlocked",
        extra={
            "method": result["method"],
            "season_type": season_type,
            "amount_paid_krw": result["amount_paid_krw"],
            "analysis_id": analysis_id,
        },
    )
    return result


def _parse_optional_float(value: Any, field_name: str, lo: float, hi: float) -> float | None:
    if value is None or value == "":
        return None
    try:
        num = float(value)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=f"{field_name}는 숫자여야 합니다.") from exc
    if not (lo <= num <= hi):
        raise HTTPException(
            status_code=400,
            detail=f"{field_name}는 {int(lo)}~{int(hi)} 범위여야 합니다.",
        )
    return num


@app.get("/api/fitting/presets")
async def api_fitting_presets() -> dict[str, Any]:
    """7종 3D 프리셋 바디 마네킹 및 한국형 골격 체형 가이드(스트레이트·웨이브·내추럴) 조회."""
    return get_presets_payload()


@app.post("/api/fitting/quick-diagnose")
async def api_fitting_quick_diagnose(
    request: Request,
    data: dict[str, Any],
) -> dict[str, Any]:
    """3문항 10초 퀵 골격 진단 → 가장 유사한 3D 프리셋 바디 추천."""
    _check_rate_limit(request, "fitting-quick-diagnose", max_requests=40, window_seconds=60)
    height_cm = _parse_optional_float(data.get("height_cm"), "height_cm", 130.0, 220.0)
    weight_kg = _parse_optional_float(data.get("weight_kg"), "weight_kg", 30.0, 160.0)
    try:
        return recommend_body_preset(
            shoulder=str(data.get("shoulder") or ""),
            waist=str(data.get("waist") or ""),
            bone_structure=str(data.get("bone_structure") or ""),
            gender=str(data.get("gender") or "female"),
            height_cm=height_cm,
            weight_kg=weight_kg,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/fitting/evaluate")
async def api_fitting_evaluate(
    request: Request,
    data: dict[str, Any],
) -> dict[str, Any]:
    """퍼스널컬러 + 골격 핏 2축 가상 피팅 스코어 및 추천 사이즈 산출."""
    _check_rate_limit(request, "fitting-evaluate", max_requests=60, window_seconds=60)
    height_cm = _parse_optional_float(data.get("height_cm"), "height_cm", 130.0, 220.0)
    weight_kg = _parse_optional_float(data.get("weight_kg"), "weight_kg", 30.0, 160.0)
    try:
        return evaluate_virtual_fitting(
            preset_id=str(data.get("preset_id") or ""),
            season=str(data.get("season") or ""),
            garment_category=str(data.get("garment_category") or "top"),
            garment_color_hex=str(data.get("garment_color_hex") or "#E8836B"),
            fit_style=str(data.get("fit_style") or "regular"),
            length_style=str(data.get("length_style") or "regular"),
            neckline=str(data.get("neckline") or "vneck"),
            height_cm=height_cm,
            weight_kg=weight_kg,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/fitting/virtual-tryon")
async def api_fitting_virtual_tryon(
    request: Request,
    data: dict[str, Any],
) -> dict[str, Any]:
    """Stage 2 외부 VTON 어댑터 (환경변수 미설정 시 Stage 1 프리뷰 + Pro 업셀 메타 안전 폴백)."""
    _check_rate_limit(request, "fitting-virtual-tryon", max_requests=20, window_seconds=60)
    height_cm = _parse_optional_float(data.get("height_cm"), "height_cm", 130.0, 220.0)
    weight_kg = _parse_optional_float(data.get("weight_kg"), "weight_kg", 30.0, 160.0)
    try:
        return await run_virtual_tryon(
            preset_id=str(data.get("preset_id") or ""),
            season=str(data.get("season") or ""),
            garment_category=str(data.get("garment_category") or "top"),
            garment_color_hex=str(data.get("garment_color_hex") or "#E8836B"),
            fit_style=str(data.get("fit_style") or "regular"),
            length_style=str(data.get("length_style") or "regular"),
            neckline=str(data.get("neckline") or "vneck"),
            garment_image_url=str(data.get("garment_image_url") or ""),
            coupon_code=str(data.get("coupon_code") or ""),
            height_cm=height_cm,
            weight_kg=weight_kg,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/quiz")
async def get_quiz(count: int = 5):
    """퍼스널컬러 퀴즈 랜덤 출제."""
    data_dir = ROOT / "data"
    with open(data_dir / "quiz_data.json", encoding="utf-8") as f:
        data = json.load(f)
    questions = data.get("questions", [])
    count = max(1, min(count, len(questions)))
    selected = random.sample(questions, count)
    sanitized = [
        {
            "id": q.get("id"),
            "celebrity": q.get("celebrity"),
            "hint": q.get("hint"),
            "detail": q.get("detail"),
            "options": list(VALID_SEASONS),
        }
        for q in selected
    ]
    return {"questions": sanitized}


@app.post("/api/contact")
async def api_contact(request: Request, data: dict[str, Any]):
    """문의 접수 프록시 - Apps Script + Slack으로 전달 (시크릿 서버에서만 관리)."""
    _check_rate_limit(request, "contact", max_requests=5, window_seconds=60)
    sheet_url = os.getenv("CONTACT_SHEET_URL", "")
    slack_url = os.getenv("CONTACT_SLACK_URL", "")

    email = data.get("email", "")
    msg_type = data.get("type", "")
    content = data.get("content", "")
    subject = data.get("subject", "")

    try:
        async with httpx.AsyncClient() as client:
            if sheet_url:
                await client.post(
                    sheet_url,
                    json={
                        "email": email,
                        "type": msg_type or subject,
                        "content": content,
                        "subject": subject,
                    },
                    timeout=10,
                )
            if slack_url:
                text = (
                    f"📩 *문의 접수*\n*From:* {email}\n"
                    f"*유형:* {msg_type or subject}\n*내용:* {content}"
                )
                await client.post(slack_url, json={"text": text}, timeout=10)
    except Exception as exc:
        logger.warning("contact_webhook_failed", extra={"error": str(exc)})

    return {"ok": True}


@app.get("/api/palettes/{season_type}")
async def get_palette(season_type: str):
    """시즌별 컬러 팔레트."""
    data_dir = ROOT / "data"
    with open(data_dir / "color_palettes.json", encoding="utf-8") as f:
        palettes = json.load(f)

    palette = palettes.get(season_type)
    if not palette:
        raise HTTPException(400, f"잘못된 시즌 타입: {season_type}")
    return palette


_WIDGET_SEASON_META: dict[str, dict[str, str]] = {
    "spring_warm": {
        "english_name": "Spring Warm",
        "accent": "#E8836B",
        "tagline": "맑고 화사한 코랄·피치 웜톤에 생기를 더하는 컬러",
    },
    "summer_cool": {
        "english_name": "Summer Cool",
        "accent": "#9E82A8",
        "tagline": "부드러운 라벤더·로즈 쿨톤의 투명함을 살리는 컬러",
    },
    "autumn_warm": {
        "english_name": "Autumn Warm",
        "accent": "#B2743B",
        "tagline": "깊고 고급스러운 테라코타·카멜 웜톤에 어울리는 컬러",
    },
    "winter_cool": {
        "english_name": "Winter Cool",
        "accent": "#8F243E",
        "tagline": "선명하고 시크한 버건디·퓨어 화이트 쿨톤에 돋보이는 컬러",
    },
}


@app.get("/api/widget/config")
async def get_widget_config(request: Request) -> JSONResponse:
    """B2B 파트너 커머스 몰 임베드 위젯용 시즌 팔레트 및 메타데이터."""
    data_dir = ROOT / "data"
    with open(data_dir / "color_palettes.json", encoding="utf-8") as f:
        palettes = json.load(f)

    base_url = str(request.base_url).rstrip("/")
    seasons_payload: dict[str, Any] = {}
    for season_key in VALID_SEASONS:
        pal = palettes.get(season_key, {})
        meta = _WIDGET_SEASON_META.get(season_key, {})
        seasons_payload[season_key] = {
            "key": season_key,
            "name": pal.get("name", season_key),
            "english_name": meta.get("english_name", season_key),
            "accent": meta.get("accent", "#9D4E6C"),
            "tagline": meta.get("tagline", ""),
            "best": list(pal.get("best", []))[:6],
            "worst": list(pal.get("worst", []))[:4],
        }

    payload = {
        "version": "1.0",
        "widget_script_url": "/static/js/embed_widget.js",
        "default_cta": "이 상품 나랑 어울릴까?",
        "analyze_url": f"{base_url}/",
        "seasons": seasons_payload,
        "embed_snippet": (
            f'<script src="{base_url}/static/js/embed_widget.js" '
            'data-season="spring_warm" data-product="코랄 립 틴트"></script>'
        ),
    }
    return JSONResponse(
        content=payload,
        headers={
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "public, max-age=300",
        },
    )


def _verify_admin_key(admin_key: str | None) -> None:
    """X-Admin-Key 헤더를 UTF-8 상수 시간 비교로 검증."""
    secret = (os.getenv("ADMIN_SECRET") or os.getenv("CLEANUP_SECRET") or "").strip()
    if not secret:
        raise HTTPException(
            status_code=503,
            detail="관리자 시크릿이 설정되지 않았습니다.",
        )
    provided_bytes = (admin_key or "").encode("utf-8")
    expected_bytes = secret.encode("utf-8")
    if not hmac.compare_digest(provided_bytes, expected_bytes):
        raise HTTPException(status_code=403, detail="관리자 인증에 실패했습니다.")


@app.get("/b2b")
async def b2b_page():
    """B2B 위젯 SaaS 셀프서브 온보딩 페이지."""
    b2b_html = FRONTEND / "b2b.html"
    if not b2b_html.exists():
        raise HTTPException(status_code=404, detail="B2B onboarding page not found.")
    return FileResponse(str(b2b_html))


@app.get("/admin")
async def admin_page():
    """운영자용 경량 관측성 대시보드 페이지."""
    admin_html = FRONTEND / "admin.html"
    if not admin_html.exists():
        raise HTTPException(status_code=404, detail="Admin dashboard not found.")
    return FileResponse(str(admin_html))


def _sum_analyses_in_window(funnel_rows: list[Any], days: int) -> int:
    """클릭 조회 윈도우(최근 N일 UTC)와 동일한 날짜 범위의 분석 건수만 합산."""
    cutoff_date = (datetime.now(UTC) - timedelta(days=days)).date()
    total = 0
    for row in funnel_rows:
        if not isinstance(row, dict):
            continue
        raw_date = row.get("date")
        if not raw_date:
            continue
        try:
            row_date = date.fromisoformat(str(raw_date)[:10])
        except ValueError:
            continue
        if row_date >= cutoff_date:
            total += int(row.get("analyses_count") or 0)
    return total


@app.get("/api/admin/metrics")
async def api_admin_metrics(
    request: Request,
    days: int = 14,
    x_admin_key: str | None = Header(default=None, alias="X-Admin-Key"),
) -> dict[str, Any]:
    """운영자용 AI 관측성·모델 통계·전환 퍼널·추천 CTR 메트릭 조회."""
    _check_rate_limit(request, "admin-metrics", max_requests=30, window_seconds=60)
    _verify_admin_key(x_admin_key)
    safe_days = max(1, min(days, 90))
    metrics = await asyncio.to_thread(get_observability_metrics, safe_days)
    result = dict(metrics)
    if "affiliate_ctr" not in result:
        funnel_rows = result.get("conversion_funnel") or []
        total_analyses = _sum_analyses_in_window(funnel_rows, safe_days)
        click_rows: list[dict[str, Any]] = []
        if result.get("configured"):
            click_rows = await asyncio.to_thread(get_recent_product_clicks, safe_days)
        result["affiliate_ctr"] = summarize_click_ctr(click_rows, total_analyses)
    return result


@app.get("/api/cleanup-reports")
async def api_cleanup_reports(days: int = 30, key: str = ""):
    """30일 이상 지난 리포트 이미지 정리 (외부 cron 호출용)."""
    secret = os.getenv("CLEANUP_SECRET", "")
    if not secret or key != secret:
        raise HTTPException(403, "Unauthorized")
    deleted = await asyncio.to_thread(cleanup_old_report_images, days)
    return {"deleted": deleted}
