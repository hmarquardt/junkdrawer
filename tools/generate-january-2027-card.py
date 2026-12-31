from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
root=Path(__file__).resolve().parents[1]
im=Image.new("RGB",(1200,630),"#173d38")
d=ImageDraw.Draw(im)
fontdir=Path("/usr/share/fonts/truetype/dejavu")
def f(size,bold=False,serif=False,italic=False):
    name="DejaVuSerif" if serif else "DejaVuSans"
    name+= "-Bold" if bold else "-Italic" if italic and serif else "-Oblique" if italic else ""
    return ImageFont.truetype(str(fontdir/(name+".ttf")),size)
d.rectangle((0,610,1200,630),fill="#f6d36c")
d.text((72,60),"55+ COMMUNITY  /  ADMIN CALENDAR",font=f(25,True),fill="#f6d36c")
d.text((70,132),"New year.",font=f(84,True,True),fill="#fffdf7")
d.text((70,236),"Same wonderful",font=f(60,False,True),fill="#f6d36c")
d.text((70,310),"weirdos.",font=f(84,True,True),fill="#f6d36c")
d.text((72,500),"SELFIE SUNDAY  •  FOUR AI CHALLENGES",font=f(20,True),fill="#fffdf7")
# Calendar ticket with a deliberately offset shadow.
d.rounded_rectangle((829,159,1138,482),radius=18,fill="#0e2925")
d.rounded_rectangle((809,142,1118,465),radius=18,fill="#f6d36c")
d.text((838,170),"JANUARY",font=f(29,True),fill="#173d38")
d.text((828,208),"2027",font=f(95,True,True),fill="#173d38")
for x in range(832,1092,19):d.line((x,335,x+10,335),fill="#173d38",width=2)
d.text((838,364),"31 days of",font=f(25,True),fill="#173d38")
d.text((838,399),"good company.",font=f(25,True),fill="#173d38")
out=root/"assets/january-2027/social.png"
out.parent.mkdir(parents=True,exist_ok=True)
im.save(out,optimize=True)
print(out, im.size)
