"""Unified Gemini Vision client with 4-model fallback, key rotation, and 3-stage JSON recovery."""

from __future__ import annotations

import io
import json
import os
import re
import time
from collections.abc import Callable
from dataclasses import asdict, dataclass, field
from typing import Any

from google import genai
from google.genai import types
from PIL import Image
from pydantic import ValidationError

from utils.logger import get_logger

logger = get_logger("beauty_ai.gemini")

# 모델 폴백 체인: 1순위부터 시도, 실패 시 다음 모델로
MODEL_CHAIN: list[str] = [
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-2.0-flash",
    "gemini-3-flash-preview",
]

MAX_RETRIES = 2
RETRY_DELAY = 3.0

DEFAULT_PROMPT_VERSION = "v2.1"
PROMPT_VERSION: str = os.getenv("BEAUTY_PROMPT_VERSION", DEFAULT_PROMPT_VERSION).strip() or DEFAULT_PROMPT_VERSION


def get_prompt_version() -> str:
    """Return active prompt version (BEAUTY_PROMPT_VERSION env or default 'v2.1')."""
    return os.getenv("BEAUTY_PROMPT_VERSION", "").strip() or PROMPT_VERSION


class DomainValidationError(ValueError):
    """Semantic rejection from model output (e.g. no_face, no_fashion) — do not retry/fallback."""


class GeminiClientError(RuntimeError):
    """Raised when all models in the fallback chain fail, carrying CallMetrics."""

    def __init__(self, message: str, metrics: CallMetrics, cause: Exception | None = None) -> None:
        super().__init__(message)
        self.metrics = metrics
        self.cause = cause


@dataclass
class CallMetrics:
    """Observability metrics collected per Gemini API logical call."""

    endpoint: str
    model_used: str | None = None
    model_index: int = -1
    key_slot: int = 0
    attempts: int = 0
    latency_ms: int = 0
    status: str = "error"
    error_type: str | None = None
    prompt_version: str = field(default_factory=get_prompt_version)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


class KeyRotator:
    """Manages primary/backup Gemini API keys and rotates on quota exhaustion."""

    def __init__(self, keys: list[str] | None = None) -> None:
        self._explicit_keys = keys
        self._index = 0

    def get_keys(self) -> list[str]:
        if self._explicit_keys is not None:
            keys = [k for k in self._explicit_keys if k]
        else:
            keys = []
            main = os.getenv("GOOGLE_API_KEY", "").strip()
            backup = os.getenv("GOOGLE_API_KEY_BACKUP", "").strip()
            if main:
                keys.append(main)
            if backup:
                keys.append(backup)
        if not keys:
            raise ValueError("GOOGLE_API_KEY 환경변수가 설정되지 않았습니다.")
        return keys

    def has_keys(self) -> bool:
        try:
            return len(self.get_keys()) > 0
        except ValueError:
            return False

    def key_count(self) -> int:
        try:
            return len(self.get_keys())
        except ValueError:
            return 0

    def current_key(self) -> tuple[str, int]:
        keys = self.get_keys()
        slot = self._index % len(keys)
        self._index = slot
        return keys[slot], slot

    def switch_key(self) -> bool:
        keys = self.get_keys()
        if len(keys) > 1:
            self._index = (self._index + 1) % len(keys)
            return True
        return False

    def reset(self) -> None:
        self._index = 0


_default_rotator = KeyRotator()


def _image_to_part(image: Image.Image) -> types.Part:
    """Encode PIL Image as JPEG bytes wrapped in google-genai Part."""
    rgb = image.convert("RGB") if image.mode != "RGB" else image
    buf = io.BytesIO()
    rgb.save(buf, format="JPEG")
    return types.Part.from_bytes(data=buf.getvalue(), mime_type="image/jpeg")


def parse_json_response(text: str | None) -> dict[str, Any]:
    """3-stage resilient JSON parser for LLM responses.

    Stage 1: Strip markdown fences and parse directly.
    Stage 2: Extract outermost `{...}` object substring.
    Stage 3: Strip single-line `//` comments and trailing commas, then parse.
    """
    if not text or not text.strip():
        raise json.JSONDecodeError("Empty response text", text or "", 0)

    cleaned_text = text.strip()
    if cleaned_text.startswith("```"):
        lines = cleaned_text.split("\n")
        end = -1 if lines[-1].strip().startswith("```") else len(lines)
        cleaned_text = "\n".join(lines[1:end]).strip()

    # Stage 1: direct parse
    try:
        parsed = json.loads(cleaned_text)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass

    # Stage 2: extract outermost JSON object
    start = cleaned_text.find("{")
    end = cleaned_text.rfind("}")
    if start != -1 and end != -1 and end > start:
        candidate = cleaned_text[start : end + 1]
        try:
            parsed = json.loads(candidate)
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError:
            pass

        # Stage 3: clean common LLM JSON mistakes (comments + trailing commas)
        repaired = re.sub(r"(?<!:)//[^\n]*", "", candidate)
        repaired = re.sub(r",\s*([}\]])", r"\1", repaired)
        try:
            parsed = json.loads(repaired)
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError:
            pass

    # Raise informative JSONDecodeError on final failure
    parsed = json.loads(cleaned_text)
    if not isinstance(parsed, dict):
        raise json.JSONDecodeError("Expected JSON object", cleaned_text, 0)
    return parsed


