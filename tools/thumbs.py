#!/usr/bin/env python3
"""Generate tight thumbnails for the question bank.

The source PNGs are full-page crops: prompt text on top, artwork / chart below.
The grid only needs a recognisable visual, so we trim the white margins and
keep the part of the page that carries the drawing (part B) or the letter body
(part A).
"""
import json
import os
from PIL import Image, ImageChops

ROOT = "/home/kylaan/CodeField/work/dsh-work/kaoyan-essay-corpus/真题2005-2026"
OUT = "/home/kylaan/CodeField/work/dsh-work/essay-studio/data/thumbs"
WIDTH = 560

os.makedirs(OUT, exist_ok=True)
items = json.load(open(os.path.join(ROOT, "题目数据.json")))

for it in items:
    rel = it["image"].replace("题目/", "")
    src = os.path.join(ROOT, "题目", rel)
    if not os.path.exists(src):
        continue
    im = Image.open(src).convert("RGB")
    gray = im.convert("L")
    # trim near-white margin
    bbox = ImageChops.difference(gray, Image.new("L", gray.size, 255)).getbbox()
    if bbox:
        pad = 12
        x0, y0, x1, y1 = bbox
        im = im.crop(
            (
                max(0, x0 - pad),
                max(0, y0 - pad),
                min(im.width, x1 + pad),
                min(im.height, y1 + pad),
            )
        )
    w, h = im.size
    if it["part"] == "B":
        # cut the prompt paragraph: scan for the first wide blank band below it
        g = im.convert("L")
        px = g.load()
        step = max(1, w // 300)
        ink = []
        for y in range(h):
            n = 0
            for x in range(0, w, step):
                if px[x, y] < 200:
                    n += 1
            ink.append(n)
        start = int(h * 0.40)
        best = None
        y = int(h * 0.12)
        while y < int(h * 0.62):
            if ink[y] == 0:
                y0 = y
                while y < h and ink[y] == 0:
                    y += 1
                if best is None or (y - y0) > best[1] - best[0]:
                    best = (y0, y)
            else:
                y += 1
        cut = start
        if best and best[1] - best[0] >= 10:
            cut = min(max(best[1] + 4, int(h * 0.30)), int(h * 0.62))
        im = im.crop((0, cut, w, h))
    else:
        im = im.crop((0, 0, w, int(h * 0.72)))
    # the crop itself usually keeps white margins — tighten once more
    g2 = im.convert("L")
    b2 = ImageChops.difference(g2, Image.new("L", g2.size, 255)).getbbox()
    if b2:
        pad = 8
        x0, y0, x1, y1 = b2
        im = im.crop(
            (
                max(0, x0 - pad),
                max(0, y0 - pad),
                min(im.width, x1 + pad),
                min(im.height, y1 + pad),
            )
        )
    im.thumbnail((WIDTH, WIDTH * 2))
    name = f"{it['year']}-{it['paper']}-{it['part']}.jpg"
    im.save(os.path.join(OUT, name), "JPEG", quality=84, optimize=True)

print("thumbs:", len(os.listdir(OUT)))
