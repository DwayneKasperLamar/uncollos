"""Turning an uploaded picture into what the shop needs.

Staff upload one file. We keep the untouched original (for printing) and make a smaller copy for the app, work
out which print shape it is, and say how big it can be printed sharply. Nothing the uploader says about the file
is trusted: its type and size come from reading the picture itself.
"""

import io
import math
from dataclasses import dataclass

from PIL import Image, ImageOps, UnidentifiedImageError

MAX_UPLOAD_BYTES = 15 * 1024 * 1024
MAX_PIXELS = 80_000_000  # guards against a tiny file that unpacks into something enormous
MIN_LONG_SIDE_PX = 1200  # below this even the smallest print would look soft
DISPLAY_LONG_SIDE_PX = 1600
SHAPE_TOLERANCE = 0.04  # how far from a print shape a picture may be (4%); the app trims the sliver
SHARP_DPI = 150  # dots per inch at which a print looks sharp

# What Pillow calls a format -> the file ending and type we store it as. (MPO is how some phones write a JPEG.)
ALLOWED = {"JPEG": ("jpg", "image/jpeg"), "MPO": ("jpg", "image/jpeg"), "PNG": ("png", "image/png"), "WEBP": ("webp", "image/webp")}


class PhotoError(Exception):
    """The picture cannot be used; the message is written for the person who uploaded it."""


@dataclass(frozen=True)
class Processed:
    display: bytes  # JPEG for the app
    original: bytes  # exactly what was uploaded
    original_ext: str
    original_type: str
    width_px: int  # after turning it the right way up
    height_px: int
    ratio: tuple[int, int]  # the print shape it was matched to, e.g. (3, 4)


def _shape_names(shapes: list[tuple[int, int]]) -> str:
    return ", ".join(f"{w}:{h}" for w, h in sorted(shapes))


def match_shape(width_px: int, height_px: int, shapes: list[tuple[int, int]]) -> tuple[int, int]:
    """The print shape this picture is closest to, or PhotoError if it is not close to any."""
    if not shapes:
        raise PhotoError("No print sizes are set up yet.")
    ratio = width_px / height_px
    best = min(shapes, key=lambda s: abs(math.log(ratio / (s[0] / s[1]))))
    if abs(math.log(ratio / (best[0] / best[1]))) > SHAPE_TOLERANCE:
        raise PhotoError(
            f"This picture is {width_px} x {height_px} px, a shape we cannot print. "
            f"Crop it to one of: {_shape_names(shapes)} (width:height)."
        )
    return best


def process(data: bytes, shapes: list[tuple[int, int]]) -> Processed:
    if len(data) > MAX_UPLOAD_BYTES:
        raise PhotoError(f"That file is larger than {MAX_UPLOAD_BYTES // (1024 * 1024)} MB.")
    try:
        probe = Image.open(io.BytesIO(data))
        fmt = probe.format
        if fmt not in ALLOWED:
            raise PhotoError("Use a JPEG, PNG or WebP picture.")
        if probe.width * probe.height > MAX_PIXELS:
            raise PhotoError("That picture is too many pixels to handle. Resize it and try again.")
        probe.verify()  # catches a damaged file; the image must be opened again afterwards
        img = ImageOps.exif_transpose(Image.open(io.BytesIO(data)))
        img.load()
    except PhotoError:
        raise
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError, SyntaxError):
        raise PhotoError("That file is not a picture we can read.")

    width, height = img.size
    if max(width, height) < MIN_LONG_SIDE_PX:
        raise PhotoError(f"This picture is only {width} x {height} px. It needs to be at least {MIN_LONG_SIDE_PX} px on its long side to print.")
    ratio = match_shape(width, height, shapes)

    if img.mode in ("RGBA", "LA", "P"):
        flat = Image.new("RGB", img.size, (255, 255, 255))  # a transparent picture is shown on white
        flat.paste(img.convert("RGBA"), mask=img.convert("RGBA").split()[3])
        img = flat
    else:
        img = img.convert("RGB")
    img.thumbnail((DISPLAY_LONG_SIDE_PX, DISPLAY_LONG_SIDE_PX), Image.LANCZOS)
    out = io.BytesIO()
    img.save(out, "JPEG", quality=85, optimize=True, progressive=True)

    ext, ctype = ALLOWED[fmt]
    return Processed(out.getvalue(), data, ext, ctype, width, height, ratio)


def sharp_up_to_cm(width_px: int, height_px: int) -> tuple[float, float]:
    """The biggest print, in cm, this many pixels can fill at SHARP_DPI."""
    return round(width_px / SHARP_DPI * 2.54, 1), round(height_px / SHARP_DPI * 2.54, 1)
