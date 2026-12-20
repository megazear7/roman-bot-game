"""Shrink the huge source GIFs/PNG in source-assets/ into small web assets in docs/assets/.

Run via ./scripts/optimize-assets (which sets up a local venv with Pillow).
Also writes docs/js/asset-manifest.js with sprite-sheet metadata for the game.
"""
import argparse
import json
import math
import os
import shutil
import subprocess
import sys
from itertools import accumulate

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageSequence

from draw_roman_coin import COIN_FPS, coin_frames

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "source-assets")
OUT = os.path.join(ROOT, "docs", "assets")
MANIFEST = os.path.join(ROOT, "docs", "js", "asset-manifest.js")

# --- Character normalisation -------------------------------------------------
# Both character GIFs start in the same rest pose. Measured on frame 0 of each:
#   char2 (idle)   content bbox x 123-725, y 116-689; body centre x 378, body bottom y 630
#   char1 (attack) content bbox x 104-603, y  97-574; body centre x 316, body bottom y 524
# so char1 is char2 scaled by ~1/1.2038. We map everything into char2 pixel space.
CHAR1_TO_CHAR2 = 1.2038
C1_ANCHOR = (316.0, 524.0)
C2_ANCHOR = (378.0, 630.0)
BODY_TOP_C2 = 116.0  # helmet top in char2 space (rest pose)
CHAR_SCALE = 0.28  # output px per char2 px -> body ~144 px tall (2x of ~72 CSS px)

IDLE_FRAMES = list(range(0, 25))  # char2 loops every 25 frames (frames 0-24, 50 ms)
ATTACK_SRC_RANGE = (11, 69)  # char1 frames 0-10 and 69-79 are the static rest pose
ATTACK_COUNT = 14
HEART_SIZE = 96  # ~2x the 32-44 CSS px HUD heart
PAD = 2  # transparent padding around each sprite cell
SKELETON_BASES = {"skeleton-2hp": 1004, "skeleton-3hp": 1006}
# Crop boxes from the intact sprites, in the shared 1254x1254 source space.
WOUNDED_FRAMES = {
    "skeleton-2hp": ((235, 243, 1164, 1086), 1),
    "skeleton-3hp": ((189, 9, 1164, 1089), 2),
    "frost-bot": ((224, 91, 1162, 1097), 2),
}


def frames(name):
    im = Image.open(os.path.join(SRC, name))
    return [f.convert("RGBA") for f in ImageSequence.Iterator(im)]


def alpha_bbox(img, thr=16):
    return img.getchannel("A").point(lambda a: 255 if a > thr else 0).getbbox()


def union(boxes):
    boxes = [b for b in boxes if b]
    return (min(b[0] for b in boxes), min(b[1] for b in boxes),
            max(b[2] for b in boxes), max(b[3] for b in boxes))


def c1_to_c2(x, y):
    return ((x - C1_ANCHOR[0]) * CHAR1_TO_CHAR2 + C2_ANCHOR[0],
            (y - C1_ANCHOR[1]) * CHAR1_TO_CHAR2 + C2_ANCHOR[1])


def c2_to_c1(x, y):
    return ((x - C2_ANCHOR[0]) / CHAR1_TO_CHAR2 + C1_ANCHOR[0],
            (y - C2_ANCHOR[1]) / CHAR1_TO_CHAR2 + C1_ANCHOR[1])


