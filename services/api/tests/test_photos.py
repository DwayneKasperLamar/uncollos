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


def test_a_shape_we_cannot_print_is_kept_with_its_own_shape_and_a_warning():
    done = photos.process(picture((3200, 1800)), SHAPES)  # 16:9
    assert done.printable is False and done.ratio == (16, 9) and (done.width_px, done.height_px) == (3200, 1800)
    got = photos.fit(3200, 1800, done.ratio, [], SHAPES)
    assert got.sizes_total == 0 and "No print size fits this shape (about 16:9" in got.warnings[0] and "3:4" in got.warnings[0] and "saved" in got.warnings[0]
    assert "app" not in got.warnings[0]  # says nothing about whether the app shows it; that is decided elsewhere


def test_the_shape_in_the_warning_is_the_pictures_own_not_a_print_shape():
    done = photos.process(picture((1397 * 2, 2000 * 2)), SHAPES)  # the 2794 x 4000 pictures from the first real folder
    assert done.printable is False and done.ratio == (7, 10)
    # a shape that rounds onto a print shape must not pretend to be one
    assert photos.own_shape(1470, 2000, [(3, 4), (2, 3), (11, 15)]) == (147, 200)


def test_a_matched_shape_is_printable():
    assert photos.process(picture((1800, 2400)), SHAPES).printable is True


def test_too_small_is_kept_with_a_warning_that_it_would_print_soft():
    done = photos.process(picture((900, 1100)), SHAPES)  # 4:5, but small: read and kept, not refused
    assert done.printable is True and done.ratio == (4, 5)
    got = photos.fit(900, 1200, (3, 4), [(30, 40), (45, 60)], SHAPES)
    assert got.sizes_sharp == 0 and "Too small to print sharply" in got.warnings[0]


def test_partly_sharp_gives_a_gentle_note_and_fully_sharp_none():
    part = photos.fit(1800, 2400, (3, 4), [(30, 40), (45, 60)], SHAPES)
    assert part.warnings == [] and part.note == "Sharp at 1 of 2 sizes; the bigger prints would look soft."  # a remark, not a warning
    full = photos.fit(3000, 4000, (3, 4), [(30, 40), (45, 60)], SHAPES)
    assert full.warnings == [] and full.note is None


def test_with_no_print_sizes_at_all_it_is_still_saved_and_says_so():
    got = photos.fit(1500, 2000, (3, 4), [], [])
    assert "No print sizes are set up yet" in got.warnings[0]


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


def test_with_no_print_sizes_set_up_a_picture_is_still_read_and_kept():
    done = photos.process(picture((1500, 2000)), [])
    assert done.printable is False and done.ratio == (3, 4)


def test_how_big_it_can_be_printed_sharply():
    assert photos.sharp_up_to_cm(1800, 2400) == (30.5, 40.6)  # 150 dots per inch
