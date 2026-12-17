"""生成桌边小园的窗口/安装包图标（仅开发时需要，运行时不依赖 Python）。

用法：
    python scripts/generate_icons.py
"""

from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
ASSETS.mkdir(parents=True, exist_ok=True)

S = 1024


def lerp(a: int, b: int, t: float) -> int:
    return int(a + (b - a) * t)


def gradient_tile(size: int) -> Image.Image:
    """青绿到天空蓝的圆角渐变底。"""
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    px = img.load()
    for y in range(size):
        t = y / max(1, size - 1)
        r = lerp(92, 46, t)
        g = lerp(196, 140, t)
        b = lerp(172, 204, t)
        for x in range(size):
            px[x, y] = (r, g, b, 255)

    mask = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle((0, 0, size - 1, size - 1), radius=int(size * 0.22), fill=255)
    img.putalpha(mask)
    return img


def draw_icon() -> Image.Image:
    img = gradient_tile(S)
    d = ImageDraw.Draw(img)

    # 柔和光晕
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((S * 0.56, S * 0.08, S * 0.92, S * 0.44), fill=(255, 236, 166, 210))
    glow = glow.filter(ImageFilter.GaussianBlur(S * 0.035))
    img = Image.alpha_composite(img, glow)

    d = ImageDraw.Draw(img)

    # 太阳
    d.ellipse((S * 0.64, S * 0.16, S * 0.85, S * 0.37), fill=(255, 238, 174, 255))
    d.ellipse((S * 0.67, S * 0.19, S * 0.82, S * 0.34), fill=(255, 248, 214, 255))

    # 土壤
    d.ellipse((S * 0.12, S * 0.66, S * 0.88, S * 1.02), fill=(91, 74, 58, 255))
    d.ellipse((S * 0.18, S * 0.63, S * 0.82, S * 0.94), fill=(123, 94, 66, 255))

    # 茎
    d.line(
        [(S * 0.50, S * 0.74), (S * 0.50, S * 0.43)],
        fill=(44, 126, 87, 255),
        width=int(S * 0.035),
        joint="curve",
    )

    # 叶片（先画在透明层上再旋转，边缘更自然）
    def leaf(box, angle, color):
        layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        ld = ImageDraw.Draw(layer)
        ld.ellipse(box, fill=color)
        layer = layer.rotate(angle, resample=Image.Resampling.BICUBIC, center=(S * 0.5, S * 0.5))
        img.alpha_composite(layer)

    leaf((S * 0.25, S * 0.30, S * 0.52, S * 0.49), 18, (93, 196, 126, 255))
    leaf((S * 0.48, S * 0.25, S * 0.76, S * 0.45), -18, (119, 216, 142, 255))

    # 小芽尖
    d.polygon(
        [
            (S * 0.50, S * 0.34),
            (S * 0.455, S * 0.45),
            (S * 0.545, S * 0.45),
        ],
        fill=(150, 228, 158, 255),
    )

    # 前景小草
    for x, h in [(0.24, 0.10), (0.34, 0.14), (0.68, 0.12), (0.78, 0.09)]:
        d.line(
            [(S * x, S * 0.86), (S * (x + 0.02), S * (0.86 - h))],
            fill=(72, 154, 106, 255),
            width=max(4, int(S * 0.012)),
        )

    return img


def main() -> None:
    icon = draw_icon()
    icon.resize((512, 512), Image.Resampling.LANCZOS).save(ASSETS / "icon-512.png")

    png256 = icon.resize((256, 256), Image.Resampling.LANCZOS)
    png256.save(ASSETS / "icon.png")
    png256.save(
        ASSETS / "icon.ico",
        sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    )

    icon.resize((32, 32), Image.Resampling.LANCZOS).save(ASSETS / "tray.png")
    icon.resize((64, 64), Image.Resampling.LANCZOS).save(ASSETS / "tray@2x.png")
    print("Generated:", ", ".join(str(p.relative_to(ROOT)) for p in sorted(ASSETS.glob("*.png"))))
    print("Generated: assets/icon.ico")


if __name__ == "__main__":
    main()
