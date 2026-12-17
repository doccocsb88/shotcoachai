#!/usr/bin/env python3
"""
Offline exact-LUT film recipe thumbnail grader.

Replicates ShotCoach AI's native Metal / GLES 3.0 film recipe shader pipeline
(WB gains -> DR shoulder/lift -> 33^3 tetrahedral 3D LUT -> tone curve ->
OKLab color/chrome/blue -> clarity/bloom -> NR/sharpness -> tileable grain)
on raw editorial images and writes optimized 400x520 thumbnails to assets/photo-recipes/.
"""

import math
import os
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent.parent
LUT_DIR = ROOT / "ios" / "AIPhotoCoach" / "FilmAssets"
RAW_DIR = Path(
    os.environ.get(
        "RECIPE_RAW_DIR",
        "/Users/haivu/.gemini/antigravity/brain/1e9f5d74-13bb-4e70-909b-1542b69c163a/scratch/recipe-thumbs-raw",
    )
)
OUT_DIR = ROOT / "assets" / "photo-recipes"
TARGET_W = 400
TARGET_H = 520

RECIPES = [
    {
        "id": "havana_negative",
        "lutId": "retro_negative",
        "wbMode": "auto",
        "redShift": 4,
        "blueShift": -5,
        "dynamicRange": 1.0,
        "highlight": -2.0,
        "shadow": 1.0,
        "color": 4.0,
        "colorChrome": 1.0,
        "colorChromeBlue": 1.0,
        "clarity": -4.0,
        "sharpness": 0.0,
        "noiseReduction": -4.0,
        "grainEnabled": True,
        "grainSize": 1.45,
        "grainStrength": 0.85,
    },
    {
        "id": "pacific_blues",
        "lutId": "retro_negative",
        "wbMode": "5800k",
        "redShift": 2,
        "blueShift": -4,
        "dynamicRange": 1.0,
        "highlight": -0.5,
        "shadow": 0.5,
        "color": 2.0,
        "colorChrome": 1.0,
        "colorChromeBlue": 1.0,
        "clarity": -2.0,
        "sharpness": 0.0,
        "noiseReduction": -4.0,
        "grainEnabled": True,
        "grainSize": 1.45,
        "grainStrength": 0.85,
    },
    {
        "id": "true_natural",
        "lutId": "nordic_natural",
        "wbMode": "auto",
        "redShift": 1,
        "blueShift": -1,
        "dynamicRange": 0.55,
        "highlight": -1.0,
        "shadow": 0.0,
        "color": 1.0,
        "colorChrome": 0.5,
        "colorChromeBlue": 0.5,
        "clarity": 0.0,
        "sharpness": 1.0,
        "noiseReduction": -2.0,
        "grainEnabled": True,
        "grainSize": 0.65,
        "grainStrength": 0.45,
    },
    {
        "id": "silver_bypass",
        "lutId": "bleach_bypass",
        "wbMode": "daylight",
        "redShift": -1,
        "blueShift": 2,
        "dynamicRange": 0.55,
        "highlight": 2.0,
        "shadow": 3.0,
        "color": -3.0,
        "colorChrome": 1.0,
        "colorChromeBlue": 0.0,
        "clarity": 2.0,
        "sharpness": 1.0,
        "noiseReduction": -4.0,
        "grainEnabled": True,
        "grainSize": 1.0,
        "grainStrength": 0.85,
    },
    {
        "id": "velvet_400",
        "lutId": "warm_portrait_400",
        "wbMode": "daylight",
        "redShift": 2,
        "blueShift": -5,
        "dynamicRange": 0.35,
        "highlight": -1.0,
        "shadow": -1.0,
        "color": 2.0,
        "colorChrome": 1.0,
        "colorChromeBlue": 0.5,
        "clarity": 0.0,
        "sharpness": -2.0,
        "noiseReduction": -4.0,
        "grainEnabled": True,
        "grainSize": 0.65,
        "grainStrength": 0.45,
    },
    {
        "id": "honey_gold_200",
        "lutId": "golden_200",
        "wbMode": "daylight",
        "redShift": 4,
        "blueShift": -5,
        "dynamicRange": 1.0,
        "highlight": -1.5,
        "shadow": 0.5,
        "color": 3.0,
        "colorChrome": 1.0,
        "colorChromeBlue": 0.5,
        "clarity": -1.0,
        "sharpness": -1.0,
        "noiseReduction": -3.0,
        "grainEnabled": True,
        "grainSize": 0.65,
        "grainStrength": 0.45,
    },
    {
        "id": "crimson_100",
        "lutId": "vivid_slide",
        "wbMode": "daylight",
        "redShift": 3,
        "blueShift": 0,
        "dynamicRange": 0.55,
        "highlight": 1.0,
        "shadow": -2.0,
        "color": 4.0,
        "colorChrome": 1.0,
        "colorChromeBlue": 1.0,
        "clarity": 1.0,
        "sharpness": 1.0,
        "noiseReduction": -2.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0.0,
    },
    {
        "id": "tungsten_800",
        "lutId": "tungsten_cinema",
        "wbMode": "fluorescent_3",
        "redShift": 0,
        "blueShift": 0,
        "dynamicRange": 1.0,
        "highlight": 0.0,
        "shadow": 2.0,
        "color": 3.0,
        "colorChrome": 1.0,
        "colorChromeBlue": 1.0,
        "clarity": -2.0,
        "sharpness": 0.0,
        "noiseReduction": -3.0,
        "grainEnabled": True,
        "grainSize": 1.0,
        "grainStrength": 0.85,
    },
    {
        "id": "silver_400_bw",
        "lutId": "silver_mono",
        "wbMode": "daylight",
        "redShift": 4,
        "blueShift": -5,
        "dynamicRange": 0.55,
        "highlight": 1.0,
        "shadow": 2.0,
        "color": 0.0,
        "colorChrome": 0.0,
        "colorChromeBlue": 0.0,
        "clarity": 2.0,
        "sharpness": 1.0,
        "noiseReduction": -4.0,
        "grainEnabled": True,
        "grainSize": 1.45,
        "grainStrength": 0.85,
    },
    {
        "id": "matte_cinema_fl",
        "lutId": "cinema_matte",
        "wbMode": "auto",
        "redShift": 1,
        "blueShift": -2,
        "dynamicRange": 0.55,
        "highlight": -1.0,
        "shadow": 2.0,
        "color": -1.0,
        "colorChrome": 0.5,
        "colorChromeBlue": 0.5,
        "clarity": 1.0,
        "sharpness": 0.0,
        "noiseReduction": -2.0,
        "grainEnabled": True,
        "grainSize": 0.65,
        "grainStrength": 0.45,
    },
    {
        "id": "instant_matte_in",
        "lutId": "faded_matte",
        "wbMode": "cloudy",
        "redShift": 2,
        "blueShift": -3,
        "dynamicRange": 0.55,
        "highlight": -2.0,
        "shadow": -1.0,
        "color": -2.0,
        "colorChrome": 0.0,
        "colorChromeBlue": 0.0,
        "clarity": -2.0,
        "sharpness": -1.0,
        "noiseReduction": -2.0,
        "grainEnabled": True,
        "grainSize": 1.0,
        "grainStrength": 0.45,
    },
    {
        "id": "positive_street",
        "lutId": "positive_street",
        "wbMode": "shade",
        "redShift": 2,
        "blueShift": -3,
        "dynamicRange": 0.0,
        "highlight": 1.0,
        "shadow": 2.0,
        "color": 2.0,
        "colorChrome": 1.0,
        "colorChromeBlue": 0.5,
        "clarity": 3.0,
        "sharpness": 1.0,
        "noiseReduction": -4.0,
        "grainEnabled": True,
        "grainSize": 0.65,
        "grainStrength": 0.45,
    },
    {
        "id": "noir_grit_bw",
        "lutId": "high_contrast_mono",
        "wbMode": "daylight",
        "redShift": 2,
        "blueShift": -2,
        "dynamicRange": 0.0,
        "highlight": 3.0,
        "shadow": 4.0,
        "color": 0.0,
        "colorChrome": 0.0,
        "colorChromeBlue": 0.0,
        "clarity": 4.0,
        "sharpness": 2.0,
        "noiseReduction": -4.0,
        "grainEnabled": True,
        "grainSize": 1.45,
        "grainStrength": 0.85,
    },
    {
        "id": "authentic_shadow",
        "lutId": "positive_street",
        "wbMode": "auto",
        "redShift": 1,
        "blueShift": -1,
        "dynamicRange": 0.55,
        "highlight": -1.0,
        "shadow": 3.0,
        "color": -1.0,
        "colorChrome": 1.0,
        "colorChromeBlue": 0.5,
        "clarity": 2.0,
        "sharpness": 0.0,
        "noiseReduction": -3.0,
        "grainEnabled": True,
        "grainSize": 0.65,
        "grainStrength": 0.45,
    },
    {
        "id": "selenium_mono",
        "lutId": "selenium_mono",
        "wbMode": "auto",
        "redShift": 1,
        "blueShift": 1,
        "dynamicRange": 0.55,
        "highlight": 0.0,
        "shadow": 2.0,
        "color": 0.0,
        "colorChrome": 0.0,
        "colorChromeBlue": 0.0,
        "clarity": 1.0,
        "sharpness": 1.0,
        "noiseReduction": -2.0,
        "grainEnabled": True,
        "grainSize": 0.65,
        "grainStrength": 0.45,
    },
    {
        "id": "nordic_emerald",
        "lutId": "nordic_natural",
        "wbMode": "5200k",
        "redShift": -2,
        "blueShift": 1,
        "dynamicRange": 1.0,
        "highlight": -1.0,
        "shadow": 1.0,
        "color": 1.0,
        "colorChrome": 1.0,
        "colorChromeBlue": 0.5,
        "clarity": 1.0,
        "sharpness": 0.0,
        "noiseReduction": -2.0,
        "grainEnabled": True,
        "grainSize": 0.65,
        "grainStrength": 0.45,
    },
    {
        "id": "textured_street",
        "lutId": "muted_chrome",
        "wbMode": "auto",
        "redShift": 0,
        "blueShift": 1,
        "dynamicRange": 0.55,
        "highlight": 1.0,
        "shadow": 2.5,
        "color": 2.0,
        "colorChrome": 1.0,
        "colorChromeBlue": 1.0,
        "clarity": 3.0,
        "sharpness": 2.0,
        "noiseReduction": -3.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0.0,
    },
    {
        "id": "cozy_amber",
        "lutId": "warm_portrait_400",
        "wbMode": "auto",
        "redShift": 2,
        "blueShift": -3,
        "dynamicRange": 0.55,
        "highlight": -1.0,
        "shadow": -0.5,
        "color": 1.0,
        "colorChrome": 0.5,
        "colorChromeBlue": 0.0,
        "clarity": -1.0,
        "sharpness": 0.0,
        "noiseReduction": -1.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0.0,
    },
    {
        "id": "creamy_portrait_400",
        "lutId": "creamy_portrait",
        "wbMode": "auto",
        "redShift": 1,
        "blueShift": -2,
        "dynamicRange": 0.55,
        "highlight": -1.0,
        "shadow": -1.0,
        "color": 1.0,
        "colorChrome": 0.5,
        "colorChromeBlue": 0,
        "clarity": -1.0,
        "sharpness": -1.0,
        "noiseReduction": -1.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0,
    },
    {
        "id": "golden_summer_200",
        "lutId": "golden_200",
        "wbMode": "auto",
        "redShift": 3,
        "blueShift": -3,
        "dynamicRange": 0.55,
        "highlight": -1.0,
        "shadow": 0.0,
        "color": 2.0,
        "colorChrome": 0.5,
        "colorChromeBlue": 0,
        "clarity": 0.0,
        "sharpness": 0.0,
        "noiseReduction": 0.0,
        "grainEnabled": True,
        "grainSize": 0.65,
        "grainStrength": 0.45,
    },
    {
        "id": "green_street_400",
        "lutId": "green_street",
        "wbMode": "auto",
        "redShift": -1,
        "blueShift": 2,
        "dynamicRange": 0.35,
        "highlight": 0.0,
        "shadow": 1.0,
        "color": 1.0,
        "colorChrome": 1,
        "colorChromeBlue": 0.5,
        "clarity": 1.0,
        "sharpness": 1.0,
        "noiseReduction": 0.0,
        "grainEnabled": True,
        "grainSize": 1,
        "grainStrength": 0.45,
    },
    {
        "id": "neon_halation_800",
        "lutId": "halation_800",
        "wbMode": "auto",
        "redShift": 2,
        "blueShift": -4,
        "dynamicRange": 1.0,
        "highlight": -2.0,
        "shadow": 1.0,
        "color": 1.0,
        "colorChrome": 1,
        "colorChromeBlue": 1,
        "clarity": -2.0,
        "sharpness": 0.0,
        "noiseReduction": 0.0,
        "grainEnabled": True,
        "grainSize": 1.45,
        "grainStrength": 0.85,
    },
    {
        "id": "vivid_coast_100",
        "lutId": "saturated_100",
        "wbMode": "auto",
        "redShift": 0,
        "blueShift": 0,
        "dynamicRange": 0.0,
        "highlight": 1.0,
        "shadow": 1.0,
        "color": 3.0,
        "colorChrome": 1,
        "colorChromeBlue": 1,
        "clarity": 2.0,
        "sharpness": 2.0,
        "noiseReduction": 0.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0,
    },
    {
        "id": "pastel_airy_400",
        "lutId": "pastel_airy",
        "wbMode": "auto",
        "redShift": 0,
        "blueShift": 1,
        "dynamicRange": 0.55,
        "highlight": -2.0,
        "shadow": -1.0,
        "color": 0.0,
        "colorChrome": 0.5,
        "colorChromeBlue": 0.5,
        "clarity": -2.0,
        "sharpness": 0.0,
        "noiseReduction": -1.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0,
    },
    {
        "id": "classic_grit_bw",
        "lutId": "high_contrast_mono",
        "wbMode": "auto",
        "redShift": 0,
        "blueShift": 0,
        "dynamicRange": 0.0,
        "highlight": 1.0,
        "shadow": 2.0,
        "color": 0.0,
        "colorChrome": 0,
        "colorChromeBlue": 0,
        "clarity": 1.0,
        "sharpness": 0.0,
        "noiseReduction": 1.0,
        "grainEnabled": True,
        "grainSize": 1.45,
        "grainStrength": 0.85,
    },
    {
        "id": "cinematic_teal_orange",
        "lutId": "teal_orange",
        "wbMode": "auto",
        "redShift": 2,
        "blueShift": -2,
        "dynamicRange": 0.55,
        "highlight": -1.0,
        "shadow": 1.0,
        "color": 1.0,
        "colorChrome": 1,
        "colorChromeBlue": 1,
        "clarity": 1.0,
        "sharpness": 0.0,
        "noiseReduction": 1.0,
        "grainEnabled": True,
        "grainSize": 0.65,
        "grainStrength": 0.45,
    },
    {
        "id": "analog_fade",
        "lutId": "faded_matte",
        "wbMode": "auto",
        "redShift": 1,
        "blueShift": -1,
        "dynamicRange": 0.55,
        "highlight": -2.0,
        "shadow": -2.0,
        "color": -1.0,
        "colorChrome": 0.5,
        "colorChromeBlue": 0,
        "clarity": -1.0,
        "sharpness": 0.0,
        "noiseReduction": -1.0,
        "grainEnabled": True,
        "grainSize": 0.65,
        "grainStrength": 0.45,
    },
    {
        "id": "disposable_flash",
        "lutId": "flash_snap",
        "wbMode": "auto",
        "redShift": 1,
        "blueShift": -1,
        "dynamicRange": 0.35,
        "highlight": -1.0,
        "shadow": 1.0,
        "color": 2.0,
        "colorChrome": 1,
        "colorChromeBlue": 0.5,
        "clarity": 0.0,
        "sharpness": 0.0,
        "noiseReduction": 0.0,
        "grainEnabled": True,
        "grainSize": 1,
        "grainStrength": 0.85,
    },
    {
        "id": "seoul_cafe_bright",
        "lutId": "seoul_cafe_bright",
        "wbMode": "auto",
        "redShift": 0,
        "blueShift": 0,
        "dynamicRange": 0.0,
        "highlight": 0.0,
        "shadow": 0.0,
        "color": 0.0,
        "colorChrome": 0.0,
        "colorChromeBlue": 0.0,
        "clarity": 0.0,
        "sharpness": 0.0,
        "noiseReduction": 0.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0.0,
    },
    {
        "id": "warm_latte_matte",
        "lutId": "warm_latte_matte",
        "wbMode": "auto",
        "redShift": 0,
        "blueShift": 0,
        "dynamicRange": 0.0,
        "highlight": 0.0,
        "shadow": 0.0,
        "color": 0.0,
        "colorChrome": 0.0,
        "colorChromeBlue": 0.0,
        "clarity": 0.0,
        "sharpness": 0.0,
        "noiseReduction": 0.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0.0,
    },
    {
        "id": "caramel_aqua",
        "lutId": "caramel_aqua",
        "wbMode": "auto",
        "redShift": 0,
        "blueShift": 0,
        "dynamicRange": 0.0,
        "highlight": 0.0,
        "shadow": 0.0,
        "color": 0.0,
        "colorChrome": 0.0,
        "colorChromeBlue": 0.0,
        "clarity": 0.0,
        "sharpness": 0.0,
        "noiseReduction": 0.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0.0,
    },
    {
        "id": "porcelain_skin",
        "lutId": "porcelain_skin",
        "wbMode": "auto",
        "redShift": 0,
        "blueShift": 0,
        "dynamicRange": 0.0,
        "highlight": 0.0,
        "shadow": 0.0,
        "color": 0.0,
        "colorChrome": 0.0,
        "colorChromeBlue": 0.0,
        "clarity": 0.0,
        "sharpness": 0.0,
        "noiseReduction": 0.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0.0,
    },
    {
        "id": "peach_editorial",
        "lutId": "peach_editorial",
        "wbMode": "auto",
        "redShift": 0,
        "blueShift": 0,
        "dynamicRange": 0.0,
        "highlight": 0.0,
        "shadow": 0.0,
        "color": 0.0,
        "colorChrome": 0.0,
        "colorChromeBlue": 0.0,
        "clarity": 0.0,
        "sharpness": 0.0,
        "noiseReduction": 0.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0.0,
    },
    {
        "id": "ivory_bridal",
        "lutId": "ivory_bridal",
        "wbMode": "auto",
        "redShift": 0,
        "blueShift": 0,
        "dynamicRange": 0.0,
        "highlight": 0.0,
        "shadow": 0.0,
        "color": 0.0,
        "colorChrome": 0.0,
        "colorChromeBlue": 0.0,
        "clarity": 0.0,
        "sharpness": 0.0,
        "noiseReduction": 0.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0.0,
    },
    {
        "id": "romantic_haze",
        "lutId": "romantic_haze",
        "wbMode": "auto",
        "redShift": 0,
        "blueShift": 0,
        "dynamicRange": 0.0,
        "highlight": 0.0,
        "shadow": 0.0,
        "color": 0.0,
        "colorChrome": 0.0,
        "colorChromeBlue": 0.0,
        "clarity": 0.0,
        "sharpness": 0.0,
        "noiseReduction": 0.0,
        "grainEnabled": True,
        "grainSize": 0.65,
        "grainStrength": 0.45,
    },
    {
        "id": "rose_blush_film",
        "lutId": "rose_blush_film",
        "wbMode": "auto",
        "redShift": 0,
        "blueShift": 0,
        "dynamicRange": 0.0,
        "highlight": 0.0,
        "shadow": 0.0,
        "color": 0.0,
        "colorChrome": 0.0,
        "colorChromeBlue": 0.0,
        "clarity": 0.0,
        "sharpness": 0.0,
        "noiseReduction": 0.0,
        "grainEnabled": True,
        "grainSize": 0.65,
        "grainStrength": 0.45,
    },
    {
        "id": "terracotta_lookbook",
        "lutId": "terracotta_lookbook",
        "wbMode": "auto",
        "redShift": 0,
        "blueShift": 0,
        "dynamicRange": 0.0,
        "highlight": 0.0,
        "shadow": 0.0,
        "color": 0.0,
        "colorChrome": 0.0,
        "colorChromeBlue": 0.0,
        "clarity": 0.0,
        "sharpness": 0.0,
        "noiseReduction": 0.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0.0,
    },
    {
        "id": "nordic_editorial",
        "lutId": "nordic_editorial",
        "wbMode": "auto",
        "redShift": 0,
        "blueShift": 0,
        "dynamicRange": 0.0,
        "highlight": 0.0,
        "shadow": 0.0,
        "color": 0.0,
        "colorChrome": 0.0,
        "colorChromeBlue": 0.0,
        "clarity": 0.0,
        "sharpness": 0.0,
        "noiseReduction": 0.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0.0,
    },
    {
        "id": "winter_frost",
        "lutId": "winter_frost",
        "wbMode": "auto",
        "redShift": 0,
        "blueShift": 0,
        "dynamicRange": 0.0,
        "highlight": 0.0,
        "shadow": 0.0,
        "color": 0.0,
        "colorChrome": 0.0,
        "colorChromeBlue": 0.0,
        "clarity": 0.0,
        "sharpness": 0.0,
        "noiseReduction": 0.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0.0,
    },
    {
        "id": "odyssey_vintage",
        "lutId": "odyssey_vintage",
        "wbMode": "auto",
        "redShift": 0,
        "blueShift": 0,
        "dynamicRange": 0.0,
        "highlight": 0.0,
        "shadow": 0.0,
        "color": 0.0,
        "colorChrome": 0.0,
        "colorChromeBlue": 0.0,
        "clarity": 0.0,
        "sharpness": 0.0,
        "noiseReduction": 0.0,
        "grainEnabled": True,
        "grainSize": 0.65,
        "grainStrength": 0.45,
    },
    {
        "id": "odyssey_bluehour",
        "lutId": "odyssey_bluehour",
        "wbMode": "auto",
        "redShift": 0,
        "blueShift": 0,
        "dynamicRange": 0.0,
        "highlight": 0.0,
        "shadow": 0.0,
        "color": 0.0,
        "colorChrome": 0.0,
        "colorChromeBlue": 0.0,
        "clarity": 0.0,
        "sharpness": 0.0,
        "noiseReduction": 0.0,
        "grainEnabled": True,
        "grainSize": 0.65,
        "grainStrength": 0.45,
    },
    {
        "id": "cinema_250d_day",
        "lutId": "cinema_250d_day",
        "wbMode": "auto",
        "redShift": 0,
        "blueShift": 0,
        "dynamicRange": 0.0,
        "highlight": 0.0,
        "shadow": 0.0,
        "color": 0.0,
        "colorChrome": 0.0,
        "colorChromeBlue": 0.0,
        "clarity": 0.0,
        "sharpness": 0.0,
        "noiseReduction": 0.0,
        "grainEnabled": True,
        "grainSize": 0.65,
        "grainStrength": 0.45,
    },
    {
        "id": "teal_chrome_street",
        "lutId": "muted_chrome",
        "wbMode": "auto",
        "redShift": -1,
        "blueShift": 1,
        "dynamicRange": 0.55,
        "highlight": 1.0,
        "shadow": 1.5,
        "color": -1.0,
        "colorChrome": 1.0,
        "colorChromeBlue": 1.0,
        "clarity": -1.0,
        "sharpness": -1.0,
        "noiseReduction": -2.0,
        "grainEnabled": True,
        "grainSize": 0.65,
        "grainStrength": 0.45,
        "exposureBias": 0.3,
        "vignette": 0.25,
    },
    {
        "id": "anime_crisp_sky",
        "lutId": "bright_cinema",
        "wbMode": "auto",
        "redShift": -2,
        "blueShift": 2,
        "dynamicRange": 1.0,
        "highlight": -2.0,
        "shadow": -2.0,
        "color": 1.0,
        "colorChrome": 0.5,
        "colorChromeBlue": 1.0,
        "clarity": 2.0,
        "sharpness": 1.5,
        "noiseReduction": -2.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0.0,
        "exposureBias": 0.7,
        "vignette": 0.15,
    },
    {
        "id": "tyndall_sunbeam",
        "lutId": "nordic_natural",
        "wbMode": "auto",
        "redShift": 1,
        "blueShift": -1,
        "dynamicRange": 0.55,
        "highlight": 1.5,
        "shadow": 2.0,
        "color": -1.0,
        "colorChrome": 1.0,
        "colorChromeBlue": 0.5,
        "clarity": 1.0,
        "sharpness": 1.5,
        "noiseReduction": -2.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0.0,
        "exposureBias": 0.7,
        "vignette": 0.15,
    },
    {
        "id": "emerald_negative",
        "lutId": "retro_negative",
        "wbMode": "5200k",
        "redShift": -2,
        "blueShift": 3,
        "dynamicRange": 0.55,
        "highlight": 0.5,
        "shadow": 1.5,
        "color": -1.5,
        "colorChrome": 1.0,
        "colorChromeBlue": 0.5,
        "clarity": -1.0,
        "sharpness": -1.0,
        "noiseReduction": -2.0,
        "grainEnabled": True,
        "grainSize": 0.65,
        "grainStrength": 0.45,
        "exposureBias": 0.3,
        "vignette": 0.30,
    },
    {
        "id": "ember_sunset",
        "lutId": "positive_street",
        "wbMode": "5800k",
        "redShift": 6,
        "blueShift": -6,
        "dynamicRange": 0.55,
        "highlight": 1.5,
        "shadow": 3.0,
        "color": -1.0,
        "colorChrome": 1.0,
        "colorChromeBlue": 0.0,
        "clarity": 1.5,
        "sharpness": 2.5,
        "noiseReduction": -2.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0.0,
        "exposureBias": 0.0,
        "vignette": 0.25,
    },
    {
        "id": "cobalt_shadow",
        "lutId": "positive_street",
        "wbMode": "auto",
        "redShift": -3,
        "blueShift": 3,
        "dynamicRange": 0.55,
        "highlight": 0.5,
        "shadow": 2.0,
        "color": -1.0,
        "colorChrome": 1.0,
        "colorChromeBlue": 1.0,
        "clarity": 1.0,
        "sharpness": 1.0,
        "noiseReduction": -2.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0.0,
        "exposureBias": -0.7,
        "vignette": 0.35,
    },
    {
        "id": "golden_autumn",
        "lutId": "amber_negative",
        "wbMode": "6500k",
        "redShift": 6,
        "blueShift": -7,
        "dynamicRange": 1.0,
        "highlight": -1.5,
        "shadow": -1.5,
        "color": -1.0,
        "colorChrome": 1.0,
        "colorChromeBlue": 0.0,
        "clarity": -1.0,
        "sharpness": -1.5,
        "noiseReduction": -2.0,
        "grainEnabled": True,
        "grainSize": 0.65,
        "grainStrength": 0.45,
        "exposureBias": 0.3,
        "vignette": 0.30,
    },
    {
        "id": "tyndall_mist",
        "lutId": "nordic_natural",
        "wbMode": "5200k",
        "redShift": -3,
        "blueShift": 3,
        "dynamicRange": 0.55,
        "highlight": 1.0,
        "shadow": 1.5,
        "color": -1.0,
        "colorChrome": 0.5,
        "colorChromeBlue": 1.0,
        "clarity": 1.5,
        "sharpness": 2.0,
        "noiseReduction": -2.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0.0,
        "exposureBias": 0.0,
        "vignette": 0.0,
    },
    {
        "id": "sunny_day_film",
        "lutId": "vivid_slide",
        "wbMode": "daylight",
        "redShift": 2,
        "blueShift": -2,
        "dynamicRange": 1.0,
        "highlight": -1.5,
        "shadow": -1.5,
        "color": 3.0,
        "colorChrome": 0.5,
        "colorChromeBlue": 1.0,
        "clarity": 1.0,
        "sharpness": 1.5,
        "noiseReduction": -2.0,
        "grainEnabled": False,
        "grainSize": 0.65,
        "grainStrength": 0.0,
        "exposureBias": -0.3,
        "vignette": 0.0,
    },
]


