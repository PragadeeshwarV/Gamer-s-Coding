from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
FRONTEND_PUBLIC = ROOT / "frontend" / "public"
DESKTOP_ASSETS = ROOT / "desktop" / "assets"


def render_gc_icon(size: int, maskable: bool = False) -> Image.Image:
    """Render Gamer's Coding geometric emblem from master 64x64 coordinates at 4x supersampling."""
    ss = size * 4
    img = Image.new("RGBA", (ss, ss), (11, 18, 32, 255) if maskable else (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    pad = ss * (0.12 if maskable else 0.03)
    radius = ss * (0.0 if maskable else 0.22)
    draw.rounded_rectangle([pad, pad, ss - pad, ss - pad], radius=radius, fill=(11, 18, 32, 255))

    scale = ss / 64.0
    if maskable:
        # Keep safe zone inside center 78% for Android adaptive / maskable icons
        inner_scale = (ss * 0.76) / 64.0
        offset = ss * 0.12
        pt = lambda x, y: (offset + x * inner_scale, offset + y * inner_scale)
    else:
        pt = lambda x, y: (x * scale, y * scale)

    g_outer = [
        (50, 16.5), (44, 10.5), (18.5, 10.5), (10.5, 18.5), (10.5, 45.5),
        (18.5, 53.5), (45.5, 53.5), (53.5, 45.5), (53.5, 29), (34, 29),
        (32, 31), (32, 33.5), (34, 35.5), (46.5, 35.5), (46.5, 43),
        (43.5, 46), (21, 46), (18, 43), (18, 21), (21, 18), (41.5, 18), (45, 21.5),
    ]
    c_inner = [
        (41.5, 20.5), (43.5, 22.5), (43.5, 25.5), (28, 25.5), (25.5, 28),
        (25.5, 36), (28, 38.5), (43.5, 38.5), (43.5, 41.5), (41.5, 43.5),
        (23.5, 43.5), (20.5, 40.5), (20.5, 23.5), (23.5, 20.5),
    ]
    wedge = [
        (33.6, 29.7), (38.8, 29.7), (38.8, 34.8), (33.6, 34.8), (32, 33.2), (32, 31.3),
    ]

    draw.polygon([pt(x, y) for x, y in g_outer], fill=(248, 250, 252, 255))
    draw.polygon([pt(x, y) for x, y in c_inner], fill=(20, 184, 166, 255))
    draw.polygon([pt(x, y) for x, y in wedge], fill=(245, 158, 11, 255))

    return img.resize((size, size), Image.Resampling.LANCZOS)


def main() -> None:
    FRONTEND_PUBLIC.mkdir(parents=True, exist_ok=True)
    DESKTOP_ASSETS.mkdir(parents=True, exist_ok=True)

    render_gc_icon(192, maskable=False).save(FRONTEND_PUBLIC / "pwa-192.png", format="PNG")
    render_gc_icon(512, maskable=False).save(FRONTEND_PUBLIC / "pwa-512.png", format="PNG")
    render_gc_icon(512, maskable=True).save(FRONTEND_PUBLIC / "pwa-maskable-512.png", format="PNG")

    icon_256 = render_gc_icon(256, maskable=False)
    icon_256.save(DESKTOP_ASSETS / "icon.png", format="PNG")
    icon_256.save(
        DESKTOP_ASSETS / "icon.ico",
        format="ICO",
        sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)],
    )
    icon_256.save(
        FRONTEND_PUBLIC / "favicon.ico",
        format="ICO",
        sizes=[(64, 64), (32, 32), (16, 16)],
    )

    android_res = ROOT / "android-app" / "android" / "app" / "src" / "main" / "res"
    if android_res.is_dir():
        mipmap_sizes = {
            "mipmap-mdpi": 48,
            "mipmap-hdpi": 72,
            "mipmap-xhdpi": 96,
            "mipmap-xxhdpi": 144,
            "mipmap-xxxhdpi": 192,
        }
        fg_sizes = {
            "mipmap-mdpi": 108,
            "mipmap-hdpi": 162,
            "mipmap-xhdpi": 216,
            "mipmap-xxhdpi": 324,
            "mipmap-xxxhdpi": 432,
        }
        for folder, sz in mipmap_sizes.items():
            target_dir = android_res / folder
            target_dir.mkdir(parents=True, exist_ok=True)
            render_gc_icon(sz, maskable=False).save(target_dir / "ic_launcher.png", format="PNG")
            render_gc_icon(sz, maskable=False).save(target_dir / "ic_launcher_round.png", format="PNG")
            render_gc_icon(fg_sizes[folder], maskable=True).save(target_dir / "ic_launcher_foreground.png", format="PNG")

    print("Generated crisp PWA, Desktop, and Android icons successfully.")


if __name__ == "__main__":
    main()
