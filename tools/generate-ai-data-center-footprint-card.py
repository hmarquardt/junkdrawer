"""Generate the branded 1200×630 social card; requires Pillow and DejaVu fonts."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "assets/social/ai-data-center-footprint.png"
FONT_DIR = Path("/usr/share/fonts/truetype/dejavu")
def font(name, size):
    try:
        return ImageFont.truetype(str(FONT_DIR / name), size)
    except OSError:
        return ImageFont.truetype(name, size)

im = Image.new("RGB", (1200, 630), "#152d2a")
d = ImageDraw.Draw(im)
gold, cream, muted = "#e4bd66", "#fffaf0", "#d7e5d8"
sans = lambda size: font("DejaVuSans.ttf", size)
bold = lambda size: font("DejaVuSans-Bold.ttf", size)
serif = lambda size: font("DejaVuSerif-Bold.ttf", size)
d.text((58, 60), "ENERGY  /  ENVIRONMENT  /  ECONOMICS", font=bold(20), fill=gold)
d.text((55, 128), "The AI footprint", font=serif(61), fill=cream)
d.text((55, 204), "is not fixed.", font=serif(72), fill=cream)
d.rectangle((60, 312, 672, 315), fill=gold)
d.text((60, 342), "Better deals. Better engineering.", font=sans(29), fill=muted)
d.text((60, 385), "More useful work per resource.", font=sans(29), fill=muted)
d.text((60, 536), "HANK'S JUNK DRAWER", font=bold(23), fill=gold)
d.line((740, 60, 740, 570), fill="#6e8b80", width=2)
d.text((777, 85), "COMMUNITY LEVERAGE", font=bold(21), fill=gold)
d.text((777, 125), "Measurable obligations,", font=sans(22), fill=cream)
d.text((777, 156), "not just promises.", font=sans(22), fill=cream)
d.line((777, 211, 1144, 211), fill="#6e8b80", width=2)
d.text((777, 244), "OPERATOR INCENTIVES", font=bold(21), fill=gold)
d.rounded_rectangle((777, 292, 1143, 338), radius=5, fill="#bfcdb9")
d.rounded_rectangle((777, 352, 1143, 398), radius=5, fill="#335146")
d.rounded_rectangle((777, 352, 980, 398), radius=5, fill=gold)
d.text((777, 415), "Illustrative resource intensity", font=sans(17), fill=muted)
d.text((777, 480), "Efficiency per result is not", font=sans(20), fill=cream)
d.text((777, 511), "the same as total demand.", font=sans(20), fill=cream)
d.rectangle((0, 620, 1200, 630), fill=gold)
DEST.parent.mkdir(parents=True, exist_ok=True)
im.save(DEST, optimize=True)
with Image.open(DEST) as check:
    check.verify()
with Image.open(DEST) as check:
    assert check.size == (1200, 630)
print(DEST)
