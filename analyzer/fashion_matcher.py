"""패션 매칭 분석 - 옷 사진 → 퍼스널컬러 궁합."""

from __future__ import annotations

from typing import Any

from PIL import Image

from .gemini_client import (
    MODEL_CHAIN,
    CallMetrics,
    DomainValidationError,
    generate_json_with_fallback,
)
from .schemas import FashionMatchResult

__all__ = [
    "FASHION_MATCH_PROMPT",
    "MODEL_CHAIN",
    "match_fashion",
    "match_fashion_with_metrics",
]

FASHION_MATCH_PROMPT = """이 옷/패션 아이템 사진을 분석하여 퍼스널컬러 매칭 결과를 JSON으로 반환하세요.

사용자의 퍼스널컬러 시즌 타입: {season_type}

분석 항목:
1. 옷의 주요 색상 추출 (dominant color)
2. 이 색상이 사용자의 퍼스널컬러와 얼마나 잘 어울리는지 판단
3. 4계절별 매칭률 (어떤 시즌에 가장 잘 어울리는 옷인지)
4. 착용 시 예상 효과 (피부 밝아 보임, 칙칙해 보임 등)
5. 코디 제안

만약 이미지에 옷/패션 아이템이 없으면:
{{"no_fashion": true, "reason": "옷이나 패션 아이템을 인식하지 못했습니다."}}

출력 JSON:
{{
  "item_type": "상의/하의/아우터/원피스/악세사리 등",
  "dominant_colors": [
    {{"color": "컬러명", "hex": "#XXXXXX", "percentage": 0~100}}
  ],
  "match_grade": "S | A | B | C (S=매우잘어울림, A=잘어울림, B=보통, C=안어울림)",
  "match_score": 0~100,
  "season_match": {{
    "spring_warm": 0~100,
    "summer_cool": 0~100,
    "autumn_warm": 0~100,
    "winter_cool": 0~100
  }},
  "best_season": "이 옷이 가장 잘 어울리는 시즌 타입",
  "effect_on_user": "사용자({season_type})가 이 옷을 입었을 때 예상 효과 (2-3문장)",
  "styling_tip": "이 옷과 함께 코디하면 좋은 아이템/색상 제안 (2문장)",
  "verdict": "한 줄 매칭 결론"
}}"""


def _validate_fashion_result(data: dict[str, Any]) -> dict[str, Any]:
    if data.get("no_fashion"):
        raise DomainValidationError(data.get("reason", "옷을 인식하지 못했습니다."))

    validated = FashionMatchResult.model_validate(data)
    return validated.model_dump(exclude_none=True)


def match_fashion_with_metrics(
    image: Image.Image,
    season_type: str,
    **kwargs: Any,
) -> tuple[dict[str, Any], CallMetrics]:
    """옷 사진 → 퍼스널컬러 매칭 분석 후 (결과, 메트릭) 반환."""
    prompt = FASHION_MATCH_PROMPT.format(season_type=season_type)
    return generate_json_with_fallback(
        image=image,
        prompt=prompt,
        endpoint="fashion-match",
        validator=_validate_fashion_result,
        **kwargs,
    )


def match_fashion(image: Image.Image, season_type: str, **kwargs: Any) -> dict[str, Any]:
    """하위 호환 래퍼: 패션 매칭 결과 dict만 반환."""
    result, _ = match_fashion_with_metrics(image, season_type, **kwargs)
    return result
