"""Render the Kutkap app icon (1024px PNG) from kutkap-icon.webp. Usage: python3 make-icon.py out.png"""
import os
import sys
from PIL import Image, ImageDraw, ImageFilter

SIZE = 1024
MARGIN = 100  # macOS icon grid: artwork sits inside ~824px
RADIUS = 185
SOURCE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "kutkap-icon.webp")


def main(out_path):
    icon = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    body = MARGIN, MARGIN, SIZE - MARGIN, SIZE - MARGIN

    shadow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle(
        (body[0], body[1] + 18, body[2], body[3] + 18), RADIUS, fill=(0, 0, 0, 110)
    )
    icon.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(22)))

    # Our own rounded mask hides the source's light corners.
    mask = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(mask).rounded_rectangle(body, RADIUS, fill=255)
    art = Image.open(SOURCE).convert("RGBA").resize((SIZE - 2 * MARGIN,) * 2, Image.LANCZOS)
    layer = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    layer.paste(art, (MARGIN, MARGIN))
    icon.paste(layer, (0, 0), mask)

    icon.save(out_path)


if __name__ == "__main__":
    main(sys.argv[1])