def save_sheet(cells, name, cols, quality=82):
    w, h = cells[0].size
    cw, ch = w + PAD * 2, h + PAD * 2
    rows = math.ceil(len(cells) / cols)
    sheet = Image.new("RGBA", (cw * cols, ch * rows), (0, 0, 0, 0))
    for i, c in enumerate(cells):
        sheet.paste(c, ((i % cols) * cw + PAD, (i // cols) * ch + PAD))
    sheet.save(os.path.join(OUT, name), "WEBP", quality=quality, alpha_quality=100, method=6)
    return {"src": "./assets/" + name, "w": w, "h": h, "cellW": cw, "cellH": ch,
            "pad": PAD, "cols": cols, "count": len(cells)}


def character_sheets():
    idle_src = frames("char2.gif")
    atk_src = frames("char1.gif")
    a0, a1 = ATTACK_SRC_RANGE
    atk_idx = [round(a0 + i * (a1 - a0) / (ATTACK_COUNT - 1)) for i in range(ATTACK_COUNT)]

    def build(src_frames, idx, to_c2, to_src, name, fps):
        # Crop box (in char2 space) covering every chosen frame, plus a margin.
        boxes = []
        for i in idx:
            b = alpha_bbox(src_frames[i])
            x0, y0 = to_c2(b[0], b[1])
            x1, y1 = to_c2(b[2], b[3])
            boxes.append((x0, y0, x1, y1))
        bx0, by0, bx1, by1 = union(boxes)
        bx0, by0, bx1, by1 = bx0 - 4, by0 - 4, bx1 + 4, by1 + 4
        ow = round((bx1 - bx0) * CHAR_SCALE)
        oh = round((by1 - by0) * CHAR_SCALE)
        sx0, sy0 = to_src(bx0, by0)
        sx1, sy1 = to_src(bx1, by1)
        cells = [src_frames[i].resize((ow, oh), Image.LANCZOS, box=(sx0, sy0, sx1, sy1)) for i in idx]
        meta = save_sheet(cells, name, cols=5)
        meta.update({
            "fps": fps,
            "anchorX": round((C2_ANCHOR[0] - bx0) * CHAR_SCALE, 2),
            "anchorY": round((C2_ANCHOR[1] - by0) * CHAR_SCALE, 2),
            "bodyH": round((C2_ANCHOR[1] - BODY_TOP_C2) * CHAR_SCALE, 2),
        })
        return meta, cells

    ident = lambda x, y: (x, y)
    idle, idle_cells = build(idle_src, IDLE_FRAMES, ident, ident, "idle.webp", 20)
    attack, atk_cells = build(atk_src, atk_idx, c1_to_c2, c2_to_c1, "attack.webp", 36)

    # Optional visual check: idle frame 0 vs attack first/last frame aligned on the anchor.
    check_path = os.environ.get("CHECK_IMAGE")
    if check_path:
        check = Image.new("RGBA", (600, 260), (40, 120, 40, 255))
        for k, (cell, m) in enumerate([(idle_cells[0], idle), (atk_cells[0], attack), (atk_cells[-1], attack)]):
            ox, oy = 100 + k * 200, 220
            check.alpha_composite(cell, (round(ox - m["anchorX"]), round(oy - m["anchorY"])))
        check.save(check_path)
    return idle, attack


def idle_animations(standing):
    # The standing sheet's frame 0 uses this crop in char2 coordinates.
    # All four GIFs share its registration, including the stretch and helmet
    # adjustment. Extend the crop on the same pixel grid to fit each motion.
    x0, y0, x1, y1 = (112, 81, 732, 694)
    w, h = standing["w"], standing["h"]
    sx, sy = w / (x1 - x0), h / (y1 - y0)
    pad = standing["pad"]
    with Image.open(os.path.join(OUT, os.path.basename(standing["src"]))) as sheet:
        reference = np.asarray(sheet.getchannel("A").crop((pad, pad, pad + w, pad + h))) > 128

    animations = []
    for i in range(1, 5):
        name = f"idle-{i}.webp"
        source = frames(f"idle/idle{i}.gif")
        for endpoint in (source[0], source[-1]):
            neutral = endpoint.resize((w, h), Image.LANCZOS, box=(x0, y0, x1, y1))
            mask = np.asarray(neutral.getchannel("A")) > 128
            if np.count_nonzero(mask & reference) / np.count_nonzero(mask | reference) < 0.99:
                raise ValueError(f"{name}: neutral pose does not match the standing sheet")

        # Keep the original timing, including longer holds in idle3 and idle4.
        # The game draws the standing frame during the neutral bookends.
        ends = list(accumulate(frame.info["duration"] for frame in source))
        step = 2 if i <= 2 else 1
        indices = range(1, len(source) - 1, step)
        left, top, right, bottom = union(alpha_bbox(source[j]) for j in indices)
        bx0 = math.floor((left - 4 - x0) * sx)
        by0 = math.floor((top - 4 - y0) * sy)
        bx1 = math.ceil((right + 4 - x0) * sx)
        by1 = math.ceil((bottom + 4 - y0) * sy)
        box = (x0 + bx0 / sx, y0 + by0 / sy, x0 + bx1 / sx, y0 + by1 / sy)
        cells = [source[j].resize((bx1 - bx0, by1 - by0), Image.LANCZOS, box=box) for j in indices]
        meta = save_sheet(cells, name, cols=7, quality=65)
        meta.update({
            "anchorX": round(standing["anchorX"] - bx0, 2),
            "anchorY": round(standing["anchorY"] - by0, 2),
            "bodyH": standing["bodyH"],
            "frameTimes": [ends[j - 1] / 1000 for j in indices] + [ends[-2] / 1000],
            "duration": ends[-1] / 1000,
        })
        animations.append(meta)
    return animations


def hearts():
    im = Image.open(os.path.join(SRC, "heart.png")).convert("RGBA")
    im = im.crop(alpha_bbox(im, 8))
    s = HEART_SIZE / max(im.size)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    im.save(os.path.join(OUT, "heart.webp"), "WEBP", quality=85, alpha_quality=100, method=6)
    return {"src": "./assets/heart.webp", "w": im.width, "h": im.height}


def heart_lose():
    """One-shot 'heart lost' animation as a sprite sheet.

    Every frame is cropped to the union of the content boxes. The heart in frame 0
    is the same shape as heart.png, so its box (heartX/Y/W/H, in cell px) tells the
    game where to place the sheet so it lines up exactly with the HUD heart.
    Trailing fully transparent frames are dropped; "duration" keeps the original length.
    """
    src = frames("heart-lose.gif")
    src_ms = src[0].info.get("duration", 40) or 40
    boxes = [alpha_bbox(f, 4) for f in src]
    last = max(i for i, b in enumerate(boxes) if b)
    box = union(boxes[: last + 1])
    hb = alpha_bbox(src[0], 8)
    s = HEART_SIZE / max(hb[2] - hb[0], hb[3] - hb[1])
    ow, oh = round((box[2] - box[0]) * s), round((box[3] - box[1]) * s)
    cells = [f.crop(box).resize((ow, oh), Image.LANCZOS) for f in src[: last + 1]]
    meta = save_sheet(cells, "heart-lose.webp", cols=7, quality=80)
    meta.update({
        "fps": round(1000 / src_ms, 2),
        "duration": round(len(src) * src_ms / 1000, 3),
        "heartX": round((hb[0] - box[0]) * s, 2),
        "heartY": round((hb[1] - box[1]) * s, 2),
        "heartW": round((hb[2] - hb[0]) * s, 2),
        "heartH": round((hb[3] - hb[1]) * s, 2),
    })
    return meta


def collectible_heart():
    src = frames("hearts/floating-heart.gif")
    box = union([alpha_bbox(f, 8) for f in src])
    scale = 104 / max(box[2] - box[0], box[3] - box[1])
    size = (round((box[2] - box[0]) * scale), round((box[3] - box[1]) * scale))
    cells = [f.crop(box).resize(size, Image.LANCZOS) for f in src]
    meta = save_sheet(cells, "floating-heart.webp", cols=7, quality=80)
    # The first five frames show the heart alone. The rest are the +1 effect.
    meta.update({"idleCount": 5, "fps": 30})
    return meta


def gain_life_sound():
    name = "gain-life.mp3"
    subprocess.run([
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
        "-i", os.path.join(SRC, "hearts", "gain-life.wav"),
        "-ac", "1", "-c:a", "libmp3lame", "-b:a", "64k", os.path.join(OUT, name),
    ], check=True)
    return {"src": "./assets/" + name}


def sword_swipe_sounds():
    names = [f"sounds/sword-swipe-{i}.mp3" for i in range(1, 5)]
    os.makedirs(os.path.join(OUT, "sounds"), exist_ok=True)
    for name in names:
        shutil.copyfile(os.path.join(SRC, name), os.path.join(OUT, name))
    return names


def background():
    meta = {"poster": "./assets/bg.webp", "video": "./assets/bg.mp4", "w": 1024, "h": 576}
    # Keep the existing loop intact when rebuilding the sprite sheets.
    if all(os.path.isfile(os.path.join(OUT, name)) for name in ("bg.mp4", "bg.webp")):
        return meta
    src = os.path.join(SRC, "bg-nohearts.gif")
    Image.open(src).convert("RGB").save(os.path.join(OUT, "bg.webp"), "WEBP", quality=80, method=6)
    if not shutil.which("ffmpeg"):
        sys.exit("ffmpeg is required for the animated background (e.g. brew install ffmpeg)")
    # H.264 handles the sparse ambient motion far better than animated WebP
    # (~0.5 MB vs ~2.5 MB for the same 10 s loop at 960x540).
    subprocess.run([
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", src,
        "-vf", "fps=100/7,scale=960:540:flags=lanczos,hqdn3d=1.5:1.5:3:3,format=yuv420p",
        "-c:v", "libx264", "-preset", "veryslow", "-crf", "28", "-g", "300",
        "-an", "-movflags", "+faststart", os.path.join(OUT, "bg.mp4"),
    ], check=True)
    return meta


def wounded_pose(source, box, size):
    # Add two output pixels around the intact crop for details that extend past it.
    x0, y0, x1, y1 = box
    w, h = size
    px, py = 2 * (x1 - x0) / w, 2 * (y1 - y0) / h
    left, top, right, bottom = x0 - px, y0 - py, x1 + px, y1 + py
    # Pillow's crop supplies transparent pixels when the padded box crosses an edge.
    origin_x, origin_y = math.floor(left), math.floor(top)
    source = source.crop((origin_x, origin_y, math.ceil(right), math.ceil(bottom)))
    return source.resize((w + 4, h + 4), Image.Resampling.LANCZOS,
                         box=(left - origin_x, top - origin_y, right - origin_x, bottom - origin_y))


def skeleton_sheet(raw, name, base_y, intact_box=None):
    # Both poses share the bare head's scale. The crest and sword extend beyond the body.
    bare_body_h = SKELETON_BASES["skeleton-2hp"] - 247
    body_h = (C2_ANCHOR[1] - BODY_TOP_C2) * CHAR_SCALE
    scale = body_h / bare_body_h
    with Image.open(os.path.join(raw, f"{name}-raw.png")) as source:
        if intact_box is None:
            x0, y0, x1, y1 = alpha_bbox(source)
            box = (x0 - 4, y0 - 4, x1 + 4, y1 + 4)
        else:
            box = intact_box
        w, h = round((box[2] - box[0]) * scale), round((box[3] - box[1]) * scale)
        pose = (wounded_pose(source, box, (w, h)) if intact_box
                else source.resize((w, h), Image.Resampling.LANCZOS, box=box))

    margin = 14  # room for sway around the body base and the upward bob
    size = (w + 2 * margin, h + 2 * margin)
    anchor_x = margin + (580 - box[0]) * w / (box[2] - box[0])
    anchor_y = margin + (base_y - box[1]) * h / (box[3] - box[1])
    pad = 2 if intact_box else 0
    cells = []
    for angle, lift in [(0, 0), (2, 1), (2, 3), (0, 4), (-2, 3), (-2, 1)]:
        frame = Image.new("RGBA", size)
        frame.paste(pose, (margin - pad, margin - pad - lift))
        frame = frame.rotate(angle, Image.Resampling.BICUBIC, center=(anchor_x, anchor_y))
        # Store the left-facing pose so the renderer mirrors it for rightward movement.
        cells.append(frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT))
    sheet = save_sheet(cells, f"{name}.webp", cols=len(cells))
    sheet.update(fps=8, anchorX=round(size[0] - anchor_x, 2), anchorY=round(anchor_y, 2),
                 bodyH=round(body_h, 2), facing=-1)
    return sheet


def match_room_seams(paintings):
    # The paintings already tile. Match both outer columns, then fade the
    # per-row correction into the existing artwork over a narrow strip.
    band = 24
    fade = np.linspace(1, 0, band, dtype=np.float32)
    fade = (fade ** 2 * (3 - 2 * fade))[None, :, None]
    for left, right in zip(paintings, paintings[1:]):
        correction = (right[:, :1] - left[:, -1:]) / 2
        left[:, -band:] += correction * fade[:, ::-1]
        right[:, :band] -= correction * fade


def save_room_backgrounds(prefix, paintings):
    match_room_seams(paintings)
    backgrounds = {}
    for i, painting in enumerate(paintings, 1):
        name = f"{prefix}-{i}"
        backgrounds[name] = save_room_background(name, painting)

    return backgrounds


def save_room_background(name, painting):
    image = Image.fromarray(np.uint8(np.clip(np.rint(painting), 0, 255)))
    image.save(os.path.join(OUT, f"{name}.webp"), quality=82, method=6)
    return {"image": f"./assets/{name}.webp"}


TERRAIN_REDESIGN = (
    *(f"highlands-{i}" for i in range(1, 5)), "pict-lands-2",
    *(f"hadrians-wall-{i}" for i in range(1, 5)), "britain-coast-4",
    *(f"north-coast-{i}" for i in range(1, 5)), "treverorum-4", "limes-rhine-2", "teutoburg-4",
    *(f"praetorium-prison-1-{i}" for i in range(1, 4)),
)

# Crop the generated panoramas between their painted neighbor references.
# Bounds use the 1248px-wide framing guide and scale to the raw output width.
TERRAIN_PANORAMA_CROPS = {
    "north-coast-4": (141, 1138),
    "teutoburg-4": (90, 1173),
}
NEIGHBOR_BORDER_REPAIRS = {
    "north-coast-4": "north-coast-5",
    "teutoburg-4": "teutoburg-5",
}


def paste_left_border(painting, name):
    path = os.path.join(ROOT, "scripts", "terrain-borders", f"{name}.png")
    with Image.open(path) as border:
        painting.paste(border, (0, 0))


def repair_neighbor_border(name):
    path = os.path.join(OUT, f"{name}.webp")
    with Image.open(path) as source:
        painting = source.convert("RGB")
    paste_left_border(painting, name)
    # Preserve the decoded pixels outside the repair when updating shipped art.
    painting.save(path, "WEBP", lossless=True, method=6)


def build_terrain_redesign(manifest, names, required):
    for name in names:
        path = os.path.join(SRC, "terrain-redesign", f"{name}-raw.png")
        if not required and not os.path.isfile(path):
            continue
        with Image.open(path) as source:
            box = None
            if name in TERRAIN_PANORAMA_CROPS:
                left, right = TERRAIN_PANORAMA_CROPS[name]
                box = (left * source.width / 1248, 0, right * source.width / 1248, source.height)
            painting = source.convert("RGB").resize((960, 540), Image.Resampling.LANCZOS, box=box)
        if name in TERRAIN_PANORAMA_CROPS:
            paste_left_border(painting, name)
        manifest["backgrounds"][name] = save_room_background(name, np.asarray(painting))
        manifest.get("placeholderAssets", {}).pop(name, None)


def door_sprite(raw, name, source_name=None):
    with Image.open(os.path.join(raw, f"{source_name or name}-raw.png")) as source:
        stairs = source.crop(alpha_bbox(source))
    stairs.thumbnail((288, 288), Image.Resampling.LANCZOS)
    filename = f"door-{name}.webp"
    stairs.save(os.path.join(OUT, filename), quality=88, alpha_quality=100, method=6)
    return {"src": f"./assets/{filename}", "w": stairs.width, "h": stairs.height}


def room_paintings(raw, prefix):
    for i in range(1, 7):
        with Image.open(os.path.join(raw, f"{prefix}-{i}-raw.png")) as source:
            yield source.convert("RGB").resize((960, 540), Image.Resampling.LANCZOS)


def build_dungeon():
    raw = os.path.join(SRC, "dungeon")
    paintings = [np.array(room, dtype=np.float32) for room in room_paintings(raw, "dungeon")]
    backgrounds = save_room_backgrounds("dungeon", paintings)
    skeletons = {name: skeleton_sheet(raw, name, base_y) for name, base_y in SKELETON_BASES.items()}
    return backgrounds, door_sprite(raw, "stairs-down"), skeletons


def build_dungeon_depths():
    raw = os.path.join(SRC, "dungeon-depths")
    # Measurements use 768x432 previews. Shift the outer shelves to a common
    # height, keeping the interior ledges and the cliff contours intact.
    joins = {
        "dungeon2": [(225, 208, 217), (341, 334, 337), (155, 158, 157),
                     (310, 307, 308), (182, 172, 177)],
        "dungeon3": [(273, 226, 250), (350, 326, 338), (182, 221, 201),
                     (137, 135, 136), (244, 275, 253)],
    }
    # Unwarped shelf widths in the 768px previews, measured inward from
    # each side. Ease the height correction out just beyond the cliff.
    banks = {
        "dungeon2": [(0, 212), (275, 298), (222, 150), (191, 245), (244, 152), (218, 0)],
        "dungeon3": [(0, 218), (247, 283), (240, 165), (236, 162), (190, 273), (768, 0)],
    }
    backgrounds = {}
    for prefix, edges in joins.items():
        rooms = list(room_paintings(raw, prefix))
        if prefix == "dungeon2":
            # Extend the first chasm's route with a piece of the next room's
            # suspended masonry. Cut around the rock, including its tapered base.
            rock = rooms[1].crop((402, 258, 602, 368))
            mask = Image.new("L", rock.size)
            ImageDraw.Draw(mask).polygon([
                (0, 9), (28, 4), (83, 2), (134, 0), (194, 7), (199, 15),
                (193, 36), (166, 46), (144, 72), (105, 105), (80, 94),
                (49, 72), (25, 49), (6, 37),
            ], fill=255)
            size = (91, 50)
            rooms[0].paste(rock.resize(size, Image.Resampling.LANCZOS), (541, 320),
                           mask.resize(size, Image.Resampling.LANCZOS))
            # Carry the painted pit opening through the near stone rim.
            pit = Image.new("L", rooms[4].size)
            ImageDraw.Draw(pit).polygon([(450, 446), (519, 446), (516, 472), (524, 489),
                                         (523, 514), (535, 540), (435, 540), (447, 512),
                                         (446, 489), (453, 478)], fill=225)
            rooms[4].paste((9, 15, 22), mask=pit.filter(ImageFilter.GaussianBlur(2)))

        x = np.arange(960)
        y = np.arange(540)[:, None]
        def bank_weight(width, distance):
            ramp = np.clip((width * 1.25 + 42 - distance) / 42, 0, 1)
            return ramp ** 2 * (3 - 2 * ramp)

        paintings = []
        for i, room in enumerate(rooms):
            left, right = banks[prefix][i]
            shift = np.zeros(960)
            if i:
                _, original, target = edges[i - 1]
                shift += (target - original) * 1.25 * bank_weight(left, x)
            if i < len(edges):
                original, _, target = edges[i]
                shift += (target - original) * 1.25 * bank_weight(right, x[::-1])
            source_y = np.clip(y - shift * np.minimum(y / 140, (539 - y) / 100).clip(0, 1), 0, 539)
            low = source_y.astype(int)
            mix = (source_y - low)[..., None]
            pixels = np.array(room, dtype=np.float32)
            paintings.append(pixels[low, x] * (1 - mix) + pixels[np.minimum(low + 1, 539), x] * mix)
        backgrounds.update(save_room_backgrounds(prefix, paintings))
    return backgrounds


def frost_bot_sheet(raw, name="frost-bot", intact_box=None):
    # Anchor under the body. The club extends to the right and below it.
    anchor_x, anchor_y = 585, 1015
    with Image.open(os.path.join(raw, f"{name}-raw.png")) as source:
        box = intact_box or alpha_bbox(source)
        if intact_box:
            w, h = 194, 208
            pose = wounded_pose(source, box, (w, h))
        else:
            pose = source.crop(box)
            pose.thumbnail((208, 208), Image.Resampling.LANCZOS)
            w, h = pose.size
    pad = 2 if intact_box else 0
    scale = h / (box[3] - box[1])
    cells = []
    for lift in [0, 2, 5, 7, 5, 2]:
        frame = Image.new("RGBA", (pose.width, pose.height + 7))
        frame.paste(pose, (0, 7 - lift))
        cells.append(frame)
    sheet = save_sheet(cells, f"{name}.webp", cols=len(cells))
    sheet.update(fps=8, anchorX=round(pad + (anchor_x - box[0]) * w / (box[2] - box[0]), 2),
                 anchorY=round(pad + 7 + (anchor_y - box[1]) * scale, 2),
                 bodyH=round((anchor_y - box[1]) * scale, 2), facing=1)
    return sheet


def build_wounded():
    raw = os.path.join(SRC, "wounded")
    damage = {}
    for base, (box, count) in WOUNDED_FRAMES.items():
        damage[base] = []
        for hit in range(1, count + 1):
            name = f"{base}-dmg{hit}"
            if base in SKELETON_BASES:
                sheet = skeleton_sheet(raw, name, SKELETON_BASES[base], box)
            else:
                sheet = frost_bot_sheet(raw, name, box)
            damage[base].append(sheet)
    return damage


def build_alps():
    raw = os.path.join(SRC, "alps")
    paintings = []
    for i, room in enumerate(room_paintings(raw, "alps-cave"), 1):
        # Connect the stone shelf across rooms 4 and 5. Trim the short
        # return face at the left of room 5, then align the shelf heights
        # while preserving the snow floor and the cave ceiling.
        if i == 5:
            room = room.resize(room.size, Image.Resampling.LANCZOS, box=(28, 0, 960, 540))
        if i in (4, 5):
            shelf = 369 if i == 4 else 350
            anchors = [(0, 0), (280, 280), (shelf, 357), (431, 431), (540, 540)]
            mesh = [((0, y, 960, end), (0, a, 0, b, 960, b, 960, a))
                    for (a, y), (b, end) in zip(anchors, anchors[1:])]
            room = room.transform(room.size, Image.Transform.MESH, mesh, Image.Resampling.BICUBIC)
        paintings.append(np.array(room, dtype=np.float32))
    return save_room_backgrounds("alps-cave", paintings), door_sprite(raw, "stairs-up"), frost_bot_sheet(raw)


def align_room_edges(room, left, right):
    # Vertical shifts are in world pixels. Keep the ceiling and bottom
    # anchored, and ease the shift away from the bank at either edge.
    x = np.arange(960)
    y = np.arange(540)[:, None]
    ramp = np.clip((170 - x) / 80, 0, 1)
    weight = ramp ** 2 * (3 - 2 * ramp)
    vertical = np.minimum(y / 140, (539 - y) / 54).clip(0, 1)
    shift = left * weight + right * weight[::-1]
    source_y = np.clip(y - shift * (540 / 576) * vertical, 0, 539)
    low = source_y.astype(int)
    mix = (source_y - low)[..., None]
    pixels = np.array(room, dtype=np.float32)
    return pixels[low, x] * (1 - mix) + pixels[np.minimum(low + 1, 539), x] * mix


def build_mountain_trails():
    # Original and aligned trail heights in the game's 1024 x 576 coordinates.
    # Ease the shift into each bank without bending the bridge decks.
    joins = [
        (184, 188, 186), (186, 138, 164), (304, 330, 316),
        (349, 347, 348), (348, 351, 350), (456, 460, 458),
        (496, 457, 475), (459, 460, 460), (478, 470, 474),
        (259, 253, 256), (213, 217, 215),
    ]
    prefixes = ("alps-heights", "gaul-pass")
    rooms = [room for prefix in prefixes for room in room_paintings(os.path.join(SRC, prefix), prefix)]
    paintings = []
    for i, room in enumerate(rooms):
        left = right = 0
        if i:
            _, original, target = joins[i - 1]
            left = target - original
        if i < len(joins):
            original, _, target = joins[i]
            right = target - original
        paintings.append(align_room_edges(room, left, right))

    match_room_seams(paintings[5:7])
    return {
        **save_room_backgrounds("alps-heights", paintings[:6]),
        **save_room_backgrounds("gaul-pass", paintings[6:]),
    }


EGYPT_SURFACE = ("alexandria", "desert", "pyramids")
EGYPT_DEPTHS = ("pyramid-d1", "pyramid-d2", "pyramid-d3")
EGYPT_DOORS = {"ship": "ship-doorway", "pyramid-entrance": "pyramid-entrance",
               "stairs-down-sand": "stairs-down-sand"}


def build_egypt():
    raw = os.path.join(SRC, "egypt")
    paintings = {}
    for prefix in (*EGYPT_SURFACE, *EGYPT_DEPTHS):
        paintings[prefix] = []
        for i, room in enumerate(room_paintings(raw, prefix), 1):
            if (prefix, i) == ("desert", 6):
                # The foreground bank begins inboard of the crop. Bring it
                # to the edge to meet the bank from the previous screen.
                room = room.resize(room.size, Image.Resampling.LANCZOS, box=(73, 0, 960, 540))
            if (prefix, i) in (("alexandria", 4), ("pyramid-d2", 3)):
                # Align the library bridge exit and tomb entrance with the
                # adjoining bank, easing the shift out before the first gap.
                left, right = (0, 16) if prefix == "alexandria" else (20, 0)
                pixels = align_room_edges(room, left, right)
            else:
                pixels = np.array(room, dtype=np.float32)
            paintings[prefix].append(pixels)
    for west, east in zip(EGYPT_SURFACE, EGYPT_SURFACE[1:]):
        match_room_seams([paintings[west][-1], paintings[east][0]])

    backgrounds = {}
    for prefix, rooms in paintings.items():
        backgrounds.update(save_room_backgrounds(prefix, rooms))

    doors = {kind: door_sprite(raw, kind, name) for kind, name in EGYPT_DOORS.items()}
    with Image.open(os.path.join(raw, "scarab-bot-raw.png")) as source:
        beetle = source.crop(alpha_bbox(source))
    beetle.thumbnail((160, 160), Image.Resampling.LANCZOS)
    beetle.save(os.path.join(OUT, "scarab-bot.webp"), quality=88, alpha_quality=100, method=6)
    scarab = {"src": "./assets/scarab-bot.webp", "w": beetle.width, "h": beetle.height}
    return backgrounds, doors, scarab


CARTHAGE_FLOORS = (398, 410, 388, 420, 399)


def build_north_africa():
    paintings = []
    for i, floor in enumerate(CARTHAGE_FLOORS, 1):
        name = os.path.join(SRC, "northafrica", f"carthage-{i}-raw.jpg")
        with Image.open(name) as source:
            room = source.convert("RGB").resize((960, 540), Image.Resampling.LANCZOS)
        # Align the foreground walkway at y=405 (world y=432).
        # Leave the skyline and the base of the foreground wall in place.
        anchors = [(0, 0), (260, 260), (floor, 405), (500, 500), (540, 540)]
        mesh = [((0, y, 960, end), (0, a, 0, b, 960, b, 960, a))
                for (a, y), (b, end) in zip(anchors, anchors[1:])]
        room = room.transform(room.size, Image.Transform.MESH, mesh, Image.Resampling.BICUBIC)
        paintings.append(np.array(room, dtype=np.float32))
    return save_room_backgrounds("carthage", paintings)


# Original east and west floor heights, followed by the shared height at
# each join, in the same world coordinates as the collision in screens.js.
RHINE_JOINS = ((454, 380, 417), (380, 433, 407), (433, 390, 412), (390, 451, 421))


def build_rhine():
    paintings = []
    for i in range(len(RHINE_JOINS) + 1):
        name = os.path.join(SRC, "rhine", f"forest-{i + 1}-raw.jpg")
        with Image.open(name) as source:
            room = source.convert("RGB").resize((960, 540), Image.Resampling.LANCZOS)
        left = right = 0
        if i:
            _, original, target = RHINE_JOINS[i - 1]
            left = target - original
        if i < len(RHINE_JOINS):
            original, _, target = RHINE_JOINS[i]
            right = target - original
        paintings.append(align_room_edges(room, left, right))
    return save_room_backgrounds("rhine", paintings)


COAST_REGIONS = ("gaul-coast", "britain-coast", "hadrians-wall")
# Left and right edge corrections in world pixels, measured at the walkable lip.
COAST_EDGE_SHIFTS = (
    ((0, -4), (9, 8), (-2, 0), (0, 4), (-3, 0)),
    ((0, -1), (-1, 1), (-1, 0), (-1, 1), (1, -1)),
    ((-6, -1), (1, 1), (0, 2), (-1, 0), (1, 0)),
)
COAST_SPRITES = ("gaul-coast-bot", "britain-bot", "wall-bot")
MONSTER_SPRITES = ("mummy-bot", "mummy-bot-dmg1", "mummy-bot-dmg2",
                   "scarab-bot-dmg1", "rhine-bot")
GEN4_SPRITES = {
    "armor-pickup": 144, "shield-heart-icon": 96, "merchant-bot": 256,
    "roman-general-v2": 192, "roman-soldier": 192,
}


def build_coast_backgrounds():
    regions = []
    for prefix, shifts in zip(COAST_REGIONS, COAST_EDGE_SHIFTS):
        paintings = []
        for i, (left, right) in enumerate(shifts, 1):
            with Image.open(os.path.join(SRC, "coasts", f"{prefix}-{i}-raw.jpg")) as source:
                room = source.convert("RGB").resize((960, 540), Image.Resampling.LANCZOS)
            paintings.append(align_room_edges(room, left, right))
        regions.append(paintings)
    match_room_seams([regions[1][-1], regions[2][0]])
    backgrounds = {}
    for prefix, paintings in zip(COAST_REGIONS, regions):
        backgrounds.update(save_room_backgrounds(prefix, paintings))
    return backgrounds


def coast_sprite(group, name):
    with Image.open(os.path.join(SRC, group, f"{name}-raw.png")) as source:
        box = alpha_bbox(source)
        sprite = source.crop(box)
    # Tight crops register both scarabs to the same feet, centre and size.
    if name == "scarab-bot-dmg1":
        sprite = sprite.resize((143, 160), Image.Resampling.LANCZOS)
    elif name.startswith("mummy-bot"):
        # Keep the eyes, helmet and body base at the same scale on all three
        # poses. The loose bandages on the last pose extend past that anchor.
        sprite = sprite.resize(tuple(round(n * 160 / 950) for n in sprite.size),
                               Image.Resampling.LANCZOS)
    else:
        size = GEN4_SPRITES.get(name, {"coastal-ship": 440, "nemesis-northman": 224}.get(name, 192))
        sprite.thumbnail((size, size), Image.Resampling.LANCZOS)
    filename = f"{name}.webp"
    sprite.save(os.path.join(OUT, filename), quality=88, alpha_quality=100, method=6)
    meta = {"src": f"./assets/{filename}", "w": sprite.width, "h": sprite.height}
    if name.startswith("mummy-bot"):
        meta.update(anchorX=round((604 - box[0]) * 160 / 950, 2),
                    anchorY=round((1107 - box[1]) * 160 / 950, 2), bodyH=160)
    return meta


GEN5_BOTS = ("pict-lands-bot", "barrow-wight-bot", "barrow-guardian-bot",
             "highlands-bot", "mountain-bot", "north-coast-bot", "nemesis-northman")
GEN5_DOORS = ("pict-chief",)
GEN5_EQUIPMENT = ("pict-villager", "magic-sword", "pyramid-armor", "coastal-ship")
GEN5_REGIONS = {
    "pict-lands": ((-10, 0), (1, -1), (1, 0), (0, -1), (1, 0)),
    "highlands": ((0, 1), (1, 0), (0, 1), (1, 0), (0, 1)),
    "mountains": ((-2, 0), (0, -1), (1, 0), (0, 1), (1, 0)),
    "north-coast": ((1, 0), (0, -1), (1, 0), (0, 0), (1, 0)),
    "pict-village": ((0, 0), (0, -1), (1, 0)),
    "burial-mounds-1": ((0, 0), (1, 0), (0, 0)),
    "burial-mounds-2": ((0, 0), (0, 0), (0, 0)),
    "burial-mounds-3": ((0, -1), (1, 0), (0, 0)),
}


def build_gen5_backgrounds():
    regions = {}
    for prefix, shifts in GEN5_REGIONS.items():
        paintings = []
        for i, (left, right) in enumerate(shifts, 1):
            with Image.open(os.path.join(SRC, "gen5", f"{prefix}-{i}-raw.jpg")) as source:
                room = source.convert("RGB").resize((960, 540), Image.Resampling.LANCZOS)
            paintings.append(align_room_edges(room, left, right))
        regions[prefix] = paintings
    road = ("pict-lands", "highlands", "mountains", "north-coast")
    for west, east in zip(road, road[1:]):
        match_room_seams([regions[west][-1], regions[east][0]])
    backgrounds = {}
    for prefix, paintings in regions.items():
        backgrounds.update(save_room_backgrounds(prefix, paintings))
    return backgrounds


GEN7_BACKGROUNDS = {
    "slave-ship": ("dungeon", (4, 5, 6)),
    "emerita-arena": ("alexandria", (3,)),
    "arena-cells-1": ("burial-mounds-1", (1, 2, 3)),
    "arena-cells-2": ("burial-mounds-3", (1, 2, 3)),
    "emerita": ("alexandria", (2, 3, 4, 5, 6)),
    "iter-emerita": ("highlands", (1, 2, 3, 4, 5)),
    "pyrenaei": ("gaul-pass", (1, 2, 3, 4, 5)),
}
GEN7_SPRITES = {
    "bots": {
        "arena-champion": "nemesis-northman",
        "gladiator-bot": "city-guard-bot",
        "ship-rat-bot": "cistern-rat-bot",
        "meseta-bot": "highlands-bot",
        "pyrenees-bot": "mountain-bot",
    },
    "equipment": {"rudis": "magic-sword"},
}
GEN8_BACKGROUNDS = {
    "treverorum": ("alexandria", (2, 3, 4, 5, 6)),
    "limes-rhine": ("rhine", (2, 4, 5)),
    "silva-hercynia": ("pict-lands", (1, 2, 3, 4, 5)),
    "teutoburg": ("rhine", (1, 2, 3, 4, 5)),
    "hillfort": ("hadrians-wall", (1, 2, 3, 4, 5)),
    "hillfort-pits-1": ("burial-mounds-2", (1, 2, 3)),
    "hillfort-pits-2": ("burial-mounds-3", (1, 2, 3)),
    "villa": ("pict-village", (1, 2, 3)),
}
GEN8_SPRITES = {
    "bots": {
        "alamanni-warrior-bot": "mountain-bot",
        "forest-bot": "pict-lands-bot",
        "marsh-bot": "wilderness-bot",
        "hillfort-guard-bot": "wall-bot",
        "king-gibuld": "nemesis-northman",
    },
    "equipment": {"kid-son": "pict-villager", "kid-daughter": "pict-villager", "villa-supper": None},
}


GEN9_BACKGROUNDS = {
    "sibyl-cave-1": ("burial-mounds-1", (1, 2, 3)),
    "sibyl-cave-2": ("burial-mounds-2", (1, 2, 3)),
    "mine-1": ("burial-mounds-2", (1, 2, 3)),
    "mine-2": ("burial-mounds-3", (1, 2, 3)),
    "fabrica": ("alexandria", (2,)),
}
GEN9_SPRITES = {
    "doors": {
        "sibyl-npc": "pict-villager",
        "smith-npc": "merchant-bot",
        "signifer-npc": "roman-soldier",
    },
    "bots": {
        "sibyl-cave-bot": "barrow-wight-bot",
        "mine-bot": "barrow-guardian-bot",
    },
    "equipment": {
        "ability-bow": None,
        "ability-ward": "shield-heart-icon",
        "ability-draught": "heart",
        "ability-fleet-foot": "magic-sword",
        "ability-standard": "door-sign",
        "gilded-lorica": "lorica-x-fretensis",
        "iron-ore": "armor-pickup",
        "legion-standard": "door-sign",
    },
}


def build_placeholder_set(manifest, generation, backgrounds, sprite_groups):
    raw = os.path.join(SRC, generation)
    placeholders = manifest.setdefault("placeholderAssets", {})
    for region, (source, rooms) in backgrounds.items():
        for i, room in enumerate(rooms, 1):
            name = f"{region}-{i}"
            placeholders.pop(name, None)
            original = f"{source}-{room}"
            target = os.path.join(OUT, f"{name}.webp")
            jpg = os.path.join(raw, f"{name}-raw.jpg")
            png = os.path.join(raw, f"{name}-raw.png")
            if os.path.isfile(jpg) or os.path.isfile(png):
                with Image.open(jpg if os.path.isfile(jpg) else png) as image:
                    image.convert("RGB").resize((960, 540), Image.Resampling.LANCZOS).save(
                        target, quality=82, method=6)
            else:
                placeholders[name] = original
                donor = os.path.join(OUT, f"{original}.webp")
                with Image.open(donor) as image:
                    if image.size != (960, 540):
                        image.convert("RGB").resize((960, 540), Image.Resampling.LANCZOS).save(
                            target, quality=82, method=6)
                    else:
                        shutil.copyfile(donor, target)
            manifest["backgrounds"][name] = {"image": f"./assets/{name}.webp"}
    for group, sprites in sprite_groups.items():
        for name, original in sprites.items():
            placeholders.pop(name, None)
            if original and not os.path.isfile(os.path.join(raw, f"{name}-raw.png")):
                placeholders[name] = original
                source = os.path.join(OUT, f"{original}.webp")
                target = os.path.join(OUT, f"{name}.webp")
                meta = next((assets[original] for assets in
                             (manifest["bots"], manifest["equipment"], manifest["doors"]) if original in assets), None)
                if meta is not None:
                    shutil.copyfile(source, target)
                    manifest[group][name] = {**meta, "src": f"./assets/{name}.webp"}
                else:
                    with Image.open(source) as image:
                        image = image.convert("RGBA")
                        image.save(target, quality=88, alpha_quality=100, method=6)
                        manifest[group][name] = {"src": f"./assets/{name}.webp", "w": image.width, "h": image.height}
            else:
                manifest[group][name] = coast_sprite(generation, name)


GEN6_BACKGROUNDS = {
    "caesarea": ("carthage", (1, 2, 3, 4, 5)),
    "judaean-hills": ("highlands", (1, 2, 3, 4, 5)),
    "hierosolyma": ("gaul-coast", (1, 2, 3, 4, 5)),
    "praetorium-prison-1": ("burial-mounds-1", (1, 2, 3)),
    "praetorium-prison-2": ("burial-mounds-3", (1, 2, 3)),
    "wilderness": ("desert", (1, 2, 3, 4, 5)),
    "masada-1": ("pyramid-d1", (1, 2, 3)),
    "masada-2": ("pyramid-d2", (1, 2, 3)),
}
GEN6_SPRITES = {
    "doors": {"zenon-trader": None, "vandal-slaver": "pict-villager"},
    "bots": dict.fromkeys(("caesarea-bot", "judaean-hills-bot", "city-guard-bot",
                           "prison-bot", "cistern-rat-bot", "wilderness-bot")) |
            {"masada-bot": "barrow-guardian-bot"},
    "equipment": {"lorica-x-fretensis": "pyramid-armor"},
}


def build_gen6(manifest):
    raw = os.path.join(SRC, "gen6")
    placeholders = manifest.setdefault("placeholderAssets", {})
    for region, (source, rooms) in GEN6_BACKGROUNDS.items():
        paintings = {}
        for i, room in enumerate(rooms, 1):
            name = f"{region}-{i}"
            original = f"{source}-{room}"
            target = os.path.join(OUT, f"{name}.webp")
            jpg = os.path.join(raw, f"{name}-raw.jpg")
            png = os.path.join(raw, f"{name}-raw.png")
            if os.path.isfile(jpg) or os.path.isfile(png):
                with Image.open(jpg if os.path.isfile(jpg) else png) as image:
                    painting = image.convert("RGB").resize((960, 540), Image.Resampling.LANCZOS)
                    paintings[i] = np.array(painting, dtype=np.float32)
                placeholders.pop(name, None)
            elif name in placeholders or name not in manifest["backgrounds"] or not os.path.isfile(target):
                placeholders[name] = original
                donor = os.path.join(OUT, f"{original}.webp")
                with Image.open(donor) as image:
                    if image.size != (960, 540):
                        image.convert("RGB").resize((960, 540), Image.Resampling.LANCZOS).save(
                            target, quality=82, method=6)
                    else:
                        shutil.copyfile(donor, target)
            manifest["backgrounds"][name] = {"image": f"./assets/{name}.webp"}
        # Rooms within a region slide together. Region and floor changes fade.
        for i in paintings:
            if i + 1 in paintings:
                match_room_seams([paintings[i], paintings[i + 1]])
        for i, painting in paintings.items():
            name = f"{region}-{i}"
            manifest["backgrounds"][name] = save_room_background(name, painting)
    for group, sprites in GEN6_SPRITES.items():
        for name, original in sprites.items():
            target = os.path.join(OUT, f"{name}.webp")
            if os.path.isfile(os.path.join(raw, f"{name}-raw.png")):
                manifest[group][name] = coast_sprite("gen6", name)
                placeholders.pop(name, None)
            elif original and (name in placeholders or name not in manifest[group] or not os.path.isfile(target)):
                placeholders[name] = original
                shutil.copyfile(os.path.join(OUT, f"{original}.webp"), os.path.join(OUT, f"{name}.webp"))
                meta = next(assets[original] for assets in
                            (manifest["bots"], manifest["equipment"], manifest["doors"]) if original in assets)
                manifest[group][name] = {**meta, "src": f"./assets/{name}.webp"}
            elif name not in manifest[group] or not os.path.isfile(target):
                manifest[group][name] = coast_sprite("gen6", name)


def magic_blade_sheet(meta):
    # The steel blade is near-neutral RGB. Bronze, skin and the eyes fall
    # outside this mask. Keep the existing poses and anchors for every clip.
    name = os.path.basename(meta["src"])
    with Image.open(os.path.join(OUT, name)) as source:
        sheet = source.convert("RGBA")
    for i in range(meta["count"]):
        x = i % meta["cols"] * meta["cellW"] + meta["pad"]
        y = i // meta["cols"] * meta["cellH"] + meta["pad"]
        box = (x, y, x + meta["w"], y + meta["h"])
        pose = np.array(sheet.crop(box))
        r, g, b, alpha = np.moveaxis(pose.astype(np.float32), -1, 0)
        intensity = np.clip((b - 53) / 28, 0, 1)
        neutral = np.clip((28 - (r - b)) / 15, 0, 1) * np.clip((21 - (g - b)) / 13, 0, 1)
        blade = (intensity * neutral * (alpha / 255))
        cyan = np.stack([b * .53, b * .54 + 115, b * .33 + 171], axis=-1).clip(0, 255)
        pose[..., :3] = pose[..., :3] * (1 - blade[..., None]) + cyan * blade[..., None]
        glow = Image.new("RGBA", (meta["w"], meta["h"]), "#35c9ff")
        glow.putalpha(Image.fromarray(np.uint8(blade * 190)).filter(ImageFilter.GaussianBlur(4)))
        glow.alpha_composite(Image.fromarray(pose))
        sheet.paste(glow, box[:2])
    filename = f"magic-{name}"
    sheet.save(os.path.join(OUT, filename), quality=86, alpha_quality=100, method=6)
    return f"./assets/{filename}"


def human(n):
    return f"{n / 1024:,.0f} KB" if n < 1024 * 1024 else f"{n / 1048576:,.2f} MB"


def main():
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--levels", action="store_true", help="only build surface level art")
    mode.add_argument("--dungeon", action="store_true", help="only build dungeon rooms, stairs and skeletons")
    mode.add_argument("--dungeon-depths", action="store_true", help="only build the deeper dungeon rooms")
    mode.add_argument("--alps", action="store_true", help="only build Alpine caves, stairs and frost bot")
    mode.add_argument("--mountain-trails", action="store_true", help="only build Alpine Heights and Gaul pass art")
    mode.add_argument("--egypt", action="store_true", help="only build Egypt backgrounds and sprites")
    mode.add_argument("--north-africa", action="store_true", help="only build Carthage backgrounds")
    mode.add_argument("--rhine", action="store_true", help="only build Rhine frontier backgrounds")
    mode.add_argument("--coasts", action="store_true", help="only build coast and Wall art and replacement monsters")
    mode.add_argument("--gen4", action="store_true", help="only build armor, shield, merchant and Roman NPC art")
    mode.add_argument("--gen5", action="store_true", help="only build the northern lands and quest art")
    mode.add_argument("--gen6", action="store_true", help="only build Judaea art and placeholders")
    mode.add_argument("--gen7", action="store_true", help="only build Hispania art and placeholders")
    mode.add_argument("--gen8", action="store_true", help="only build Germania art and placeholders")
    mode.add_argument("--gen11", action="store_true", help="build the deeper Roman tombs and Ostia approaches")
    mode.add_argument("--terrain-redesign", action="store_true", help="only build the revised terrain paintings")
    mode.add_argument("--gen10", action="store_true", help="only build the terrain revision and lower Roman vaults")
    mode.add_argument("--gen9", action="store_true", help="only build ability and side quest art and placeholders")
    mode.add_argument("--wounded", action="store_true", help="only build wounded enemy sheets")
    mode.add_argument("--hearts", action="store_true", help="only build collectible heart art and sound")
    mode.add_argument("--coins", action="store_true", help="only draw and optimize the Roman coin sheet")
    mode.add_argument("--idle", action="store_true", help="only build player idle animations")
    mode.add_argument("--sounds", action="store_true", help="only copy sword swipe sounds")
    args = parser.parse_args()
    full_build = not any(vars(args).values())
    os.makedirs(OUT, exist_ok=True)
    if not full_build:
        with open(MANIFEST) as f:
            manifest = json.loads(f.read().split("export default ", 1)[1].strip().removesuffix(";"))
    else:
        manifest = {"background": background()}
        manifest["idle"], manifest["attack"] = character_sheets()
        manifest["heart"] = hearts()
        manifest["heartLose"] = heart_lose()
    if full_build or args.coins:
        manifest["coin"] = save_sheet(coin_frames(), "coin.webp", cols=5, quality=82)
        manifest["coin"]["fps"] = COIN_FPS
    if full_build or args.hearts:
        manifest["floatingHeart"] = collectible_heart()
        manifest["gainLife"] = gain_life_sound()
    if full_build or args.levels:
        from build_levels import build_levels
        for group, assets in build_levels().items():
            manifest.setdefault(group, {}).update(assets)
    if full_build or args.dungeon:
        backgrounds, stairs, skeletons = build_dungeon()
        manifest["backgrounds"].update(backgrounds)
        manifest["doors"]["stairs-down"] = stairs
        manifest.pop("skeleton", None)  # discard the old manifest entry on a partial rebuild
        manifest["skeletons"] = skeletons
    if full_build or args.dungeon_depths:
        manifest["backgrounds"].update(build_dungeon_depths())
    if full_build or args.alps:
        backgrounds, stairs, frost_bot = build_alps()
        manifest["backgrounds"].update(backgrounds)
        manifest["doors"]["stairs-up"] = stairs
        manifest["frostBot"] = frost_bot
    if full_build or args.mountain_trails:
        manifest["backgrounds"].update(build_mountain_trails())
    if full_build or args.egypt:
        backgrounds, doors, scarab = build_egypt()
        manifest["backgrounds"].update(backgrounds)
        manifest["doors"].update(doors)
        manifest["scarabBot"] = scarab
    if full_build or args.north_africa:
        manifest["backgrounds"].update(build_north_africa())
    if full_build or args.rhine:
        manifest["backgrounds"].update(build_rhine())
    if full_build or args.wounded:
        manifest.setdefault("enemyDamage", {}).update(build_wounded())
    if full_build or args.coasts:
        manifest["backgrounds"].update(build_coast_backgrounds())
        bots = {name: coast_sprite("coasts", name) for name in COAST_SPRITES}
        bots.update({name: coast_sprite("monsters", name) for name in MONSTER_SPRITES})
        manifest.setdefault("enemyDamage", {}).update({
            "mummy-bot": [bots["mummy-bot-dmg1"], bots["mummy-bot-dmg2"]],
            "scarab-bot": [bots["scarab-bot-dmg1"]],
        })
        manifest.setdefault("bots", {}).update({name: bots[name] for name in
                            ("mummy-bot", "rhine-bot", "gaul-coast-bot", "britain-bot", "wall-bot")})
    if full_build or args.gen4:
        sprites = {name: coast_sprite("gen4", name) for name in GEN4_SPRITES}
        manifest["doors"].pop("roman-general", None)
        manifest["doors"].update({name: sprites.pop(name) for name in ("merchant-bot", "roman-general-v2")})
        manifest.setdefault("equipment", {}).update(sprites)
    if full_build or args.sounds:
        swipe_names = sword_swipe_sounds()
        manifest["swordSwipes"] = ["./assets/" + name for name in swipe_names]
    if full_build or args.idle:
        manifest["idleAnimations"] = idle_animations(manifest["idle"])
    if full_build or args.gen5:
        manifest["backgrounds"].update(build_gen5_backgrounds())
        for group, names in (("bots", GEN5_BOTS), ("doors", GEN5_DOORS), ("equipment", GEN5_EQUIPMENT)):
            manifest[group].update({name: coast_sprite("gen5", name) for name in names})
    if full_build or args.gen6:
        build_gen6(manifest)
    if full_build or args.gen7:
        build_placeholder_set(manifest, "gen7", GEN7_BACKGROUNDS, GEN7_SPRITES)
    if full_build or args.gen8:
        build_placeholder_set(manifest, "gen8", GEN8_BACKGROUNDS, GEN8_SPRITES)
    if full_build or args.gen9:
        build_placeholder_set(manifest, "gen9", GEN9_BACKGROUNDS, GEN9_SPRITES)
    if full_build or args.gen10:
        names = ["wilderness-3", "hillfort-pits-1-2", "iter-emerita-4", "hierosolyma-3",
                 "masada-1-2", "arena-cells-1-2", "sibyl-cave-1-2", "mine-1-2", "pyramid-d1-2", "pyramids-5"]
        names.extend(f"{region}-{i}" for region in ("aqueduct", "vault") for i in range(1, 7))
        for name in names:
            with Image.open(os.path.join(SRC, "gen10", f"{name}-raw.png")) as image:
                painting = image.convert("RGB").resize((960, 540), Image.Resampling.LANCZOS)
                manifest["backgrounds"][name] = save_room_background(name, np.asarray(painting))
        manifest["equipment"]["ability-dash"] = coast_sprite("gen10", "ability-dash")
    if full_build or args.gen11:
        names = ["docks-cranes", "vault-6", "aqueduct-6", "alps-heights-1", "alps-heights-3", "dungeon2-2"]
        names.extend(f"pict-lands-{i}" for i in range(1, 6))
        names.extend(f"{region}-{i}" for region in ("ossuary", "chasm", "armor-cave", "ice-gallery", "legion-forge") for i in range(1, 7))
        for name in names:
            with Image.open(os.path.join(SRC, "gen11", f"{name}-raw.png")) as image:
                painting = image.convert("RGB").resize((960, 540), Image.Resampling.LANCZOS)
                manifest["backgrounds"][name] = save_room_background(name, np.asarray(painting))
    redesign_prefixes = ()
    if args.coasts:
        redesign_prefixes += ("britain-coast-", "hadrians-wall-")
    if args.gen5:
        redesign_prefixes += ("highlands-", "pict-lands-", "north-coast-")
    if args.gen6:
        redesign_prefixes += ("praetorium-prison-1-",)
    if args.gen8:
        redesign_prefixes += ("treverorum-", "limes-rhine-", "teutoburg-")
    if args.gen11:
        redesign_prefixes += ("pict-lands-",)
    redesign_names = TERRAIN_REDESIGN if full_build or args.terrain_redesign else (
        name for name in TERRAIN_REDESIGN if name.startswith(redesign_prefixes))
    build_terrain_redesign(manifest, redesign_names, required=args.terrain_redesign)
    for name, neighbor in NEIGHBOR_BORDER_REPAIRS.items():
        if name in redesign_names:
            repair_neighbor_border(neighbor)
    if full_build or args.gen5 or (args.idle and "magicBlade" in manifest):
        manifest["magicBlade"] = {
            "idle": magic_blade_sheet(manifest["idle"]),
            "attack": magic_blade_sheet(manifest["attack"]),
            "idleAnimations": [magic_blade_sheet(clip) for clip in manifest["idleAnimations"]],
        }
    manifest["titleMusic"] = "./assets/sounds/the-aqueduct.mp3"
    with open(MANIFEST, "w") as f:
        f.write("// Generated by scripts/optimize-assets. Do not edit by hand.\n")
        f.write("export default " + json.dumps(manifest, indent=2) + ";\n")

    if args.levels or args.gen4 or args.gen5 or args.gen6 or args.gen7 or args.gen8 or args.gen9 or args.gen10 or args.gen11 or args.terrain_redesign:
        return

    if full_build or args.coins:
        print(f"Generated coin.webp ({human(os.path.getsize(os.path.join(OUT, 'coin.webp')))})")
    if args.coins:
        return

    pairs = []
    if full_build or args.dungeon:
        pairs += [(f"dungeon/dungeon-{i}-raw.png", [f"dungeon-{i}.webp"]) for i in range(1, 7)]
        pairs.append(("dungeon/stairs-down-raw.png", ["door-stairs-down.webp"]))
        pairs += [(f"dungeon/{name}-raw.png", [f"{name}.webp"]) for name in SKELETON_BASES]
    if full_build or args.dungeon_depths:
        pairs += [(f"dungeon-depths/{name}-raw.png", [f"{name}.webp"])
                  for name in (f"dungeon{depth}-{i}" for depth in (2, 3) for i in range(1, 7))]
    if full_build or args.alps:
        pairs += [(f"alps/alps-cave-{i}-raw.png", [f"alps-cave-{i}.webp"]) for i in range(1, 7)]
        pairs += [("alps/stairs-up-raw.png", ["door-stairs-up.webp"]), ("alps/frost-bot-raw.png", ["frost-bot.webp"])]
    if full_build or args.mountain_trails:
        pairs += [(f"{prefix}/{prefix}-{i}-raw.png", [f"{prefix}-{i}.webp"])
                  for prefix in ("alps-heights", "gaul-pass") for i in range(1, 7)]
    if full_build or args.egypt:
        pairs += [(f"egypt/{prefix}-{i}-raw.png", [f"{prefix}-{i}.webp"])
                  for prefix in (*EGYPT_SURFACE, *EGYPT_DEPTHS) for i in range(1, 7)]
        pairs += [(f"egypt/{name}-raw.png", [f"door-{kind}.webp"]) for kind, name in EGYPT_DOORS.items()]
        pairs.append(("egypt/scarab-bot-raw.png", ["scarab-bot.webp"]))
    if full_build or args.north_africa:
        pairs += [(f"northafrica/carthage-{i}-raw.jpg", [f"carthage-{i}.webp"])
                  for i in range(1, len(CARTHAGE_FLOORS) + 1)]
    if full_build or args.rhine:
        pairs += [(f"rhine/forest-{i}-raw.jpg", [f"rhine-{i}.webp"])
                  for i in range(1, len(RHINE_JOINS) + 2)]
    if full_build or args.coasts:
        pairs += [(f"coasts/{prefix}-{i}-raw.jpg", [f"{prefix}-{i}.webp"])
                  for prefix in COAST_REGIONS for i in range(1, 6)]
        pairs += [(f"{group}/{name}-raw.png", [f"{name}.webp"])
                  for group, names in (("coasts", COAST_SPRITES), ("monsters", MONSTER_SPRITES))
                  for name in names]
    if full_build or args.wounded:
        pairs += [(f"wounded/{base}-dmg{hit}-raw.png", [f"{base}-dmg{hit}.webp"])
                  for base, (_, count) in WOUNDED_FRAMES.items() for hit in range(1, count + 1)]
    if full_build:
        pairs.extend([("bg-nohearts.gif", ["bg.mp4", "bg.webp"]), ("char2.gif", ["idle.webp"]),
                      ("char1.gif", ["attack.webp"]),
                      ("heart.png", ["heart.webp"]), ("heart-lose.gif", ["heart-lose.webp"])])
    if full_build or args.hearts:
        pairs.extend([("hearts/floating-heart.gif", ["floating-heart.webp"]),
                      ("hearts/gain-life.wav", ["gain-life.mp3"])])
    if full_build or args.sounds:
        pairs += [(name, [name]) for name in swipe_names]
    if full_build or args.idle:
        pairs += [(f"idle/idle{i}.gif", [f"idle-{i}.webp"]) for i in range(1, 5)]
    print(f"{'source':25} {'original':>10}  ->  optimized")
    for src, outs in pairs:
        o = os.path.getsize(os.path.join(SRC, src))
        n = sum(os.path.getsize(os.path.join(OUT, x)) for x in outs)
        print(f"{src:25} {human(o):>10}  ->  {human(n):>8}  ({', '.join(outs)})")


if __name__ == "__main__":
    main()
