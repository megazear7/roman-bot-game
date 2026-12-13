"""Build level media from the supplied JPEGs. Run scripts/optimize-assets --levels."""
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image

from build_bg2 import (WORK_W, WORK_H, FPS, VIDEO_FILTER, FFMPEG, SRC, OUT, MP4_MAX_BYTES,
                       TONE_STRIP, AMBIENT_GAIN, ambient_mask, smooth_y, smoothstep, decode_rgb)

RAW = Path(SRC) / 'levels'
ASSETS = Path(OUT)
SIZE = WORK_W, WORK_H
OVERLAP, FADE = 24, 160


def pixels(image):
    return np.asarray(image.convert('RGB'), dtype=np.float32)


def rgb(values):
    return np.clip(np.rint(values), 0, 255).astype(np.uint8)


def painting(name):
    image = Image.open(RAW / f'{name}-raw.jpg')
    # The fork's road starts 32 px below the first terrace. Lift the road
    # without moving the top of the wall that continues onto fields-3.
    if name == 'fields-2':
        anchors = [(0, 0), (294, 294), (440, 408), (490, 458), (540, 540)]
        mesh = [((0, y, WORK_W, end), (0, a, 0, b, WORK_W, b, WORK_W, a))
                for (a, y), (b, end) in zip(anchors, anchors[1:])]
        fork = pixels(image.resize(SIZE, Image.Resampling.LANCZOS)
                      .transform(SIZE, Image.Transform.MESH, mesh, Image.Resampling.BICUBIC))
        # Crop most of the unrelated high left wall. Keep enough of the
        # right terrace in view for the westbound landing and respawn.
        return pixels(Image.fromarray(rgb(fork[:, 180:])).resize(SIZE, Image.Resampling.LANCZOS))
    return pixels(image.resize(SIZE, Image.Resampling.LANCZOS))


def match_tone(left, new):
    # Local correction only: retain the painting's original lighting away from the join.
    a, b = left[:, -TONE_STRIP:], new[:, :TONE_STRIP]
    gain = np.clip(a.std((0, 1)) / b.std((0, 1)), .85, 1.25)
    offset = a.mean((0, 1)) - gain * b.mean((0, 1))
    weight = 1 - smoothstep(np.arange(WORK_W, dtype=np.float32) / 340)
    return new + (new * gain + offset - new) * weight[None, :, None]


def join(left, new, extension=None, name=None):
    # The first 24 columns overlap the previous screen, including its motion.
    result = new.copy()
    result[:, :OVERLAP] = left[:, -OVERLAP:]
    blend = result[:, OVERLAP:OVERLAP + FADE]
    x = np.arange(FADE, dtype=np.float32)[None, :, None]
    y = np.arange(WORK_H, dtype=np.float32)[:, None, None]
    weight = smoothstep(x / (FADE - 1))
    if extension is None:
        # Rome is already aligned down to the broken column. As for bg2,
        # fade a per-row colour correction. Limit streaks against the sky.
        delta = left[:, -2:].mean(1) - blend[:, :2].mean(1)
        correction = smooth_y(delta, 2)[:, None, :]
        # Carry sunset light across the blue sky up to the edge of the trunk.
        trunk = np.interp(y, [69, 112, 144, 172, 210], [0, 14, 22, 30, 38])
        sky = smoothstep((trunk - x + 7) / 12) * smoothstep((224 - y) / 25)
        extension = blend + correction * np.exp(-x / 7)
        warm = blend * .45 + smooth_y(left[:, -1], 3)[:, None, :] * .55
        warm += correction * .45
        extension += (warm - extension) * sky
    else:
        # Narrow the transition over silhouettes to avoid double exposures.
        # Pass under the farmhouse, but in front of the unrelated left wall.
        detail = smoothstep((405 - y) / 60)
        if name == 'fields-2':
            start = 32 + 26 * smoothstep((y - 145) / 60)
            silhouette = smoothstep((x - start) / 40)
        elif name == 'fields-3':
            silhouette = smoothstep(x / 37)
        else:
            detail *= smoothstep((y - 100) / 125)
            silhouette = smoothstep((x - 12) / 36)
        weight = weight + (silhouette - weight) * detail
    blend[:] = extension + (blend - extension) * weight
    return rgb(result)


def poster(name, values):
    path = ASSETS / f'{name}.webp'
    for quality in range(85, 59, -5):
        Image.fromarray(values).save(path, quality=quality, method=6)
        if path.stat().st_size <= 150 * 1024:
            break
    print(f'{name}.webp: {path.stat().st_size // 1024} KiB')
    return f'./assets/{path.name}'


def rome_painting():
    # Align the fork of the tree with the sunlit branch leaving bg2. Warp
    # just the first 48 px of canopy, leaving the aligned ledge untouched.
    source = Image.open(RAW / 'rome-3-raw.jpg')
    image = source.resize((WORK_W - OVERLAP, WORK_H), Image.Resampling.LANCZOS)
    anchors = [(0, 0), (48, 36), (66, 55), (112, 69), (155, 145), (225, 225)]
    mesh = [((0, y, 48, end), (0, a, 0, b, 48, end, 48, y))
            for (a, y), (b, end) in zip(anchors, anchors[1:])]
    image.paste(image.transform((48, 225), Image.Transform.MESH, mesh, Image.Resampling.BICUBIC))
    return np.pad(pixels(image), ((0, 0), (OVERLAP, 0), (0, 0)), mode='edge')


