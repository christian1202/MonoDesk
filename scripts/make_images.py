"""Renders the demo catalogue illustrations as small WebP assets.

Each product gets a flat, geometric illustration in the MonoDesk palette: warm paper,
ink outlines, one material accent. Drawn at 2x and downsampled for clean edges, then
saved as WebP under 50 KB so the storefront can point at local files.
"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "public" / "images" / "products"
OUT.mkdir(parents=True, exist_ok=True)

W, H, SS = 1200, 900, 2
PAPER = (243, 241, 236)
INK = (29, 30, 32)
GRAPHITE = (58, 60, 64)
ALUMINIUM = (186, 190, 196)
ALUMINIUM_DARK = (146, 151, 158)
WALNUT = (112, 77, 53)
WALNUT_DARK = (86, 58, 39)
CHARCOAL = (72, 74, 79)
BRASS = (178, 139, 76)
BRASS_DARK = (138, 104, 52)
OAK = (198, 166, 123)
OAK_DARK = (160, 128, 88)
WHITE_PAPER = (250, 249, 246)
STONE = (172, 167, 156)
CHALK = (232, 229, 220)


def canvas():
    image = Image.new("RGB", (W * SS, H * SS), PAPER)
    return image, ImageDraw.Draw(image)


def shadow(image, cx, cy, rx, ry):
    layer = Image.new("RGBA", image.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    draw.ellipse(
        [cx * SS - rx * SS, cy * SS - ry * SS, cx * SS + rx * SS, cy * SS + ry * SS],
        fill=(30, 28, 24, 34),
    )
    layer = layer.filter(__import__("PIL.ImageFilter", fromlist=["ImageFilter"]).GaussianBlur(18 * SS))
    image.paste(Image.alpha_composite(image.convert("RGBA"), layer).convert("RGB"), (0, 0))


def rr(draw, box, radius, fill=None, outline=INK, width=3):
    x0, y0, x1, y1 = [v * SS for v in box]
    draw.rounded_rectangle([x0, y0, x1, y1], radius=radius * SS, fill=fill, outline=outline, width=width * SS)


def poly(draw, points, fill=None, outline=INK, width=3):
    pts = [(x * SS, y * SS) for x, y in points]
    draw.polygon(pts, fill=fill, outline=outline, width=width * SS)


def line(draw, points, fill=INK, width=3):
    draw.line([(x * SS, y * SS) for x, y in points], fill=fill, width=width * SS)


def ell(draw, box, fill=None, outline=INK, width=3):
    draw.ellipse([v * SS for v in box], fill=fill, outline=outline, width=width * SS)


def rotated_layer(image, angle, painter, center):
    """Paints on a transparent layer, rotates it about center and composites it back."""
    layer = Image.new("RGBA", image.size, (0, 0, 0, 0))
    painter(ImageDraw.Draw(layer))
    layer = layer.rotate(angle, resample=Image.BICUBIC, center=(center[0] * SS, center[1] * SS))
    composite = Image.alpha_composite(image.convert("RGBA"), layer)
    image.paste(composite.convert("RGB"), (0, 0))


def laptop_stand(image, d):
    shadow(image, 600, 605, 240, 26)
    # Base plate on the desk, rear support folded up, lip holding the device edge.
    poly(d, [(350, 540), (560, 520), (860, 552), (660, 578)], fill=ALUMINIUM)
    poly(d, [(350, 540), (560, 520), (860, 552), (860, 566), (660, 594), (350, 556)], fill=ALUMINIUM_DARK)
    poly(d, [(560, 520), (660, 505), (700, 300), (600, 315)], fill=ALUMINIUM)
    poly(d, [(660, 505), (860, 552), (860, 566), (700, 316), (700, 300)], fill=ALUMINIUM_DARK)
    line(d, [(560, 520), (660, 505), (700, 300)], fill=INK, width=4)
    line(d, [(350, 540), (560, 520)], fill=INK, width=4)
    poly(d, [(690, 300), (760, 312), (760, 326), (690, 314)], fill=GRAPHITE, width=3)
    rr(d, (430, 536, 470, 562), 6, fill=(60, 62, 66), width=2)
    rr(d, (720, 560, 760, 584), 6, fill=(60, 62, 66), width=2)
    line(d, [(596, 330), (612, 500)], fill=(156, 161, 168), width=3)


def monitor_riser(image, d):
    shadow(image, 600, 610, 260, 30)
    poly(d, [(330, 470), (600, 430), (880, 470), (880, 512), (600, 552), (330, 512)], fill=WALNUT)
    poly(d, [(330, 512), (600, 552), (880, 512), (880, 528), (600, 570), (330, 528)], fill=WALNUT_DARK)
    line(d, [(600, 552), (600, 570)], fill=WALNUT_DARK, width=3)
    rr(d, (410, 445, 790, 470), 6, fill=WALNUT_DARK, width=2)
    rr(d, (360, 520, 420, 600), 5, fill=WALNUT_DARK, width=2)
    rr(d, (780, 520, 840, 600), 5, fill=WALNUT_DARK, width=2)
    line(d, [(470, 458), (720, 458)], fill=(74, 49, 33), width=3)


def desk_mat(image, d):
    shadow(image, 600, 620, 300, 26)
    rr(d, (300, 300, 900, 590), 26, fill=CHARCOAL, width=4)
    rr(d, (330, 330, 870, 560), 18, fill=(84, 86, 92), outline=None, width=0)
    for x in range(350, 860, 14):
        line(d, [(x, 336), (x, 556)], fill=(90, 92, 98), width=1)
    rr(d, (430, 470, 760, 530), 8, fill=(58, 60, 65), width=2)
    rr(d, (500, 486, 690, 514), 4, fill=(96, 98, 104), outline=None, width=0)
    rr(d, (790, 380, 830, 470), 10, fill=(58, 60, 65), width=2)


def cable_keeper(image, d):
    shadow(image, 600, 604, 250, 20)
    # Six open clips in a row with a cable threaded through them.
    for index, x in enumerate(range(352, 872, 104)):
        cy = 536
        d.arc(
            [(x - 44) * SS, (cy - 44) * SS, (x + 44) * SS, (cy + 44) * SS],
            start=300,
            end=210,
            fill=INK,
            width=17 * SS,
        )
        d.arc(
            [(x - 44) * SS, (cy - 44) * SS, (x + 44) * SS, (cy + 44) * SS],
            start=300,
            end=210,
            fill=(74, 76, 82),
            width=11 * SS,
        )
    line(d, [(300, 470), (404, 504), (508, 486), (612, 500), (716, 480), (820, 496), (916, 470)], fill=(124, 126, 132), width=10)
    line(d, [(300, 470), (404, 504), (508, 486), (612, 500), (716, 480), (820, 496), (916, 470)], fill=(70, 72, 78), width=3)


def mechanical_pencil(image, d):
    def pencil(dl):
        poly(dl, [(300, 470), (860, 440), (860, 500), (300, 530)], fill=BRASS)
        poly(dl, [(300, 470), (860, 440), (860, 456), (300, 486)], fill=(202, 168, 108), width=0)
        poly(dl, [(860, 440), (960, 470), (860, 500)], fill=(96, 96, 98), width=3)
        poly(dl, [(960, 470), (988, 470)], fill=INK, width=0)
        rr(dl, (560, 452, 700, 520), 6, fill=(70, 72, 76), width=2)
        line(dl, [(330, 500), (330, 512)], fill=(122, 92, 46), width=3)
        rr(dl, (760, 436, 800, 448), 4, fill=(138, 104, 52), width=2)
    rotated_layer(image, 16, pencil, (620, 470))


def rollerball_pen(image, d):
    def pen(dl):
        poly(dl, [(300, 480), (840, 456), (840, 512), (300, 536)], fill=GRAPHITE)
        poly(dl, [(300, 480), (840, 456), (840, 470), (300, 494)], fill=(78, 80, 85), width=0)
        rr(dl, (540, 462, 700, 522), 4, fill=(46, 48, 52), width=2)
        poly(dl, [(840, 456), (900, 484), (840, 512)], fill=(158, 160, 164), width=3)
        line(dl, [(300, 486), (252, 500)], fill=INK, width=6)
        rr(dl, (700, 470, 720, 486), 3, fill=(150, 152, 156), width=1)
    rotated_layer(image, 14, pen, (600, 486))


def notebook(image, d):
    shadow(image, 600, 618, 230, 24)
    # Closed A5 notebook: linen cover, visible page block on the right, elastic closure.
    rr(d, (388, 314, 812, 616), 10, fill=(60, 64, 69), width=4)
    poly(d, [(812, 314), (848, 330), (848, 600), (812, 616)], fill=(232, 228, 219), width=3)
    for offset in (10, 20, 30):
        line(d, [(818, 340 + offset), (842, 336 + offset)], fill=(206, 202, 193), width=2)
    rr(d, (388, 314, 434, 616), 10, fill=(48, 52, 57), width=3)
    line(d, [(434, 320), (434, 610)], fill=(36, 39, 43), width=2)
    line(d, [(404, 330), (404, 600)], fill=(74, 78, 84), width=2)
    for y in (540, 560, 580):
        line(d, [(470, y), (600, y)], fill=(96, 100, 106), width=3)
    line(d, [(700, 316), (700, 614)], fill=(38, 41, 45), width=7)
    rr(d, (470, 360, 560, 372), 4, fill=(96, 100, 106), width=1)


def desk_pad(image, d):
    shadow(image, 600, 620, 250, 24)
    for offset in (18, 9, 0):
        poly(
            d,
            [(330, 380 + offset), (870, 380 + offset), (900, 400 + offset), (360, 400 + offset)],
            fill=(236, 233, 226),
            width=2,
        )
    rr(d, (330, 300, 870, 400), 4, fill=WHITE_PAPER, width=3)
    line(d, [(360, 330), (520, 330)], fill=INK, width=4)
    line(d, [(360, 348), (470, 348)], fill=(150, 148, 142), width=3)
    for x in range(360, 850, 62):
        line(d, [(x, 372), (x, 392)], fill=(196, 193, 186), width=2)
    poly(d, [(870, 400), (900, 400), (900, 418), (870, 418)], fill=(226, 222, 214), width=2)


def sticky_notes(image, d):
    shadow(image, 610, 600, 220, 22)
    rr(d, (430, 350, 730, 560), 4, fill=STONE, width=3)
    rr(d, (500, 400, 800, 610), 4, fill=CHALK, width=3)
    rr(d, (350, 410, 650, 620), 4, fill=(244, 241, 232), width=3)
    for y in (460, 500, 540):
        line(d, [(390, y), (610, y)], fill=(202, 198, 190), width=3)


def task_lamp(image, d):
    shadow(image, 600, 600, 175, 18)
    ell(d, (452, 572, 748, 604), fill=WALNUT_DARK, width=3)
    ell(d, (566, 558, 642, 580), fill=BRASS_DARK, width=2)
    line(d, [(604, 570), (604, 430)], fill=BRASS, width=8)
    line(d, [(604, 430), (706, 302)], fill=BRASS, width=8)
    ell(d, (588, 414, 620, 446), fill=BRASS_DARK, width=2)
    poly(d, [(706, 302), (804, 274), (858, 372), (706, 318)], fill=BRASS, width=4)
    poly(d, [(706, 302), (804, 274), (810, 292), (712, 320)], fill=(202, 168, 108), width=2)
    poly(d, [(704, 318), (858, 370), (798, 486), (626, 424)], fill=(247, 240, 216), outline=None, width=0)


def reading_light(image, d):
    shadow(image, 600, 600, 200, 22)
    rr(d, (400, 430, 640, 470), 8, fill=GRAPHITE, width=3)
    rr(d, (400, 470, 470, 540), 8, fill=GRAPHITE, width=3)
    rr(d, (570, 470, 640, 540), 8, fill=GRAPHITE, width=3)
    line(d, [(640, 450), (760, 380)], fill=GRAPHITE, width=8)
    rr(d, (720, 320, 860, 400), 16, fill=ALUMINIUM, width=3)
    for angle_y in (338, 358, 378):
        line(d, [(740, angle_y), (840, angle_y)], fill=(120, 124, 130), width=3)
    for step in range(3):
        line(d, [(700 - step * 26, 420 + step * 34), (660 - step * 26, 470 + step * 34)], fill=(214, 196, 150), width=4)


def pen_tray(image, d):
    shadow(image, 600, 610, 260, 24)
    rr(d, (300, 380, 900, 560), 10, fill=OAK, width=4)
    rr(d, (330, 410, 870, 530), 6, fill=(172, 138, 96), width=2)
    rr(d, (350, 430, 850, 470), 4, fill=(150, 118, 80), width=2)
    rr(d, (350, 486, 850, 512), 4, fill=(150, 118, 80), width=2)
    line(d, [(380, 450), (800, 450)], fill=GRAPHITE, width=6)
    line(d, [(820, 450), (846, 450)], fill=(150, 152, 156), width=6)


PRODUCTS = {
    "mono-aluminium-laptop-stand": laptop_stand,
    "walnut-monitor-riser": monitor_riser,
    "felt-desk-mat-charcoal": desk_mat,
    "cable-keeper-set": cable_keeper,
    "contour-mechanical-pencil": mechanical_pencil,
    "graphite-rollerball-pen": rollerball_pen,
    "a5-dot-grid-notebook": notebook,
    "weekly-desk-pad": desk_pad,
    "sticky-note-trio": sticky_notes,
    "brass-task-lamp": task_lamp,
    "clip-on-reading-light": reading_light,
    "oak-pen-tray": pen_tray,
}

for slug, paint in PRODUCTS.items():
    image, draw = canvas()
    paint(image, draw)
    final = image.resize((W, H), Image.LANCZOS)
    target = OUT / f"{slug}.webp"
    final.save(target, "WEBP", quality=86, method=6)
    print(f"{target.name:38s} {target.stat().st_size / 1024:6.1f} KB")

# Brand mark: a paper sheet folded over a desk line, drawn as flat SVG.
favicon = Path(__file__).resolve().parent.parent / "public" / "favicon.svg"
favicon.write_text(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
    '<rect width="64" height="64" rx="12" fill="#17181a"/>'
    '<path d="M18 44V20h6l8 12 8-12h6v24h-6V31l-8 11-8-11v13z" fill="#f3f1ec"/>'
    '<rect x="18" y="48" width="28" height="3" fill="#b28b4c"/>'
    "</svg>",
    encoding="utf-8",
)
print("favicon.svg written")