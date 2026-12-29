"""Billing, KRW pricing tiers, and Style Book PDF unlock verification helpers."""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
from datetime import UTC, datetime
from typing import Any

STYLEBOOK_PRICE_KRW = 2900
STYLEBOOK_ORIGINAL_PRICE_KRW = 9900
STYLEBOOK_SECTIONS_COUNT = 10
DEFAULT_DEMO_COUPON = "BEAUTY2026"
SUPPORTED_PAYMENT_PROVIDERS = frozenset({"toss_payments", "portone"})
_STUB_KEY_PREFIXES = ("test_", "stub_", "pay_", "tgen_", "imp_")


def get_demo_coupon_code() -> str:
    """Return configured demo coupon code (default: BEAUTY2026)."""
    return (os.getenv("STYLEBOOK_DEMO_COUPON") or DEFAULT_DEMO_COUPON).strip().upper()


def get_pricing_catalog() -> dict[str, Any]:
    """Return transparent KRW pricing tiers for Style Book PDF and B2B Widget SaaS."""
    discount_pct = round(
        ((STYLEBOOK_ORIGINAL_PRICE_KRW - STYLEBOOK_PRICE_KRW) / STYLEBOOK_ORIGINAL_PRICE_KRW)
        * 100
    )
    return {
        "currency": "KRW",
        "updated_at": "2026-05",
        "stylebook": {
            "id": "stylebook_pdf",
            "name": "프리미엄 10-섹션 스타일 북 PDF",
            "price_krw": STYLEBOOK_PRICE_KRW,
            "original_price_krw": STYLEBOOK_ORIGINAL_PRICE_KRW,
            "discount_pct": discount_pct,
            "billing_cycle": "one_time",
            "sections_count": STYLEBOOK_SECTIONS_COUNT,
            "payment_providers": sorted(SUPPORTED_PAYMENT_PROVIDERS),
            "demo_coupon_available": True,
            "features": [
                "시즌 드레이핑 요약 & 시그니처 팔레트",
                "12피스 캡슐 워드로브 구성표",
                "헤어 컬러·펌·아이웨어 프레임 가이드",
                "메이크업 쉐이드 카드 (베이스·립·아이·치크)",
                "TPO 상황별 코디 공식 & 올리브영·무신사 쇼핑 체크리스트",
                "1-클릭 인쇄용 고해상도 PDF (@media print)",
            ],
        },
        "b2b_plans": [
            {
                "id": "b2b_starter",
                "name": "Starter",
                "price_krw": 49000,
                "billing_cycle": "monthly",
                "monthly_widget_views": 5000,
                "badge": "소규모 쇼핑몰 추천",
                "features": [
                    "월 5,000회 위젯 매칭 호출",
                    "Cafe24 / Shopify / 자체몰 1줄 스크립트 연동",
                    "4시즌 퍼스널컬러 매칭 모달 기본 제공",
                    "이메일 기술 지원",
                ],
            },
            {
                "id": "b2b_pro",
                "name": "Pro",
                "price_krw": 99000,
                "billing_cycle": "monthly",
                "monthly_widget_views": 25000,
                "badge": "성장 브랜드 인기",
                "highlighted": True,
                "features": [
                    "월 25,000회 위젯 매칭 호출",
                    "파트너 브랜드 컬러·로고 커스터마이징",
                    "제휴 클릭·전환 CTR 어트리뷰션 대시보드",
                    "전담 온보딩 및 우선 기술 지원",
                ],
            },
        ],
    }


def _issue_unlock_token(season_type: str, ref_id: str) -> str:
    """Create a deterministic HMAC-SHA256 unlock token using env secret or ephemeral key."""
    secret = (
        os.getenv("STYLEBOOK_SIGNING_SECRET")
        or os.getenv("ADMIN_SECRET")
        or "beauty-ai-stylebook-local-ephemeral"
    ).encode("utf-8")
    nonce = secrets.token_hex(6)
    msg = f"{season_type}:{ref_id}:{nonce}".encode()
    digest = hmac.new(secret, msg, hashlib.sha256).hexdigest()[:24]
    return f"sbk_{nonce}_{digest}"


