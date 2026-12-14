#!/usr/bin/env python3
"""
Renders the MonoDesk catalogue artwork.

Every product gets three views that are generated from the same geometry, so the
picture always matches the product name and description:

  <slug>-1.webp  hero    - the object alone on warm paper
  <slug>-2.webp  detail  - a 4:3 crop into the object
  <slug>-3.webp  scene   - the object on a desk with two muted props

The palette matches the storefront tokens (paper / ink / walnut / brass / aluminium).
Run:  python3 scripts/render-products.py [--sheet]
"""
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "images" / "products"
SHEET = ROOT / ".cache" / "run" / "sheets" / "renders.png"

W, H = 1200, 900
S = 2  # supersample factor
INK = (23, 24, 26)
PAPER = (243, 241, 236)
CREAM = (247, 245, 240)
WALL = (239, 235, 226)
DESK = (226, 216, 200)
WHITE = (250, 248, 243)
WALNUT = (108, 74, 51)
WALNUT_D = (85, 57, 39)
WALNUT_L = (129, 91, 63)
OAK = (185, 138, 90)
OAK_D = (156, 114, 72)
OAK_L = (205, 162, 114)
ALU = (201, 205, 209)
ALU_D = (165, 170, 175)
ALU_L = (224, 228, 231)
BRASS = (176, 128, 64)
BRASS_D = (137, 97, 47)
BRASS_L = (206, 163, 99)
CHARCOAL = (58, 60, 64)
CHARCOAL_D = (43, 45, 49)
CHARCOAL_L = (80, 83, 88)
CORK = (200, 168, 124)
CORK_D = (171, 140, 99)
CORK_L = (218, 190, 148)
KRAFT = (203, 178, 140)
KRAFT_D = (176, 152, 116)
AMBER = (198, 138, 60)
AMBER_L = (224, 172, 96)
WAX = (124, 51, 43)
GLOW = (255, 231, 186)
STONE = (168, 162, 150)
CHALK = (232, 227, 214)


def T(pts):
    return [(x * S, y * S) for x, y in pts]


def pt(x, y):
    return (x * S, y * S)


def lw(w):
    return max(1, int(round(w * S)))


def poly(d, pts, fill=None, outline=None, width=2.4):
    d.polygon(T(pts), fill=fill, outline=outline, width=lw(width) if outline else 0)


def rr(d, x0, y0, x1, y1, r, fill=None, outline=None, width=2.4):
    d.rounded_rectangle(
        [x0 * S, y0 * S, x1 * S, y1 * S],
        radius=r * S,
        fill=fill,
        outline=outline,
        width=lw(width) if outline else 0,
    )


def ell(d, cx, cy, rx, ry, fill=None, outline=None, width=2.4):
    d.ellipse(
        [(cx - rx) * S, (cy - ry) * S, (cx + rx) * S, (cy + ry) * S],
        fill=fill,
        outline=outline,
        width=lw(width) if outline else 0,
    )


def line(d, pts, fill=INK, width=2.4):
    d.line(T(pts), fill=fill, width=lw(width), joint="curve")


def capsule(d, p0, p1, r, fill, outline=None, width=2.2):
    (x0, y0), (x1, y1) = p0, p1
    dx, dy = x1 - x0, y1 - y0
    length = math.hypot(dx, dy) or 1.0
    px, py = -dy / length * r, dx / length * r
    poly(d, [(x0 + px, y0 + py), (x1 + px, y1 + py), (x1 - px, y1 - py), (x0 - px, y0 - py)], fill)
    ell(d, x0, y0, r, r, fill)
    ell(d, x1, y1, r, r, fill)
    if outline:
        d.line([pt(x0 + px, y0 + py), pt(x1 + px, y1 + py)], fill=outline, width=lw(width))
        d.line([pt(x0 - px, y0 - py), pt(x1 - px, y1 - py)], fill=outline, width=lw(width))


def iso_box(d, cx, cy, hw, hd, h, top, left, right, edge=INK, width=2.4):
    """A block in a simple cabinet projection: diamond top plus two front faces."""
    top_pts = [(cx, cy - hd), (cx + hw, cy), (cx, cy + hd), (cx - hw, cy)]
    left_pts = [(cx - hw, cy), (cx, cy + hd), (cx, cy + hd + h), (cx - hw, cy + h)]
    right_pts = [(cx + hw, cy), (cx, cy + hd), (cx, cy + hd + h), (cx + hw, cy + h)]
    poly(d, left_pts, left, edge, width)
    poly(d, right_pts, right, edge, width)
    poly(d, top_pts, top, edge, width)


def cylinder(d, cx, base_y, rx, ry, h, body, top, edge=INK, width=2.4):
    ell(d, cx, base_y, rx, ry, body)
    d.rectangle(
        [cx * S - rx * S, (base_y - h) * S, cx * S + rx * S, base_y * S],
        fill=body,
    )
    d.line([pt(cx - rx, base_y - h), pt(cx - rx, base_y)], fill=edge, width=lw(width))
    d.line([pt(cx + rx, base_y - h), pt(cx + rx, base_y)], fill=edge, width=lw(width))
    d.arc(
        [(cx - rx) * S, (base_y - ry) * S, (cx + rx) * S, (base_y + ry) * S],
        start=0,
        end=180,
        fill=edge,
        width=lw(width),
    )
    ell(d, cx, base_y - h, rx, ry, top, edge, width)