def srgb_to_linear(c: np.ndarray) -> np.ndarray:
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.04045, c / 12.92, np.power((c + 0.055) / 1.055, 2.4))


def linear_to_srgb(c: np.ndarray) -> np.ndarray:
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1.0 / 2.4) - 0.055)


def linear_rgb_to_oklab(rgb: np.ndarray) -> np.ndarray:
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    l = np.cbrt(np.maximum(0.0, 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b))
    m = np.cbrt(np.maximum(0.0, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b))
    s = np.cbrt(np.maximum(0.0, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b))
    L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s
    a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s
    ob = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
    return np.stack([L, a, ob], axis=-1)


def oklab_to_linear_rgb(lab: np.ndarray) -> np.ndarray:
    L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
    l_ = L + 0.3963377774 * a + 0.2158037573 * b
    m_ = L - 0.1055613458 * a - 0.0638541728 * b
    s_ = L - 0.0894841775 * a - 1.2914855480 * b
    l = l_ * l_ * l_
    m = m_ * m_ * m_
    s = s_ * s_ * s_
    r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
    g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
    bl = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
    return np.stack([r, g, bl], axis=-1)


def smoothstep(e0: float, e1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def angular_dist(a: np.ndarray, b: float) -> np.ndarray:
    d = np.abs(a - b)
    return np.where(d > math.pi, 2.0 * math.pi - d, d)


def compute_wb_gains(wb_mode: str, red_shift: float, blue_shift: float) -> np.ndarray:
    base_map = {
        "auto_white": (0.985, 1.0, 1.020),
        "daylight": (1.025, 1.0, 0.965),
        "6500k": (1.030, 1.0, 0.955),
        "5800k": (1.018, 1.0, 0.975),
        "5200k": (1.005, 1.0, 0.992),
        "shade": (1.055, 1.0, 0.930),
        "cloudy": (1.038, 1.0, 0.950),
        "tungsten": (0.915, 0.995, 1.105),
        "fluorescent_1": (0.970, 1.025, 1.035),
        "fluorescent_3": (0.935, 1.015, 1.080),
    }
    base_r, base_g, base_b = base_map.get(wb_mode, (1.0, 1.0, 1.0))
    raw_r = max(0.5, base_r * (1.0 + red_shift * 0.024))
    raw_g = max(0.5, base_g)
    raw_b = max(0.5, base_b * (1.0 + blue_shift * 0.024))
    lum = 0.2126 * raw_r + 0.7152 * raw_g + 0.0722 * raw_b
    inv = 1.0 / lum if lum > 1e-4 else 1.0
    return np.array([raw_r * inv, raw_g * inv, raw_b * inv], dtype=np.float32)


def load_lut(lut_id: str) -> np.ndarray:
    data = (LUT_DIR / f"{lut_id}.lut3d").read_bytes()
    arr = np.frombuffer(data, dtype=np.uint8).reshape(33, 33, 33, 4)[..., :3]
    # LUT byte order: b outer, g middle, r inner -> shape (b, g, r, 3)
    return arr.astype(np.float32) / 255.0


def sample_lut_trilinear(lut: np.ndarray, srgb: np.ndarray) -> np.ndarray:
    scaled = np.clip(srgb, 0.0, 1.0) * 32.0
    r0 = np.minimum(31, np.floor(scaled[..., 0]).astype(np.int32))
    g0 = np.minimum(31, np.floor(scaled[..., 1]).astype(np.int32))
    b0 = np.minimum(31, np.floor(scaled[..., 2]).astype(np.int32))
    r1 = r0 + 1
    g1 = g0 + 1
    b1 = b0 + 1
    dr = (scaled[..., 0] - r0)[..., None]
    dg = (scaled[..., 1] - g0)[..., None]
    db = (scaled[..., 2] - b0)[..., None]

    c000 = lut[b0, g0, r0]
    c100 = lut[b0, g0, r1]
    c010 = lut[b0, g1, r0]
    c110 = lut[b0, g1, r1]
    c001 = lut[b1, g0, r0]
    c101 = lut[b1, g0, r1]
    c011 = lut[b1, g1, r0]
    c111 = lut[b1, g1, r1]

    c00 = c000 * (1.0 - dr) + c100 * dr
    c10 = c010 * (1.0 - dr) + c110 * dr
    c01 = c001 * (1.0 - dr) + c101 * dr
    c11 = c011 * (1.0 - dr) + c111 * dr

    c0 = c00 * (1.0 - dg) + c10 * dg
    c1 = c01 * (1.0 - dg) + c11 * dg
    return np.clip(c0 * (1.0 - db) + c1 * db, 0.0, 1.0)


def apply_tone_scalar(x: np.ndarray, h_val: float, s_val: float) -> np.ndarray:
    xc = np.clip(x, 0.0, 1.0)
    sh_w = np.power(1.0 - xc, 2.2) * xc * 2.4
    sh_d = -s_val * 0.085 * sh_w
    hi_w = np.power(xc, 1.8) * (1.0 - xc * 0.35)
    if h_val < 0.0:  # keep clipped white at 1.0, matches native shaders
        hi_w = hi_w * (1.0 - smoothstep(0.75, 1.0, xc))
    hi_d = h_val * 0.075 * hi_w
    return np.clip(xc + sh_d + hi_d, 0.0, 1.0)


def apply_filmic_tone_curve(lin: np.ndarray, h_val: float, s_val: float) -> np.ndarray:
    if abs(h_val) < 0.001 and abs(s_val) < 0.001:
        return lin
    srgb = linear_to_srgb(lin)
    curved = apply_tone_scalar(srgb, h_val, s_val)
    lum = 0.2126 * lin[..., 0] + 0.7152 * lin[..., 1] + 0.0722 * lin[..., 2]
    s_lum = linear_to_srgb(lum)
    c_lum = apply_tone_scalar(s_lum, h_val, s_val)
    lin_c_lum = srgb_to_linear(c_lum)
    ratio = np.where(lum > 1e-5, lin_c_lum / np.maximum(lum, 1e-5), 1.0)[..., None]
    lin_curved = srgb_to_linear(curved)
    return np.clip(lin * ratio * 0.30 + lin_curved * 0.70, 0.0, 1.0)


def apply_exposure_bias(lin: np.ndarray, ev: float) -> np.ndarray:
    if abs(ev) <= 0.001:
        return lin
    gain = math.pow(2.0, max(-2.0, min(2.0, ev)))
    out = lin * gain
    if ev > 0.0:
        excess = np.maximum(out - 0.85, 0.0)
        out = np.minimum(out, 0.85) + excess / (1.0 + excess * 1.4)
    return out


def apply_optical_vignette(lin: np.ndarray, vignette_val: float) -> np.ndarray:
    if vignette_val <= 0.001:
        return lin
    h, w = lin.shape[:2]
    u = (np.arange(w, dtype=np.float32) + 0.5) / float(w)
    v = (np.arange(h, dtype=np.float32) + 0.5) / float(h)
    dx = (u - 0.5) * 2.0
    dy = (v - 0.5) * 2.0
    r2 = (dx[None, :] ** 2 + dy[:, None] ** 2) * 0.5
    falloff = smoothstep(0.18, 1.05, r2)
    vig_clamped = max(0.0, min(1.0, vignette_val))
    vig_factor = np.maximum(0.25, 1.0 - vig_clamped * 0.62 * falloff)[..., None]
    return lin * vig_factor


def grade_recipe(recipe: dict, grain_tile: np.ndarray) -> None:
    raw_path = RAW_DIR / f"{recipe['id']}.png"
    if not raw_path.exists():
        raw_path = RAW_DIR / f"{recipe['id']}.jpg"
    if not raw_path.exists():
        raise FileNotFoundError(f"Missing raw thumbnail: {raw_path}")

    img = Image.open(raw_path).convert("RGB")
    img = ImageOps.fit(img, (TARGET_W, TARGET_H), method=Image.Resampling.LANCZOS)

    short_edge = float(min(TARGET_W, TARGET_H))
    clarity_sigma = max(4.0, short_edge * 0.018)
    blur_img = img.filter(ImageFilter.GaussianBlur(radius=clarity_sigma))

    orig_srgb = np.asarray(img, dtype=np.float32) / 255.0
    blur_srgb = np.asarray(blur_img, dtype=np.float32) / 255.0
    orig_lin = srgb_to_linear(orig_srgb)
    blur_lin = srgb_to_linear(blur_srgb)

    # 0. Exposure Compensation (EV) in Linear RGB before WB/DR/LUT
    ev = float(recipe.get("exposureBias", 0.0))
    orig_lin = apply_exposure_bias(orig_lin, ev)
    blur_lin = apply_exposure_bias(blur_lin, ev)

    # 1. White balance gains
    wb_gains = compute_wb_gains(recipe["wbMode"], recipe["redShift"], recipe["blueShift"])
    lin = np.clip(orig_lin * wb_gains[None, None, :], 0.0, 1.25)

    # 2. Dynamic range
    dr = recipe["dynamicRange"]
    if dr > 0.001:
        lum = 0.2126 * lin[..., 0] + 0.7152 * lin[..., 1] + 0.0722 * lin[..., 2]
        blur_lum = 0.2126 * blur_lin[..., 0] + 0.7152 * blur_lin[..., 1] + 0.0722 * blur_lin[..., 2]
        over = np.maximum(0.0, lum - 0.50)
        compressed = lum - dr * (over * over) * 0.42
        shadow_lift = (
            dr * 0.095 * np.power(np.maximum(0.0, 1.0 - blur_lum), 2.4) * smoothstep(0.0, 0.08, lum)
        )
        target_lum = np.maximum(0.0, compressed + shadow_lift)
        scale = np.where(lum > 1e-5, target_lum / np.maximum(lum, 1e-5), 1.0)[..., None]
        lin = np.clip(lin * scale, 0.0, 1.0)
    else:
        lin = np.clip(lin, 0.0, 1.0)

    # 3. 3D LUT lookup
    lut = load_lut(recipe["lutId"])
    lut_srgb = sample_lut_trilinear(lut, linear_to_srgb(lin))
    lin = srgb_to_linear(lut_srgb)

    # 4. Filmic tone curve
    lin = apply_filmic_tone_curve(lin, recipe["highlight"], recipe["shadow"])

    # 5. OKLab Color / Color Chrome / Color Chrome FX Blue
    color_val = recipe["color"]
    chrome = recipe["colorChrome"]
    chrome_blue = recipe["colorChromeBlue"]
    if abs(color_val) > 0.001 or chrome > 0.001 or chrome_blue > 0.001:
        lab = linear_rgb_to_oklab(lin)
        chroma = np.hypot(lab[..., 1], lab[..., 2])
        hue = np.arctan2(lab[..., 2], lab[..., 1])
        hue = np.where(hue < 0.0, hue + 2.0 * math.pi, hue)

        skin_dist = angular_dist(hue, 0.733)
        skin_mask = (
            np.exp(-(skin_dist * skin_dist) / (2.0 * 0.31 * 0.31))
            * smoothstep(0.02, 0.07, chroma)
            * (1.0 - smoothstep(0.18, 0.28, chroma))
        )

        if abs(color_val) > 0.001:
            norm_c = max(-1.0, min(1.0, color_val / 4.0))
            if norm_c > 0.0:
                sat_atten = (1.0 - 0.45 * smoothstep(0.10, 0.30, chroma)) * (1.0 - 0.55 * skin_mask)
            else:
                sat_atten = 1.0 - 0.25 * skin_mask
            c_scale = 1.0 + norm_c * 0.38 * sat_atten
            lab[..., 1] *= c_scale
            lab[..., 2] *= c_scale

        if chrome > 0.001:
            c_norm = np.clip(chroma * 3.8, 0.0, 1.0)
            darken = 1.0 - 0.14 * chrome * np.power(c_norm, 1.6) * smoothstep(0.12, 0.45, lab[..., 0])
            lab[..., 0] *= darken

        if chrome_blue > 0.001:
            blue_dist = angular_dist(hue, 4.28)
            blue_w = np.exp(-(blue_dist * blue_dist) / (2.0 * 0.52 * 0.52)) * smoothstep(0.02, 0.12, chroma)
            lab[..., 0] *= 1.0 - 0.15 * chrome_blue * blue_w * smoothstep(0.15, 0.50, lab[..., 0])
            b_boost = 1.0 + 0.10 * chrome_blue * blue_w
            lab[..., 1] *= b_boost
            lab[..., 2] *= b_boost

        lin = np.clip(oklab_to_linear_rgb(lab), 0.0, 1.0)

    # 6. Clarity / Bloom
    clarity = recipe["clarity"]
    if abs(clarity) > 0.001:
        orig_lum = 0.2126 * orig_lin[..., 0] + 0.7152 * orig_lin[..., 1] + 0.0722 * orig_lin[..., 2]
        blur_lum = 0.2126 * blur_lin[..., 0] + 0.7152 * blur_lin[..., 1] + 0.0722 * blur_lin[..., 2]
        grad_lum = 0.2126 * lin[..., 0] + 0.7152 * lin[..., 1] + 0.0722 * lin[..., 2]
        if clarity > 0.0:
            detail = orig_lum - blur_lum
            mid_mask = np.clip(4.0 * grad_lum * (1.0 - grad_lum), 0.0, 1.0)
            strength = (clarity / 4.0) * 0.42
            target_lum = np.clip(grad_lum + detail * strength * mid_mask, 0.0, 1.0)
            ratio = np.where(grad_lum > 1e-5, target_lum / np.maximum(grad_lum, 1e-5), 1.0)[..., None]
            lin = np.clip(lin * ratio, 0.0, 1.0)
        else:
            bloom_amt = (-clarity / 4.0) * 0.24
            hi_gate = smoothstep(0.28, 0.90, blur_lum)[..., None]
            bloom_color = blur_lin * hi_gate
            lin = np.clip(lin + bloom_color * bloom_amt * (1.0 - lin * 0.65), 0.0, 1.0)

    # 6.5 Optical Radial Vignette
    vig = float(recipe.get("vignette", 0.0))
    lin = apply_optical_vignette(lin, vig)

    # 7. Detail (NR, Sharpness) & Film Grain
    rgb = linear_to_srgb(lin)
    detail_sigma = max(0.8, short_edge * 0.0012)
    graded_pil = Image.fromarray(np.round(rgb * 255.0).astype(np.uint8), mode="RGB")
    small_blur = (
        np.asarray(graded_pil.filter(ImageFilter.GaussianBlur(radius=detail_sigma)), dtype=np.float32) / 255.0
    )

    nr = recipe["noiseReduction"]
    if nr > 0.001:
        diff = rgb - small_blur
        edge_mask = np.exp(-np.sum(diff * diff, axis=-1, keepdims=True) * 140.0)
        nr_blend = np.clip((nr / 4.0) * 0.45 * edge_mask, 0.0, 0.55)
        rgb = rgb * (1.0 - nr_blend) + small_blur * nr_blend

    sharpness = recipe["sharpness"]
    if sharpness > 0.001:
        hp = rgb - small_blur
        mag = np.linalg.norm(hp, axis=-1, keepdims=True)
        thresh_mask = smoothstep(0.010, 0.032, mag)
        amount = (sharpness / 4.0) * 0.65 * thresh_mask
        rgb = np.clip(rgb + hp * amount, 0.0, 1.0)
    elif sharpness < -0.001:
        soften_blend = min(0.45, max(0.0, (-sharpness / 4.0) * 0.42))
        rgb = rgb * (1.0 - soften_blend) + small_blur * soften_blend

    if recipe["grainEnabled"] and recipe["grainStrength"] > 0.001:
        g_scale = max(0.35, recipe["grainSize"])
        # Scaled nicely for 400x520 preview legibility
        px_scale = (900.0 / short_edge) / g_scale
        ys = (np.arange(TARGET_H, dtype=np.float32) * px_scale).astype(np.int32) % 512
        xs = (np.arange(TARGET_W, dtype=np.float32) * px_scale).astype(np.int32) % 512
        g = (grain_tile[np.ix_(ys, xs)] - 0.5)[..., None]
        lum = (0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2])[..., None]
        env = smoothstep(0.0, 0.25, lum) * (1.0 - smoothstep(0.70, 1.0, lum)) * 0.85 + 0.15
        rgb = np.clip(rgb + g * recipe["grainStrength"] * 0.20 * env, 0.0, 1.0)

    out_path = OUT_DIR / f"{recipe['id']}.webp"
    out_img = Image.fromarray(np.round(np.clip(rgb, 0.0, 1.0) * 255.0).astype(np.uint8), mode="RGB")
    out_img.save(out_path, format="WEBP", quality=82, method=6)
    print(f"Graded {recipe['id']}.webp ({out_path.stat().st_size} bytes)")


def main() -> None:
    grain_raw = (LUT_DIR / "film_grain_512.raw").read_bytes()
    grain_tile = np.frombuffer(grain_raw, dtype=np.uint8).reshape(512, 512).astype(np.float32) / 255.0
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    only = set(filter(None, os.environ.get("RECIPE_ONLY", "").split(",")))
    for recipe in RECIPES:
        if only and recipe["id"] not in only:
            continue
        grade_recipe(recipe, grain_tile)
    print(f"Done grading {len(RECIPES)} thumbnails into {OUT_DIR}")


if __name__ == "__main__":
    main()
