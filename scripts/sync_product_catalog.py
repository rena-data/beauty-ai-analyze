#!/usr/bin/env python3
"""CLI tool to enrich product catalog JSON files with real images & direct mall URLs."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

load_dotenv(ROOT / ".env")

from utils.product_media import (  # noqa: E402
    _matches_preferred_mall,
    is_naver_shopping_configured,
    is_search_url,
    lookup_product_media,
)


def _catalog_files(data_dir: Path) -> list[tuple[Path, str]]:
    files: list[tuple[Path, str]] = []
    for path in sorted(data_dir.glob("beauty_products*.json")):
        files.append((path, "beauty"))
    for path in sorted(data_dir.glob("fashion_products*.json")):
        files.append((path, "fashion"))
    return files


def sync_catalogs(
    data_dir: Path | None = None,
    *,
    dry_run: bool = False,
    limit: int | None = None,
) -> dict[str, int]:
    """Enrich beauty & fashion JSON catalogs via Naver Shopping API.

    Returns summary counts: ``files_processed``, ``files_updated``,
    ``items_inspected``, ``images_added``, ``urls_upgraded``.
    """
    target_dir = data_dir or (ROOT / "data")
    stats = {
        "files_processed": 0,
        "files_updated": 0,
        "items_inspected": 0,
        "images_added": 0,
        "urls_upgraded": 0,
    }

    remaining = limit if (limit is not None and limit > 0) else None

    for path, kind in _catalog_files(target_dir):
        if remaining is not None and remaining <= 0:
            break

        with open(path, encoding="utf-8") as fh:
            data: dict[str, Any] = json.load(fh)

        stats["files_processed"] += 1
        file_changed = False

        for _season_key, categories in data.items():
            if not isinstance(categories, dict):
                continue
            for _cat_key, items in categories.items():
                if not isinstance(items, list):
                    continue
                for item in items:
                    if remaining is not None and remaining <= 0:
                        break
                    if not isinstance(item, dict):
                        continue

                    existing_image = str(item.get("image_url") or "").strip()
                    existing_buy = str(item.get("buy_url") or "").strip()
                    needs_image = not existing_image
                    needs_buy = is_search_url(existing_buy)
                    if not needs_image and not needs_buy:
                        continue

                    stats["items_inspected"] += 1
                    if remaining is not None:
                        remaining -= 1

                    media = lookup_product_media(
                        str(item.get("brand") or ""),
                        str(item.get("name") or ""),
                        kind=kind,
                    )
                    if not media:
                        continue

                    found_image = media.get("image_url") or ""
                    found_buy = media.get("buy_url") or ""
                    found_mall = media.get("mall_name") or ""

                    if needs_image and found_image:
                        item["image_url"] = found_image
                        stats["images_added"] += 1
                        file_changed = True

                    if (
                        needs_buy
                        and found_buy
                        and not is_search_url(found_buy)
                        and (
                            _matches_preferred_mall(found_mall, found_buy, kind)
                            or not existing_buy
                        )
                    ):
                        item["buy_url"] = found_buy
                        stats["urls_upgraded"] += 1
                        file_changed = True

                if remaining is not None and remaining <= 0:
                    break
            if remaining is not None and remaining <= 0:
                break

        if file_changed:
            stats["files_updated"] += 1
            if not dry_run:
                with open(path, "w", encoding="utf-8") as fh:
                    json.dump(data, fh, ensure_ascii=False, indent=2)
                    fh.write("\n")

    return stats


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Enrich beauty/fashion product catalogs with real images and direct mall URLs."
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Preview changes without modifying JSON files.",
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=None,
        help="Maximum number of catalog items to look up.",
    )
    parser.add_argument(
        "--data-dir",
        type=Path,
        default=ROOT / "data",
        help="Directory containing beauty_products*.json and fashion_products*.json.",
    )
    args = parser.parse_args(argv)

    if not is_naver_shopping_configured():
        print(
            "NAVER_CLIENT_ID and NAVER_CLIENT_SECRET are not configured; skipping catalog sync.",
            file=sys.stderr,
        )
        return 1

    stats = sync_catalogs(args.data_dir, dry_run=args.dry_run, limit=args.limit)
    mode = "DRY-RUN" if args.dry_run else "SYNC"
    print(
        f"[{mode}] files={stats['files_processed']} updated={stats['files_updated']} "
        f"inspected={stats['items_inspected']} images_added={stats['images_added']} "
        f"urls_upgraded={stats['urls_upgraded']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
