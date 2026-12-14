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
    for slug, drawer in DRAWERS.items():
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
