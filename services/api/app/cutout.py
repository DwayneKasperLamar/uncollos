"""Cuts a framed piece out of its photo.

A picture that already has its frame is a photo of the frame on a white background, with a soft shadow round it. The 3D view turns that photo
as a board, so any white left in it shows. Here the paper and the shadow are removed (made see-through) and the picture is cropped to the frame.

How: the paper is white or very light grey, and so is the shadow (grey, not coloured). Starting from the edges of the photo, every grey pixel that
touches the outside is removed. A dark frame closes the piece off, so the flood stops at its outer edge and never reaches the white mount inside.
If that does not hold (a pale frame, a photo with no white round it) the answer is None and the app keeps using the plain photo.
This is built for dark frames, which every framed photo so far has. A pale frame round a dark picture is the one case it cannot tell apart; it would be cut away to the picture.
"""

from collections import OrderedDict
from io import BytesIO
from urllib.parse import urlsplit

import httpx
from PIL import Image, ImageChops, ImageFilter, ImageStat

MAX_SIDE = 1100
PAPER_OR_SHADOW = 110  # a grey pixel at least this light, touching the outside, is not part of the frame
GREY = 24  # most a pixel's colour channels may differ for it to count as grey
DARK_FRAME = 130  # the outer rim of what is left must be darker than this on average, or it is not a dark frame (see _rim_is_dark)


def _flood(allowed: bytes, w: int, h: int) -> bytearray:
    """Every allowed pixel joined to the edge of the picture through allowed pixels (4-way). 1 = reached."""
    seen = bytearray(w * h)
    stack: list[tuple[int, int]] = []
    for x in range(w):
        stack += [(x, 0), (x, h - 1)]
    for y in range(h):
        stack += [(0, y), (w - 1, y)]
    while stack:
        x, y = stack.pop()
        row = y * w
        if seen[row + x] or not allowed[row + x]:
            continue
        left = x
        while left > 0 and allowed[row + left - 1] and not seen[row + left - 1]:
            left -= 1
        right = x
        while right < w - 1 and allowed[row + right + 1] and not seen[row + right + 1]:
            right += 1
        seen[row + left : row + right + 1] = b"\x01" * (right - left + 1)
        for ny in (y - 1, y + 1):
            if not 0 <= ny < h:
                continue
            base = ny * w
            inside = False
            for xx in range(left, right + 1):
                ok = bool(allowed[base + xx]) and not seen[base + xx]
                if ok and not inside:
                    stack.append((xx, ny))
                inside = ok
    return seen


def _rim_is_dark(piece: Image.Image) -> bool:
    """True when the outer edge of the cropped piece (just inside the antialiased edge) is dark: it is a dark frame, so the cut stopped where it should.
    A pale frame lets the flood run into the mount and leaves only the picture, whose rim is not dark."""
    w, h = piece.size
    grey = piece.convert("L")
    a, b = 4, 8
    if w <= 2 * b + 2 or h <= 2 * b + 2:
        return False
    strips = [grey.crop((0, a, w, b)), grey.crop((0, h - b, w, h - a)), grey.crop((a, 0, b, h)), grey.crop((w - b, 0, w - a, h))]
    return sum(ImageStat.Stat(s).mean[0] for s in strips) / 4 <= DARK_FRAME


def cut_out(photo: bytes) -> bytes | None:
    """The piece with the outside made see-through and the picture cropped to it (WebP with transparency), or None to keep the plain photo."""
    try:
        im = Image.open(BytesIO(photo)).convert("RGB")
    except Exception:  # not an image we can read
        return None
    im.thumbnail((MAX_SIDE, MAX_SIDE))
    w, h = im.size
    r, g, b = im.split()
    lo = ImageChops.darker(ImageChops.darker(r, g), b)
    hi = ImageChops.lighter(ImageChops.lighter(r, g), b)
    light = lo.point(lambda v: 255 if v >= PAPER_OR_SHADOW else 0)
    grey = ImageChops.subtract(hi, lo).point(lambda v: 255 if v <= GREY else 0)
    allowed = ImageChops.multiply(light, grey).tobytes()

    outside = _flood(allowed, w, h)
    removed = sum(outside)
    # Nothing to cut, or almost everything (a pale frame the flood leaked into), or the middle of the picture went: keep the plain photo.
    # A tall slim frame on a square photo is mostly paper, so "a lot" removed is normal.
    if removed < w * h * 0.01 or removed > w * h * 0.92 or outside[(h // 2) * w + w // 2]:
        return None

    keep = Image.frombytes("L", (w, h), bytes(0 if v else 255 for v in outside))
    box = keep.getbbox()
    if not box:
        return None
    alpha = keep.filter(ImageFilter.GaussianBlur(0.8))
    piece = im.convert("RGBA")
    piece.putalpha(alpha)
    piece = piece.crop(box)
    if not _rim_is_dark(piece):
        return None
    out = BytesIO()
    piece.save(out, "WEBP", quality=88, method=4)
    return out.getvalue()


# ---- Fetching and remembering. Only our own Cloudinary photos are ever fetched (the address comes from our database, never from the caller).
_HOST = "res.cloudinary.com"
_client = httpx.Client(timeout=httpx.Timeout(20.0, connect=8.0))
_made: OrderedDict[str, bytes | None] = OrderedDict()  # the last few cut-outs, so opening the same piece twice is instant
_KEEP = 48


def photo_url(image_url: str) -> str | None:
    """Our photo at the size the cut-out works at, or None when the address is not one of ours."""
    parts = urlsplit(image_url)
    if parts.scheme != "https" or parts.hostname != _HOST or "/image/upload/" not in image_url:
        return None
    return image_url.replace("/image/upload/", f"/image/upload/c_limit,w_{MAX_SIDE},h_{MAX_SIDE},q_85,f_jpg/", 1)


def cutout_for(image_url: str) -> bytes | None:
    """The cut-out of the photo at this address (WebP), or None. A photo that could not be fetched is not remembered, so a later try can work."""
    if image_url in _made:
        _made.move_to_end(image_url)
        return _made[image_url]
    url = photo_url(image_url)
    if not url:
        return None
    try:
        res = _client.get(url)
        res.raise_for_status()
    except httpx.HTTPError:
        return None
    made = cut_out(res.content)
    _made[image_url] = made
    while len(_made) > _KEEP:
        _made.popitem(last=False)
    return made
