"""Draw a gold denarius with a laureate profile and a looping glint."""

from math import cos, pi, sin, tau

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

SIZE = 88
SCALE = 3
CANVAS = (SIZE * SCALE,) * 2
COIN_FPS = 12


def scaled(points):
    return [tuple(round(value * SCALE) for value in point) for point in points]


def disk(box):
    mask = Image.new("L", CANVAS)
    ImageDraw.Draw(mask).ellipse(scaled(box), fill=255)
    return mask


def coin_frames():
    # Soft diagonal lighting on the rim and the recessed face.
    width, height = CANVAS
    light = Image.frombytes("L", CANVAS, bytes(
        round(255 * (0.34 * x / (width - 1) + 0.66 * y / (height - 1)))
        for y in range(height) for x in range(width)
    ))
    coin = Image.new("RGBA", CANVAS)
    rim = disk([(5, 3), (81, 83)])
    face = disk([(12, 10), (74, 76)])
    coin.paste("#633009", mask=disk([(5, 3), (83, 85)]))
    coin.paste(ImageOps.colorize(light, "#fff4aa", "#a8540c", "#f6b62f"), mask=rim)
    coin.paste("#a25a10", mask=disk([(10, 8), (76, 78)]))
    coin.paste(ImageOps.colorize(light, "#fff7b6", "#d68214", "#f7c447"), mask=face)

    draw = ImageDraw.Draw(coin)
    draw.arc(scaled([(6, 4), (80, 82)]), 181, 291, fill="#fff8ce", width=2 * SCALE)
    for i in range(32):
        angle = i * tau / 32
        x, y = 43 + 28 * cos(angle), 43 + 30 * sin(angle)
        draw.ellipse(scaled([(x - 0.9, y - 0.9), (x + 0.9, y + 0.9)]), fill="#b17220")

    # Raised right-facing bust. The dark offset makes the relief readable in the HUD.
    profile = [
        (26, 64), (30, 59), (37, 55), (38, 49), (34, 45), (32, 40),
        (32, 33), (35, 27), (41, 22), (49, 22), (54, 25), (55, 30),
        (54, 34), (56, 38), (60, 42), (56, 44), (56, 49), (53, 52),
        (47, 52), (46, 57), (50, 61), (55, 64), (50, 67), (33, 67),
    ]
    draw.polygon(scaled([(x + 1, y + 2) for x, y in profile]), fill="#80410b")
    draw.polygon(scaled(profile), fill="#c47a1b", outline="#a35a12", width=SCALE)
    draw.line(scaled([(27, 63), (37, 56), (39, 49)]), fill="#ffdc70", width=SCALE)
    draw.line(scaled([(41, 33), (47, 31), (52, 32)]), fill="#ffe58d", width=SCALE)
    draw.line(scaled([(49, 36), (52, 36)]), fill="#80410b", width=2 * SCALE)
    draw.line(scaled([(53, 46), (56, 46)]), fill="#925012", width=SCALE)

    # Laurel leaves follow the curve of the back of the head.
    draw.line(scaled([(36, 45), (38, 38), (41, 32), (47, 26), (52, 24)]),
              fill="#ffed9c", width=2 * SCALE, joint="curve")
    for leaf in [
        [(37, 42), (33, 39), (34, 34), (38, 38)],
        [(39, 36), (36, 32), (39, 27), (42, 32)],
        [(44, 30), (42, 26), (46, 22), (47, 27)],
        [(39, 39), (44, 35), (47, 35), (44, 39)],
    ]:
        draw.polygon(scaled(leaf), fill="#ffed9c")

    size = (SIZE, SIZE)
    neutral = coin.resize(size, Image.Resampling.LANCZOS)
    frames = [neutral] * 8
    for frame in range(1, 12):
        progress = frame / 12
        x = -24 + 136 * progress
        band = Image.new("L", CANVAS)
        ImageDraw.Draw(band).polygon(
            scaled([(x - 6, 0), (x + 6, 0), (x - 28, SIZE), (x - 40, SIZE)]),
            fill=round(100 * sin(pi * progress)),
        )
        glint = Image.new("RGBA", CANVAS, "#fff6cf")
        glint.putalpha(ImageChops.multiply(band.filter(ImageFilter.GaussianBlur(2 * SCALE)), rim))
        frames.append(Image.alpha_composite(coin, glint).resize(size, Image.Resampling.LANCZOS))
    return frames