def soft_shadow(base, layer, strength=95, spread=0.42, blur=22):
    alpha = layer.split()[3]
    box = alpha.getbbox()
    if not box:
        return
    cx = (box[0] + box[2]) / 2
    width = box[2] - box[0]
    sh = Image.new("RGBA", base.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.ellipse(
        [
            cx - width * spread,
            box[3] - width * 0.13,
            cx + width * spread,
            box[3] + width * 0.03,
        ],
        fill=(84, 74, 58, strength),
    )
    sh = sh.filter(ImageFilter.GaussianBlur(blur * S))
    base.alpha_composite(sh)


def props(d):
    """Two quiet desk props so the scene view reads as a real surface."""
    # a closed notebook lying at the left
    iso_box(d, 236, 700, 132, 78, 16, (206, 197, 181), (182, 173, 157), (194, 185, 169), edge=(164, 155, 140), width=1.8)
    line(d, [(110, 700), (240, 760)], (172, 163, 148), 1.6)
    # a mug at the right
    cylinder(d, 986, 742, 54, 15, 78, (226, 219, 206), (238, 232, 220), edge=(196, 188, 174), width=2.0)
    d.arc([(1024) * S, 688 * S, (1080) * S, 742 * S], start=270, end=90, fill=(196, 188, 174), width=lw(5))
    ell(d, 986, 662, 54, 15, (150, 118, 88), (120, 92, 66), 1.6)


# ---------------------------------------------------------------- objects


def laptop_stand(d, g):
    # side profile: a 14 degree wedge with two cheeks
    poly(d, [(340, 646), (352, 566), (700, 470), (764, 646)], ALU_D, INK, 2.6)
    poly(d, [(700, 470), (764, 646), (806, 646), (742, 470)], ALU, INK, 2.2)
    # the incline itself
    poly(d, [(352, 566), (700, 470), (742, 470), (394, 566)], ALU_L, INK, 2.6)
    # front lip the laptop rests against
    poly(d, [(352, 566), (394, 566), (400, 588), (356, 588)], ALU, INK, 2.0)
    # rubber pads
    for x in (352, 796):
        rr(d, x - 16, 646, x + 16, 660, 4, CHARCOAL_D)
    # closed laptop on the rise
    poly(d, [(400, 520), (748, 424), (776, 430), (428, 526)], (214, 219, 224), INK, 2.6)
    poly(d, [(400, 526), (748, 430), (776, 436), (428, 532)], (188, 193, 199), INK, 2.2)
    poly(d, [(400, 526), (428, 532), (428, 552), (400, 546)], (170, 175, 181), INK, 1.8)
    # lid seam
    line(d, [(418, 524), (752, 432)], (150, 156, 162), 2.2)


def monitor_riser(d, g):
    # chunky side panels
    for dx in (-176, 176):
        iso_box(d, 600 + dx, 612, 34, 74, 8, WALNUT_L, WALNUT, WALNUT_D, width=2.0)
        iso_box(d, 600 + dx, 552, 30, 60, 62, WALNUT, WALNUT_D, WALNUT_D, width=2.0)
    # platform
    iso_box(d, 600, 512, 272, 110, 26, WALNUT_L, WALNUT, WALNUT_D, width=2.4)
    # recessed cable channel
    poly(d, [(600, 512 - 40), (688, 512), (600, 512 + 40), (512, 512)], (74, 49, 33), (58, 38, 26), 1.4)
    # a monitor standing on it
    poly(d, [(474, 258), (726, 258), (726, 452), (474, 452)], (48, 50, 54), INK, 2.6)
    poly(d, [(486, 270), (714, 270), (714, 440), (486, 440)], (70, 74, 80), (40, 41, 45), 1.6)
    poly(d, [(500, 288), (700, 288), (700, 420), (500, 420)], (60, 64, 70), None, 0)
    poly(d, [(520, 300), (596, 300), (560, 408), (516, 392)], (84, 90, 98), None, 0)
    rr(d, 580, 452, 620, 486, 3, (52, 54, 58))
    rr(d, 556, 486, 644, 506, 4, (52, 54, 58), INK, 1.8)
    # grain + brass pin
    for i in range(3):
        line(d, [(420, 500 + i * 22), (500, 516 + i * 22)], WALNUT_D, 1.4)
    ell(d, 412, 560, 5, 5, BRASS_L, BRASS_D, 1.0)


def desk_mat(d, g):
    # top face in perspective
    poly(d, [(288, 700), (330, 356), (870, 356), (912, 700)], CHARCOAL, INK, 2.6)
    # cork backing along the front edge
    poly(d, [(288, 700), (912, 700), (908, 726), (292, 726)], CORK, CORK_D, 2.2)
    # stitched border
    poly(d, [(314, 686), (350, 374), (850, 374), (886, 686)], None, CHARCOAL_L, 2.0)
    # weave
    for i in range(10):
        x = 348 + i * 54
        line(d, [(x, 380), (x - 4, 690)], (66, 68, 73), 1.2)
    # one corner rolled, which is what makes a mat read as a mat
    ell(d, 330, 686, 60, 26, (74, 76, 81), CHARCOAL_D, 2.0)
    d.arc([(300) * S, (664) * S, (362) * S, (712) * S], 120, 300, fill=(92, 95, 100), width=lw(4))
    # a small debossed mark
    rr(d, 552, 520, 648, 568, 4, None, CHARCOAL_L, 1.6)


def cable_keepers(d, g):
    xs = [400, 600, 800]
    ys = [536, 486, 546]
    path = [(300, 590)] + list(zip(xs, ys)) + [(900, 500)]
    for a, b in zip(path, path[1:]):
        capsule(d, a, b, 12, (226, 210, 180), (192, 176, 146), 1.4)
    for x, y in zip(xs, ys):
        # body of the clip
        rr(d, x - 62, y + 44, x + 62, y + 74, 10, CHARCOAL, CHARCOAL_D, 2.2)
        # open ring the cable snaps into
        d.arc(
            [(x - 56) * S, (y - 56) * S, (x + 56) * S, (y + 56) * S],
            start=205,
            end=372,
            fill=CHARCOAL_D,
            width=lw(26),
        )
        d.arc(
            [(x - 44) * S, (y - 44) * S, (x + 44) * S, (y + 44) * S],
            start=205,
            end=372,
            fill=(74, 77, 82),
            width=lw(12),
        )
        # adhesive pad
        poly(d, [(x - 58, y + 74), (x + 58, y + 74), (x + 46, y + 86), (x - 70, y + 86)], (208, 198, 176), (176, 166, 146), 1.4)


def mechanical_pencil(d, g):
    p0, p1 = (330, 594), (742, 402)
    capsule(d, p0, p1, 13, BRASS_L, BRASS_D, 1.8)
    capsule(d, (p0[0] + 4, p0[1] - 2), (p0[0] + 120, p0[1] - 58), 14, BRASS, BRASS_D, 1.4)
    # knurled grip
    for i in range(7):
        t = i / 8
        x = p0[0] + (120) * t
        y = p0[1] - 58 * t
        line(d, [(x - 6, y - 15), (x + 6, y + 15)], BRASS_D, 2.2)
    # tip and graphite
    poly(d, [(742, 402), (800, 376), (812, 392), (752, 414)], BRASS_D, INK, 1.6)
    poly(d, [(800, 376), (838, 366), (836, 376), (812, 392)], (70, 70, 74), INK, 1.2)
    # clip
    line(d, [(700, 372), (640, 398)], BRASS_D, 5)
    line(d, [(700, 384), (646, 408)], BRASS_D, 5)


def rollerball(d, g):
    p0, p1 = (348, 592), (772, 396)
    capsule(d, p0, p1, 12, CHARCOAL, CHARCOAL_D, 1.6)
    capsule(d, (348, 592), (430, 552), 12, CHARCOAL_L, CHARCOAL_D, 1.2)
    poly(d, [(772, 396), (816, 376), (826, 390), (780, 408)], BRASS, BRASS_D, 1.4)
    poly(d, [(816, 376), (838, 368), (836, 380), (826, 390)], (60, 60, 64), INK, 1.0)
    line(d, [(690, 372), (612, 402)], BRASS_D, 4.5)
    line(d, [(690, 384), (620, 410)], BRASS_D, 3.0)


def notebook(d, g):
    # page block underneath, visible along the right and bottom
    iso_box(d, 640, 546, 196, 128, 26, (240, 235, 223), (214, 208, 194), (228, 222, 208), edge=(198, 192, 178), width=2.0)
    # cover on top
    iso_box(d, 604, 500, 208, 138, 18, CHARCOAL_L, CHARCOAL, CHARCOAL_D, width=2.6)
    # elastic closure band
    line(d, [(470, 500), (470, 640)], CHARCOAL_D, 6)
    # ribbon marker hanging from the bottom
    poly(d, [(560, 636), (578, 632), (592, 700), (572, 700)], (150, 78, 58), (118, 58, 44), 1.4)
    # debossed rules on the cover
    line(d, [(660, 470), (760, 508)], (84, 86, 91), 2.4)
    line(d, [(660, 484), (722, 508)], (84, 86, 91), 2.4)


def desk_pad(d, g):
    poly(d, [(340, 470), (860, 470), (884, 640), (316, 640)], (232, 226, 212), INK, 2.4)
    poly(d, [(340, 470), (860, 470), (858, 500), (342, 500)], CHARCOAL, INK, 2.0)
    for i in range(5):
        x = 402 + i * 108
        line(d, [(x, 512), (x - 6, 624)], (196, 189, 174), 1.8)
    for i in range(4):
        y = 540 + i * 24
        line(d, [(346, y), (854, y - 2)], (206, 199, 184), 1.2)
    # tear-off dashes
    for i in range(12):
        line(d, [(330 + i * 48, 630), (342 + i * 48, 630)], (176, 168, 152), 2.0)
    # backing board
    poly(d, [(316, 640), (884, 640), (884, 652), (316, 652)], (120, 112, 96), INK, 1.6)


def sticky_notes(d, g):
    poly(d, [(352, 508), (352, 690), (556, 690), (556, 508)], CHALK, (196, 189, 174), 2.2)
    poly(d, [(392, 470), (392, 652), (596, 652), (596, 470)], STONE, (140, 134, 122), 2.2)
    poly(d, [(432, 432), (432, 614), (636, 614), (636, 432)], CHARCOAL, CHARCOAL_D, 2.2)
    for i in range(4):
        line(d, [(462, 470 + i * 30), (606, 470 + i * 30)], (88, 90, 95), 1.6)
    # exposed adhesive strip and a lifting corner on the top pad
    poly(d, [(432, 432), (636, 432), (636, 446), (432, 446)], (92, 94, 100), None, 0)
    poly(d, [(636, 432), (700, 442), (656, 470), (636, 446)], (84, 86, 91), None, 0)
    d.arc([(636) * S, (432) * S, (700) * S, (470) * S], 270, 20, fill=(200, 194, 180), width=lw(1.6))


def task_lamp(d, g):
    # glow cone
    poly(g, [(690, 398), (470, 690), (612, 704)], (255, 232, 188, 92))
    cylinder(d, 560, 646, 150, 38, 16, WALNUT, WALNUT_L, INK, 2.4)
    capsule(d, (560, 636), (560, 496), 13, BRASS, BRASS_D, 1.6)
    ell(d, 560, 496, 26, 26, BRASS_L, BRASS_D, 2.0)
    capsule(d, (560, 496), (706, 366), 12, BRASS, BRASS_D, 1.6)
    ell(d, 706, 366, 22, 22, BRASS_L, BRASS_D, 2.0)
    # cone shade, mouth facing down and to the left
    poly(d, [(752, 292), (818, 326), (728, 470), (644, 412)], BRASS_L, INK, 2.4)
    ell(d, 686, 442, 84, 35, (255, 244, 214), BRASS_D, 2.6)
    ell(d, 686, 442, 30, 12, (255, 250, 226), None, 0)
    # brass rim
    d.arc([(602) * S, (407) * S, (770) * S, (477) * S], start=196, end=344, fill=BRASS_D, width=lw(6))
    # counterweight on the base
    ell(d, 470, 640, 26, 9, BRASS_D)


def clip_light(d, g):
    poly(g, [(660, 452), (520, 660), (640, 676)], (255, 234, 190, 70))
    # clamp
    poly(d, [(318, 470), (420, 470), (420, 520), (318, 520)], CHARCOAL, CHARCOAL_D, 2.2)
    poly(d, [(318, 520), (420, 520), (420, 548), (330, 548)], CHARCOAL_D, INK, 2.0)
    ell(d, 420, 508, 16, 16, CHARCOAL_L, CHARCOAL_D, 1.6)
    # gooseneck
    line(d, [(430, 496), (500, 470), (566, 486), (620, 452)], CHARCOAL, 9)
    # head
    rr(d, 588, 396, 780, 476, 18, CHARCOAL_L, INK, 2.6)
    rr(d, 596, 404, 772, 440, 12, (74, 78, 84), (44, 46, 50), 1.4)
    # LED strip under the head
    rr(d, 606, 466, 764, 486, 8, (255, 246, 218), (210, 198, 172), 1.6)
    for i in range(6):
        ell(d, 622 + i * 24, 476, 5, 5, (255, 252, 236))
    ell(d, 736, 418, 9, 9, (232, 228, 218), (140, 140, 140), 1.2)
    # charge port
    rr(d, 594, 414, 604, 426, 2, (30, 31, 34))


def pen_tray(d, g):
    iso_box(d, 600, 520, 246, 96, 26, OAK_L, OAK, OAK_D, width=2.6)
    for dy in (-34, 26):
        poly(d, [(600, 520 + dy - 16), (760, 520 + dy), (600, 520 + dy + 16), (440, 520 + dy)], OAK_D, OAK_D, 1.4)
        poly(d, [(600, 520 + dy - 9), (724, 520 + dy), (600, 520 + dy + 9), (476, 520 + dy)], (128, 92, 56))
    line(d, [(400, 500), (470, 470)], OAK_D, 1.4)
    line(d, [(400, 512), (470, 482)], OAK_D, 1.4)


def organiser(d, g):
    # face-on tray: outer oak box with a raised back lip
    poly(d, [(320, 408), (880, 408), (900, 442), (300, 442)], OAK_L, INK, 2.4)
    poly(d, [(300, 442), (900, 442), (900, 664), (300, 664)], OAK, INK, 2.6)
    poly(d, [(300, 664), (900, 664), (900, 686), (300, 686)], OAK_D, INK, 2.2)
    # recessed compartments
    for x0, x1 in [(324, 470), (492, 616), (638, 762), (784, 876)]:
        rr(d, x0, 466, x1, 638, 8, (142, 102, 64), (112, 80, 48), 2.0)
    # pens leaning in the first compartment
    capsule(d, (372, 634), (356, 486), 9, CHARCOAL_D, INK, 1.6)
    capsule(d, (404, 636), (416, 480), 9, BRASS, BRASS_D, 1.6)
    line(d, [(404, 500), (416, 494)], BRASS_D, 3.0)
    # banded card stack in the second
    rr(d, 508, 566, 600, 636, 3, (238, 232, 220), (198, 190, 174), 1.8)
    poly(d, [(508, 566), (600, 566), (600, 592), (508, 592)], KRAFT, KRAFT_D, 1.2)
    line(d, [(520, 606), (588, 606)], (206, 198, 182), 1.4)
    # folded glasses in the third
    ell(d, 674, 588, 24, 24, None, (52, 54, 58), 3.2)
    ell(d, 726, 588, 24, 24, None, (52, 54, 58), 3.2)
    line(d, [(694, 578), (708, 572)], (52, 54, 58), 3.0)
    line(d, [(652, 572), (640, 556)], (52, 54, 58), 2.6)
    # phone in the last
    rr(d, 800, 486, 860, 616, 6, (52, 54, 58), INK, 1.8)
    rr(d, 808, 498, 852, 600, 4, (80, 84, 90), None, 0)
    # brass corner pins
    for x in (318, 882):
        ell(d, x, 470, 5, 5, BRASS_L, BRASS_D, 1.0)


def desk_weight(d, g):
    cylinder(d, 600, 606, 112, 30, 96, BRASS, BRASS_L, INK, 2.6)
    ell(d, 600, 606 - 96, 112, 30, BRASS_L, BRASS_D, 2.0)
    ell(d, 600, 606, 112, 30, BRASS_D, BRASS_D, 2.0)
    for i in range(3):
        d.arc(
            [(600 - 96) * S, (606 - 92) * S + i * 6, (600 + 96) * S, (606 - 92) * S + i * 6 + 28 * S],
            start=200,
            end=340,
            fill=BRASS_D,
            width=lw(1.6),
        )
    # small engraved line
    line(d, [(536, 520), (664, 520)], BRASS_D, 2.0)


def coasters(d, g):
    for i, dx in enumerate([-40, -14, 12, 38]):
        cylinder(d, 600 + dx, 596 - i * 20, 100, 28, 16, (178, 143, 98), (198, 163, 116), (128, 98, 62), 2.2)
    ell(d, 638, 536, 100, 28, (200, 166, 118), (128, 98, 62), 2.2)
    ell(d, 638, 536, 66, 18, None, (128, 98, 62), 1.8)
    # stamped mark and one cut edge showing the grain
    line(d, [(590, 528), (652, 516)], (128, 98, 62), 1.8)
    for i in range(3):
        line(d, [(560 + i * 14, 596), (600 + i * 14, 620)], (150, 116, 78), 1.2)


def keyboard_rest(d, g):
    # slim keyboard behind, which is the thing the rest sits in front of
    iso_box(d, 600, 470, 300, 84, 14, (216, 212, 202), (188, 184, 174), (200, 196, 186), edge=(168, 164, 154), width=2.0)
    for row in range(5):
        for col in range(12):
            x = 366 + col * 42 + row * 12
            y = 452 + row * 18 - col * 6
            rr(d, x, y, x + 30, y + 12, 2, (236, 232, 222), (196, 192, 182), 1.0)
    # the felt rest itself
    iso_box(d, 600, 566, 292, 50, 34, CHARCOAL_L, CHARCOAL, CHARCOAL_D, width=2.6)
    poly(d, [(600, 516), (892, 566), (600, 616), (308, 566)], (86, 89, 94), None, 0)
    # rounded felt ends
    ell(d, 308, 583, 50, 20, CHARCOAL, CHARCOAL_D, 1.8)
    ell(d, 892, 583, 50, 20, CHARCOAL, CHARCOAL_D, 1.8)
    for i in range(8):
        line(d, [(360 + i * 34, 566), (600, 610 - i * 5)], (72, 74, 79), 1.0)


def fountain_pen(d, g):
    p0, p1 = (330, 600), (748, 396)
    capsule(d, p1, (700, 420), 16, BRASS, BRASS_D, 1.8)  # cap posted at the back
    capsule(d, p0, p1, 13, BRASS_L, BRASS_D, 1.6)
    # grip section
    capsule(d, (620, 462), (700, 424), 12, (150, 108, 54), BRASS_D, 1.2)
    # nib
    poly(d, [(748, 396), (826, 356), (838, 372), (762, 412)], BRASS_L, (120, 92, 44), 1.6)
    line(d, [(748, 396), (812, 366)], (110, 84, 40), 1.6)
    ell(d, (816), 370, 5, 5, (60, 60, 64))
    # cap band
    line(d, [(690, 452), (708, 444)], BRASS_D, 3.0)
    line(d, [(700, 466), (718, 458)], BRASS_D, 3.0)


def letter_opener(d, g):
    # handle
    capsule(d, (700, 604), (790, 556), 19, BRASS_D, (110, 78, 38), 1.8)
    # blade
    poly(d, [(700, 600), (376, 442), (352, 430), (398, 470)], BRASS_L, INK, 2.2)
    poly(d, [(398, 470), (352, 430), (368, 424), (410, 462)], BRASS, INK, 1.4)
    line(d, [(690, 588), (400, 452)], BRASS_D, 1.2)
    # loop end
    ell(d, 786, 558, 20, 20, None, (110, 78, 38), 3.0)


def ink_bottle(d, g):
    cylinder(d, 600, 640, 104, 26, 96, (152, 96, 40), (176, 120, 56), INK, 2.4)
    cylinder(d, 600, 544, 46, 14, 26, (150, 96, 42), (168, 112, 50), INK, 1.8)
    cylinder(d, 600, 518, 40, 12, 18, BRASS, BRASS_L, INK, 2.0)
    # label
    rr(d, 546, 578, 654, 636, 4, (238, 231, 214), (206, 196, 176), 1.4)
    line(d, [(562, 596), (638, 596)], (120, 104, 84), 1.8)
    line(d, [(562, 610), (620, 610)], (140, 124, 104), 1.2)
    # highlight
    line(d, [(524, 566), (524, 630)], (206, 156, 96), 3.0)


def sharpener(d, g):
    iso_box(d, 600, 512, 128, 92, 78, BRASS_L, BRASS, BRASS_D, width=2.6)
    # blade plate on the top face
    poly(d, [(600, 452), (700, 512), (600, 556), (516, 508)], (196, 200, 204), (110, 112, 116), 1.8)
    ell(d, 566, 512, 22, 9, (40, 41, 44), (24, 25, 27), 1.2)
    ell(d, 706, 512, 8, 4, (60, 62, 66))
    # pencil stub
    capsule(d, (566, 512), (470, 470), 8, (222, 190, 128), (176, 146, 92), 1.2)
    # shavings
    for x, y in [(470, 596), (500, 606), (528, 598)]:
        d.arc([(x - 14) * S, (y - 8) * S, (x + 14) * S, (y + 8) * S], 200, 340, fill=(214, 182, 120), width=lw(3))


def wax_kit(d, g):
    # stamp handle
    capsule(d, (520, 520), (520, 380), 15, WALNUT, WALNUT_D, 1.6)
    ell(d, 520, 372, 24, 14, WALNUT_L, WALNUT_D, 1.6)
    cylinder(d, 520, 596, 58, 21, 54, BRASS, BRASS_L, INK, 2.2)
    ell(d, 520, 596, 58, 21, BRASS_D, BRASS_D, 2.0)
    # wax stick
    capsule(d, (700, 590), (790, 470), 20, WAX, (88, 34, 28), 1.8)
    line(d, [(742, 540), (756, 524)], (170, 84, 72), 2.0)
    # seal
    ell(d, 780, 616, 46, 16, (140, 58, 48), (96, 36, 30), 1.8)
    ell(d, 780, 610, 34, 11, (162, 70, 58), (96, 36, 30), 1.2)


def envelopes(d, g):
    # two envelopes behind, one face on
    rr(d, 404, 348, 824, 578, 4, (216, 194, 160), KRAFT_D, 2.2)
    rr(d, 380, 380, 800, 610, 4, (208, 186, 152), KRAFT_D, 2.2)
    rr(d, 356, 412, 776, 642, 5, KRAFT, (150, 126, 92), 2.6)
    # gummed flap
    poly(d, [(356, 412), (566, 540), (776, 412)], (190, 164, 126), (150, 126, 92), 2.2)
    line(d, [(566, 540), (566, 640)], (150, 126, 92), 1.6)
    # stamp and address lines
    rr(d, 676, 442, 744, 500, 3, (236, 230, 216), (188, 180, 164), 1.6)
    poly(d, [(692, 460), (728, 460), (720, 484), (700, 484)], (150, 78, 58), None, 0)
    for i in range(3):
        line(d, [(404, 566 + i * 20), (618, 566 + i * 20)], (176, 152, 118), 1.4)


def index_cards(d, g):
    # banded stack
    iso_box(d, 528, 604, 196, 72, 46, (240, 234, 220), (216, 209, 194), (228, 222, 208), edge=(198, 190, 174), width=2.2)
    poly(d, [(528, 532), (644, 604), (528, 676), (412, 604)], KRAFT, KRAFT_D, 1.8)
    line(d, [(440, 604), (516, 560)], (168, 144, 108), 1.4)
    # one card propped against the stack
    poly(d, [(600, 620), (836, 486), (892, 578), (656, 712)], WHITE, (198, 190, 174), 2.4)
    for i in range(4):
        t = 0.22 + i * 0.18
        a = (600 + (836 - 600) * t, 620 + (486 - 620) * t)
        b = (656 + (892 - 656) * t, 712 + (578 - 712) * t)
        line(d, [a, b], (208, 200, 184), 1.5)


def bookmarks(d, g):
    for i, dx in enumerate((-104, 0, 104)):
        lean = dx * 0.05
        top = 300 + abs(dx) * 0.12
        poly(
            d,
            [
                (600 + dx - 26 + lean, top),
                (600 + dx + 26 + lean, top),
                (600 + dx + 26 - lean, 664),
                (600 + dx - 26 - lean, 664),
            ],
            BRASS_L,
            BRASS_D,
            2.2,
        )
        ell(d, 600 + dx + lean, top + 4, 26, 9, BRASS, BRASS_D, 1.6)
        # stamped rule and a punched hole, the two details the set has
        line(d, [(600 + dx - 12, 380), (600 + dx + 12, 380)], BRASS_D, 2.2)
        ell(d, 600 + dx + lean, top + 26, 5, 5, (120, 84, 40))


def lantern(d, g):
    poly(g, [(470, 470), (740, 470), (800, 760), (420, 760)], (255, 228, 178, 80))
    # glass
    rr(d, 486, 372, 714, 596, 10, (255, 242, 210, 150), (150, 120, 78), 2.4)
    # brass frame
    rr(d, 470, 590, 730, 630, 6, BRASS, BRASS_D, 2.2)
    rr(d, 470, 356, 730, 388, 6, BRASS, BRASS_D, 2.2)
    for x in (482, 718):
        rr(d, x - 12, 380, x + 12, 600, 4, BRASS, BRASS_D, 1.8)
    # handle
    d.arc([(520) * S, (268) * S, (680) * S, (400) * S], start=190, end=350, fill=WALNUT_D, width=lw(10))
    # flame
    ell(d, 600, 520, 26, 34, (255, 236, 186), (230, 190, 120), 1.4)
    poly(d, [(600, 480), (614, 512), (600, 530), (586, 512)], (255, 248, 222))
    # glass highlight
    line(d, [(520, 400), (520, 560)], (255, 252, 240), 4)


def table_bulb(d, g):
    ell(d, 600, 470, 190, 190, (255, 232, 186, 44))
    # glass
    ell(d, 600, 460, 128, 128, (236, 176, 96), (168, 116, 54), 2.4)
    poly(d, [(530, 552), (670, 552), (640, 606), (560, 606)], AMBER, (168, 116, 54), 2.0)
    # screw base
    for i in range(3):
        rr(d, 566, 600 + i * 14, 634, 612 + i * 14, 4, (188, 152, 96), (140, 110, 66), 1.4)
    rr(d, 566, 642, 634, 660, 4, (120, 116, 110), (86, 84, 80), 1.4)
    # filament
    d.line(T([(570, 470), (582, 430), (596, 470), (610, 430), (624, 470), (634, 448)]), fill=(255, 246, 214), width=lw(4), joint="curve")
    ell(d, 600, 460, 30, 30, (255, 240, 200, 120))


def candle_holder(d, g):
    for x, y in [(470, 560), (600, 588), (730, 560)]:
        poly(g, [(x - 16, y - 150), (x + 16, y - 150), (x + 36, y - 10), (x - 36, y - 10)], (255, 226, 176, 46))
    iso_box(d, 600, 580, 244, 86, 34, OAK, OAK_D, (140, 100, 62), width=2.6)
    for x, y in [(470, 560), (600, 588), (730, 560)]:
        cyl_h = 16
        cylinder(d, x, y, 40, 13, cyl_h, BRASS, BRASS_L, INK, 2.0)
        # candle
        d.rectangle([(x - 15) * S, (y - 78) * S, (x + 15) * S, (y - cyl_h) * S], fill=(244, 237, 220))
        d.line([pt(x - 15, y - 78), pt(x - 15, y - cyl_h)], fill=(206, 198, 180), width=lw(1.8))
        d.line([pt(x + 15, y - 78), pt(x + 15, y - cyl_h)], fill=(206, 198, 180), width=lw(1.8))
        ell(d, x, y - 78, 15, 5, (252, 246, 232), (206, 198, 180), 1.4)
        # flame
        poly(d, [(x, y - 92), (x + 9, y - 106), (x, y - 128), (x - 9, y - 106)], (255, 214, 140), (226, 170, 92), 1.2)
        ell(d, x, y - 108, 4, 8, (255, 250, 228))
    line(d, [(420, 590), (500, 560)], OAK_D, 1.4)


# ---------------------------------------------------------------- parametric art
# The 27 original objects above are drawn by hand. Everything after them is drawn from
# a small set of primitives plus a per-product spec, so a catalogue of eighty-eight
# stays maintainable and each picture still describes one real object.

MAT = {
    "oak": (OAK, OAK_D, OAK_L),
    "walnut": (WALNUT, WALNUT_D, WALNUT_L),
    "brass": (BRASS, BRASS_D, BRASS_L),
    "alu": (ALU, ALU_D, ALU_L),
    "charcoal": (CHARCOAL, CHARCOAL_D, CHARCOAL_L),
    "cork": (CORK, CORK_D, CORK_L),
    "chalk": (CHALK, (206, 199, 184), (242, 238, 228)),
    "stone": (STONE, (146, 140, 128), (190, 184, 172)),
    "kraft": (KRAFT, KRAFT_D, (221, 199, 163)),
    "linen": ((212, 204, 188), (186, 178, 162), (232, 226, 212)),
    "ink": ((40, 44, 54), (28, 31, 39), (58, 63, 76)),
    "amber": (AMBER, (168, 112, 44), AMBER_L),
    "cobalt": ((54, 74, 118), (38, 54, 90), (78, 100, 148)),
    "wax": (WAX, (96, 38, 32), (150, 70, 58)),
}


def p_slab(d, g, s):
    body, dark, light = MAT[s.get("mat", "oak")]
    w = s.get("w", 300)
    dep = s.get("dep", 150)
    th = s.get("h", 18)
    y = 690
    poly(d, [(600 - w, y), (600 - w + 28, y - dep), (600 + w - 28, y - dep), (600 + w, y)], light, INK, 2.6)
    poly(d, [(600 - w, y), (600 + w, y), (600 + w, y + th), (600 - w, y + th)], body, INK, 2.4)
    tex = s.get("tex", "plain")
    if tex == "weave":
        for i in range(9):
            x = 600 - w + 46 + i * (2 * w - 92) / 8
            line(d, [(x, y - dep + 42), (x - 8, y - 26)], dark, 1.6)
    elif tex == "stitch":
        poly(d, [(600 - w + 34, y - 20), (600 - w + 62, y - dep + 34), (600 + w - 62, y - dep + 34), (600 + w - 34, y - 20)], None, dark, 2.2)
    elif tex == "grid":
        for i in range(4):
            line(d, [(600 - w + 70 + i * 60, y - dep + 40), (600 - w + 40 + i * 60, y - 24)], dark, 1.4)
        for i in range(3):
            line(d, [(600 - w + 46, y - dep + 62 + i * 34), (600 + w - 46, y - dep + 58 + i * 34)], dark, 1.2)
    elif tex == "speckle":
        for i in range(30):
            x = 600 - w + 34 + (i * 97) % (2 * w - 68)
            yy = y - dep + 30 + (i * 53) % (dep - 56)
            ell(d, x, yy, 4, 3, dark)
    if s.get("roll"):
        ell(d, 600 - w + 34, y - 8, 58, 24, dark, INK, 1.8)


def p_tray(d, g, s):
    body, dark, light = MAT[s.get("mat", "oak")]
    w = s.get("w", 300)
    dep = s.get("dep", 130)
    h = s.get("h", 58)
    cy = 556
    iso_box(d, 600, cy, w, dep, h, light, body, dark, width=2.6)
    inner = [(600, cy - dep + 26), (600 + w - 30, cy), (600, cy + dep - 26), (600 - w + 30, cy)]
    poly(d, inner, dark, None)
    inside = s.get("inside", "none")
    if inside in ("envelopes", "papers"):
        fill = KRAFT if inside == "envelopes" else (238, 233, 221)
        edge = KRAFT_D if inside == "envelopes" else (196, 190, 176)
        for i in range(2):
            oy = cy - 34 + i * 26
            poly(d, [(600 - 130, oy), (600 + 96, oy + 26), (600 + 122, oy + 96), (600 - 104, oy + 70)], fill, edge, 1.8)
            line(d, [(600 - 130, oy), (600 + 4, oy + 92)], edge, 1.6)
    elif inside == "pens":
        for dx, tilt, up in ((-58, -0.3, 120), (0, 0.05, 140), (54, 0.28, 110)):
            base = (600 + dx * 0.5, cy + 18)
            top = (600 + dx * 2.2, cy + 18 - up)
            capsule(d, base, top, 8, CHARCOAL_L, (60, 62, 68), 1.2)
    elif inside == "clips":
        for i in range(5):
            x = 600 - 90 + i * 44
            ell(d, x, cy + 6, 12, 8, MAT["brass"][0], MAT["brass"][1], 1.2)


def p_divider_tray(d, g, s):
    body, dark, light = MAT[s.get("mat", "walnut")]
    w = s.get("w", 320)
    dep = s.get("dep", 150)
    h = s.get("h", 52)
    cy = 556
    iso_box(d, 600, cy, w, dep, h, light, body, dark, width=2.6)
    inner = [(600, cy - dep + 24), (600 + w - 26, cy), (600, cy + dep - 24), (600 - w + 26, cy)]
    poly(d, inner, dark, None)
    for frac in (-0.02, 0.42):
        x0 = 600 + (2 * w - 52) * frac
        line(d, [(x0, cy - dep + 26), (x0, cy + dep - 26)], light, 3)
    # three compartments with different things in them
    for i in range(3):
        cx = 600 - 160 + i * 160
        if i == 0:
            capsule(d, (cx - 24, cy + 46), (cx - 34, cy - 96), 11, CHARCOAL_L, (60, 62, 68), 1.4)
            capsule(d, (cx + 22, cy + 50), (cx + 40, cy - 84), 11, WALNUT, WALNUT_D, 1.4)
        elif i == 1:
            poly(d, [(cx - 72, cy + 22), (cx + 62, cy + 2), (cx + 70, cy + 62), (cx - 64, cy + 82)], (240, 235, 223), (196, 190, 176), 1.8)
            line(d, [(cx - 44, cy + 40), (cx + 44, cy + 24)], (198, 192, 178), 1.6)
        else:
            for k in range(3):
                ell(d, cx - 34 + k * 32, cy + 30, 13, 8, MAT["brass"][0], MAT["brass"][1], 1.2)


def p_box(d, g, s):
    body, dark, light = MAT[s.get("mat", "walnut")]
    w = s.get("w", 200)
    dep = s.get("dep", 130)
    h = s.get("h", 110)
    cy = 560
    iso_box(d, 600, cy, w, dep, h, light, body, dark, width=2.6)
    if s.get("band"):
        for dx in (-w * 0.5, w * 0.5):
            line(d, [(600 + dx, cy + dep), (600 + dx, cy + dep + h)], dark, 4)
    if s.get("slot"):
        rr(d, 576, cy + dep + 12, 624, cy + dep + 54, 8, (32, 31, 29), None, 0)
        line(d, [(600, cy + dep + 56), (600, cy + dep + h + 6)], (32, 31, 29), 7)
    if s.get("lid"):
        iso_box(d, 600, cy - 24, w + 12, dep + 10, 12, light, body, dark, width=2.4)
    if s.get("hole"):
        ell(d, 600, cy - 6, 34, 18, (36, 34, 31), INK, 1.8)
        ell(d, 600, cy - 10, 18, 9, (58, 54, 50), None)
    if s.get("stick"):
        for i in range(3):
            capsule(d, (474, cy - 30 + i * 24), (726, cy - 46 + i * 24), 13, WAX, (96, 38, 32), 1.4)


def p_book(d, g, s):
    body, dark, light = MAT[s.get("mat", "charcoal")]
    k = s.get("k", 1.0)
    w = 196 * k
    dep = 128 * k
    iso_box(d, 600 + 34 * k, 560, w, dep, 24, (240, 235, 223), (214, 208, 194), (228, 222, 208), edge=(196, 190, 176), width=2.0)
    iso_box(d, 600, 514, w + 12, dep + 10, 16, light, body, dark, width=2.6)
    if s.get("band"):
        line(d, [(600 - w - 10, 514), (600 - w - 10, 514 + dep * 2 + 10)], dark, 6)
    if s.get("ribbon"):
        poly(d, [(600 - 60 * k, 514 + dep + 18), (600 - 42 * k, 514 + dep * 2 + 4), (600 - 26 * k, 610), (600 - 44 * k, 614)], (150, 78, 58), (118, 58, 44), 1.4)
    if s.get("rules"):
        line(d, [(600 + 20, 486), (600 + 120 * k, 524)], dark, 2.4)
        line(d, [(600 + 20, 500), (600 + 82 * k, 524)], dark, 2.4)
    if s.get("dots"):
        for i in range(3):
            for j in range(2):
                ell(d, 560 + i * 44, 470 + j * 26, 3, 3, dark)


def p_sheets(d, g, s):
    tone = s.get("tone", (233, 228, 216))
    dark = s.get("dark", (196, 189, 174))
    w = s.get("w", 190)
    dep = s.get("dep", 130)
    n = s.get("n", 5)
    th = s.get("th", 7)
    for i in range(n):
        inset = 0 if i % 2 == 0 else 4
        iso_box(d, 600, 640 - i * (th + 3), w - inset, dep - inset, th, tone if i % 2 else (240, 236, 226), dark, tone, edge=dark, width=1.8)
    if s.get("band"):
        top = 640 - n * (th + 3)
        line(d, [(600 - w + 22, top + 6), (600 - w + 22, 640 + 8)], MAT["brass"][0], 9)
        line(d, [(600 - w + 22, top + 6), (600 - w + 22, 640 + 8)], MAT["brass"][1], 2)
    if s.get("lines"):
        for i in range(4):
            line(d, [(600 - 110, 626 - i * 18), (600 + 110, 618 - i * 18)], dark, 1.6)
    if s.get("note"):
        poly(d, [(600 - 80, 596), (600 + 60, 588), (600 + 66, 640), (600 - 74, 648)], KRAFT, KRAFT_D, 1.8)
        line(d, [(600 - 60, 614), (600 + 40, 608)], KRAFT_D, 1.6)


def p_rod(d, g, s):
    body, dark, light = MAT[s.get("mat", "brass")]
    p0 = s.get("p0", (330, 596))
    p1 = s.get("p1", (742, 404))
    r = s.get("r", 13)
    capsule(d, p0, p1, r, body, dark, 1.8)
    cap = (p0[0] + (p1[0] - p0[0]) * 0.14, p0[1] + (p1[1] - p0[1]) * 0.14)
    capsule(d, p0, cap, r, light, dark, 1.2)
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    length = math.hypot(dx, dy) or 1.0
    ux, uy = dx / length, dy / length
    nx, ny = -uy, ux
    if s.get("nib"):
        tip = (p1[0] + 46 * ux, p1[1] + 46 * uy)
        poly(d, [(p1[0] - nx * r * 0.7, p1[1] - ny * r * 0.7), (p1[0] + nx * r * 0.7, p1[1] + ny * r * 0.7), (tip[0], tip[1])], ALU, INK, 1.6)
        line(d, [(p1[0] + 12 * ux, p1[1] + 12 * uy), tip], (110, 114, 120), 1.6)
    if s.get("tip"):
        tip = (p1[0] + 26 * ux, p1[1] + 26 * uy)
        poly(d, [(p1[0] - nx * r * 0.6, p1[1] - ny * r * 0.6), (p1[0] + nx * r * 0.6, p1[1] + ny * r * 0.6), (tip[0], tip[1])], (226, 200, 160), (178, 150, 110), 1.4)
        line(d, [tip, (tip[0] + 14 * ux, tip[1] + 14 * uy)], CHARCOAL, 4)
    if s.get("blade"):
        tip = (p1[0] + 62 * ux, p1[1] + 62 * uy)
        poly(d, [(p1[0] - nx * r, p1[1] - ny * r), (p1[0] + nx * r, p1[1] + ny * r), (tip[0], tip[1])], light, INK, 1.6)
    if s.get("bristle"):
        tip = (p1[0] + 70 * ux, p1[1] + 70 * uy)
        poly(d, [(p1[0] - nx * r, p1[1] - ny * r), (p1[0] + nx * r, p1[1] + ny * r), (tip[0] - nx * 16, tip[1] - ny * 16), (tip[0] + nx * 16, tip[1] + ny * 16)], CHARCOAL, None)
        poly(d, [(p1[0] - nx * r, p1[1] - ny * r), (p1[0] + nx * r, p1[1] + ny * r), (tip[0] - nx * 16, tip[1] - ny * 16), (tip[0] + nx * 16, tip[1] + ny * 16)], None, CHARCOAL_D, 1.2)
    if s.get("collar"):
        c0 = (p0[0] + dx * 0.2, p0[1] + dy * 0.2)
        c1 = (p0[0] + dx * 0.46, p0[1] + dy * 0.46)
        capsule(d, c0, c1, r * 1.9, ALU, INK, 1.8)
        capsule(d, c0, (c0[0] + dx * 0.05, c0[1] + dy * 0.05), r * 1.9, (214, 218, 224), INK, 1.4)
        line(d, [(c1[0] - nx * r, c1[1] - ny * r), (c1[0] + nx * r, c1[1] + ny * r)], INK, 2.0)
        line(d, [(p0[0] + dx * 0.5, p0[1] + dy * 0.5), (p0[0] + dx * 0.86, p0[1] + dy * 0.86)], CHARCOAL_D, r * 0.9)
    if s.get("scale"):
        for i in range(11):
            t = 0.12 + i * 0.072
            x = p0[0] + dx * t
            y = p0[1] + dy * t
            half = r * 0.5 if i % 5 else r * 0.98
            line(d, [(x - nx * half, y - ny * half), (x + nx * half, y + ny * half)], (64, 52, 38), 2.0)
    if s.get("clip"):
        a = (p1[0] - 150 * ux, p1[1] - 150 * uy)
        b = (p1[0] - 40 * ux, p1[1] - 40 * uy)
        line(d, [(a[0] + nx * r, a[1] + ny * r), (b[0] + nx * r, b[1] + ny * r)], light, 5)
    if s.get("eraser"):
        capsule(d, (p0[0] - 34 * ux, p0[1] - 34 * uy), p0, r * 0.96, (216, 200, 192), (176, 158, 150), 1.4)


def p_rods(d, g, s):
    n = s.get("n", 3)
    p0 = s.get("p0", (340, 610))
    p1 = s.get("p1", (760, 404))
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    length = math.hypot(dx, dy) or 1.0
    nx, ny = -dy / length, dx / length
    for i in range(n):
        off = (i - (n - 1) / 2) * 40
        sub = dict(s)
        sub["p0"] = (p0[0] + nx * off, p0[1] + ny * off)
        sub["p1"] = (p1[0] + nx * off, p1[1] + ny * off)
        sub["r"] = s.get("r", 11)
        p_rod(d, g, sub)


def p_vessel(d, g, s):
    body, dark, light = MAT[s.get("mat", "brass")]
    rx = s.get("rx", 120)
    h = s.get("h", 170)
    cy = s.get("cy", 700)
    ry = s.get("ry", rx * 0.28)
    cylinder(d, 600, cy, rx, ry, h, body, light, INK, 2.6)
    ell(d, 600, cy - h, rx * 0.84, ry * 0.84, dark, None)
    inside = s.get("inside", "pens")
    if inside == "pens":
        for dx, tilt, up in ((-52, -0.3, 150), (0, 0.06, 176), (48, 0.26, 132)):
            base = (600 + dx * 0.5, cy - h + 10)
            top = (600 + dx * 2.0, cy - h - up)
            capsule(d, base, top, 8, CHARCOAL_L, (60, 62, 68), 1.2)
    elif inside == "pencils":
        for dx, tilt, up in ((-48, -0.24, 132), (4, 0.04, 158), (46, 0.22, 118)):
            base = (600 + dx * 0.5, cy - h + 10)
            top = (600 + dx * 1.7, cy - h - up)
            capsule(d, base, top, 7, (226, 200, 160), (178, 150, 110), 1.2)
            line(d, [top, (top[0] + 12, top[1] - 10)], CHARCOAL, 4)
    elif inside == "brush":
        capsule(d, (582, cy - h + 12), (556, cy - h - 150), 6, WALNUT, (120, 84, 58), 1.2)
        poly(d, [(548, cy - h - 158), (566, cy - h - 156), (552, cy - h - 214)], CHARCOAL, None)
    if s.get("handle"):
        d.arc([(600 + rx - 20) * S, (cy - h - 10) * S, (600 + rx + 74) * S, (cy - h + 90) * S], start=280, end=90, fill=body, width=lw(12))


def p_weight(d, g, s):
    body, dark, light = MAT[s.get("mat", "brass")]
    shape = s.get("shape", "round")
    if shape == "round":
        cylinder(d, 600, 700, 150, 32, 44, body, light, INK, 2.6)
        ell(d, 600, 656, 150, 40, light, INK, 2.4)
        d.arc([(560) * S, (612) * S, (640) * S, (678) * S], 200, 340, fill=dark, width=lw(3))
    else:
        iso_box(d, 600, 600, 150, 100, 66, light, body, dark, width=2.6)
        poly(d, [(600 - 96, 604), (600 + 96, 604), (600 + 96, 664), (600 - 96, 664)], None, dark, 2.0)
        line(d, [(600 - 60, 624), (600 + 60, 624)], dark, 1.6)


def p_stand(d, g, s):
    body, dark, light = MAT[s.get("mat", "alu")]
    kind = s.get("kind", "laptop")
    poly(d, [(340, 664), (356, 566), (700, 470), (764, 664)], body, INK, 2.6)
    poly(d, [(700, 470), (764, 664), (806, 664), (742, 470)], light, INK, 2.2)
    poly(d, [(356, 566), (700, 470), (742, 470), (398, 566)], light, INK, 2.4)
    poly(d, [(356, 566), (398, 566), (404, 590), (360, 590)], body, INK, 2.0)
    for x in (356, 796):
        rr(d, x - 16, 664, x + 16, 678, 4, CHARCOAL_D)
    if kind == "laptop":
        poly(d, [(404, 522), (748, 426), (776, 432), (432, 528)], (214, 219, 224), INK, 2.6)
        poly(d, [(404, 528), (748, 432), (776, 438), (432, 534)], (188, 193, 199), INK, 2.2)
        poly(d, [(404, 528), (432, 534), (432, 554), (404, 548)], (170, 175, 181), INK, 1.8)
        line(d, [(422, 526), (752, 434)], (150, 156, 162), 2.2)
    else:
        k = s.get("k", 1.0)
        bl, br = (386, 566), (694, 470)
        tl, tr = (430, 392 + (1 - k) * 150), (730, 300 + (1 - k) * 150)
        poly(d, [bl, br, tr, tl], (249, 246, 238), INK, 2.6)
        for i in range(4):
            t = 0.26 + i * 0.16
            x0, y0 = bl[0] + (tl[0] - bl[0]) * t, bl[1] + (tl[1] - bl[1]) * t
            x1, y1 = br[0] + (tr[0] - br[0]) * t, br[1] + (tr[1] - br[1]) * t
            ux, uy = (x1 - x0) / 300.0, (y1 - y0) / 300.0
            line(d, [(x0 + ux * 16, y0 + uy * 16), (x1 - ux * 18, y1 - uy * 18)], (206, 200, 187), 2.0)
        line(d, [(bl[0] + 20, bl[1] - 18), (bl[0] + 104, bl[1] - 48)], MAT["brass"][0], 3.2)
        poly(d, [bl, br, (br[0] + 4, br[1] + 10), (bl[0] + 4, bl[1] + 10)], (222, 216, 202), INK, 1.6)


def p_riser(d, g, s):
    body, dark, light = MAT[s.get("mat", "oak")]
    for dx in (-186, 186):
        iso_box(d, 600 + dx, 650, 30, 66, 10, light, body, dark, width=2.0)
        iso_box(d, 600 + dx, 596, 26, 52, 54, body, dark, dark, width=2.0)
    iso_box(d, 600, 552, 292, 118, 26, light, body, dark, width=2.6)
    poly(d, [(600, 512), (700, 552), (600, 592), (500, 552)], (72, 50, 34), (54, 37, 26), 1.4)
    for i in range(3):
        line(d, [(430, 542 + i * 20), (520, 558 + i * 20)], dark, 1.4)


def p_clip(d, g, s):
    body, dark, light = MAT[s.get("mat", "charcoal")]
    style = s.get("style", "bulldog")
    n = s.get("n", 3)
    xs = [600 + (i - (n - 1) / 2) * 170 for i in range(n)]
    y = 560
    if style == "bulldog":
        for x in xs:
            rr(d, x - 62, y, x + 62, y + 140, 8, body, dark, 2.6)
            rr(d, x - 54, y + 16, x + 54, y + 40, 6, light, dark, 1.8)
            d.arc([(x - 58) * S, (y - 96) * S, (x - 4) * S, (y + 24) * S], 190, 30, fill=dark, width=lw(9))
            d.arc([(x + 4) * S, (y - 96) * S, (x + 58) * S, (y + 24) * S], 150, 350, fill=dark, width=lw(9))
            ell(d, x, y + 64, 8, 8, light)
    elif style == "binder":
        for x in xs:
            poly(d, [(x - 48, y + 104), (x, y + 6), (x + 48, y + 104)], body, dark, 2.4)
            poly(d, [(x - 48, y + 134), (x, y + 36), (x + 48, y + 134)], light, dark, 2.4)
            ell(d, x, y + 2, 14, 14, dark, body, 2.0)
    else:
        path = [(300, 600)] + [(x, y + 30) for x in xs] + [(900, 520)]
        for a, b in zip(path, path[1:]):
            capsule(d, a, b, 12, (226, 210, 180), (192, 176, 146), 1.4)
        for x in xs:
            d.arc([(x - 56) * S, (y - 26) * S, (x + 56) * S, (y + 86) * S], 205, 372, fill=dark, width=lw(24))
            rr(d, x - 62, y + 74, x + 62, y + 104, 8, body, dark, 2.0)


def p_dial(d, g, s):
    body, dark, light = MAT[s.get("mat", "brass")]
    poly(d, [(520, 774), (680, 774), (656, 796), (544, 796)], body, dark, 2.2)
    rr(d, 596, 700, 604, 776, 2, dark, None, 0)
    ell(d, 600, 590, 182, 182, light, INK, 3.0)
    ell(d, 600, 590, 150, 150, (246, 242, 232), dark, 2.0)
    for i in range(12):
        ang = -math.pi / 2 + i * math.pi / 6
        r0 = 132 if i % 3 else 122
        x0 = 600 + math.cos(ang) * 132
        y0 = 590 + math.sin(ang) * 132
        x1 = 600 + math.cos(ang) * r0
        y1 = 590 + math.sin(ang) * r0
        line(d, [(x0, y0), (x1, y1)], (70, 72, 78), 3 if i % 3 == 0 else 1.6)
    line(d, [(600, 590), (600, 512)], (40, 42, 48), 5)
    line(d, [(600, 590), (664, 610)], (40, 42, 48), 4)
    ell(d, 600, 590, 8, 8, CHARCOAL)


def p_stamp(d, g, s):
    body, dark, light = MAT[s.get("mat", "brass")]
    capsule(d, (600, 334), (600, 606), 26, WALNUT, (120, 84, 58), 1.8)
    ell(d, 600, 334, 46, 20, OAK_L, (150, 110, 70), 2.0)
    cylinder(d, 600, 672, 62, 20, 36, body, light, INK, 2.4)
    poly(d, [(470, 706), (556, 674), (700, 680), (764, 708), (700, 736), (540, 738)], WAX, (96, 38, 32), 2.2)
    poly(d, [(556, 700), (600, 690), (644, 702), (600, 714)], (92, 36, 30), None)


def p_bottle(d, g, s):
    body, dark, light = MAT[s.get("mat", "amber")]
    ink = s.get("ink", (38, 42, 52))
    glass = (240, 236, 226)
    glass_edge = (196, 190, 176)
    rr(d, 470, 470, 730, 700, 26, glass, glass_edge, 2.6)
    rr(d, 486, 540, 714, 686, 18, ink, None, 0)
    poly(d, [(530, 470), (670, 470), (654, 402), (546, 402)], glass, glass_edge, 2.4)
    rr(d, 554, 358, 646, 404, 6, glass, glass_edge, 2.2)
    rr(d, 542, 334, 658, 366, 8, body, dark, 2.2)
    rr(d, 504, 566, 696, 648, 6, (248, 244, 234), (186, 180, 166), 1.8)
    line(d, [(530, 590), (670, 590)], (150, 144, 132), 2.0)
    line(d, [(540, 614), (640, 614)], (150, 144, 132), 2.0)
    line(d, [(500, 486), (500, 690)], (220, 214, 200), 2.4)


def p_board(d, g, s):
    frame, dark, light = MAT[s.get("mat", "cork")]
    surface = s.get("surface", CORK)
    rr(d, 336, 296, 864, 692, 12, light, INK, 3.0)
    rr(d, 360, 320, 840, 668, 6, surface, None, 0)
    if s.get("speckle"):
        for i in range(34):
            x = 380 + (i * 83) % 440
            y = 340 + (i * 61) % 310
            ell(d, x, y, 4, 3, dark)
    for i, (x, y, w, h) in enumerate([(430, 380, 92, 96), (586, 352, 96, 84), (742, 402, 78, 92)]):
        poly(d, [(x, y), (x + w, y + 6), (x + w - 6, y + h), (x - 4, y + h - 8)], (245, 240, 228) if i != 1 else KRAFT, (196, 190, 176), 1.8)
        ell(d, x + w / 2, y + 8, 6, 6, MAT["brass"][0], MAT["brass"][1], 1.0)
        for k in range(3):
            line(d, [(x + 14, y + 30 + k * 18), (x + w - 18, y + 32 + k * 18)], (186, 180, 166), 1.6)


def p_lamp(d, g, s):
    base, base_d, base_l = MAT[s.get("base", "walnut")]
    shade, shade_d, shade_l = MAT[s.get("shade", "brass")]
    shape = s.get("shape", "cone")
    if s.get("clamp"):
        poly(d, [(300, 470), (410, 470), (410, 526), (300, 526)], CHARCOAL, CHARCOAL_D, 2.2)
        poly(d, [(300, 526), (410, 526), (410, 556), (312, 556)], CHARCOAL_D, INK, 2.0)
        ell(d, 410, 500, 15, 15, CHARCOAL_L, CHARCOAL_D, 1.6)
        line(d, [(414, 494), (498, 470), (566, 486), (618, 452)], CHARCOAL, 9)
        head_y = 452
        rr(d, 586, 392, 792, 484, 18, shade_l, INK, 2.6)
        rr(d, 596, 402, 782, 440, 12, shade, shade_d, 1.4)
        rr(d, 606, 470, 772, 492, 8, (255, 246, 218), (210, 198, 172), 1.6)
        poly(g, [(660, 470), (520, 690), (650, 700)], (255, 234, 190, 74))
        return
    cylinder(d, 600, 700, 150, 40, 16, base, base_l, INK, 2.4)
    capsule(d, (600, 690), (600, 520), 13, shade if s.get("metal") else base, shade_d, 1.6)
    ell(d, 600, 520, 26, 26, shade_l, shade_d, 2.0)
    capsule(d, (600, 520), (740, 388), 12, shade, shade_d, 1.6)
    ell(d, 740, 388, 22, 22, shade_l, shade_d, 2.0)
    if shape == "cone":
        poly(d, [(786, 314), (852, 348), (762, 492), (678, 434)], shade_l, INK, 2.4)
        ell(d, 720, 464, 84, 35, (255, 244, 214), shade_d, 2.6)
        ell(d, 720, 464, 30, 12, (255, 250, 226), None, 0)
        d.arc([(636) * S, (429) * S, (804) * S, (499) * S], 196, 344, fill=shade_d, width=lw(6))
        poly(g, [(720, 470), (470, 706), (636, 714)], (255, 232, 188, 92))
    else:
        rr(d, 664, 316, 852, 424, 24, shade_l, INK, 2.6)
        rr(d, 676, 328, 840, 400, 16, shade, shade_d, 1.6)
        rr(d, 660, 424, 856, 446, 10, (255, 246, 218), (210, 198, 172), 1.6)
        poly(g, [(760, 446), (520, 706), (700, 712)], (255, 232, 188, 80))


def p_bulb(d, g, s):
    body, dark, light = MAT[s.get("mat", "amber")]
    shape = s.get("shape", "round")
    ell(g, 600, 470, 250, 280, (255, 226, 168, 70))
    rr(d, 556, 686, 644, 758, 8, MAT["stone"][0], MAT["stone"][1], 2.0)
    for i in range(3):
        line(d, [(560, 700 + i * 18), (640, 700 + i * 18)], MAT["stone"][1], 2.0)
    if shape == "round":
        ell(d, 600, 520, 168, 188, body, dark, 2.6)
        poly(d, [(552, 660), (588, 690), (612, 690), (648, 660)], body, dark, 2.2)
        ell(d, 548, 466, 40, 56, (255, 250, 232), None)
        for i in range(3):
            line(d, [(556, 548 + i * 24), (644, 548 + i * 24)], (150, 106, 48), 2.4)
    else:
        rr(d, 548, 318, 652, 690, 54, body, dark, 2.6)
        rr(d, 562, 340, 638, 672, 44, light, None, 0)
        for i in range(4):
            line(d, [(566, 372 + i * 26), (634, 372 + i * 26)], (150, 106, 48), 2.2)


def p_lantern(d, g, s):
    frame, dark, light = MAT[s.get("mat", "brass")]
    poly(g, [(600, 430), (430, 700), (770, 700)], (255, 228, 178, 80))
    ell(d, 600, 700, 150, 34, frame, INK, 2.6)
    for dx in (-108, 108):
        line(d, [(600 + dx, 694), (600 + dx, 402)], frame, 10)
        line(d, [(600 + dx, 694), (600 + dx, 402)], dark, 2)
    rr(d, 508, 420, 692, 690, 10, (255, 248, 230), (214, 204, 182), 2.0)
    rr(d, 574, 596, 626, 676, 4, CHALK, (196, 190, 176), 1.6)
    poly(d, [(600, 550), (586, 594), (614, 594)], (255, 198, 96), None)
    poly(d, [(470, 402), (730, 402), (752, 368), (448, 368)], frame, INK, 2.4)
    d.arc([(560) * S, (298) * S, (640) * S, (392) * S], 180, 360, fill=dark, width=lw(8))


def p_candles(d, g, s):
    holder, hd, hl = MAT[s.get("mat", "brass")]
    n = s.get("n", 1)
    if n > 1:
        iso_box(d, 600, 638, 190, 112, 16, hl, holder, hd, width=2.4)
        xs = [600 + (i - (n - 1) / 2) * 150 for i in range(n)]
        base_y = 638
    else:
        ell(d, 600, 690, 150, 30, holder, INK, 2.4)
        ell(d, 600, 676, 150, 30, hl, INK, 2.2)
        xs = [600]
        base_y = 676
    for x in xs:
        rr(d, x - 24, base_y - 156, x + 24, base_y, 6, CHALK, (196, 190, 176), 1.8)
        ell(d, x, base_y - 156, 24, 8, (242, 238, 228), (196, 190, 176), 1.6)
        line(d, [(x, base_y - 156), (x, base_y - 168)], CHARCOAL_D, 3)
        poly(d, [(x, base_y - 210), (x - 13, base_y - 164), (x + 13, base_y - 164)], (255, 202, 112), (232, 160, 72), 1.2)
        ell(g, x, base_y - 180, 56, 66, (255, 220, 160, 84))


ART = {
    "slab": p_slab,
    "tray": p_tray,
    "divider_tray": p_divider_tray,
    "box": p_box,
    "book": p_book,
    "sheets": p_sheets,
    "rod": p_rod,
    "rods": p_rods,
    "vessel": p_vessel,
    "weight": p_weight,
    "stand": p_stand,
    "riser": p_riser,
    "clip": p_clip,
    "dial": p_dial,
    "stamp": p_stamp,
    "bottle": p_bottle,
    "board": p_board,
    "lamp": p_lamp,
    "bulb": p_bulb,
    "lantern": p_lantern,
    "candles": p_candles,
}

DRAWERS = {
    "mono-aluminium-laptop-stand": laptop_stand,
    "walnut-monitor-riser": monitor_riser,
    "felt-desk-mat-charcoal": desk_mat,
    "cable-keeper-set": cable_keepers,
    "contour-mechanical-pencil": mechanical_pencil,
    "graphite-rollerball-pen": rollerball,
    "a5-dot-grid-notebook": notebook,
    "weekly-desk-pad": desk_pad,
    "sticky-note-trio": sticky_notes,
    "brass-task-lamp": task_lamp,
    "clip-on-reading-light": clip_light,
    "oak-pen-tray": pen_tray,
    "oak-desk-organiser": organiser,
    "brass-desk-weight": desk_weight,
    "cork-coaster-set": coasters,
    "felt-keyboard-rest": keyboard_rest,
    "brass-fountain-pen": fountain_pen,
    "brass-letter-opener": letter_opener,
    "ink-bottle-amber": ink_bottle,
    "brass-pencil-sharpener": sharpener,
    "wax-seal-kit": wax_kit,
    "kraft-envelope-set": envelopes,
    "index-card-set": index_cards,
    "brass-bookmark-set": bookmarks,
    "brass-lantern": lantern,
    "amber-table-bulb": table_bulb,
    "oak-candle-holder": candle_holder,
}

FOCUS = {
    "contour-mechanical-pencil": (0.58, 0.50),
    "graphite-rollerball-pen": (0.58, 0.50),
    "brass-fountain-pen": (0.58, 0.50),
    "brass-letter-opener": (0.56, 0.50),
    "cable-keeper-set": (0.52, 0.55),
    "brass-pencil-sharpener": (0.53, 0.53),
    "wax-seal-kit": (0.55, 0.55),
    "brass-task-lamp": (0.56, 0.42),
    "brass-lantern": (0.50, 0.50),
    "amber-table-bulb": (0.50, 0.49),
    "oak-candle-holder": (0.50, 0.55),
}



# ---------------------------------------------------------------- spec table
# slug -> (primitive, parameters). The seed and the catalogue copy are keyed by the
# same slug, so a product, its three photographs and its description cannot drift.

SPECS = {
    # desk accessories
    "oak-letter-tray": ("tray", {"mat": "oak", "inside": "envelopes"}),
    "brass-valet-tray": ("tray", {"mat": "brass", "inside": "pens", "w": 270, "dep": 118}),
    "walnut-pen-rest": ("tray", {"mat": "walnut", "inside": "pens", "w": 240, "dep": 96, "h": 40}),
    "felt-mouse-pad-graphite": ("slab", {"mat": "charcoal", "w": 250, "dep": 170, "tex": "weave"}),
    "cork-mouse-pad": ("slab", {"mat": "cork", "w": 250, "dep": 170, "tex": "speckle"}),
    "leather-desk-blotter": ("slab", {"mat": "walnut", "w": 320, "dep": 180, "tex": "stitch", "roll": True}),
    "alu-laptop-riser-broad": ("stand", {"mat": "alu", "kind": "laptop"}),
    "oak-document-stand": ("stand", {"mat": "oak", "kind": "document"}),
    "brass-pen-cup": ("vessel", {"mat": "brass", "rx": 104, "h": 150, "inside": "pens"}),
    "chalk-ceramic-pencil-cup": ("vessel", {"mat": "chalk", "rx": 112, "h": 160, "inside": "pencils"}),
    "walnut-cable-box": ("box", {"mat": "walnut", "w": 210, "h": 96, "slot": True}),
    "felt-drawer-organiser": ("divider_tray", {"mat": "charcoal", "w": 320, "dep": 150}),
    "brass-paperweight": ("weight", {"mat": "brass", "shape": "round"}),
    "stone-paperweight": ("weight", {"mat": "stone", "shape": "square"}),
    "brass-desk-clips": ("clip", {"mat": "brass", "style": "bulldog", "n": 3}),
    "charcoal-binder-clips": ("clip", {"mat": "charcoal", "style": "binder", "n": 5}),
    "oak-monitor-plinth": ("riser", {"mat": "oak"}),
    "brass-desk-clock": ("dial", {"mat": "brass"}),
    "alu-cable-organiser": ("clip", {"mat": "alu", "style": "cable", "n": 3}),
    "walnut-desk-tidy": ("divider_tray", {"mat": "walnut", "w": 300, "dep": 140}),
    # writing tools
    "steel-fountain-pen": ("rod", {"mat": "alu", "nib": True}),
    "walnut-ballpoint-pen": ("rod", {"mat": "walnut", "tip": True, "clip": True}),
    "brass-ruler-30cm": ("rod", {"mat": "brass", "r": 20, "scale": True}),
    "alu-ruler-20cm": ("rod", {"mat": "alu", "r": 17, "scale": True}),
    "charcoal-mechanical-pencil": ("rod", {"mat": "charcoal", "tip": True, "r": 11}),
    "graphite-pencil-set": ("rods", {"mat": "charcoal", "n": 3, "tip": True, "r": 10}),
    "alu-pencil-extender": ("rod", {"mat": "alu", "r": 18, "tip": True, "collar": True}),
    "gum-eraser-block": ("box", {"mat": "stone", "w": 120, "dep": 76, "h": 54}),
    "indigo-ink-bottle": ("bottle", {"mat": "cobalt", "ink": (34, 40, 66)}),
    "walnut-dip-pen": ("rod", {"mat": "walnut", "nib": True}),
    "walnut-pencil-sharpener": ("box", {"mat": "walnut", "w": 130, "dep": 90, "h": 64, "hole": True}),
    "walnut-letter-opener": ("rod", {"mat": "walnut", "blade": True}),
    "calligraphy-brush": ("rod", {"mat": "walnut", "bristle": True, "r": 10}),
    "brass-wax-stamp": ("stamp", {"mat": "brass"}),
    "steel-nib-set": ("box", {"mat": "alu", "w": 140, "dep": 90, "h": 46, "slot": False}),
    "ink-cartridge-tin": ("box", {"mat": "brass", "w": 150, "dep": 96, "h": 44}),
    # paper goods
    "a5-linen-notebook": ("book", {"mat": "linen", "k": 1.0, "band": True, "ribbon": True}),
    "a4-dot-grid-notebook": ("book", {"mat": "ink", "k": 1.22, "band": True, "dots": True}),
    "kraft-pocket-notebook": ("book", {"mat": "kraft", "k": 0.78, "ribbon": True}),
    "a4-sketchbook": ("book", {"mat": "chalk", "k": 1.3, "band": True, "rules": True}),
    "letter-writing-set": ("sheets", {"n": 5, "w": 200, "dep": 140, "band": True}),
    "memo-cube-refill": ("sheets", {"n": 11, "w": 120, "dep": 120, "th": 9, "lines": True}),
    "brass-card-stand": ("stand", {"mat": "brass", "kind": "document", "k": 0.55}),
    "cork-pin-board": ("board", {"mat": "cork", "speckle": True}),
    "charcoal-pin-board": ("board", {"mat": "charcoal", "surface": (78, 81, 88)}),
    "kraft-storage-box": ("box", {"mat": "kraft", "w": 220, "dep": 140, "h": 120, "lid": True}),
    "wax-seal-sticks": ("box", {"mat": "wax", "w": 160, "dep": 100, "h": 52, "stick": True}),
    "brass-index-clips": ("clip", {"mat": "brass", "style": "binder", "n": 4}),
    "kraft-document-folder": ("box", {"mat": "kraft", "w": 240, "dep": 150, "h": 40, "lid": True}),
    "oak-paper-tray": ("tray", {"mat": "oak", "inside": "papers"}),
    # lighting
    "walnut-desk-lamp": ("lamp", {"base": "walnut", "shade": "brass", "shape": "cone"}),
    "alu-task-lamp": ("lamp", {"base": "alu", "shade": "alu", "shape": "dome", "metal": True}),
    "chalk-ceramic-lamp": ("lamp", {"base": "chalk", "shade": "chalk", "shape": "cone"}),
    "brass-bedside-lamp": ("lamp", {"base": "brass", "shade": "brass", "shape": "dome"}),
    "oak-lantern": ("lantern", {"mat": "oak"}),
    "brass-lantern-tall": ("lantern", {"mat": "brass"}),
    "amber-pendant-bulb": ("bulb", {"mat": "amber", "shape": "tube"}),
    "globe-filament-bulb": ("bulb", {"mat": "chalk", "shape": "round"}),
    "brass-candle-stand": ("candles", {"mat": "brass", "n": 1}),
    "cork-tealight-set": ("candles", {"mat": "cork", "n": 3}),
    "brass-clip-light": ("lamp", {"mat": "brass", "shade": "brass", "clamp": True}),
}

def normalize(layer, max_w=0.66, max_h=0.62, baseline=690):
    """Scale every object to the same visual weight and sit it on one baseline."""
    bbox = layer.split()[3].getbbox()
    if not bbox:
        return layer
    obj = layer.crop(bbox)
    scale = min(max_w * W * S / obj.width, max_h * H * S / obj.height, 1.5)
    if abs(scale - 1.0) > 0.02:
        obj = obj.resize((max(1, int(obj.width * scale)), max(1, int(obj.height * scale))), Image.LANCZOS)
    out = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    out.alpha_composite(obj, (int(W * S / 2 - obj.width / 2), int(baseline * S - obj.height)))
    return out


def render_object(slug):
    layer = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    glow = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    if slug in SPECS:
        name, params = SPECS[slug]
        ART[name](ImageDraw.Draw(layer), ImageDraw.Draw(glow), params)
    else:
        DRAWERS[slug](ImageDraw.Draw(layer), ImageDraw.Draw(glow))
    glow = glow.filter(ImageFilter.GaussianBlur(16 * S))
    base = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    base.alpha_composite(glow)
    base.alpha_composite(layer)
    return normalize(base)


def hero(layer):
    canvas = Image.new("RGBA", layer.size, CREAM + (255,))
    soft_shadow(canvas, layer)
    canvas.alpha_composite(layer)
    return canvas


def detail(canvas, focus):
    fx, fy = focus
    cw, ch = 1560, 1170
    cx, cy = fx * W * S, fy * H * S
    box = (int(cx - cw / 2), int(cy - ch / 2), int(cx + cw / 2), int(cy + ch / 2))
    crop = canvas.crop(box)
    return crop.resize((W * S, H * S), Image.LANCZOS)


def scene(layer):
    canvas = Image.new("RGBA", (W * S, H * S), WALL + (255,))
    d = ImageDraw.Draw(canvas)
    d.rectangle([0, 540 * S, W * S, H * S], fill=DESK + (255,))
    # desk grain and the horizon line
    for i in range(8):
        line(d, [(0, 588 + i * 40), (W, 584 + i * 40)], (214, 203, 185), 1.6)
    line(d, [(0, 540), (W, 540)], (203, 192, 176), 2.4)
    props(d)
    # the product, large and sitting on the desk line
    scaled = layer.resize((int(layer.width * 0.92), int(layer.height * 0.92)), Image.LANCZOS)
    solid = scaled.split()[3].getbbox()
    obj = scaled.crop(solid) if solid else scaled
    shifted = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    shifted.alpha_composite(obj, (int(W * S / 2 - obj.width / 2), int(800 * S - obj.height)))
    soft_shadow(canvas, shifted, strength=90, spread=0.34, blur=16)
    canvas.alpha_composite(shifted)
    return canvas


def save(image, path):
    image.convert("RGB").resize((W, H), Image.LANCZOS).save(path, "WEBP", quality=84, method=6)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    sheet = "--sheet" in sys.argv
    thumbs = []
    for slug in list(DRAWERS) + list(SPECS):
        layer = render_object(slug)
        canvas = hero(layer)
        save(canvas, OUT / f"{slug}-1.webp")
        save(detail(canvas, FOCUS.get(slug, (0.5, 0.52))), OUT / f"{slug}-2.webp")
        save(scene(layer), OUT / f"{slug}-3.webp")
        if sheet:
            thumbs.append((slug, canvas.convert("RGB").resize((400, 300), Image.LANCZOS)))
            thumbs.append((slug + " · scene", scene(layer).convert("RGB").resize((400, 300), Image.LANCZOS)))
        print(f"rendered {slug}")
    if sheet and thumbs:
        SHEET.parent.mkdir(parents=True, exist_ok=True)
        cols = 3
        rows = math.ceil(len(thumbs) / cols)
        board = Image.new("RGB", (cols * 404, rows * 304), (250, 248, 243))
        for i, (slug, thumb) in enumerate(thumbs):
            board.paste(thumb, ((i % cols) * 404 + 2, (i // cols) * 304 + 2))
        board.save(SHEET)
        print(f"sheet -> {SHEET}")


if __name__ == "__main__":
    main()
