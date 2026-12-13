"""Build docs/assets/bg2.mp4 / bg2.webp: the animated background of screen 2.

Screen 1 (docs/assets/bg.mp4) is a 150-frame loop of source-assets/bg-nohearts.gif
resized to 960x540 at 100/7 fps. Screen 2 continues it horizontally: source-assets/
bg2-raw.png is a still outpainting of screen 1's right edge; its columns 0..199
duplicate screen 1's columns 824..1023, so screen 2 content starts at raw column 200.

Method (never mirrors/reflects any content):
  1. Resize bg2-raw.png to 1024x576 (LANCZOS), crop columns 200..1023, warp
     horizontally with piecewise-linear interpolation (RAW_ANCHORS) to 1024 columns,
     then resize to the 960x540 working size.
  2. Tone match the warped image to screen 1's right-edge strip (per-channel
     mean/std, gain clipped to 0.85..1.25).
  3. Per frame: match screen 2's first columns to screen 1's last columns with a
     y-smoothed offset that fades out by x=80, so the animated edge continues
     across the join.
  4. Add a damped ambient residual (0.7x screen 1's per-pixel temporal deviation)
     masked by a fade-in and an edge mask, so the body picks up some motion.
  5. Encode with the same ffmpeg approach as scripts/optimize_assets.py background()
     (fps=100/7, scale=960:540 lanczos, hqdn3d, libx264 veryslow) at -crf 20,
     and write bg2.webp poster from frame 0.

Run: .venv/bin/python scripts/build_bg2.py
"""
import math
import os
import shutil
import subprocess
import sys

import numpy as np
from PIL import Image, ImageFilter, ImageSequence

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "source-assets")
OUT = os.path.join(ROOT, "docs", "assets")
REVIEW = os.path.join(SRC, "out")
FFMPEG = "ffmpeg"

# raw x -> screen-2 x anchors for the piecewise-linear horizontal warp.
# raw column 200 is the first column that comes after screen 1's last column.
RAW_ANCHORS = [(200.0, 0.0), (445.0, 330.0), (575.0, 450.0), (1024.0, 1024.0)]

WORK_W, WORK_H = 960, 540          # working size, same as bg.mp4
CROP_START = 200                    # first raw column of screen-2 content
TONE_STRIP = 120                    # columns used for tone matching
EDGE_COLS = 2                       # columns matched across the seam
EDGE_SIGMA = 3.0                    # gaussian smoothing of the seam offset (rows)
SEAM_FADE_X = 80                    # seam offset fades to 0 by this x (960 scale)
AMBIENT_GAIN = 0.7                  # strength of the ambient residual
AMBIENT_FADE_X = 120                # residual fades in over this x
EDGE_BLUR_SIGMA = 2.0               # blur for the gradient magnitude
EDGE_MAG_SCALE = 40.0               # gradient magnitude normaliser
N_FRAMES = 150                      # source GIF frames: 100 x 70 ms + 50 x 60 ms
FPS = "100/7"
VIDEO_FILTER = f"fps={FPS},scale={WORK_W}:{WORK_H}:flags=lanczos,hqdn3d=1.5:1.5:3:3,format=yuv420p"
DURATIONS = [0.070] * 100 + [0.060] * 50
MP4_MAX_BYTES = 650 * 1024
WEBP_MAX_BYTES = 150 * 1024


def gauss_kernel(sigma):
    r = max(1, int(math.ceil(sigma * 3)))
    x = np.arange(-r, r + 1, dtype=np.float64)
    k = np.exp(-0.5 * (x / sigma) ** 2)
    return k / k.sum()


def load_screen1():
    """Screen 1 frames as float32 (H, W, 3) at the 960x540 working size."""
    im = Image.open(os.path.join(SRC, "bg-nohearts.gif"))
    frames = [f.convert("RGB").resize((WORK_W, WORK_H), Image.LANCZOS)
              for f in ImageSequence.Iterator(im)]
    assert len(frames) == N_FRAMES, f"expected {N_FRAMES} frames, got {len(frames)}"
    return [np.asarray(f, dtype=np.float32) for f in frames]


