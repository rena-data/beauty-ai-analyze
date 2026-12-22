"""In-memory sliding-window rate limiter with safe proxy IP extraction."""

from __future__ import annotations

import math
import os
import time
from collections.abc import Callable
from dataclasses import dataclass, field

from fastapi import Request


@dataclass
class RateLimitResult:
    """Result of a rate-limit check."""

    allowed: bool
    remaining: int
    retry_after: int = 0


@dataclass
class _Bucket:
    timestamps: list[float] = field(default_factory=list)
    window_seconds: int = 60


class RateLimiter:
    """Sliding-window in-memory rate limiter with per-key window tracking."""

    def __init__(
        self,
        cleanup_interval: float = 300.0,
        time_fn: Callable[[], float] | None = None,
    ) -> None:
        self._buckets: dict[str, _Bucket] = {}
        self._cleanup_interval = cleanup_interval
        self._time_fn = time_fn or time.time
        self._last_cleanup = self._time_fn()

    def check(self, key: str, max_requests: int, window_seconds: int) -> RateLimitResult:
        """Check whether a request is allowed and record the hit if permitted."""
        now = self._time_fn()
        if now - self._last_cleanup > self._cleanup_interval:
            self._purge_stale(now)
            self._last_cleanup = now

        bucket = self._buckets.get(key)
        if bucket is None:
            bucket = _Bucket(timestamps=[], window_seconds=window_seconds)
            self._buckets[key] = bucket
        else:
            bucket.window_seconds = window_seconds

        cutoff = now - window_seconds
        bucket.timestamps = [t for t in bucket.timestamps if t > cutoff]

        if len(bucket.timestamps) >= max_requests:
            oldest = bucket.timestamps[0]
            retry_after = max(1, math.ceil((oldest + window_seconds) - now))
            return RateLimitResult(allowed=False, remaining=0, retry_after=retry_after)

        bucket.timestamps.append(now)
        remaining = max(0, max_requests - len(bucket.timestamps))
        return RateLimitResult(allowed=True, remaining=remaining, retry_after=0)

    def is_allowed(self, key: str, max_requests: int, window_seconds: int) -> bool:
        """Boolean convenience wrapper around check()."""
        return self.check(key, max_requests, window_seconds).allowed

    def _purge_stale(self, now: float) -> None:
        """Purge expired buckets using each key's own window_seconds."""
        stale_keys = [
            key
            for key, bucket in self._buckets.items()
            if not bucket.timestamps or bucket.timestamps[-1] <= now - bucket.window_seconds
        ]
        for key in stale_keys:
            del self._buckets[key]

    def reset(self) -> None:
        """Clear all recorded rate-limit buckets."""
        self._buckets.clear()
        self._last_cleanup = self._time_fn()


def get_client_ip(request: Request, trusted_proxy_count: int | None = None) -> str:
    """Extract client IP safely using TRUSTED_PROXY_COUNT hops from X-Forwarded-For.

    When behind N trusted reverse proxies (e.g., Render = 1), the rightmost N-th
    address from X-Forwarded-For is the real client IP, preventing leftmost header spoofing.
    Set TRUSTED_PROXY_COUNT=0 to ignore X-Forwarded-For completely.
    """
    if trusted_proxy_count is None:
        raw = os.getenv("TRUSTED_PROXY_COUNT", "1").strip()
        try:
            trusted_proxy_count = max(0, int(raw))
        except ValueError:
            trusted_proxy_count = 1

    if trusted_proxy_count > 0:
        forwarded = request.headers.get("x-forwarded-for", "")
        if forwarded:
            parts = [part.strip() for part in forwarded.split(",") if part.strip()]
            if parts:
                if len(parts) >= trusted_proxy_count:
                    return parts[-trusted_proxy_count]
                return parts[0]

    return request.client.host if request.client else "unknown"


def check_daily_limit(
    daily_counter_fn: Callable[[], int | None] | None,
    max_daily: int | None = None,
) -> bool:
    """Optional global daily quota hook (e.g., backed by Supabase).

    Returns True when allowed or when daily limit is disabled (<= 0) or counter unavailable.
    """
    if max_daily is None:
        raw = os.getenv("DAILY_ANALYSIS_LIMIT", "0").strip()
        try:
            max_daily = int(raw)
        except ValueError:
            max_daily = 0

    if max_daily <= 0 or daily_counter_fn is None:
        return True

    count = daily_counter_fn()
    if count is None:
        return True
    return count < max_daily