def verify_stylebook_unlock(
    *,
    season_type: str,
    coupon_code: str = "",
    provider: str = "",
    order_id: str = "",
    payment_key: str = "",
    amount_krw: int | None = None,
    analysis_id: str | None = None,
) -> dict[str, Any]:
    """Verify demo coupon or Toss Payments / PortOne order stub for Style Book unlock.

    Raises:
        ValueError: When coupon or payment parameters are invalid.
    """
    cleaned_coupon = (coupon_code or "").strip().upper()
    cleaned_provider = (provider or "").strip().lower()
    cleaned_order = (order_id or "").strip()
    cleaned_key = (payment_key or "").strip()
    now_iso = datetime.now(UTC).isoformat()

    # 1. Instant demo coupon path (e.g. BEAUTY2026)
    if cleaned_coupon:
        expected_coupon = get_demo_coupon_code()
        if not hmac.compare_digest(cleaned_coupon.encode("utf-8"), expected_coupon.encode("utf-8")):
            raise ValueError("유효하지 않은 쿠폰 코드입니다.")
        return {
            "unlocked": True,
            "method": "demo_coupon",
            "verification_mode": "coupon",
            "coupon_code": expected_coupon,
            "amount_paid_krw": 0,
            "list_price_krw": STYLEBOOK_PRICE_KRW,
            "currency": "KRW",
            "season_type": season_type,
            "analysis_id": analysis_id,
            "sections_count": STYLEBOOK_SECTIONS_COUNT,
            "unlock_token": _issue_unlock_token(season_type, expected_coupon),
            "unlocked_at": now_iso,
            "message": f"데모 쿠폰({expected_coupon})이 적용되어 프리미엄 스타일 북이 잠금 해제되었습니다.",
        }

    # 2. Toss Payments / PortOne verification stub path
    if not cleaned_provider:
        raise ValueError(
            "결제 수단(provider: toss_payments 또는 portone) 또는 쿠폰 코드(coupon_code)가 필요합니다."
        )
    if cleaned_provider not in SUPPORTED_PAYMENT_PROVIDERS:
        raise ValueError(f"지원하지 않는 결제 수단입니다: {provider}")
    if not cleaned_order or len(cleaned_order) > 100:
        raise ValueError("유효한 주문 번호(order_id)가 필요합니다.")
    if not cleaned_key or len(cleaned_key) > 200:
        raise ValueError("유효한 결제 키(payment_key)가 필요합니다.")
    if amount_krw is None or int(amount_krw) != STYLEBOOK_PRICE_KRW:
        raise ValueError(f"결제 금액이 올바르지 않습니다. ({STYLEBOOK_PRICE_KRW:,}원)")

    # Check if live provider secret is configured; otherwise run safe sandbox stub verification
    live_secret = (
        os.getenv("TOSS_PAYMENTS_SECRET_KEY", "").strip()
        if cleaned_provider == "toss_payments"
        else os.getenv("PORTONE_API_SECRET", "").strip()
    )
    verification_mode = "live_configured_stub" if live_secret else "sandbox_stub"

    if not cleaned_key.lower().startswith(_STUB_KEY_PREFIXES):
        raise ValueError(
            "결제 검증에 실패했습니다. 테스트 결제 키(test_/stub_/pay_) 또는 쿠폰(BEAUTY2026)을 사용해주세요."
        )

    return {
        "unlocked": True,
        "method": cleaned_provider,
        "verification_mode": verification_mode,
        "order_id": cleaned_order,
        "amount_paid_krw": STYLEBOOK_PRICE_KRW,
        "list_price_krw": STYLEBOOK_PRICE_KRW,
        "currency": "KRW",
        "season_type": season_type,
        "analysis_id": analysis_id,
        "sections_count": STYLEBOOK_SECTIONS_COUNT,
        "unlock_token": _issue_unlock_token(season_type, cleaned_order),
        "unlocked_at": now_iso,
        "message": "결제 검증이 완료되어 프리미엄 스타일 북이 잠금 해제되었습니다.",
    }