def warp_columns(anchors):
    """Crop raw columns >= CROP_START and warp piecewise-linearly to WORK_W columns."""
    raw_img = Image.open(os.path.join(SRC, "bg2-raw.png")).convert("RGB")
    raw_img = raw_img.resize((1024, 576), Image.LANCZOS)
    raw = np.asarray(raw_img, dtype=np.float32)          # (576, 1024, 3)
    crop = raw[:, CROP_START:, :]                        # (576, 824, 3)
    n_crop = crop.shape[1]

    out_x = np.array([a[1] for a in anchors])
    raw_x = np.array([a[0] for a in anchors])
    xc = np.arange(WORK_W) + 0.5
    src = np.interp(xc, out_x, raw_x) - CROP_START       # float column in crop
    k0 = np.clip(np.floor(src).astype(int), 0, n_crop - 2)
    frac = np.clip(src - k0, 0.0, 1.0)[None, :, None]  # broadcast over rows/channels
    cols = np.arange(WORK_W)
    warped = (crop[:, k0, :] * (1.0 - frac) + crop[:, k0 + 1, :] * frac)
    warped = warped.reshape(576, WORK_W, 3)
    img = Image.fromarray(np.clip(np.rint(warped), 0, 255).astype(np.uint8))
    img = img.resize((WORK_W, WORK_H), Image.LANCZOS)     # same resize as bg.mp4
    return np.asarray(img, dtype=np.float32)


def tone_match(screen1, warped):
    """Per-channel gain+offset so warped's left strip matches screen 1's right strip."""
    s1 = np.stack(screen1)                                 # (T, H, W, 3)
    mean1 = s1[:, :, -TONE_STRIP:, :].mean(axis=(0, 1, 2))
    std1 = s1[:, :, -TONE_STRIP:, :].std(axis=(0, 1, 2))
    mean2 = warped[:, :TONE_STRIP, :].mean(axis=(0, 1))
    std2 = warped[:, :TONE_STRIP, :].std(axis=(0, 1))
    gain = np.clip(std1 / np.maximum(std2, 1e-6), 0.85, 1.25)
    offset = mean1 - gain * mean2
    out = np.clip(warped * gain[None, None, :] + offset[None, None, :], 0, 255)
    return out.astype(np.float32), gain, offset


def smooth_y(d, sigma):
    """Gaussian-smooth a (H, 3) array along y with edge padding."""
    k = gauss_kernel(sigma)
    p = len(k) // 2
    dp = np.pad(d, ((p, p), (0, 0)), mode="edge")
    return np.stack([np.convolve(dp[:, c], k, mode="valid") for c in range(3)], axis=1)


