"""Photo storage in the shared Cloudinary account, with the network faked. These prove what we send (the folder,
the signature, private or public) and that we never touch anything outside our own root folder."""

import hashlib

import httpx
import pytest
from fastapi import HTTPException

from app import cloudinary_store as store
from app.config import Settings, settings


class Reply:
    def __init__(self, status=200, body=None):
        self.status_code, self._body = status, body if body is not None else {}
        self.headers = {"content-type": "application/json"}

    def json(self):
        return self._body


@pytest.fixture
def cloud(monkeypatch):
    monkeypatch.setattr(settings, "cloudinary_cloud_name", "demo")
    monkeypatch.setattr(settings, "cloudinary_api_key", "key123")
    monkeypatch.setattr(settings, "cloudinary_api_secret", "s3cret")
    monkeypatch.setattr(settings, "cloudinary_root_folder", "Uncollos")
    sent = []
    reply = {"r": Reply(200, {"secure_url": "https://res.cloudinary.com/demo/image/upload/v1/Uncollos/artworks/x.jpg", "public_id": "Uncollos/artworks/x"})}

    def post(url, data=None, files=None):
        sent.append((url, data, files))
        r = reply["r"]
        if isinstance(r, Exception):
            raise r
        return r

    monkeypatch.setattr(store._client, "post", post)
    return sent, reply


def test_a_picture_goes_in_our_root_folder_in_a_subfolder_for_what_it_is(cloud):
    sent, _ = cloud
    out = store.upload(store.ARTWORKS, "x", b"bytes", "image/jpeg")
    url, data, files = sent[0]
    assert url == "https://api.cloudinary.com/v1_1/demo/image/upload"
    assert data["folder"] == "Uncollos/artworks" and data["public_id"] == "x" and data["type"] == "upload" and data["overwrite"] == "false"
    assert files["file"] == ("x", b"bytes", "image/jpeg")
    assert out == {"url": "https://res.cloudinary.com/demo/image/upload/v1/Uncollos/artworks/x.jpg", "public_id": "Uncollos/artworks/x"}


def test_an_original_is_private_and_goes_in_its_own_subfolder(cloud):
    sent, _ = cloud
    store.upload(store.ORIGINALS, "x", b"bytes", "image/png", private=True)
    assert sent[0][1]["folder"] == "Uncollos/originals" and sent[0][1]["type"] == "private"


def test_the_signature_is_cloudinarys_rule_and_the_secret_is_never_sent(cloud):
    sent, _ = cloud
    store.upload(store.ARTWORKS, "x", b"b", "image/jpeg")
    data = sent[0][1]
    signed = {k: v for k, v in data.items() if k not in ("api_key", "signature")}
    expected = "&".join(f"{k}={signed[k]}" for k in sorted(signed)) + "s3cret"
    assert data["signature"] == hashlib.sha1(expected.encode()).hexdigest() and data["api_key"] == "key123"
    assert "s3cret" not in repr(sent)


def test_signature_known_answer():
    text = "folder=Uncollos/artworks&overwrite=false&public_id=x&timestamp=1&type=upload" + "secret"
    assert store.signature({"timestamp": 1, "type": "upload", "folder": "Uncollos/artworks", "public_id": "x", "overwrite": "false"}, "secret") == hashlib.sha1(text.encode()).hexdigest()


def test_the_root_folder_can_be_changed_for_another_project_name(cloud, monkeypatch):
    sent, _ = cloud
    monkeypatch.setattr(settings, "cloudinary_root_folder", "Other")
    store.upload(store.ARTWORKS, "x", b"b", "image/jpeg")
    assert sent[0][1]["folder"] == "Other/artworks"


def test_without_settings_it_says_storage_is_not_set_up_and_sends_nothing(cloud, monkeypatch):
    sent, _ = cloud
    monkeypatch.setattr(settings, "cloudinary_api_secret", "")
    with pytest.raises(HTTPException) as err:
        store.upload(store.ARTWORKS, "x", b"b", "image/jpeg")
    assert err.value.status_code == 503 and "not set up" in err.value.detail and sent == []


def test_a_refusal_is_reported_in_plain_words_without_secrets(cloud):
    _, reply = cloud
    reply["r"] = Reply(401, {"error": {"message": "Invalid Signature"}})
    with pytest.raises(HTTPException) as err:
        store.upload(store.ARTWORKS, "x", b"b", "image/jpeg")
    assert err.value.status_code == 503 and "Invalid Signature" in err.value.detail and "s3cret" not in err.value.detail


def test_cloudinary_being_unreachable_is_a_503_not_a_crash(cloud):
    _, reply = cloud
    reply["r"] = httpx.ConnectError("down")
    with pytest.raises(HTTPException) as err:
        store.upload(store.ARTWORKS, "x", b"b", "image/jpeg")
    assert err.value.status_code == 503


def test_destroy_removes_only_inside_our_folder(cloud):
    sent, _ = cloud
    store.destroy("SomeOtherProject/photo")       # another project's file in the shared account: never touched
    store.destroy("UncollosEvil/photo")           # same start of name, still not our folder
    assert sent == []
    store.destroy("Uncollos/originals/x", private=True)
    url, data, _ = sent[0]
    assert url.endswith("/image/destroy") and data["public_id"] == "Uncollos/originals/x" and data["type"] == "private"


def test_destroy_never_raises(cloud):
    _, reply = cloud
    reply["r"] = httpx.ConnectError("down")
    store.destroy("Uncollos/artworks/x")


@pytest.mark.parametrize("value,ok", [("Uncollos", True), ("/Uncollos/", True), ("Shop/Uncollos", True), ("", False), ("a b", False), ("../x", False), ("a//b", False)])
def test_the_root_folder_setting_is_checked(value, ok, monkeypatch):
    monkeypatch.setenv("CLOUDINARY_ROOT_FOLDER", value)
    if ok:
        assert Settings().cloudinary_root_folder == value.strip("/")
    else:
        with pytest.raises(ValueError):
            Settings()


def test_a_permission_refusal_says_which_copy_and_where_to_look(cloud):
    _, reply = cloud
    reply["r"] = Reply(403, {"error": {"message": "[prodenv:abc] Request forbidden due to missing permissions"}})
    with pytest.raises(HTTPException) as err:
        store.upload(store.ARTWORKS, "x", b"b", "image/jpeg")
    assert "the copy the app shows" in err.value.detail and "Settings > API Keys" in err.value.detail and "s3cret" not in err.value.detail
    with pytest.raises(HTTPException) as err:
        store.upload(store.ORIGINALS, "x", b"b", "image/jpeg", private=True)
    assert "private original" in err.value.detail
