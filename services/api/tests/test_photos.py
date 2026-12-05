import io

import pytest
from PIL import Image

from app import photos

SHAPES = [(1, 1), (2, 3), (3, 4), (4, 3), (4, 5), (3, 2), (5, 4)]


def picture(size, fmt="JPEG", mode="RGB", **save):
    buf = io.BytesIO()
    Image.new(mode, size, (200, 110, 60) if mode == "RGB" else (200, 110, 60, 0)).save(buf, fmt, **save)
    return buf.getvalue()


def test_a_portrait_photo_is_matched_to_its_print_shape():
    data = picture((1800, 2400))
    done = photos.process(data, SHAPES)
    assert done.ratio == (3, 4) and (done.width_px, done.height_px) == (1800, 2400)
    assert done.original == data and done.original_ext == "jpg" and done.original_type == "image/jpeg"


def test_the_app_copy_is_a_smaller_jpeg():
    done = photos.process(picture((3000, 4000), "PNG"), SHAPES)
    shown = Image.open(io.BytesIO(done.display))
    assert shown.format == "JPEG" and max(shown.size) == 1600
    assert done.original_ext == "png" and done.original_type == "image/png"


@pytest.mark.parametrize("size,shape", [((2400, 1600), (3, 2)), ((2000, 2000), (1, 1)), ((1600, 2000), (4, 5)), ((1210, 1600), (3, 4))])
def test_shapes_are_found(size, shape):
    assert photos.process(picture(size), SHAPES).ratio == shape


def test_a_shape_we_cannot_print_says_what_to_crop_to():
    with pytest.raises(photos.PhotoError) as err:
        photos.process(picture((3200, 1800)), SHAPES)  # 16:9
    assert "Crop it to one of" in str(err.value) and "3:4" in str(err.value)


def test_too_small_is_refused():
    with pytest.raises(photos.PhotoError, match="at least 1200"):
        photos.process(picture((900, 1100)), SHAPES)


@pytest.mark.parametrize("data", [b"", b"not a picture at all", b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>", picture((1500, 2000))[:200]])
def test_things_that_are_not_readable_pictures_are_refused(data):
    with pytest.raises(photos.PhotoError):
        photos.process(data, SHAPES)


def test_other_picture_types_are_refused():
    with pytest.raises(photos.PhotoError, match="JPEG, PNG or WebP"):
        photos.process(picture((1500, 2000), "GIF", mode="RGB"), SHAPES)


def test_a_file_over_the_size_limit_is_refused():
    with pytest.raises(photos.PhotoError, match="larger than"):
        photos.process(b"\0" * (photos.MAX_UPLOAD_BYTES + 1), SHAPES)


def test_a_phone_photo_stored_sideways_is_turned_the_right_way_up():
    exif = Image.Exif()
    exif[0x0112] = 6  # "rotate 90 degrees to view"
    done = photos.process(picture((2400, 1800), exif=exif), SHAPES)
    assert (done.width_px, done.height_px) == (1800, 2400) and done.ratio == (3, 4)


def test_transparent_pictures_are_shown_on_white():
    done = photos.process(picture((1500, 2000), "PNG", mode="RGBA"), SHAPES)
    assert Image.open(io.BytesIO(done.display)).getpixel((5, 5))[0] > 240


def test_no_print_sizes_set_up_is_an_honest_error():
    with pytest.raises(photos.PhotoError, match="No print sizes"):
        photos.process(picture((1500, 2000)), [])


def test_how_big_it_can_be_printed_sharply():
    assert photos.sharp_up_to_cm(1800, 2400) == (30.5, 40.6)  # 150 dots per inch
