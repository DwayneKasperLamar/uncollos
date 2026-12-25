"""Framed photos lose their studio backdrop: the clean copy is used only once Cloudinary has made it, never before."""

import pytest

from app import catalogue, cloudinary_store
from app.config import settings

URL = "https://res.cloudinary.com/demo/image/upload/v1/Uncollos/artworks/x.jpg"


@pytest.fixture
def cleaning(monkeypatch):
    monkeypatch.setattr(settings, "clean_framed_photos", True)
    monkeypatch.setattr(cloudinary_store, "_clean_state", {})
    started: list[str] = []
    monkeypatch.setattr(cloudinary_store, "_start_cleaning", lambda clean: (started.append(clean), cloudinary_store._clean_state.setdefault(clean, False)))
    return started


def test_the_trimmed_copy_is_used_until_the_clean_one_is_ready(cleaning):
    first = catalogue.thumb({"image_url": URL, "is_framed": True})
    assert "e_trim:12" in first and "background_removal" not in first
    assert cleaning == [cloudinary_store.clean_address(URL, catalogue.THUMB_WIDTH)]
    catalogue.thumb({"image_url": URL, "is_framed": True})
    assert len(cleaning) == 1  # asked for once, not on every list
    cloudinary_store._clean_state[cleaning[0]] = True
    ready = catalogue.thumb({"image_url": URL, "is_framed": True})
    assert ready.startswith("https://res.cloudinary.com/demo/image/upload/e_background_removal/e_trim/w_640,")


def test_a_failed_photo_keeps_the_trimmed_copy(cleaning):
    clean = cloudinary_store.clean_address(URL, catalogue.THUMB_WIDTH)
    cloudinary_store._clean_state[clean] = False
    assert "e_trim:12" in catalogue.thumb({"image_url": URL, "is_framed": True})


def test_an_unframed_picture_and_a_foreign_address_are_left_alone(cleaning):
    assert "background_removal" not in catalogue.thumb({"image_url": URL, "is_framed": False})
    assert cloudinary_store.framed_thumb("https://example.com/x.jpg", 640) is None
    assert cleaning == []


def test_cloudinary_still_working_is_waited_for_and_a_refusal_gives_up(monkeypatch):
    answers = iter([423, 423, 200])

    class Res:
        def __init__(self, code):
            self.status_code, self.headers = code, {}

    monkeypatch.setattr(cloudinary_store, "CLEAN_WAIT", 0)
    monkeypatch.setattr(cloudinary_store._client, "get", lambda url, headers=None: Res(next(answers)))
    assert cloudinary_store._ask_cloudinary("u") is True
    monkeypatch.setattr(cloudinary_store._client, "get", lambda url, headers=None: Res(400))
    assert cloudinary_store._ask_cloudinary("u") is False
