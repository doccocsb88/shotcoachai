#!/usr/bin/env python3
"""
Generates optimized Android Adaptive Icons (108dp background, foreground, monochrome)
and legacy launcher icons (48dp square & round) across mdpi..xxxhdpi for the default
app icon and all alternate app icons, plus Expo root adaptive icon assets.
"""

import os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent

ICONS = [
    (
        "default",
        "ic_launcher",
        ROOT / "ios/AIPhotoCoach/Images.xcassets/AppIcon.appiconset/App-Icon-1024x1024@1x.png",
    ),
    (
        "live_coach",
        "ic_launcher_live_coach",
        ROOT / "ios/AIPhotoCoach/Images.xcassets/AppIconLiveCoach.appiconset/App-Icon-1024x1024@1x.png",
    ),
    (
        "pose_horizon",
        "ic_launcher_pose_horizon",
        ROOT / "ios/AIPhotoCoach/Images.xcassets/AppIconPoseHorizon.appiconset/App-Icon-1024x1024@1x.png",
    ),
    (
        "silver_monolith",
        "ic_launcher_silver_monolith",
        ROOT / "ios/AIPhotoCoach/Images.xcassets/AppIconSilverMonolith.appiconset/App-Icon-1024x1024@1x.png",
    ),
    (
        "obsidian_crimson",
        "ic_launcher_obsidian_crimson",
        ROOT / "ios/AIPhotoCoach/Images.xcassets/AppIconObsidianCrimson.appiconset/App-Icon-1024x1024@1x.png",
    ),
    (
        "cobalt_iris",
        "ic_launcher_cobalt_iris",
        ROOT / "ios/AIPhotoCoach/Images.xcassets/AppIconCobaltIris.appiconset/App-Icon-1024x1024@1x.png",
    ),
]

DENSITIES = [
    ("mdpi", 108, 48),
    ("hdpi", 162, 72),
    ("xhdpi", 216, 96),
    ("xxhdpi", 324, 144),
    ("xxxhdpi", 432, 192),
]


def superellipse_sdf_mask(H, W, cx, cy, rx, ry, power=4.0, aa=2.0):
    yy, xx = np.mgrid[0:H, 0:W]
    dx = np.abs(xx - cx) / rx
    dy = np.abs(yy - cy) / ry
    val = (dx**power + dy**power) ** (1.0 / power)
    px_dist = (val - 1.0) * min(rx, ry)
    return np.clip(0.5 - px_dist / aa, 0.0, 1.0)


def fit_poly_bg(arr, mask_bg, degree=3):
    H, W, _ = arr.shape
    yy, xx = np.mgrid[0:H, 0:W]
    xn = (xx / (W - 1.0)) - 0.5
    yn = (yy / (H - 1.0)) - 0.5

    xb = xn[mask_bg]
    yb = yn[mask_bg]

    def design(x, y):
        cols = [np.ones_like(x), x, y, x * x, x * y, y * y]
        if degree >= 3:
            cols += [x**3, (x**2) * y, x * (y**2), y**3]
        return np.column_stack(cols)

    A = design(xb, yb)
    Af = design(xn.ravel(), yn.ravel())

    xe = 0.64 * np.tanh((xn.ravel() * 1.32) / 0.64)
    ye = 0.64 * np.tanh((yn.ravel() * 1.32) / 0.64)
    Ae = design(xe, ye)

    bg_orig = np.zeros_like(arr)
    bg_108 = np.zeros_like(arr)
    for c in range(3):
        reg = np.zeros(A.shape[1])
        if degree >= 3:
            reg[6:] = 120.0
        ATA = A.T @ A + np.diag(reg)
        ATb = A.T @ arr[mask_bg, c]
        coef = np.linalg.solve(ATA, ATb)
        bg_orig[:, :, c] = np.clip((Af @ coef).reshape(H, W), 0, 255)
        bg_108[:, :, c] = np.clip((Ae @ coef).reshape(H, W), 0, 255)
    return bg_orig, bg_108


