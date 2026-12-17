# Film Recipes Research & 73-Profile Catalog Reference

This document summarizes the cross-brand film simulation and computational color-science research used to curate ShotCoach AI's 73 local + AI film recipes (up from the original 40), along with the mapping between real-world inspirations and the app's **trademark-clean** public titles and engine parameters.

> **Store Compliance Note:** All UI titles, recipe IDs, descriptions, and shaders inside `src/` avoid third-party trademarks (Fujifilm, Kodak, CineStill, Sony, Ricoh, Leica, Hasselblad, Zeiss, Xiaomi, Oppo, Vivo, Huawei, Apple, and trademarked film stock names). This doc is an internal engineering and color-grading reference only.

---

## 1. Synthesized Reference Sources

### 1.1 Fujifilm (Fuji X Weekly — X-Trans IV & V Ecosystems)
Key parameter mechanics: Base **Film Simulation** curve & 3D color matrix + **Dynamic Range** (`DR100`/`DR200`/`DR400` highlight roll-off) + **White Balance Shift** (`Red`/`Blue` ±9) + **Highlight/Shadow** tone curves + **Color** + **Color Chrome Effect** (depth in saturated reds/yellows/greens) + **Color Chrome FX Blue** (deepens skies & water) + **Clarity** (large-radius micro-contrast/bloom) + **Grain Effect** (Size & Roughness).
- **Classic Chrome / Muted Chrome:** Restrained reds & greens, olive foliage, calm cyan-blue skies, neutral skin, documentary mood (*Reggie's Portra* uses this with `Auto R+2 B-4`, `H-1`, `S-1`, `Color+2`, `CCE Strong`).
- **Classic Negative / Retro Negative:** High-contrast S-curve, teal-leaning greens, copper reds, cool shadows & warm highlights (*Classic Cuban Negative* with `Auto R+4 B-5`, `DR400`, `H-2`, `S+1`, `Color+4`, `Clarity-4`, `Strong Large Grain`; *Pacific Blues* with `5800K R+2 B-4`, `DR400`, `Color+2`, `Clarity-2`).
- **Reala Ace:** Modern natural-color stock with true-to-life hues, clean tonal roll-off, subtle green richness, and crisp micro-contrast (*True Natural*).
- **Nostalgic Negative / Amber Negative:** Amber/golden highlights balanced by cool slate shadows and luminous skin tones.
- **Eterna & Eterna Bleach Bypass:** Soft cinema matte shadows vs. high-contrast silver-retained low saturation (*Silver Bypass*: `H+2`, `S+3`, `Color-3`, `Clarity+2`).
- **Acros:** Smooth tonal gradation and crisp panchromatic grain.

### 1.2 Kodak & CineStill Analog Emulsions
- **Portra 400 (Natural Portrait):** Warm neutral highlight roll-off, creamy flattering skin tones, gentle contrast, and subdued greens (`Daylight R+2 B-5`, `H-1`, `S-1`, `Color+2`, `Sharpness-2`).
- **Gold 200:** Warm golden sunlit nostalgia, honey yellows, lifted amber shadows (`Daylight R+4 B-5`, `DR400`, `H-1.5`, `S+0.5`, `Color+3`).
- **Ektar 100:** Ultra-vivid fine-grain daylight slide-like punch, deep reds & rich blues (`Daylight R+3 B0`, `DR200`, `H+1`, `S-2`, `Color+4`).
- **CineStill 800T / Vision3 500T:** Tungsten-balanced night cinema stock turning city tungsten lights amber/red while shadows stay cool teal/cyan (`Fluorescent 3 R-4 B+4`, `DR400`, `S+2`, `Color+3`, `Clarity-2` for subtle halation bloom).
- **Tri-X 400:** Classic gritty journalistic panchromatic B&W (`Daylight R+4 B-5` tonal bias, `H+1`, `S+2`, `Clarity+2`, `Large Strong Grain`).

### 1.3 Sony Creative Look (`FL`, `IN`, `VV`, `NT`) & Veres Deni Alex Recipes
- **Creative Look `FL` (Film Look):** Muted midtones, calm skies, soft shadow depth, ideal for modern urban street and overcast scenes (`Matte Cinema FL`).
- **Creative Look `IN` (Instant):** Pastel lifted contrast, mild fade (`Clarity-2`, `H-2`, `S-1`, `Color-2`), soft daylight café/instant-print feel (`Instant Matte IN`).
- **Picture Profile Color Shifts:** Highlights protected (`DR200`/`DR400`) with controlled saturation and amber/magenta WB tuning.

### 1.4 Ricoh GR III / GR IIIx Recipes
- **Positive Film (Kodak Chrome / Royal Supra):** Dense blacks, punchy S-curve contrast, vivid solid reds & deep blues, high micro-contrast clarity (`Shade R+2 B-3`, `DR100`, `H+1`, `S+2`, `Color+2`, `Clarity+3` -> `Positive Street`).
- **High-Contrast B&W (Daido Moriyama street aesthetic):** Crushed blacks, crisp bright highlights, aggressive clarity (`Clarity+4`, `H+3`, `S+4`, `Large Strong Grain` -> `Noir Grit B&W`).

### 1.5 Smartphone Flagship Color Pipelines
- **Xiaomi × Leica (`Authentic`, `Classic`, `Selenium`):** Deep natural shadow contrast, restrained HDR flattening, organic micro-contrast (`Authentic Shadow`), and darkroom purple-slate/warm-paper silver toning (`Selenium Mono`).
- **Oppo / OnePlus × Hasselblad (`HNCS`, `Master Style Emerald`):** Natural accurate color transitions, emerald-shifted deep forest greens, smooth daylight roll-off (`Nordic Emerald`).
- **Vivo × Zeiss (`Textured`, `Natural`) & Huawei XMAGE (`Vivid`, `Bright`):** Crisp architectural micro-contrast, deep sculptural shadows, three-dimensional night/street separation (`Textured Street`).
- **Apple iPhone 16 Photographic Styles (`Cozy`, `Amber`, `Gold`):** Skin-protected warm amber undertones with soft contrast and cozy indoor/portrait warmth (`Cozy Amber`).

---

## 2. Complete 40-Recipe Catalog Mapping

### 2.1 Existing 22 Recipes (Preserved)

| # | Recipe ID | App Title | Inspiration / Aesthetic | `lutId` | WB Mode & Shift | DR | Tone (`H`/`S`) | Color | Clarity | Grain | Category | Filter Tab |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `coastal-blue-day` | Coastal Blue Day | Bright sunny coastal negative | `retro_negative` | Auto `R0 B0` | Auto | `-2 / -2` | `+2` | `0` | Off | `beach` | `daylight` |
| 2 | `blue-hour` | Blue Hour | Cool evening cinema matte | `muted_chrome` | Auto `R+3 B-4` | Weak | `-2 / +2` | `+1` | `0` | Med Strong | `night` | `night` |
| 3 | `afternoon-warm` | Afternoon Warm | Cozy warm indoor afternoon | `retro_negative` | Auto `R-1 B-2` | DR200 | `-2 / -2` | `+2` | `0` | Off | `indoor` | `portrait` |
| 4 | `portrait-film` | Portrait Film | Neutral creamy studio portrait | `studio_neutral` | Auto `R+1 B-1` | DR200 | `-1 / 0` | `+1` | `-1` | Small Weak | `portrait` | `portrait` |
| 5 | `mediterranean-breeze` | Mediterranean Breeze | Crisp Mediterranean white & blue | `muted_chrome` | Auto `R+2 B-3` | DR400 | `+1 / +2` | `-3` | `0` | Small Weak | `travel` | `daylight` |
| 6 | `beach-walk` | Beach Walk | Soft seaside lifestyle glow | `muted_chrome` | Auto `R+3 B-3` | DR200 | `-2 / 0` | `+2` | `0` | Off | `beach` | `daylight` |
| 7 | `fresh-green` | Fresh Green | Lush spring foliage daylight | `soft_portrait` | Daylight `R-1 B-3` | DR400 | `-1 / +1` | `-1` | `-4` | Off | `nature` | `daylight` |
| 8 | `anime-summer` | Anime Summer | Photorealistic bright summer sky | `bright_cinema` | Daylight `R+1 B-2` | DR400 | `-1 / -1` | `+2` | `-2` | Small Weak | `anime` | `street` |
| 9 | `japanese_sea` | Japanese Sea | Calm seaside chrome street look | `muted_chrome` | Auto `R-1 B+2` | DR400 | `-1 / -1.5` | `+3` | `0` | Off | `street` | `street` |
| 10 | `sakura_street` | Sakura Street | Soft pastel spring street film | `retro_negative` | Auto `R+1 B-1` | DR200 | `-1 / -2` | `+2` | `0` | Small Weak | `street` | `street` |
| 11 | `summer_chrome` | Summer Chrome | Warm pastel high-color chrome | `muted_chrome` | Auto `R+5 B-6` | DR400 | `-2 / -2` | `+4` | `-4` | Large Strong | `pastel` | `portrait` |
| 12 | `ocean_breeze_whispers` | Ocean Breeze Whispers | Crisp airy white-priority coast | `retro_negative` | Auto WP `R-1 B-3` | DR200 | `-1.5 / -1.5` | `+2` | `0` | Off | `ocean` | `daylight` |
| 13 | `everyday_film` | Everyday Film | Balanced everyday film negative | `retro_negative` | Auto `R-2 B-1` | Auto | `-1 / -1` | `+1` | `0` | Small Weak | `lifestyle` | `portrait` |
| 14 | `amber_slide_g4` | Amber Slide G4 | Classic warm slide portrait | `muted_chrome` | Auto `R+1 B-2` | Auto | `+1 / -1` | `+4` | `0` | Off | `portrait` | `portrait` |
| 15 | `golden_hour` | Golden Hour | Warm golden urban daylight | `muted_chrome` | Daylight `R+4 B-5` | DR Auto | `-2 / -2` | `+1` | `0` | Off | `urban` | `street` |
| 16 | `mist_ocean_ballad` | Mist Ocean Ballad | Crisp misty coastal architecture | `retro_negative` | Auto `R-1 B+1` | DR200 | `-2 / -1` | `+3` | `+3` | Off | `ocean` | `daylight` |
| 17 | `tealwoof_diary` | Tealwoof Diary | Soft teal travel diary look | `muted_chrome` | 6500K `R-1 B-3` | DR200 | `-2 / -0.5` | `+3` | `0` | Off | `travel` | `daylight` |
| 18 | `azure_coast_x` | Azure Coast X | Rich Mediterranean coast chrome | `muted_chrome` | Auto `R+1 B-2` | Auto | `+2 / -2` | `+4` | `0` | Off | `coastal` | `daylight` |
| 19 | `sea_salt_summer` | Sea Salt Summer | Cool vintage seaside memories | `retro_negative` | Fluorescent 1 `R-3 B-4` | DR200 | `-1.5 / -1.5` | `+2` | `0` | Med Strong | `coastal` | `daylight` |
| 20 | `sunlit_400` | Sunlit 400 | Warm sunlit 400-speed coast | `muted_chrome` | Daylight `R+5 B-5` | DR400 | `+1 / -1.5` | `+4` | `+3` | Small Weak | `film` | `street` |
| 21 | `harbour_holiday` | Harbour Holiday | Pastel harbor café negative | `retro_negative` | Fluorescent 1 `R-2 B-5` | DR200 | `-1.5 / -1.5` | `+2` | `0` | Small Weak | `cafe` | `portrait` |
| 22 | `coastal_comfort` | Coastal Comfort | Clean airy amber coastal negative | `amber_negative` | Auto WP `R-3 B+3` | Auto | `0 / 0` | `+1` | `0` | Small Weak | `ocean` | `daylight` |

### 2.2 New 18 Curated Recipes (Cross-Brand Synthesis → Total 40)

| # | Recipe ID | App Title | Real-World Inspiration | `lutId` | WB Mode & Shift | DR | Tone (`H`/`S`) | Color | Clarity | Grain | Category | Filter Tab |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 23 | `havana_negative` | Havana Negative | Classic Cuban Negative (Fuji X Weekly) | `retro_negative` | Auto `R+4 B-5` | DR400 | `-2 / +1` | `+4` | `-4` | Large Strong | `street` | `street` |
| 24 | `pacific_blues` | Pacific Blues | Pacific Blues (Fuji X Weekly) | `retro_negative` | 5800K `R+2 B-4` | DR400 | `-0.5 / +0.5` | `+2` | `-2` | Large Strong | `coastal` | `daylight` |
| 25 | `true_natural` | True Natural | Fujifilm Reala Ace | `nordic_natural` | Auto `R+1 B-1` | DR200 | `-1 / 0` | `+1` | `0` | Small Weak | `travel` | `daylight` |
| 26 | `silver_bypass` | Silver Bypass | Fujifilm Eterna Bleach Bypass | `bleach_bypass` | Daylight `R-1 B+2` | DR200 | `+2 / +3` | `-3` | `+2` | Med Strong | `urban` | `street` |
| 27 | `velvet_400` | Velvet 400 | Kodak Portra 400 / Reggie's Portra | `warm_portrait_400` | Daylight `R+2 B-5` | Auto | `-1 / -1` | `+2` | `0` | Small Weak | `portrait` | `portrait` |
| 28 | `honey_gold_200` | Honey Gold 200 | Kodak Gold 200 | `amber_negative` | Daylight `R+4 B-5` | DR400 | `-1.5 / +0.5` | `+3` | `-1` | Small Weak | `lifestyle` | `portrait` |
| 29 | `crimson_100` | Crimson 100 | Kodak Ektar 100 | `vivid_slide` | Daylight `R+3 B0` | DR200 | `+1 / -2` | `+4` | `+1` | Off | `nature` | `daylight` |
| 30 | `tungsten_800` | Tungsten 800 | CineStill 800T / Vision3 500T | `tungsten_cinema` | Fluorescent 3 `R-4 B+4` | DR400 | `0 / +2` | `+3` | `-2` | Med Strong | `night` | `night` |
| 31 | `silver_400_bw` | Silver 400 B&W | Kodak Tri-X 400 / Fujifilm Acros | `silver_mono` | Daylight `R+4 B-5` | DR200 | `+1 / +2` | `0` | `+2` | Large Strong | `mono` | `mono` |
| 32 | `matte_cinema_fl` | Matte Cinema FL | Sony Creative Look FL | `cinema_matte` | Auto `R+1 B-2` | DR200 | `-1 / +2` | `-1` | `+1` | Small Weak | `street` | `street` |
| 33 | `instant_matte_in` | Instant Matte IN | Sony Creative Look IN | `retro_negative` | Cloudy `R+2 B-3` | DR200 | `-2 / -1` | `-2` | `-2` | Med Weak | `cafe` | `portrait` |
| 34 | `positive_street` | Positive Street | Ricoh GR III Positive Film / Royal Supra | `positive_street` | Shade `R+2 B-3` | DR100 | `+1 / +2` | `+2` | `+3` | Small Weak | `street` | `street` |
| 35 | `noir_grit_bw` | Noir Grit B&W | Ricoh GR High-Contrast B&W | `high_contrast_mono` | Daylight `R+2 B-2` | DR100 | `+3 / +4` | `0` | `+4` | Large Strong | `mono` | `mono` |
| 36 | `authentic_shadow` | Authentic Shadow | Xiaomi × Leica Authentic / Classic Look | `positive_street` | Auto `R+1 B-1` | DR200 | `-1 / +3` | `-1` | `+2` | Small Weak | `urban` | `street` |
| 37 | `selenium_mono` | Selenium Mono | Leica Selenium / Hasselblad XPAN B&W | `selenium_mono` | Auto `R+1 B+1` | DR200 | `0 / +2` | `0` | `+1` | Small Weak | `mono` | `mono` |
| 38 | `nordic_emerald` | Nordic Emerald | Oppo/OnePlus × Hasselblad Master Emerald | `nordic_natural` | 5200K `R-2 B+1` | DR400 | `-1 / +1` | `+1` | `+1` | Small Weak | `nature` | `daylight` |
| 39 | `textured_street` | Textured Street | Vivo × Zeiss Textured / Huawei XMAGE Vivid | `muted_chrome` | Auto `R0 B+1` | DR200 | `+1 / +2.5` | `+2` | `+3` | Off | `night` | `night` |
| 40 | `cozy_amber` | Cozy Amber | Apple iPhone 16 Photographic Style Cozy/Amber | `warm_portrait_400` | Auto `R+2 B-3` | DR200 | `-1 / -0.5` | `+1` | `-1` | Off | `portrait` | `portrait` |

---

## 3. Filter Tab Distribution (40 Total)

- **All:** 40
- **Daylight** (`beach`, `coastal`, `ocean`, `summer`, `nature`, `travel`): 12
- **Portrait** (`portrait`, `lifestyle`, `pastel`, `cafe`, `indoor`): 10
- **Street** (`street`, `urban`, `city`, `film`, `anime`): 12
- **Night** (`night`): 3 (`blue-hour`, `tungsten_800`, `textured_street`)
- **B&W** (`mono`): 3 (`silver_400_bw`, `noir_grit_bw`, `selenium_mono`)

---

## 4. Optical EV + Vignette Presets (Recipes #65–#73)

Added after introducing sensor/shader `exposureCompensation` (`exposureBias`) and optical radial `vignette` into the Film Recipe pipeline. Deduplicated against existing 64 recipes (skipping Xiaomi `C1 Kodak Gold 200`, already covered by `honey_gold_200` / `golden_summer_200`, and merging identical parameter twins `C11 Chụp biển xanh đậm` + `C13 Leica tông lạnh` into `cobalt_shadow`).

| # | Recipe ID | App Title | Reference Inspiration | `lutId` | WB Mode & Shift | DR | Tone (`H`/`S`) | Color | Clarity | Sharpness | Grain | EV | Vignette | Category |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 65 | `teal_chrome_street` | Teal Chrome Street | C1 Fuji CC (Classic Chrome) | `muted_chrome` | Auto `R-1 B+1` | DR200 | `+1 / +1.5` | `-1` | `-1` | `-1` | Small Weak | `+0.3 EV` | `0.25` | `street` |
| 66 | `anime_crisp_sky` | Anime Crisp Sky | C16 Phong cách anime | `bright_cinema` | Auto `R-2 B+2` | DR400 | `-2 / -2` | `+1` | `+2` | `+1.5` | Off | `+0.7 EV` | `0.15` | `anime` |
| 67 | `tyndall_sunbeam` | Tyndall Sunbeam | C1 Hiệu ứng Tyndall (Sunbeam) | `nordic_natural` | Auto `R+1 B-1` | DR200 | `+1.5 / +2` | `-1` | `+1` | `+1.5` | Off | `+0.7 EV` | `0.15` | `nature` |
| 68 | `emerald_negative` | Emerald Negative | C2 Fuji NC (Classic Negative) | `retro_negative` | 5200K `R-2 B+3` | DR200 | `+0.5 / +1.5` | `-1.5` | `-1` | `-1` | Small Weak | `+0.3 EV` | `0.30` | `street` |
| 69 | `ember_sunset` | Ember Sunset | C10 Chụp hoàng hôn | `positive_street` | 5800K `R+6 B-6` | DR200 | `+1.5 / +3` | `-1` | `+1.5` | `+2.5` | Off | `0 EV` | `0.25` | `travel` |
| 70 | `cobalt_shadow` | Cobalt Shadow | C11 Biển xanh đậm + C13 Leica tông lạnh | `positive_street` | Auto `R-3 B+3` | DR200 | `+0.5 / +2` | `-1` | `+1` | `+1` | Off | `-0.7 EV` | `0.35` | `coastal` |
| 71 | `golden_autumn` | Golden Autumn | C18 Mùa thu | `amber_negative` | 6500K `R+6 B-7` | DR400 | `-1.5 / -1.5` | `-1` | `-1` | `-1.5` | Small Weak | `+0.3 EV` | `0.30` | `nature` |
| 72 | `tyndall_mist` | Tyndall Mist | C1 Hiệu ứng Tyndall (Mist) | `nordic_natural` | 5200K `R-3 B+3` | DR200 | `+1 / +1.5` | `-1` | `+1.5` | `+2` | Off | `0 EV` | `0.00` | `nature` |
| 73 | `sunny_day_film` | Sunny Day Film | C11 Màu phim ngày nắng | `vivid_slide` | Daylight `R+2 B-2` | DR400 | `-1.5 / -1.5` | `+3` | `+1` | `+1.5` | Off | `-0.3 EV` | `0.00` | `summer` |
