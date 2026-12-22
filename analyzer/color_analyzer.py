"""Google Gemini Vision API를 통한 퍼스널컬러 분석."""

from __future__ import annotations

from typing import Any

from PIL import Image

from .gemini_client import (
    MODEL_CHAIN,
    CallMetrics,
    DomainValidationError,
    generate_json_with_fallback,
)
from .prompts import ANALYSIS_PROMPT, ANALYSIS_SYSTEM_PROMPT
from .schemas import PersonalColorResult

__all__ = [
    "MODEL_CHAIN",
    "analyze_image",
    "analyze_image_with_metrics",
]


def _validate_color_result(data: dict[str, Any]) -> dict[str, Any]:
    if data.get("no_face"):
        raise DomainValidationError(
            data.get("no_face_reason", "사진에서 얼굴을 인식하지 못했습니다.")
        )

    validated = PersonalColorResult.model_validate(data)
    return validated.model_dump(exclude_none=True)


def analyze_image_with_metrics(
    image: Image.Image,
    **kwargs: Any,
) -> tuple[dict[str, Any], CallMetrics]:
    """모델 폴백 체인 + 키 이중화 + Pydantic 검증으로 분석 수행 후 (결과, 메트릭) 반환."""
    return generate_json_with_fallback(
        image=image,
        prompt=ANALYSIS_PROMPT,
        system_instruction=ANALYSIS_SYSTEM_PROMPT,
        endpoint="analyze",
        validator=_validate_color_result,
        **kwargs,
    )


def analyze_image(image: Image.Image, **kwargs: Any) -> dict[str, Any]:
    """하위 호환 래퍼: 퍼스널컬러 분석 결과 dict만 반환."""
    result, _ = analyze_image_with_metrics(image, **kwargs)
    return result
