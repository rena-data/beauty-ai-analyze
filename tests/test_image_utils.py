"""Unit tests for utils.image_utils (EXIF transpose, resize, Pillow quality assessment)."""

from __future__ import annotations

import io

from PIL import Image

from utils.image_utils import MAX_SIZE, assess_image_quality, resize_for_analysis


def test_resize_landscape_downscales_to_max_size() -> None:
    img = Image.new("RGB", (1024, 512), color=(128, 128, 128))
    resized = resize_for_analysis(img)
    assert resized.size == (MAX_SIZE, 256)
    assert resized.mode == "RGB"


def test_resize_portrait_downscales_and_converts_rgba() -> None:
    img = Image.new("RGBA", (600, 1200), color=(128, 128, 128, 255))
    resized = resize_for_analysis(img)
    assert resized.size == (256, MAX_SIZE)
    assert resized.mode == "RGB"


def test_resize_small_image_keeps_dimensions() -> None:
    img = Image.new("RGB", (300, 400), color=(140, 130, 125))
    resized = resize_for_analysis(img)
    assert resized.size == (300, 400)


def test_exif_orientation_transposed_before_resize() -> None:
    # Create a 400x200 image with EXIF Orientation=6 (rotate 90 CW → becomes 200x400)
    img = Image.new("RGB", (400, 200), color=(130, 130, 130))
    exif = img.getexif()
    exif[274] = 6  # Orientation tag
    buf = io.BytesIO()
    img.save(buf, format="JPEG", exif=exif.tobytes())
    buf.seek(0)

    loaded = Image.open(buf)
    resized = resize_for_analysis(loaded)
    assert resized.size == (200, 400)


def test_assess_image_quality_acceptable_image() -> None:
    img = Image.new("RGB", (400, 400), color=(140, 135, 130))
    report = assess_image_quality(img)
    assert report.is_acceptable is True
    assert report.warnings == []
    assert report.width == 400
    assert report.height == 400


def test_assess_image_quality_low_resolution_warning() -> None:
    img = Image.new("RGB", (120, 120), color=(140, 135, 130))
    report = assess_image_quality(img)
    assert report.is_acceptable is False
    assert any("해상도" in w for w in report.warnings)


def test_assess_image_quality_dark_and_bright_warnings() -> None:
    dark = Image.new("RGB", (320, 320), color=(20, 20, 20))
    dark_report = assess_image_quality(dark)
    assert dark_report.is_acceptable is False
    assert any("어둡" in w for w in dark_report.warnings)

    bright = Image.new("RGB", (320, 320), color=(250, 250, 250))
    bright_report = assess_image_quality(bright)
    assert bright_report.is_acceptable is False
    assert any("밝거나" in w for w in bright_report.warnings)


def test_assess_image_quality_strong_color_cast_warning() -> None:
    yellow_cast = Image.new("RGB", (320, 320), color=(200, 180, 90))
    report = assess_image_quality(yellow_cast)
    assert report.is_acceptable is False
    assert report.color_cast_score > 0.3
    assert any("색편향" in w for w in report.warnings)
