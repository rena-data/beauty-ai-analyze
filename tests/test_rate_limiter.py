"""Unit tests for utils.rate_limiter (per-key window purge fix, XFF IP extraction, daily hook)."""

from __future__ import annotations

from types import SimpleNamespace

from utils.rate_limiter import RateLimiter, check_daily_limit, get_client_ip


class _FakeClock:
    def __init__(self, start: float = 1000.0) -> None:
        self.now = start

    def __call__(self) -> float:
        return self.now

    def advance(self, seconds: float) -> None:
        self.now += seconds


def _make_request(client_host: str = "127.0.0.1", xff: str | None = None):
    headers = {}
    if xff is not None:
        headers["x-forwarded-for"] = xff
    return SimpleNamespace(headers=headers, client=SimpleNamespace(host=client_host))


def test_sliding_window_blocks_and_returns_retry_after() -> None:
    clock = _FakeClock(1000.0)
    limiter = RateLimiter(time_fn=clock)

    r1 = limiter.check("1.2.3.4:analyze", max_requests=2, window_seconds=60)
    r2 = limiter.check("1.2.3.4:analyze", max_requests=2, window_seconds=60)
    r3 = limiter.check("1.2.3.4:analyze", max_requests=2, window_seconds=60)

    assert r1.allowed is True and r1.remaining == 1
    assert r2.allowed is True and r2.remaining == 0
    assert r3.allowed is False and r3.retry_after == 60

    clock.advance(61.0)
    r4 = limiter.check("1.2.3.4:analyze", max_requests=2, window_seconds=60)
    assert r4.allowed is True


def test_purge_stale_does_not_evict_longer_window_keys() -> None:
    """Regression test: triggering cleanup with a short window must NOT delete an active long-window key."""
    clock = _FakeClock(1000.0)
    limiter = RateLimiter(cleanup_interval=100.0, time_fn=clock)

    # Long-window key (3600s, limit 1) hits at t=1000
    assert limiter.is_allowed("ip:daily", max_requests=1, window_seconds=3600) is True

    # Advance 200s (> cleanup_interval=100, > short window=60, but < long window=3600)
    clock.advance(200.0)

    # Short-window key triggers _purge_stale
    assert limiter.is_allowed("ip:fast", max_requests=5, window_seconds=60) is True

    # Long-window key MUST still be tracked and blocked!
    assert limiter.is_allowed("ip:daily", max_requests=1, window_seconds=3600) is False


def test_get_client_ip_respects_trusted_proxy_count() -> None:
    # Attacker spoofs leftmost IP; Render appends real client IP as rightmost hop
    req = _make_request(client_host="10.0.0.1", xff="9.9.9.9, 203.0.113.42")

    assert get_client_ip(req, trusted_proxy_count=1) == "203.0.113.42"
    assert get_client_ip(req, trusted_proxy_count=2) == "9.9.9.9"
    assert get_client_ip(req, trusted_proxy_count=0) == "10.0.0.1"


def test_check_daily_limit_hook() -> None:
    assert check_daily_limit(lambda: 500, max_daily=0) is True  # disabled
    assert check_daily_limit(lambda: 500, max_daily=1000) is True
    assert check_daily_limit(lambda: 1000, max_daily=1000) is False
    assert check_daily_limit(lambda: None, max_daily=1000) is True
