"""The cut-out of a framed picture: the white surround and the shadow go, the frame and what is inside it stay."""

from io import BytesIO

from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from app import catalogue, cutout
from app.main import app

client = TestClient(app)


def _photo(frame=(40, 40, 44), size=(300, 300), box=(60, 40, 220, 260), art=(200, 40, 30)) -> bytes:
    """A black frame with a white mount and a red picture, on white paper with a soft grey shadow below and to the right."""
    im = Image.new("RGB", size, (255, 255, 255))
    d = ImageDraw.Draw(im)
    x0, y0, x1, y1 = box
    d.rectangle((x0 + 8, y0 + 8, x1 + 14, y1 + 14), fill=(200, 200, 200))  # the shadow
    d.rectangle(box, fill=frame)
    d.rectangle((x0 + 14, y0 + 14, x1 - 14, y1 - 14), fill=(250, 250, 250))  # the white mount
    d.rectangle((x0 + 30, y0 + 30, x1 - 30, y1 - 30), fill=art)  # the picture
    out = BytesIO()
    im.save(out, "JPEG", quality=95)
    return out.getvalue()


def test_the_paper_and_shadow_go_and_the_frame_stays():
    made = cutout.cut_out(_photo())
    assert made is not None
    piece = Image.open(BytesIO(made)).convert("RGBA")
    # cropped to the frame (160 x 220), not the 300 x 300 photo; the shadow lay outside the frame so it is gone too
    assert abs(piece.width - 160) <= 4 and abs(piece.height - 220) <= 4
    # the middle is the red picture and the white mount is still white, fully solid
    red = piece.getpixel((piece.width // 2, piece.height // 2))
    assert red[0] > 190 and red[1] < 60 and red[2] < 60
    assert piece.getpixel((piece.width // 2, 20))[3] == 255


def test_a_photo_with_no_surround_is_left_alone():
    im = Image.new("RGB", (200, 200), (40, 40, 44))
    out = BytesIO()
    im.save(out, "PNG")
    assert cutout.cut_out(out.getvalue()) is None


def test_a_pale_frame_that_let_the_cut_leak_in_is_left_alone():
    # white frame on white paper: the cut runs through the frame and the mount and stops at a light picture, whose edge is not a dark frame, so it gives up
    assert cutout.cut_out(_photo(frame=(250, 250, 250), art=(170, 210, 240))) is None


def test_something_that_is_not_a_picture_is_left_alone():
    assert cutout.cut_out(b"not an image") is None


def test_only_our_own_photos_are_ever_fetched():
    ours = "https://res.cloudinary.com/x/image/upload/v1/Uncollos/artworks/a.jpg"
    assert cutout.photo_url(ours).startswith("https://res.cloudinary.com/x/image/upload/c_limit,w_1100,h_1100")
    for other in ["http://res.cloudinary.com/x/image/upload/a.jpg", "https://evil.test/image/upload/a.jpg", "https://res.cloudinary.com/x/raw/a.jpg", "file:///etc/passwd"]:
        assert cutout.photo_url(other) is None


def _art(framed=True, image="https://res.cloudinary.com/x/image/upload/v1/a.jpg"):
    return catalogue.Artwork(id="a", title="t", category="c", tags=[], ratio=(1, 1), image_url=image, creator_name="u", from_price=1, sizes=[], framed=framed)


def test_the_route_sends_the_cut_out(monkeypatch):
    monkeypatch.setattr(catalogue, "get_artwork", lambda _id: _art())
    monkeypatch.setattr(cutout, "cutout_for", lambda url: b"webp-bytes")
    res = client.get("/v1/artworks/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/cutout")
    assert res.status_code == 200 and res.content == b"webp-bytes" and res.headers["content-type"] == "image/webp"


def test_the_route_is_404_when_there_is_nothing_to_cut(monkeypatch):
    monkeypatch.setattr(cutout, "cutout_for", lambda url: None)
    monkeypatch.setattr(catalogue, "get_artwork", lambda _id: _art(framed=False))
    assert client.get("/v1/artworks/x/cutout").status_code == 404  # not a framed picture
    monkeypatch.setattr(catalogue, "get_artwork", lambda _id: _art())
    assert client.get("/v1/artworks/x/cutout").status_code == 404  # the cut does not suit this photo
    monkeypatch.setattr(catalogue, "get_artwork", lambda _id: None)
    assert client.get("/v1/artworks/x/cutout").status_code == 404  # no such picture
