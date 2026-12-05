"""Turning an uploaded picture into what the shop needs.

Staff upload one file. We keep the untouched original (for printing) and make a smaller copy for the app, work
out which print shape it is, and say how big it can be printed sharply. Nothing the uploader says about the file
is trusted: its type and size come from reading the picture itself.

A picture is only ever REFUSED for a real safety reason (not a picture, a file type we cannot read, too big a file,
absurdly many pixels). A shape we have no print size for, or a picture too small to print sharply, is SAVED with a
warning that stays with it (see `fit`), because staff upload mock-ups, examples and photos of every shape.
"""

import io
import math
from dataclasses import dataclass
from fractions import Fraction

from PIL import Image, ImageOps, UnidentifiedImageError

MAX_UPLOAD_BYTES = 15 * 1024 * 1024
MAX_PIXELS = 80_000_000  # guards against a tiny file that unpacks into something enormous
DISPLAY_LONG_SIDE_PX = 1600
SHAPE_TOLERANCE = 0.04  # how far from a print shape a picture may be (4%) to count as that shape; the app trims the sliver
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
    ratio: tuple[int, int]  # the print shape it was matched to, e.g. (3, 4); for a shape we cannot print, its own shape (about 7:10)
    printable: bool  # True if the shape matches a print shape we have sizes for


def _shape_names(shapes: list[tuple[int, int]]) -> str:
    return ", ".join(f"{w}:{h}" for w, h in sorted(shapes))


def match_shape(width_px: int, height_px: int, shapes: list[tuple[int, int]]) -> tuple[int, int] | None:
    """The print shape this picture is closest to, or None if it is not close to any."""
    if not shapes:
        return None
    ratio = width_px / height_px
    best = min(shapes, key=lambda s: abs(math.log(ratio / (s[0] / s[1]))))
    return best if abs(math.log(ratio / (best[0] / best[1]))) <= SHAPE_TOLERANCE else None


def own_shape(width_px: int, height_px: int, shapes: list[tuple[int, int]]) -> tuple[int, int]:
    """A picture's own shape in simple whole numbers, about 7:10 for 2794 x 4000. Never one of the print shapes
    (the simple form could land on one by rounding, and then the picture would look printable when it is not)."""
    exact = (width_px // math.gcd(width_px, height_px), height_px // math.gcd(width_px, height_px))
    simple = Fraction(width_px, height_px).limit_denominator(20)
    near = (simple.numerator, simple.denominator)
    return near if near[0] > 0 and near not in shapes else exact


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
    ratio = match_shape(width, height, shapes)
    printable = ratio is not None
    if ratio is None:
        ratio = own_shape(width, height, shapes)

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
    return Processed(out.getvalue(), data, ext, ctype, width, height, ratio, printable)


def sharp_up_to_cm(width_px: int, height_px: int) -> tuple[float, float]:
    """The biggest print, in cm, this many pixels can fill at SHARP_DPI."""
    return round(width_px / SHARP_DPI * 2.54, 1), round(height_px / SHARP_DPI * 2.54, 1)


@dataclass(frozen=True)
class Fit:
    """How a stored picture suits printing. Worked out from its pixels and the current sizes, so it stays true and
    stays visible in the library after the upload (a warning is not a one-time message)."""
    sizes_total: int  # print sizes that exist for its shape
    sizes_sharp: int  # of those, how many it can fill sharply
    max_sharp_cm: tuple[float, float]
    warnings: list[str]  # real problems for selling it as a print (no size for its shape, too small for any size)
    note: str | None  # a gentle remark, not a problem (sharp at some sizes but not the biggest)


def fit(width_px: int, height_px: int, ratio: tuple[int, int], sizes: list[tuple[int, int]], shapes: list[tuple[int, int]]) -> Fit:
    max_cm = sharp_up_to_cm(width_px, height_px)
    sharp = sum(1 for w, h in sizes if w <= max_cm[0] + 0.05 and h <= max_cm[1] + 0.05)
    warnings: list[str] = []
    note = None
    if not sizes:
        warnings.append(
            f"No print size fits this shape (about {ratio[0]}:{ratio[1]}, {width_px} x {height_px} px), so it cannot be sold as a print. "
            f"It is saved. Crop it to {_shape_names(shapes)} (width:height) to sell it as a print."
            if shapes else "No print sizes are set up yet, so this cannot be sold as a print. It is saved."
        )
    elif sharp == 0:
        warnings.append(f"Too small to print sharply at any size ({width_px} x {height_px} px). It is saved, but the prints would look soft.")
    elif sharp < len(sizes):
        note = f"Sharp at {sharp} of {len(sizes)} sizes; the bigger prints would look soft."
    return Fit(len(sizes), sharp, max_cm, warnings, note)
