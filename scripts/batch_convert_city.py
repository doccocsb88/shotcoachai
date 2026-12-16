#!/usr/bin/env python3
"""
Batch-convert 6 photo + lineart images for a travel city into WebP assets.

Usage:
  python3 scripts/batch_convert_city.py --city kyoto \
    --photo-dir /Users/haivu/flow-mcp-out/ShotCoach_Travel_Kyoto_Photos \
    --lineart-dir /Users/haivu/flow-mcp-out/ShotCoach_Travel_Kyoto_Outlines
"""

from __future__ import annotations

import argparse
import os
import re
from pathlib import Path

from convert_lineart_to_outline import (
    convert_outline_to_webp,
    convert_photo_to_webp,
    find_cwebp,
)


def sorted_images(directory: Path) -> list[Path]:
    def sort_key(p: Path) -> tuple[int, str]:
        nums = re.findall(r"\d+", p.stem)
        return (int(nums[-1]) if nums else 0, p.name)

    files = [
        p
        for p in directory.iterdir()
        if p.is_file() and p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
    ]
    return sorted(files, key=sort_key)


def default_out_root() -> Path:
    env_dir = os.environ.get("POSE_R2_ASSETS_DIR", "").strip()
    if env_dir:
        return Path(env_dir) / "collections"
    return Path(__file__).resolve().parents[2] / "shotcoachai-r2-assets" / "pose-collection" / "collections"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city", required=True)
    parser.add_argument("--photo-dir", required=True, type=Path)
    parser.add_argument("--lineart-dir", required=True, type=Path)
    parser.add_argument("--count", type=int, default=6)
    parser.add_argument("--prefix", default="travel")
    parser.add_argument("--out-root", type=Path, default=default_out_root())
    args = parser.parse_args()

    photos = sorted_images(args.photo_dir)
    linearts = sorted_images(args.lineart_dir)
    if len(photos) != args.count or len(linearts) != args.count:
        raise RuntimeError(
            f"Expected {args.count} photos & linearts, got photos={len(photos)} ({[p.name for p in photos]}), "
            f"linearts={len(linearts)} ({[l.name for l in linearts]})"
        )

    cwebp = find_cwebp()
    dest_root = args.out_root / f"{args.prefix}_{args.city}"
    for idx, (photo_path, lineart_path) in enumerate(zip(photos, linearts), start=1):
        pose_id = f"{args.city}_{idx:02d}"
        out_photo = dest_root / "cleaned_photos" / f"beauty__{pose_id}.webp"
        out_outline = dest_root / "outlines" / f"outline__{pose_id}.webp"
        convert_photo_to_webp(photo_path, out_photo, cwebp)
        opaque_px = convert_outline_to_webp(lineart_path, out_outline, cwebp)
        print(f"[{pose_id}] {photo_path.name} + {lineart_path.name} -> opaque_px={opaque_px}")


if __name__ == "__main__":
    main()