def unmix_glass_on_gradient(arr, bg_orig, clean_radius_mask=None, noise_floor=5.5, noise_span=10.0):
    diff = arr - bg_orig
    pos = np.maximum(diff, 0.0) / np.maximum(255.0 - bg_orig, 1.0)
    neg = np.maximum(-diff, 0.0) / np.maximum(bg_orig, 1.0)
    a_min = np.max(np.maximum(pos, neg), axis=2)

    dist = np.linalg.norm(diff, axis=2)
    noise_gate = np.clip((dist - noise_floor) / noise_span, 0.0, 1.0)
    noise_gate = noise_gate * noise_gate * (3.0 - 2.0 * noise_gate)
    if clean_radius_mask is not None:
        noise_gate = noise_gate * clean_radius_mask

    a_boosted = np.clip(a_min * 1.12, a_min, 1.0)
    alpha = a_boosted * noise_gate
    alpha = np.where(noise_gate >= 0.999, np.maximum(alpha, a_min), alpha)

    fg_rgb = np.zeros_like(arr)
    valid = alpha > 1e-4
    for c in range(3):
        fg_c = (arr[:, :, c] - (1.0 - alpha) * bg_orig[:, :, c]) / np.maximum(alpha, 1e-4)
        fg_rgb[:, :, c] = np.where(valid, np.clip(fg_c, 0.0, 255.0), 0.0)

    rgba = np.dstack([fg_rgb, alpha * 255.0]).astype(np.uint8)
    return Image.fromarray(rgba, mode="RGBA")


