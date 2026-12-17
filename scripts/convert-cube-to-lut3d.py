#!/usr/bin/env python3
"""
Convert Adobe .cube 3D LUT files to ShotCoach AI's native .lut3d binary format.

Native engine spec (iOS FilmRecipeKernels.ci.metal / LiveFilmShader.metal &
Android FilmRecipeGlRenderer.kt / LiveFilmGlSurfaceView.kt):
  - Grid size: 33 x 33 x 33
  - Format: RGBA8 (uint8, alpha = 255), exact size = 143,748 bytes
  - Memory/axis order: b outer (0..32), g middle (0..32), r inner (0..32)
  - Color domain: sRGB / Rec.709 [0.0, 1.0]
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import sys
from pathlib import Path
from typing import Iterable

import numpy as np

TARGET_LUT_SIZE = 33
EXPECTED_LUT_BYTES = TARGET_LUT_SIZE * TARGET_LUT_SIZE * TARGET_LUT_SIZE * 4  # 143,748

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_IOS_DIR = ROOT_DIR / "ios" / "AIPhotoCoach" / "FilmAssets"
DEFAULT_ANDROID_DIR = ROOT_DIR / "android" / "app" / "src" / "main" / "assets" / "film"


class CubeParseError(ValueError):
    """Raised when a .cube file cannot be parsed or is not a valid 3D LUT."""


def parse_cube(path: str | Path) -> tuple[np.ndarray, int, np.ndarray, np.ndarray]:
    """
    Parse an Adobe .cube 3D LUT file.

    Returns:
        (lut, size, domain_min, domain_max) where `lut` is float32 with shape
        (size, size, size, 3) indexed as [b, g, r, c].
    """
    cube_path = Path(path)
    text = cube_path.read_text(encoding="utf-8-sig", errors="replace")

    size_3d: int | None = None
    size_1d: int | None = None
    domain_min = np.array([0.0, 0.0, 0.0], dtype=np.float32)
    domain_max = np.array([1.0, 1.0, 1.0], dtype=np.float32)
    triples: list[tuple[float, float, float]] = []

    for line_no, raw_line in enumerate(text.splitlines(), start=1):
        s = raw_line.strip()
        if not s or s.startswith("#"):
            continue
        upper = s.upper()
        if upper.startswith("TITLE") or upper.startswith("LUT_3D_INPUT_RANGE") or upper.startswith("LUT_1D_INPUT_RANGE"):
            continue
        if upper.startswith("LUT_3D_SIZE"):
            parts = s.split()
            if len(parts) < 2:
                raise CubeParseError(f"{cube_path}:{line_no}: malformed LUT_3D_SIZE")
            size_3d = int(parts[1])
            continue
        if upper.startswith("LUT_1D_SIZE"):
            parts = s.split()
            size_1d = int(parts[1]) if len(parts) >= 2 else 0
            continue
        if upper.startswith("DOMAIN_MIN"):
            parts = s.split()
            if len(parts) != 4:
                raise CubeParseError(f"{cube_path}:{line_no}: malformed DOMAIN_MIN")
            domain_min = np.array([float(parts[1]), float(parts[2]), float(parts[3])], dtype=np.float32)
            continue
        if upper.startswith("DOMAIN_MAX"):
            parts = s.split()
            if len(parts) != 4:
                raise CubeParseError(f"{cube_path}:{line_no}: malformed DOMAIN_MAX")
            domain_max = np.array([float(parts[1]), float(parts[2]), float(parts[3])], dtype=np.float32)
            continue

        parts = s.split()
        if len(parts) != 3:
            raise CubeParseError(f"{cube_path}:{line_no}: expected 3 floats, got {s!r}")
        try:
            r, g, b = float(parts[0]), float(parts[1]), float(parts[2])
        except ValueError as exc:
            raise CubeParseError(f"{cube_path}:{line_no}: invalid float triplet {s!r}") from exc
        if not (math.isfinite(r) and math.isfinite(g) and math.isfinite(b)):
            raise CubeParseError(f"{cube_path}:{line_no}: non-finite LUT value")
        triples.append((r, g, b))

    if size_1d is not None and size_3d is None:
        raise CubeParseError(f"{cube_path}: 1D LUTs are not supported (LUT_1D_SIZE={size_1d})")
    if size_3d is None or size_3d < 2:
        raise CubeParseError(f"{cube_path}: missing or invalid LUT_3D_SIZE ({size_3d})")

    expected_count = size_3d * size_3d * size_3d
    if len(triples) != expected_count:
        raise CubeParseError(
            f"{cube_path}: expected {expected_count} entries for size {size_3d}, got {len(triples)}"
        )

    lut = np.asarray(triples, dtype=np.float32).reshape((size_3d, size_3d, size_3d, 3))
    return lut, size_3d, domain_min, domain_max


def sample_lut_tetrahedral(lut: np.ndarray, srgb: np.ndarray) -> np.ndarray:
    """
    Vectorized tetrahedral interpolation matching LiveFilmShader.metal:87-135.

    Args:
        lut: float32 array with shape (N, N, N, 3) indexed as [b, g, r, c].
        srgb: float32 array with shape (..., 3) in [0, 1].

    Returns:
        float32 array with shape (..., 3) clamped to [0, 1].
    """
    lut_arr = np.asarray(lut, dtype=np.float32)
    n = lut_arr.shape[0]
    coords = np.clip(np.asarray(srgb, dtype=np.float32), 0.0, 1.0)
    scaled = coords * float(n - 1)

    r0 = np.minimum(n - 2, np.floor(scaled[..., 0]).astype(np.int32))
    g0 = np.minimum(n - 2, np.floor(scaled[..., 1]).astype(np.int32))
    b0 = np.minimum(n - 2, np.floor(scaled[..., 2]).astype(np.int32))

    r1 = r0 + 1
    g1 = g0 + 1
    b1 = b0 + 1

    dr = (scaled[..., 0] - r0)[..., None]
    dg = (scaled[..., 1] - g0)[..., None]
    db = (scaled[..., 2] - b0)[..., None]

    c000 = lut_arr[b0, g0, r0]
    c111 = lut_arr[b1, g1, r1]

    out = np.empty_like(c000)

    # Exact 6-tetrahedra branches from LiveFilmShader.metal:105-133
    m_dr_ge_dg = dr[..., 0] >= dg[..., 0]
    m_dg_ge_db = dg[..., 0] >= db[..., 0]
    m_dr_ge_db = dr[..., 0] >= db[..., 0]
    m_db_ge_dg = db[..., 0] >= dg[..., 0]
    m_db_ge_dr = db[..., 0] >= dr[..., 0]

    # Branch 1: dr >= dg and dg >= db
    m1 = m_dr_ge_dg & m_dg_ge_db
    if np.any(m1):
        c100 = lut_arr[b0[m1], g0[m1], r1[m1]]
        c110 = lut_arr[b0[m1], g1[m1], r1[m1]]
        out[m1] = (
            (1.0 - dr[m1]) * c000[m1]
            + (dr[m1] - dg[m1]) * c100
            + (dg[m1] - db[m1]) * c110
            + db[m1] * c111[m1]
        )

    # Branch 2: dr >= dg and not (dg >= db) and dr >= db
    m2 = m_dr_ge_dg & (~m_dg_ge_db) & m_dr_ge_db
    if np.any(m2):
        c100 = lut_arr[b0[m2], g0[m2], r1[m2]]
        c101 = lut_arr[b1[m2], g0[m2], r1[m2]]
        out[m2] = (
            (1.0 - dr[m2]) * c000[m2]
            + (dr[m2] - db[m2]) * c100
            + (db[m2] - dg[m2]) * c101
            + dg[m2] * c111[m2]
        )

    # Branch 3: dr >= dg and not (dg >= db) and not (dr >= db)
    m3 = m_dr_ge_dg & (~m_dg_ge_db) & (~m_dr_ge_db)
    if np.any(m3):
        c001 = lut_arr[b1[m3], g0[m3], r0[m3]]
        c101 = lut_arr[b1[m3], g0[m3], r1[m3]]
        out[m3] = (
            (1.0 - db[m3]) * c000[m3]
            + (db[m3] - dr[m3]) * c001
            + (dr[m3] - dg[m3]) * c101
            + dg[m3] * c111[m3]
        )

    # Branch 4: dr < dg and db >= dg
    m4 = (~m_dr_ge_dg) & m_db_ge_dg
    if np.any(m4):
        c001 = lut_arr[b1[m4], g0[m4], r0[m4]]
        c011 = lut_arr[b1[m4], g1[m4], r0[m4]]
        out[m4] = (
            (1.0 - db[m4]) * c000[m4]
            + (db[m4] - dg[m4]) * c001
            + (dg[m4] - dr[m4]) * c011
            + dr[m4] * c111[m4]
        )

    # Branch 5: dr < dg and not (db >= dg) and db >= dr
    m5 = (~m_dr_ge_dg) & (~m_db_ge_dg) & m_db_ge_dr
    if np.any(m5):
        c010 = lut_arr[b0[m5], g1[m5], r0[m5]]
        c011 = lut_arr[b1[m5], g1[m5], r0[m5]]
        out[m5] = (
            (1.0 - dg[m5]) * c000[m5]
            + (dg[m5] - db[m5]) * c010
            + (db[m5] - dr[m5]) * c011
            + dr[m5] * c111[m5]
        )

    # Branch 6: dr < dg and not (db >= dg) and not (db >= dr)
    m6 = (~m_dr_ge_dg) & (~m_db_ge_dg) & (~m_db_ge_dr)
    if np.any(m6):
        c010 = lut_arr[b0[m6], g1[m6], r0[m6]]
        c110 = lut_arr[b0[m6], g1[m6], r1[m6]]
        out[m6] = (
            (1.0 - dg[m6]) * c000[m6]
            + (dg[m6] - dr[m6]) * c010
            + (dr[m6] - db[m6]) * c110
            + db[m6] * c111[m6]
        )

    return np.clip(out, 0.0, 1.0)


def cube_to_lut3d_bytes(path: str | Path) -> tuple[bytes, dict]:
    """
    Parse a .cube file and return (raw_rgba8_bytes, metadata_dict).
    """
    lut, src_size, domain_min, domain_max = parse_cube(path)
    is_unit_domain = (
        np.allclose(domain_min, 0.0, atol=1e-4)
        and np.allclose(domain_max, 1.0, atol=1e-4)
    )

    if src_size == TARGET_LUT_SIZE and is_unit_domain:
        resampled = np.clip(lut, 0.0, 1.0)
    else:
        axis = np.linspace(0.0, 1.0, TARGET_LUT_SIZE, dtype=np.float32)
        bb, gg, rr = np.meshgrid(axis, axis, axis, indexing="ij")
        grid_rgb = np.stack([rr, gg, bb], axis=-1)  # (33, 33, 33, 3) with r,g,b coords
        span = np.where(np.abs(domain_max - domain_min) > 1e-6, domain_max - domain_min, 1.0)
        mapped = np.clip((grid_rgb - domain_min) / span, 0.0, 1.0)
        resampled = sample_lut_tetrahedral(lut, mapped)

    rgb_u8 = np.clip(np.round(resampled * 255.0), 0, 255).astype(np.uint8)
    alpha = np.full((TARGET_LUT_SIZE, TARGET_LUT_SIZE, TARGET_LUT_SIZE, 1), 255, dtype=np.uint8)
    rgba = np.concatenate([rgb_u8, alpha], axis=-1)
    raw_bytes = rgba.tobytes()
    if len(raw_bytes) != EXPECTED_LUT_BYTES:
        raise RuntimeError(f"Unexpected output size {len(raw_bytes)} != {EXPECTED_LUT_BYTES}")

    meta = {
        "src_size": src_size,
        "resampled": not (src_size == TARGET_LUT_SIZE and is_unit_domain),
        "src_min": float(lut.min()),
        "src_max": float(lut.max()),
        "byte_count": len(raw_bytes),
        "sha256": hashlib.sha256(raw_bytes).hexdigest(),
    }
    return raw_bytes, meta


def convert_one(
    source_path: str | Path,
    lut_id: str,
    *,
    dry_run: bool = False,
    out_dirs: Iterable[Path] = (DEFAULT_IOS_DIR, DEFAULT_ANDROID_DIR),
) -> dict:
    """Convert one .cube file to <lut_id>.lut3d (or validate in dry-run mode)."""
    safe_id = lut_id.strip()
    if not safe_id or "/" in safe_id or "\\" in safe_id:
        raise ValueError(f"Invalid lut_id: {lut_id!r}")

    raw_bytes, meta = cube_to_lut3d_bytes(source_path)
    written_paths: list[str] = []

    if not dry_run:
        for d in out_dirs:
            d.mkdir(parents=True, exist_ok=True)
            out_path = d / f"{safe_id}.lut3d"
            out_path.write_bytes(raw_bytes)
            written_paths.append(str(out_path))

        # Verify byte-for-byte parity across written targets
        if len(written_paths) > 1:
            ref = Path(written_paths[0]).read_bytes()
            for p_str in written_paths[1:]:
                if Path(p_str).read_bytes() != ref:
                    raise RuntimeError(f"Mismatch between written LUT files: {written_paths[0]} vs {p_str}")

    mode = "DRY-RUN" if dry_run else "WROTE"
    print(
        f"[{mode}] {safe_id}.lut3d | src={meta['src_size']}^3 -> 33^3 RGBA8 "
        f"({meta['byte_count']} bytes, OK) | sha256={meta['sha256'][:12]}... "
        f"| src_range=[{meta['src_min']:.4f}, {meta['src_max']:.4f}]"
    )
    if written_paths:
        for wp in written_paths:
            print(f"   -> {os.path.relpath(wp, ROOT_DIR)}")

    return {"id": safe_id, "source": str(source_path), "written": written_paths, **meta}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Convert .cube 3D LUTs to ShotCoach AI 33^3 RGBA8 .lut3d binaries."
    )
    parser.add_argument("--input", help="Path to a single .cube file")
    parser.add_argument("--id", help="Target lutId (without .lut3d extension) when using --input")
    parser.add_argument(
        "--manifest",
        help="Path to JSON manifest list of {\"id\": \"...\", \"source\": \"...\"} entries",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate and convert in memory without writing files to ios/ or android/",
    )
    args = parser.parse_args(argv)

    if bool(args.input) == bool(args.manifest):
        parser.error("Specify either --input (with --id) or --manifest")

    if args.input:
        if not args.id:
            parser.error("--id is required when using --input")
        convert_one(args.input, args.id, dry_run=args.dry_run)
        return 0

    manifest_path = Path(args.manifest)
    entries = json.loads(manifest_path.read_text(encoding="utf-8"))
    if not isinstance(entries, list) or not entries:
        raise ValueError(f"Manifest must be a non-empty JSON list: {manifest_path}")

    for item in entries:
        src = Path(item["source"])
        if not src.is_absolute():
            src = (manifest_path.parent / src).resolve()
            if not src.exists():
                src = (ROOT_DIR / item["source"]).resolve()
        convert_one(src, item["id"], dry_run=args.dry_run)

    print(f"Done: processed {len(entries)} LUT(s).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
