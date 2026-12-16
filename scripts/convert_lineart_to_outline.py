#!/usr/bin/env python3
"""
Convert a reference photo and its black-on-white person line-art image
into ShotCoach Pose Collection WebP assets (1024x1024):
- cleaned_photos/beauty__<poseId>.webp (RGB, cwebp -q 85 -m 6)
- outlines/outline__<poseId>.webp     (RGBA, white stroke + thin dark edge, lossless WebP)

Usage:
  python3 scripts/convert_lineart_to_outline.py \
    --photo /path/to/photo.jpeg \
    --lineart /path/to/lineart.jpeg \
    --out-photo ../shotcoachai-r2-assets/pose-collection/collections/travel_paris/cleaned_photos/beauty__paris_01.webp \
    --out-outline ../shotcoachai-r2-assets/pose-collection/collections/travel_paris/outlines/outline__paris_01.webp
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
import tempfile
from pathlib import Path

import cv2
import numpy as np
from PIL import Image


TARGET_SIZE = 1024
PHOTO_WEBP_QUALITY = 85


def find_cwebp() -> str:
    for candidate in ("cwebp", "/opt/homebrew/bin/cwebp", "/usr/local/bin/cwebp"):
        resolved = shutil.which(candidate) or (candidate if Path(candidate).exists() else None)
        if resolved:
            return resolved
    raise RuntimeError("cwebp not found. Install with: brew install webp")


def convert_photo_to_webp(src_path: Path, dest_path: Path, cwebp: str) -> None:
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    img = Image.open(src_path).convert("RGB")
    if img.size != (TARGET_SIZE, TARGET_SIZE):
        img = img.resize((TARGET_SIZE, TARGET_SIZE), Image.Resampling.LANCZOS)

    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
        tmp_path = Path(tmp.name)
    try:
        img.save(tmp_path, format="PNG")
        subprocess.run(
            [cwebp, "-q", str(PHOTO_WEBP_QUALITY), "-m", "6", str(tmp_path), "-o", str(dest_path)],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    finally:
        tmp_path.unlink(missing_ok=True)


def lineart_to_rgba(lineart_path: Path, threshold: int = 210, min_component_area: int = 12) -> Image.Image:
    gray_img = Image.open(lineart_path).convert("L")
    if gray_img.size != (TARGET_SIZE, TARGET_SIZE):
        gray_img = gray_img.resize((TARGET_SIZE, TARGET_SIZE), Image.Resampling.LANCZOS)

    gray = np.array(gray_img, dtype=np.uint8)
    raw_mask = (gray < threshold).astype(np.uint8)

    # Remove tiny isolated specks
    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(raw_mask, connectivity=8)
    clean_mask = np.zeros_like(raw_mask)
    for label_idx in range(1, num_labels):
        if stats[label_idx, cv2.CC_STAT_AREA] >= min_component_area:
            clean_mask[labels == label_idx] = 1

    # 1px dark outer border so white lines stay legible on bright scenes
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    dilated = cv2.dilate(clean_mask, kernel, iterations=1)
    border_only = (dilated == 1) & (clean_mask == 0)

    rgba = np.zeros((TARGET_SIZE, TARGET_SIZE, 4), dtype=np.uint8)

    # Dark semi-opaque outer rim
    rgba[border_only] = (45, 45, 45, 220)

    # Anti-aliased bright white interior stroke
    stroke_strength = np.clip((255.0 - gray.astype(np.float32)) / (255.0 - 110.0), 0.35, 1.0)
    stroke_alpha = np.clip(stroke_strength * 255.0, 0, 255).astype(np.uint8)
    stroke_mask = clean_mask == 1
    rgba[stroke_mask, 0] = 255
    rgba[stroke_mask, 1] = 255
    rgba[stroke_mask, 2] = 255
    rgba[stroke_mask, 3] = stroke_alpha[stroke_mask]

    return Image.fromarray(rgba, mode="RGBA")


def convert_outline_to_webp(src_path: Path, dest_path: Path, cwebp: str) -> int:
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    rgba_img = lineart_to_rgba(src_path)
    arr = np.array(rgba_img)
    opaque_pixels = int(np.count_nonzero(arr[..., 3] > 20))

    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
        tmp_path = Path(tmp.name)
    try:
        rgba_img.save(tmp_path, format="PNG")
        subprocess.run(
            [cwebp, "-lossless", "-exact", "-m", "6", str(tmp_path), "-o", str(dest_path)],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    finally:
        tmp_path.unlink(missing_ok=True)

    return opaque_pixels


def main() -> None:
    parser = argparse.ArgumentParser(description="Convert photo + lineart into ShotCoach WebP pose assets.")
    parser.add_argument("--photo", required=True, type=Path, help="Source reference photo path")
    parser.add_argument("--lineart", required=True, type=Path, help="Source black-on-white lineart path")
    parser.add_argument("--out-photo", required=True, type=Path, help="Output beauty__*.webp path")
    parser.add_argument("--out-outline", required=True, type=Path, help="Output outline__*.webp path")
    args = parser.parse_args()

    cwebp = find_cwebp()
    convert_photo_to_webp(args.photo, args.out_photo, cwebp)
    opaque_px = convert_outline_to_webp(args.lineart, args.out_outline, cwebp)
    print(f"Converted photo -> {args.out_photo}")
    print(f"Converted outline -> {args.out_outline} (opaque_px={opaque_px})")


if __name__ == "__main__":
    main()