def smoothstep(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def ambient_mask(warped):
    lum = warped.mean(axis=2)
    blur = np.asarray(Image.fromarray(lum.astype(np.uint8), "L")
                      .filter(ImageFilter.GaussianBlur(EDGE_BLUR_SIGMA)), dtype=np.float32)
    gy, gx = np.gradient(blur)
    return 1.0 - 0.7 * np.clip(np.hypot(gx, gy) / EDGE_MAG_SCALE, 0.0, 1.0)


def build_screen2(screen1, warped):
    """Return 150 uint8 (H, W, 3) frames of screen 2."""
    warped, gain, offset = tone_match(screen1, warped)
    print(f"tone gain={np.round(gain, 3).tolist()} offset={np.round(offset, 1).tolist()}")

    s1 = np.stack(screen1)                                     # (T, H, W, 3)
    temporal_mean = s1.mean(axis=0, dtype=np.float64).astype(np.float32)

    edge_mask = ambient_mask(warped)
    x = np.arange(WORK_W)
    w_seam = 1.0 - smoothstep(x / SEAM_FADE_X)                   # 1 at x=0 -> 0 at x=80
    w_amb = smoothstep(x / AMBIENT_FADE_X)                        # 0 at x=0 -> 1 at x=120
    m = w_amb[None, :, None] * edge_mask[:, :, None]               # (H, W, 1)

    R = warped[:, :EDGE_COLS, :].mean(axis=1)                        # (H, 3)
    frames = []
    for t in range(N_FRAMES):
        E = s1[t][:, -EDGE_COLS:, :].mean(axis=1)                    # (H, 3)
        d = smooth_y(E - R, EDGE_SIGMA)
        f = warped + d[:, None, :] * w_seam[None, :, None]
        f = f + AMBIENT_GAIN * (s1[t] - temporal_mean) * m
        frames.append(np.clip(np.rint(f), 0, 255).astype(np.uint8))
    return frames, gain, offset


def decode_rgb(path):
    cmd = [FFMPEG, "-hide_banner", "-loglevel", "error", "-i", path,
           "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"]
    data = subprocess.run(cmd, check=True, capture_output=True).stdout
    n = len(data) // (WORK_H * WORK_W * 3)
    return np.frombuffer(data, dtype=np.uint8, count=n * WORK_H * WORK_W * 3
                         ).reshape(n, WORK_H, WORK_W, 3)


def write_frames_pngs(frames):
    d = os.path.join(REVIEW, "frames2")
    os.makedirs(d, exist_ok=True)
    for i, f in enumerate(frames):
        Image.fromarray(f).save(os.path.join(d, f"{i:04d}.png"))
    return d


def encode_mp4(frames_dir, path, crf):
    listing = os.path.join(frames_dir, "..", "bg2-frames.txt")
    lines = []
    for i, dur in enumerate(DURATIONS):
        lines.append(f"file 'frames2/{i:04d}.png'")
        lines.append(f"duration {dur:.3f}")
    lines.append("file 'frames2/%04d.png'" % (N_FRAMES - 1))   # concat demuxer quirk
    with open(listing, "w") as fh:
        fh.write("\n".join(lines) + "\n")
    subprocess.run([
        FFMPEG, "-hide_banner", "-loglevel", "error", "-y",
        "-f", "concat", "-safe", "0", "-i", listing,
        "-vf", VIDEO_FILTER,
        "-c:v", "libx264", "-preset", "veryslow", "-crf", str(crf), "-g", "300",
        "-an", "-movflags", "+faststart", path,
    ], check=True)
    return os.path.getsize(path)


def main():
    if not shutil.which(FFMPEG) and not os.path.exists(FFMPEG):
        sys.exit("ffmpeg is required (e.g. brew install ffmpeg)")
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(REVIEW, exist_ok=True)

    screen1 = load_screen1()
    warped = warp_columns(RAW_ANCHORS)
    frames, gain, offset = build_screen2(screen1, warped)

    frames_dir = write_frames_pngs(frames)
    mp4_path = os.path.join(OUT, "bg2.mp4")
    crf = 20
    while True:
        size = encode_mp4(frames_dir, mp4_path, crf)
        if size <= MP4_MAX_BYTES or crf >= 30:
            break
        crf += 2
    print(f"bg2.mp4: {size / 1024:.0f} KB (crf {crf})")

    webp_path = os.path.join(OUT, "bg2.webp")
    q = 75
    while True:
        Image.fromarray(frames[0]).save(webp_path, "WEBP", quality=q, method=6)
        wsize = os.path.getsize(webp_path)
        if wsize <= WEBP_MAX_BYTES or q <= 55:
            break
        q -= 5
    print(f"bg2.webp: {wsize / 1024:.0f} KB (quality {q})")

    d1 = decode_rgb(os.path.join(OUT, "bg.mp4"))
    d2 = decode_rgb(mp4_path)
    print(f"decoded frames: bg.mp4={len(d1)} bg2.mp4={len(d2)}")

    idx1 = np.linspace(0, len(d1) - 1, 10).round().astype(int)
    idx2 = np.linspace(0, len(d2) - 1, 10).round().astype(int)
    seam_means, adj_means = [], []
    for a, b in zip(idx1, idx2):
        last1 = d1[a][:, -1, :].astype(np.int16)
        first2 = d2[b][:, 0, :].astype(np.int16)
        seam_means.append(np.abs(last1 - first2).mean())
        adj_means.append(np.abs(d1[a][:, 1:, :].astype(np.int16)
                                - d1[a][:, :-1, :].astype(np.int16)).mean())
    print("seam |s1 last col - s2 first col| mean abs diff per frame:",
          [round(v, 2) for v in seam_means])
    print(f"seam mean={np.mean(seam_means):.2f} max abs diff="
          f"{max(np.abs(d1[a][:, -1, :].astype(np.int16) - d2[b][:, 0, :].astype(np.int16)).max() for a, b in zip(idx1, idx2))}")
    print(f"screen1 adjacent-column mean abs diff (typical)={np.mean(adj_means):.2f}")

    Image.fromarray(d1[0]).save(os.path.join(REVIEW, "screen1-frame0.png"))
    Image.fromarray(d2[0]).save(os.path.join(REVIEW, "screen2-frame0.png"))
    Image.fromarray(np.hstack([d1[0], d2[0]])).save(os.path.join(REVIEW, "side-by-side.png"))
    j = min(75, len(d1) - 1, len(d2) - 1)
    Image.fromarray(np.hstack([d1[j], d2[j]])).save(
        os.path.join(REVIEW, "side-by-side-f75.png"))
    zoom = np.hstack([d1[0][:, -160:, :], d2[0][:, :160, :]])
    Image.fromarray(zoom).resize((zoom.shape[1] * 3, zoom.shape[0] * 3),
                                 Image.NEAREST).save(os.path.join(REVIEW, "seam-zoom.png"))

    print(f"RAW_ANCHORS={RAW_ANCHORS}")
    print(f"bg2.mp4={os.path.getsize(mp4_path)} bytes, bg2.webp={os.path.getsize(webp_path)} bytes")


if __name__ == "__main__":
    main()