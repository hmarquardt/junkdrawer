"""Generate the branded 1200x630 social preview card for EditBench.

Requires Pillow. Uses macOS system fonts or DejaVu fonts fallback.
Output: assets/social/editbench.png
"""
from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "assets" / "social" / "editbench.png"


def load_font(size: int, bold: bool = False, mono: bool = False) -> ImageFont.ImageFont:
    candidates = []
    if mono:
        candidates = [
            "/System/Library/Fonts/Menlo.ttc",
            "/System/Library/Fonts/SFNSMono.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
        ]
    elif bold:
        candidates = [
            "/System/Library/Fonts/Helvetica.ttc",
            "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        ]
    else:
        candidates = [
            "/System/Library/Fonts/Helvetica.ttc",
            "/System/Library/Fonts/Supplemental/Arial.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        ]
    for path in candidates:
        p = Path(path)
        if p.exists():
            try:
                if p.suffix == ".ttc" and bold and "Helvetica" in p.name:
                    return ImageFont.truetype(str(p), size=size, index=1)
                return ImageFont.truetype(str(p), size=size)
            except OSError:
                continue
    return ImageFont.load_default()


def main() -> None:
    W, H = 1200, 630
    bg = "#0a0c0f"
    panel = "#13171d"
    elev = "#191f28"
    line = "#262e3b"
    line_strong = "#374254"
    text = "#e6ebf2"
    dim = "#a8b3c2"
    amber = "#e8a838"
    cyan = "#38d6e8"
    mint = "#34c78a"
    coral = "#f2645a"

    im = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(im)

    # Subtle darkroom calibration grid on background
    for gx in range(0, W, 48):
        d.line((gx, 0, gx, H), fill="#11151b", width=1)
    for gy in range(0, H, 48):
        d.line((0, gy, W, gy), fill="#11151b", width=1)

    # Top accent bar & bottom amber rule
    d.rectangle((0, 0, W, 6), fill=amber)
    d.rectangle((0, H - 8, W, H), fill=amber)

    # Subtle ambient glow circle behind right graphic
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((690, 60, 1180, 560), fill=(56, 214, 232, 18))
    gd.ellipse((780, 150, 1160, 530), fill=(232, 168, 56, 22))
    im = Image.alpha_composite(im.convert("RGBA"), glow).convert("RGB")
    d = ImageDraw.Draw(im)

    # Left column typography
    f_eyebrow = load_font(18, bold=True, mono=True)
    f_title = load_font(78, bold=True)
    f_sub = load_font(26, bold=False)
    f_feat = load_font(19, bold=False, mono=True)
    f_brand = load_font(21, bold=True, mono=True)
    f_chip = load_font(15, bold=True, mono=True)
    f_small = load_font(14, bold=True, mono=True)

    d.text((64, 72), "OPTICAL IMAGE EDIT WORKBENCH", font=f_eyebrow, fill=amber)
    d.text((60, 116), "EditBench", font=f_title, fill=text)
    d.rectangle((64, 222, 620, 226), fill=amber)

    d.text((64, 256), "Evaluate AI-generated image edits with", font=f_sub, fill=dim)
    d.text((64, 294), "browser-native CV & hybrid multimodal", font=f_sub, fill=dim)
    d.text((64, 332), "scoring — local-first & privacy-preserving.", font=f_sub, fill=dim)

    # Feature pills row
    pills = [("LOCAL CV ($0)", cyan), ("HYBRID PAIRWISE", amber), ("RAM-ONLY KEY", mint)]
    px = 64
    py = 408
    for label, color in pills:
        tw = d.textlength(label, font=f_chip)
        pw = int(tw) + 28
        d.rounded_rectangle((px, py, px + pw, py + 36), radius=6, fill=elev, outline=color, width=2)
        d.text((px + 14, py + 9), label, font=f_chip, fill=color)
        px += pw + 12

    d.text((64, 474), "SingleFile · MHTML · Sync Zoom · BYOK OpenRouter", font=f_feat, fill="#9aa5b5")
    d.text((64, 544), "HANK'S JUNK DRAWER", font=f_brand, fill=amber)
    d.text((336, 546), "hmarquardt.github.io/junkdrawer", font=f_feat, fill="#8f9bad")

    # Right column: Optical before/after comparison card
    cx0, cy0, cx1, cy1 = 716, 78, 1136, 540
    d.rounded_rectangle((cx0, cy0, cx1, cy1), radius=14, fill=panel, outline=line_strong, width=2)

    # Card header bar
    d.rounded_rectangle((cx0 + 18, cy0 + 18, cx1 - 18, cy0 + 54), radius=6, fill=elev, outline=line, width=1)
    d.ellipse((cx0 + 30, cy0 + 31, cx0 + 40, cy0 + 41), fill=mint)
    d.text((cx0 + 48, cy0 + 28), "BEFORE / AFTER · SPLIT 50%", font=f_small, fill=text)

    # Split-frame image comparison graphic
    fx0, fy0, fx1, fy1 = cx0 + 24, cy0 + 72, cx1 - 24, cy0 + 332
    mid_x = (fx0 + fx1) // 2

    # Left half (Reference — cool slate tones)
    d.rectangle((fx0, fy0, mid_x, fy1), fill="#1b2a3b")
    for yy in range(fy0, fy1, 20):
        d.line((fx0, yy, mid_x, yy), fill="#213448", width=1)
    # Minimal stylized horizon + subject silhouette (left: blue)
    d.rectangle((fx0, fy0 + 170, mid_x, fy1), fill="#1e3c34")
    d.ellipse((mid_x - 54, fy0 + 62, mid_x + 54, fy0 + 170), fill="#2a4a6e")
    d.rectangle((mid_x - 38, fy0 + 122, mid_x, fy0 + 224), fill="#336bb0")

    # Right half (Edited candidate — emerald/amber shift)
    d.rectangle((mid_x, fy0, fx1, fy1), fill="#242e3b")
    for yy in range(fy0, fy1, 20):
        d.line((mid_x, yy, fx1, yy), fill="#2c394a", width=1)
    d.rectangle((mid_x, fy0 + 170, fx1, fy1), fill="#23483a")
    d.ellipse((mid_x - 54, fy0 + 62, mid_x + 54, fy0 + 170), fill="#3d5a58")
    d.rectangle((mid_x, fy0 + 122, mid_x + 38, fy0 + 224), fill="#27b57c")
    # Glowing amber sun added in upper right (shifted clear of EDIT pill)
    d.ellipse((fx1 - 92, fy0 + 56, fx1 - 36, fy0 + 112), fill=amber)

    # CV detection reticle bounding boxes
    d.rectangle((fx1 - 102, fy0 + 46, fx1 - 26, fy0 + 122), outline=cyan, width=2)
    d.rectangle((fx1 - 102, fy0 + 46, fx1 - 44, fy0 + 64), fill=cyan)
    d.text((fx1 - 97, fy0 + 49), "R1 9%", font=load_font(12, bold=True, mono=True), fill="#091016")

    # Watermark detection corner box sample
    d.rectangle((fx1 - 76, fy1 - 34, fx1 - 8, fy1 - 8), outline=coral, width=2)
    d.rectangle((fx1 - 76, fy1 - 50, fx1 - 44, fy1 - 34), fill=coral)
    d.text((fx1 - 70, fy1 - 48), "WM", font=load_font(11, bold=True, mono=True), fill="#160908")

    # Split frame border & center amber slider handle (crisp vector arrows — no missing font glyphs)
    d.rectangle((fx0, fy0, fx1, fy1), outline=line_strong, width=2)
    d.line((mid_x, fy0, mid_x, fy1), fill=amber, width=3)
    cy_mid = (fy0 + fy1) // 2
    d.ellipse((mid_x - 16, cy_mid - 16, mid_x + 16, cy_mid + 16), fill=amber, outline="#0a0c0f", width=2)
    d.polygon([(mid_x - 9, cy_mid), (mid_x - 3, cy_mid - 5), (mid_x - 3, cy_mid + 5)], fill="#0a0c0f")
    d.polygon([(mid_x + 9, cy_mid), (mid_x + 3, cy_mid - 5), (mid_x + 3, cy_mid + 5)], fill="#0a0c0f")

    # Labels inside frame
    d.rounded_rectangle((fx0 + 8, fy0 + 8, fx0 + 60, fy0 + 30), radius=4, fill="#0a0c0f", outline=line, width=1)
    d.text((fx0 + 20, fy0 + 12), "REF", font=load_font(13, bold=True, mono=True), fill=cyan)
    d.rounded_rectangle((fx1 - 64, fy0 + 8, fx1 - 8, fy0 + 30), radius=4, fill="#0a0c0f", outline=line, width=1)
    d.text((fx1 - 52, fy0 + 12), "EDIT", font=load_font(13, bold=True, mono=True), fill=amber)

    # Bottom metrics readout inside card
    my = cy0 + 354
    metrics = [("SSIM", "0.960", cyan), ("MAE ΔE", "4.6", mint), ("DEFAULT MODEL", "GPT-5.6 LUNA", amber)]
    mx = cx0 + 24
    widths = [96, 96, 166]
    for (k, v, col), bw in zip(metrics, widths):
        d.rounded_rectangle((mx, my, mx + bw, my + 60), radius=6, fill=elev, outline=line, width=1)
        d.text((mx + 12, my + 10), k, font=load_font(11, bold=True, mono=True), fill="#8f9bad")
        d.text((mx + 12, my + 29), v, font=load_font(18, bold=True, mono=True), fill=col)
        mx += bw + 7

    # Save optimized PNG and verify exact dimensions
    DEST.parent.mkdir(parents=True, exist_ok=True)
    im.save(DEST, format="PNG", optimize=True)
    with Image.open(DEST) as chk:
        chk.verify()
    with Image.open(DEST) as chk:
        assert chk.size == (1200, 630), f"Expected 1200x630, got {chk.size}"
    print(f"Wrote {DEST} ({DEST.stat().st_size} bytes, 1200x630 PNG)")


if __name__ == "__main__":
    main()