def _default_client_factory(api_key: str) -> Any:
    return genai.Client(api_key=api_key)


def generate_json_with_fallback(
    image: Image.Image,
    prompt: str,
    *,
    system_instruction: str | None = None,
    endpoint: str = "unknown",
    validator: Callable[[dict[str, Any]], dict[str, Any]] | None = None,
    model_chain: list[str] | None = None,
    max_retries: int = MAX_RETRIES,
    retry_delay: float = RETRY_DELAY,
    key_rotator: KeyRotator | None = None,
    client_factory: Callable[[str], Any] | None = None,
    sleep_fn: Callable[[float], None] = time.sleep,
) -> tuple[dict[str, Any], CallMetrics]:
    """Execute Gemini Vision JSON generation with fallback chain, key rotation, and metrics."""
    rotator = key_rotator or _default_rotator
    factory = client_factory or _default_client_factory
    models = model_chain or MODEL_CHAIN

    img_part = _image_to_part(image)
    started = time.perf_counter()
    metrics = CallMetrics(endpoint=endpoint)
    last_err: Exception | None = None

    for model_index, model in enumerate(models):
        for attempt in range(max_retries):
            metrics.attempts += 1
            api_key, key_slot = rotator.current_key()
            metrics.key_slot = key_slot
            metrics.model_used = model
            metrics.model_index = model_index

            try:
                client = factory(api_key)
                config_kwargs: dict[str, Any] = {
                    "response_mime_type": "application/json",
                    "temperature": 0.0,
                }
                if system_instruction:
                    config_kwargs["system_instruction"] = system_instruction

                response = client.models.generate_content(
                    model=model,
                    contents=[prompt, img_part],
                    config=types.GenerateContentConfig(**config_kwargs),
                )
                parsed = parse_json_response(getattr(response, "text", None))
                result = validator(parsed) if validator else parsed

                metrics.status = "success"
                metrics.error_type = None
                metrics.latency_ms = int((time.perf_counter() - started) * 1000)

                logger.info(
                    "gemini_call_success",
                    extra=metrics.to_dict(),
                )
                return result, metrics

            except DomainValidationError as err:
                metrics.status = "domain_error"
                metrics.error_type = type(err).__name__
                metrics.latency_ms = int((time.perf_counter() - started) * 1000)
                logger.info(
                    "gemini_domain_rejection",
                    extra={**metrics.to_dict(), "detail": str(err)},
                )
                err.metrics = metrics  # type: ignore[attr-defined]
                raise

            except (json.JSONDecodeError, ValidationError) as err:
                last_err = err
                metrics.error_type = type(err).__name__
                logger.warning(
                    "gemini_parse_or_schema_error",
                    extra={
                        "endpoint": endpoint,
                        "model": model,
                        "attempt": attempt + 1,
                        "error_type": type(err).__name__,
                        "error": str(err)[:300],
                    },
                )
                if attempt < max_retries - 1:
                    sleep_fn(retry_delay)
                    continue
                break

            except Exception as err:
                last_err = err
                err_str = str(err)
                metrics.error_type = type(err).__name__
                if "429" in err_str or "RESOURCE_EXHAUSTED" in err_str:
                    rotated = rotator.switch_key()
                    logger.warning(
                        "gemini_quota_exhausted",
                        extra={
                            "endpoint": endpoint,
                            "model": model,
                            "attempt": attempt + 1,
                            "key_rotated": rotated,
                        },
                    )
                else:
                    logger.warning(
                        "gemini_call_retryable_error",
                        extra={
                            "endpoint": endpoint,
                            "model": model,
                            "attempt": attempt + 1,
                            "error_type": type(err).__name__,
                            "error": err_str[:300],
                        },
                    )
                if attempt < max_retries - 1:
                    sleep_fn(retry_delay)
                    continue
                break

    metrics.status = "error"
    metrics.latency_ms = int((time.perf_counter() - started) * 1000)
    logger.error(
        "gemini_all_models_failed",
        extra={**metrics.to_dict(), "error": str(last_err)[:300] if last_err else "unknown"},
    )
    message = str(last_err) if last_err else "모든 AI 모델이 응답하지 않습니다. 잠시 후 다시 시도해주세요."
    raise GeminiClientError(message, metrics=metrics, cause=last_err) from last_err
