#!/usr/bin/env python3
"""Makes assets/platform/logo-sticker.webp: the ELLTPulse logo (assets/dream/logo.webp) with a thick white edge all round, like a die-cut sticker.

The logo's lettering is dark blue, so on the dark blue end screen of platform.html it would disappear; the white edge keeps it readable on any
background (on white it simply cannot be seen, and the page's drop shadow draws the sticker's outline instead).

    python3 marketing/video/make-logo-sticker.py

Needs Python 3 with numpy, scipy and Pillow. Nothing is downloaded and nothing is sent anywhere.
"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "assets", "dream", "logo.webp")
DST = os.path.join(HERE, "assets", "platform", "logo-sticker.webp")
EDGE = 22          # how thick the white edge is, in pixels of the 791 px wide logo


def main():
    logo = Image.open(SRC).convert("RGBA")
    w, h = logo.size
    pad = EDGE + 6
    a = np.pad(np.array(logo)[..., 3] > 8, pad)
    r = EDGE
    yy, xx = np.ogrid[-r:r + 1, -r:r + 1]
    disc = (xx * xx + yy * yy) <= r * r                       # a round brush, so the edge is the same thickness everywhere
    edge = ndi.binary_dilation(a, structure=disc)
    edge = ndi.binary_fill_holes(edge)                         # no little windows of background inside the sticker
    soft = np.clip(ndi.gaussian_filter(edge.astype(float), 1.1) * 1.05, 0, 1)   # a one pixel soft edge, so it is not jagged
    sticker = np.zeros((h + 2 * pad, w + 2 * pad, 4), np.uint8)
    sticker[..., :3] = 255
    sticker[..., 3] = (soft * 255).round().astype(np.uint8)
    out = Image.fromarray(sticker, "RGBA")
    out.alpha_composite(logo, (pad, pad))
    os.makedirs(os.path.dirname(DST), exist_ok=True)
    out.save(DST, "WEBP", quality=92, method=6)
    print(f"{os.path.relpath(DST, HERE)}  {out.size[0]} x {out.size[1]}  {os.path.getsize(DST) // 1024} KB")


if __name__ == "__main__":
    main()