def rome():
    # Use the shipped loop's actual output frames, not the GIF's variable
    # delays. At 100/7 fps ffmpeg encoded 143 frames from 150 GIF frames.
    frames = decode_rgb(ASSETS / 'bg2.mp4')
    mean = frames.mean(axis=0, dtype=np.float32)
    raw = rome_painting()
    base = match_tone(mean, raw)
    mask = AMBIENT_GAIN * ambient_mask(base)[:, :, None]
    path = ASSETS / 'rome-3.mp4'
    for crf in range(24, 31, 2):
        cmd = [FFMPEG, '-hide_banner', '-loglevel', 'error', '-y',
               '-f', 'rawvideo', '-pixel_format', 'rgb24', '-video_size', f'{WORK_W}x{WORK_H}',
               '-framerate', FPS, '-i', 'pipe:0', '-vf', VIDEO_FILTER, '-c:v', 'libx264',
               '-preset', 'veryslow', '-crf', str(crf), '-g', '300', '-an', '-movflags', '+faststart', path]
        with subprocess.Popen(cmd, stdin=subprocess.PIPE) as encoder:
            for frame in frames:
                composite = join(frame.astype(np.float32), base + (frame - mean) * mask)
                encoder.stdin.write(composite.tobytes())
        if encoder.returncode:
            raise subprocess.CalledProcessError(encoder.returncode, cmd)
        if path.stat().st_size <= MP4_MAX_BYTES:
            break
    print(f'{path.name}: {path.stat().st_size // 1024} KiB (CRF {crf})')
    left = pixels(Image.open(ASSETS / 'bg2.webp'))
    still = join(left, match_tone(left, raw))
    return {'poster': poster('rome-3', still), 'video': f'./assets/{path.name}', 'overlap': OVERLAP}


def door(kind):
    raw = pixels(Image.open(RAW / f'door-{kind}-raw.jpg'))
    corners = [raw[y:y+16, x:x+16] for y in (0, len(raw)-16) for x in (0, raw.shape[1]-16)]
    key = np.median(np.stack(corners), axis=(0, 1, 2))
    # Warm stone, wood and foliage have little blue in excess of green.
    # Unmix partially covered pixels, then suppress JPEG chroma bleed.
    spill = (raw[:, :, 2] - raw[:, :, 1]) / (key[2] - key[1])
    alpha = 1 - smoothstep((spill + .04) / .86)
    color = (raw - key * (1 - alpha[:, :, None])) / np.maximum(.01, alpha[:, :, None])
    color[:, :, 2] = np.minimum(color[:, :, 2], color[:, :, 1] + 3)
    sprite = Image.fromarray(rgb(np.dstack([color, alpha * 255])))
    sprite = sprite.crop(sprite.getchannel('A').point(lambda a: 255 if a > 64 else 0).getbbox())
    # Two texture pixels per world unit at the 105-unit player scale.
    scale = 546 / sprite.width if kind == 'boat' else (358 if kind == 'gate' else 252) / sprite.height
    sprite = sprite.resize(tuple(round(n * scale) for n in sprite.size), Image.Resampling.LANCZOS)
    name = f'door-{kind}.webp'
    sprite.save(ASSETS / name, quality=90, alpha_quality=100, method=6)
    return {'src': f'./assets/{name}', 'w': sprite.width, 'h': sprite.height}


def stills():
    backgrounds = {}
    for level in ('fields', 'docks'):
        left = extension = None
        for i in range(1, 4):
            name = f'{level}-{i}'
            raw = painting(name)
            # Reserve the final 160 columns to continue the scene past the
            # boundary, so no part of the painting is reflected or repeated.
            if name == 'fields-2':
                # Widen only the outgoing wall, keeping the farm in proportion.
                wall = Image.fromarray(rgb(raw[:, 765:])).resize((195 + FADE, WORK_H), Image.Resampling.LANCZOS)
                raw = np.concatenate([raw[:, :765], pixels(wall)], axis=1)
            elif i < 3:
                raw = pixels(Image.fromarray(rgb(raw)).resize((WORK_W + FADE, WORK_H), Image.Resampling.LANCZOS))
            body = raw[:, :WORK_W]
            values = rgb(body) if i == 1 else join(left, match_tone(left, body), extension, name)
            extension = raw[:, WORK_W:]
            backgrounds[name] = {'image': poster(name, values)}
            if i > 1:
                backgrounds[name]['overlap'] = OVERLAP
            left = pixels(Image.open(ASSETS / f'{name}.webp'))
    return backgrounds


def build_levels():
    return {
        'backgrounds': {
            'screen-2': {'poster': './assets/bg2.webp', 'video': './assets/bg2.mp4'},
            'rome-3': rome(),
            **stills(),
        },
        'doors': {kind: door(kind) for kind in ('gate', 'sign', 'boat')},
    }