def synthesize_brushed_metal_grain(H, W, strength=2.2, seed=17):
    rng = np.random.default_rng(seed)
    noise = rng.standard_normal((H, W)).astype(np.float32)
    n_img = Image.fromarray(np.clip(noise * 32.0 + 128.0, 0, 255).astype(np.uint8), "L")
    streaked = n_img.resize((W // 22, H), Image.Resampling.BILINEAR).resize((W, H), Image.Resampling.BICUBIC)
    arr_s = np.array(streaked, dtype=np.float32) - 128.0
    low = np.array(streaked.filter(ImageFilter.GaussianBlur(10.0)), dtype=np.float32) - 128.0
    hp = arr_s - low
    hp = hp / (np.std(hp) + 1e-6) * strength
    return hp[:, :, None]


def build_monochrome_108(name, orig_arr, fg_108, scale, offset_xy):
    H, W = 1024, 1024
    ox, oy = offset_xy
    target_px = int(round(1024 * scale))

    if name == "default":
        fg_arr = np.array(fg_108, dtype=np.float32)
        a = fg_arr[:, :, 3] / 255.0
        lum = (0.299 * fg_arr[:, :, 0] + 0.587 * fg_arr[:, :, 1] + 0.114 * fg_arr[:, :, 2]) / 255.0
        sig = a * lum
        stroke = np.clip((sig - 0.44) / 0.16, 0.0, 1.0)
        body = np.clip((sig - 0.25) / 0.18, 0.0, 1.0) * 0.28
        mono_a = np.maximum(stroke, body)
    elif name == "cobalt_iris":
        fg_arr = np.array(fg_108, dtype=np.float32)
        a = fg_arr[:, :, 3] / 255.0
        lum = (0.299 * fg_arr[:, :, 0] + 0.587 * fg_arr[:, :, 1] + 0.114 * fg_arr[:, :, 2]) / 255.0
        sig = a * lum
        mono_a = np.clip((sig - 0.38) / 0.20, 0.0, 1.0)
    elif name == "live_coach":
        sub = np.array(
            Image.fromarray(orig_arr.astype(np.uint8)).resize((target_px, target_px), Image.Resampling.LANCZOS),
            dtype=np.float32,
        )
        canvas = np.zeros((H, W, 3), dtype=np.float32)
        canvas[oy : oy + target_px, ox : ox + target_px] = sub
        lum = (0.2126 * canvas[:, :, 0] + 0.7152 * canvas[:, :, 1] + 0.0722 * canvas[:, :, 2]) / 255.0
        housing = superellipse_sdf_mask(
            H, W, ox + target_px * 0.5, oy + target_px * 0.5, target_px * 0.342, target_px * 0.308, power=5.5, aa=2.5
        )
        inner_screen = superellipse_sdf_mask(
            H, W, ox + target_px * 0.5, oy + target_px * 0.5, target_px * 0.288, target_px * 0.254, power=5.5, aa=2.5
        )
        rim = np.clip(housing - inner_screen, 0.0, 1.0)
        screen_elements = inner_screen * np.clip((lum - 0.22) / 0.22, 0.0, 1.0)
        mono_a = np.maximum(rim, screen_elements)
    elif name == "pose_horizon":
        sub = np.array(
            Image.fromarray(orig_arr.astype(np.uint8)).resize((target_px, target_px), Image.Resampling.LANCZOS),
            dtype=np.float32,
        )
        canvas = np.zeros((H, W, 3), dtype=np.float32)
        canvas[oy : oy + target_px, ox : ox + target_px] = sub
        lum = (0.2126 * canvas[:, :, 0] + 0.7152 * canvas[:, :, 1] + 0.0722 * canvas[:, :, 2]) / 255.0
        blue_excess = np.clip((canvas[:, :, 2] - canvas[:, :, 0]) / 255.0, 0.0, 1.0)
        cx, cy = ox + target_px * 0.5, oy + target_px * (513.5 / 1024.0)
        outer = superellipse_sdf_mask(
            H, W, cx, cy, target_px * (431.0 / 1024.0), target_px * (431.0 / 1024.0), power=2.0, aa=2.0
        )
        inner = superellipse_sdf_mask(
            H, W, cx, cy, target_px * (335.0 / 1024.0), target_px * (335.0 / 1024.0), power=2.0, aa=2.0
        )
        bezel_ring = np.clip(outer - inner, 0.0, 1.0) * np.clip((lum - 0.16) / 0.24, 0.25, 1.0)
        subject = inner * np.clip((np.maximum(lum, blue_excess * 1.3) - 0.24) / 0.22, 0.0, 1.0)
        mono_a = np.maximum(bezel_ring, subject)
    elif name == "silver_monolith":
        sub = np.array(
            Image.fromarray(orig_arr.astype(np.uint8)).resize((target_px, target_px), Image.Resampling.LANCZOS),
            dtype=np.float32,
        )
        canvas = np.zeros((H, W, 3), dtype=np.float32)
        canvas[oy : oy + target_px, ox : ox + target_px] = sub
        lum = (0.2126 * canvas[:, :, 0] + 0.7152 * canvas[:, :, 1] + 0.0722 * canvas[:, :, 2]) / 255.0
        cx, cy = ox + target_px * (511.0 / 1024.0), oy + target_px * (511.0 / 1024.0)
        housing = superellipse_sdf_mask(
            H, W, cx, cy, target_px * (300.0 / 1024.0), target_px * (300.0 / 1024.0), power=4.3, aa=2.0
        )
        lens_hole = superellipse_sdf_mask(
            H, W, cx, cy, target_px * (242.0 / 1024.0), target_px * (242.0 / 1024.0), power=2.0, aa=2.0
        )
        frame = np.clip(housing - lens_hole, 0.0, 1.0)
        blades = superellipse_sdf_mask(
            H, W, cx, cy, target_px * (218.0 / 1024.0), target_px * (218.0 / 1024.0), power=2.0, aa=2.0
        )
        center_well = superellipse_sdf_mask(
            H, W, cx, cy, target_px * (58.0 / 1024.0), target_px * (58.0 / 1024.0), power=2.0, aa=2.0
        )
        blade_body = np.clip(blades - center_well, 0.0, 1.0) * np.clip((lum - 0.14) / 0.25, 0.0, 0.85)
        star = center_well * np.clip((lum - 0.30) / 0.30, 0.0, 1.0)
        mono_a = np.maximum(frame, np.maximum(blade_body, star))
    elif name == "obsidian_crimson":
        sub = np.array(
            Image.fromarray(orig_arr.astype(np.uint8)).resize((target_px, target_px), Image.Resampling.LANCZOS),
            dtype=np.float32,
        )
        canvas = np.zeros((H, W, 3), dtype=np.float32)
        canvas[oy : oy + target_px, ox : ox + target_px] = sub
        lum = (0.2126 * canvas[:, :, 0] + 0.7152 * canvas[:, :, 1] + 0.0722 * canvas[:, :, 2]) / 255.0
        red_dot = np.clip((canvas[:, :, 0] - canvas[:, :, 1]) / 120.0, 0.0, 1.0)
        cx, cy = ox + target_px * (511.0 / 1024.0), oy + target_px * (511.5 / 1024.0)
        outer = superellipse_sdf_mask(
            H, W, cx, cy, target_px * (348.5 / 1024.0), target_px * (348.5 / 1024.0), power=2.0, aa=2.0
        )
        mono_a = outer * np.clip(np.maximum((lum - 0.14) / 0.28, red_dot), 0.0, 1.0)
        outer_rim = (
            np.clip(
                outer
                - superellipse_sdf_mask(
                    H, W, cx, cy, target_px * (326.0 / 1024.0), target_px * (326.0 / 1024.0), power=2.0, aa=2.0
                ),
                0.0,
                1.0,
            )
            * 0.85
        )
        mono_a = np.maximum(mono_a, outer_rim)

    rgba = np.zeros((H, W, 4), dtype=np.uint8)
    rgba[:, :, 3] = np.clip(mono_a * 255.0, 0, 255).astype(np.uint8)
    return Image.fromarray(rgba, mode="RGBA")


def process_icon(name, path):
    im = Image.open(path).convert("RGB")
    arr = np.array(im, dtype=np.float32)
    H, W, _ = arr.shape
    yy, xx = np.mgrid[0:H, 0:W]

    if name in ("default", "cobalt_iris"):
        border = (xx < 56) | (xx >= W - 56) | (yy < 56) | (yy >= H - 56)
        bg1, _ = fit_poly_bg(arr, border, degree=2)
        res1 = np.linalg.norm(arr - bg1, axis=2)
        refined_bg_mask = border | (res1 < 5.5)
        bg_orig, bg_108 = fit_poly_bg(arr, refined_bg_mask, degree=3)
        reach = superellipse_sdf_mask(H, W, 512.0, 516.0, 468.0, 472.0, power=4.0, aa=28.0)
        fg_orig = unmix_glass_on_gradient(arr, bg_orig, clean_radius_mask=reach, noise_floor=5.5, noise_span=11.0)
        bg_img = Image.fromarray(bg_108.astype(np.uint8), "RGB")
    elif name == "pose_horizon":
        border = ((xx - 512) ** 2 + (yy - 513.5) ** 2) > (472**2)
        bg_orig, bg_108 = fit_poly_bg(arr, border, degree=3)
        solid = superellipse_sdf_mask(H, W, 512.0, 513.5, 432.5, 432.5, power=2.0, aa=2.2)
        shadow_reach = superellipse_sdf_mask(H, W, 512.0, 522.0, 486.0, 486.0, power=2.0, aa=28.0)
        fg_unmixed = np.array(unmix_glass_on_gradient(arr, bg_orig, clean_radius_mask=shadow_reach), dtype=np.float32)
        a = np.maximum(fg_unmixed[:, :, 3] / 255.0, solid)
        rgb = fg_unmixed[:, :, :3] * (1.0 - solid[:, :, None]) + arr * solid[:, :, None]
        fg_orig = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.clip(a * 255.0, 0, 255)]).astype(np.uint8), "RGBA")
        bg_img = Image.fromarray(bg_108.astype(np.uint8), "RGB")
    elif name == "obsidian_crimson":
        border = ((xx - 511) ** 2 + (yy - 512) ** 2) > (455**2)
        bg_orig, bg_108 = fit_poly_bg(arr, border, degree=3)
        solid = superellipse_sdf_mask(H, W, 511.0, 511.5, 348.5, 348.5, power=2.0, aa=2.2)
        shadow_mask = superellipse_sdf_mask(H, W, 519.0, 523.0, 366.0, 366.0, power=2.0, aa=36.0) * 0.48
        a = np.maximum(solid, shadow_mask * (1.0 - solid))
        rgb = arr * solid[:, :, None]
        fg_orig = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.clip(a * 255.0, 0, 255)]).astype(np.uint8), "RGBA")
        bg_img = Image.fromarray(bg_108.astype(np.uint8), "RGB")
    elif name == "live_coach":
        border = (xx < 110) | (xx > 914) | (yy < 140) | (yy > 890)
        bg_orig, bg_108 = fit_poly_bg(arr, border, degree=3)
        bg_108 = np.clip(bg_108 + synthesize_brushed_metal_grain(H, W, strength=2.2, seed=17), 0, 255)
        core = superellipse_sdf_mask(H, W, 511.5, 511.5, 351.0, 317.0, power=5.4, aa=2.5)
        shadow_reach = superellipse_sdf_mask(H, W, 512.0, 524.0, 405.0, 372.0, power=5.2, aa=38.0)
        shadow_diff = np.clip(
            (np.mean(bg_orig, axis=2) - np.mean(arr, axis=2)) / np.maximum(np.mean(bg_orig, axis=2), 1.0), 0.0, 1.0
        )
        shadow_a = np.clip((shadow_diff - 0.03) / 0.97, 0.0, 0.65) * shadow_reach * (1.0 - core)
        a = np.maximum(core, shadow_a)
        rgb = arr * core[:, :, None]
        fg_orig = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.clip(a * 255.0, 0, 255)]).astype(np.uint8), "RGBA")
        bg_img = Image.fromarray(bg_108.astype(np.uint8), "RGB")
    elif name == "silver_monolith":
        border = (xx < 140) | (xx > 884) | (yy < 140) | (yy > 884)
        bg_orig, bg_108 = fit_poly_bg(arr, border, degree=3)
        core = superellipse_sdf_mask(H, W, 511.0, 511.0, 302.0, 302.0, power=4.35, aa=2.5)
        shadow_reach = superellipse_sdf_mask(H, W, 511.0, 526.0, 355.0, 365.0, power=4.3, aa=38.0)
        shadow_diff = np.clip(
            (np.mean(bg_orig, axis=2) - np.mean(arr, axis=2)) / np.maximum(np.mean(bg_orig, axis=2), 1.0), 0.0, 1.0
        )
        shadow_a = np.clip((shadow_diff - 0.025) / 0.975, 0.0, 0.55) * shadow_reach * (1.0 - core)
        a = np.maximum(core, shadow_a)
        rgb = arr * core[:, :, None]
        fg_orig = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.clip(a * 255.0, 0, 255)]).astype(np.uint8), "RGBA")
        bg_img = Image.fromarray(bg_108.astype(np.uint8), "RGB")

    scales = {
        "default": 0.540,
        "cobalt_iris": 0.575,
        "pose_horizon": 0.585,
        "obsidian_crimson": 0.665,
        "live_coach": 0.620,
        "silver_monolith": 0.655,
    }
    s = scales[name]
    target_px = int(round(1024 * s))
    fg_scaled = fg_orig.resize((target_px, target_px), Image.Resampling.LANCZOS)
    fg_108 = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    ox = (1024 - target_px) // 2
    oy = (1024 - target_px) // 2
    fg_108.alpha_composite(fg_scaled, (ox, oy))

    mono_108 = build_monochrome_108(name, arr, fg_108, s, (ox, oy))
    return bg_img, fg_108, mono_108


