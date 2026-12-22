"""이미지 전처리 및 품질 사전 진단 유틸리티 (Pillow-only)."""

from __future__ import annotations

from PIL import Image, ImageOps, ImageStat

from analyzer.schemas import ImageQualityReport

MAX_SIZE = 512
MIN_RECOMMENDED_DIM = 256
DARK_BRIGHTNESS_THRESHOLD = 60.0
BRIGHT_BRIGHTNESS_THRESHOLD = 225.0
COLOR_CAST_DIFF_THRESHOLD = 45.0


def normalize_orientation(image: Image.Image) -> Image.Image:
    """EXIF Orientation 메타데이터를 적용해 정방향 이미지로 보정."""
    return ImageOps.exif_transpose(image)


def resize_for_analysis(image: Image.Image) -> Image.Image:
    """EXIF 보정 + RGB 변환 + 분석용 리사이즈 (최대 512px, 토큰 절감)."""
    image = normalize_orientation(image)
    if image.mode != "RGB":
        image = image.convert("RGB")

    w, h = image.size
    if max(w, h) <= MAX_SIZE:
        return image

    if w > h:
        new_w = MAX_SIZE
        new_h = max(1, int(h * MAX_SIZE / w))
    else:
        new_h = MAX_SIZE
        new_w = max(1, int(w * MAX_SIZE / h))

    return image.resize((new_w, new_h), Image.Resampling.LANCZOS)


def assess_image_quality(image: Image.Image) -> ImageQualityReport:
    """Pillow 기반 비차단(non-blocking) 이미지 품질 사전 진단.

    해상도, 평균 휘도(어두움/과노출), RGB 채널 편차(조명 색편향)를 점검한다.
    """
    oriented = normalize_orientation(image)
    rgb = oriented.convert("RGB") if oriented.mode != "RGB" else oriented
    w, h = rgb.size

    gray_stat = ImageStat.Stat(rgb.convert("L"))
    mean_brightness = round(float(gray_stat.mean[0]), 2)

    rgb_stat = ImageStat.Stat(rgb)
    r_mean, g_mean, b_mean = (float(c) for c in rgb_stat.mean[:3])
    max_channel_diff = max(
        abs(r_mean - g_mean),
        abs(g_mean - b_mean),
        abs(r_mean - b_mean),
    )
    color_cast_score = round(min(1.0, max_channel_diff / 255.0), 3)

    warnings: list[str] = []
    tips: list[str] = []

    if min(w, h) < MIN_RECOMMENDED_DIM:
        warnings.append("이미지 해상도가 낮습니다 (최소 256px 이상 권장).")
        tips.append("얼굴이 선명하게 나온 고화질 사진을 사용하면 정확도가 높아집니다.")

    if mean_brightness < DARK_BRIGHTNESS_THRESHOLD:
        warnings.append("사진이 다소 어둡습니다.")
        tips.append("밝은 자연광 아래에서 촬영하면 피부톤 판정이 더 정확합니다.")
    elif mean_brightness > BRIGHT_BRIGHTNESS_THRESHOLD:
        warnings.append("사진이 너무 밝거나 노출 과다 상태입니다.")
        tips.append("직사광선이나 강한 플래시를 피해 촬영해주세요.")

    if max_channel_diff > COLOR_CAST_DIFF_THRESHOLD:
        warnings.append("강한 조명 색편향(노란빛/푸른빛)이 감지되었습니다.")
        tips.append("백색 자연광 환경에서 촬영하면 언더톤 정확도가 올라갑니다.")

    return ImageQualityReport(
        width=w,
        height=h,
        mean_brightness=mean_brightness,
        color_cast_score=color_cast_score,
        is_acceptable=len(warnings) == 0,
        warnings=warnings,
        tips=tips,
    )