def make_round_legacy(viewport_768, out_size):
    """Supersampled anti-aliased circular icon from the 72dp viewport."""
    ss = out_size * 4
    vp_ss = viewport_768.resize((ss, ss), Image.Resampling.LANCZOS).convert("RGBA")
    mask = Image.new("L", (ss, ss), 0)
    pad = int(round(ss * 0.01))
    ImageDraw.Draw(mask).ellipse([pad, pad, ss - 1 - pad, ss - 1 - pad], fill=255)
    out_ss = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    out_ss.paste(vp_ss, (0, 0), mask)
    return out_ss.resize((out_size, out_size), Image.Resampling.LANCZOS)


def main():
    res_dir = ROOT / "android/app/src/main/res"
    legacy_res_dir = ROOT / "resources/android"
    assets_dir = ROOT / "assets"

    for name, prefix, src_path in ICONS:
        print(f"Generating Android adaptive & legacy icons for {name} ({prefix})...")
        bg_108, fg_108, mono_108 = process_icon(name, src_path)

        # Save 1024x1024 Expo root assets for default icon
        if name == "default":
            bg_108.save(assets_dir / "app-icon-background.png", format="PNG", optimize=True)
            fg_108.save(assets_dir / "app-icon-foreground.png", format="PNG", optimize=True)
            mono_108.save(assets_dir / "app-icon-monochrome.png", format="PNG", optimize=True)

        # Composite 1024x1024 and crop central 72dp viewport (682.67px -> [171..853] = 682x682)
        comp_108 = bg_108.convert("RGBA")
        comp_108.alpha_composite(fg_108)
        vp_682 = comp_108.crop((171, 171, 853, 853))

        for density, adaptive_px, legacy_px in DENSITIES:
            mip_dir = res_dir / f"mipmap-{density}"
            mip_dir.mkdir(parents=True, exist_ok=True)

            bg_d = bg_108.resize((adaptive_px, adaptive_px), Image.Resampling.LANCZOS)
            fg_d = fg_108.resize((adaptive_px, adaptive_px), Image.Resampling.LANCZOS)
            mono_d = mono_108.resize((adaptive_px, adaptive_px), Image.Resampling.LANCZOS)

            bg_d.save(mip_dir / f"{prefix}_background.webp", format="WEBP", quality=94, method=6)
            fg_d.save(mip_dir / f"{prefix}_foreground.webp", format="WEBP", quality=95, method=6)
            mono_d.save(mip_dir / f"{prefix}_monochrome.webp", format="WEBP", quality=95, method=6)

            sq_d = vp_682.convert("RGB").resize((legacy_px, legacy_px), Image.Resampling.LANCZOS)
            rnd_d = make_round_legacy(vp_682, legacy_px)

            sq_d.save(mip_dir / f"{prefix}.webp", format="WEBP", quality=94, method=6)
            rnd_d.save(mip_dir / f"{prefix}_round.webp", format="WEBP", quality=95, method=6)

            if name == "default":
                leg_dir = legacy_res_dir / f"mipmap-{density}"
                if leg_dir.exists():
                    sq_d.save(leg_dir / "ic_launcher.png", format="PNG", optimize=True)

    print("All Android icons generated successfully.")


if __name__ == "__main__":
    main()
