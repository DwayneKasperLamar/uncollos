"""The Home staff arrange: only switched-on blocks with something real to show reach the app, in their order."""

import copy
import io
import uuid

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app import catalogue, cloudinary_store, db, events, feed, furniture, media
from app.deps import auth
from app.main import app
from tests.test_catalogue import ART_A, ART_B, ARTWORKS, CAT_LAND, CAT_MIN, TABLES

client = TestClient(app)
STAFF = {"Authorization": "Bearer staff-token"}
CLOUD = "https://res.cloudinary.com/demo/image/upload/v1/Uncollos/artworks/{}.jpg"


@pytest.fixture
def shop(monkeypatch):
    tables = copy.deepcopy(TABLES)
    rows = copy.deepcopy(ARTWORKS[:2])
    rows[0].update(image_url=CLOUD.format("a"), created_at="2026-12-01T00:00:00Z")
    rows[1].update(image_url=CLOUD.format("b"), created_at="2026-12-02T00:00:00Z")
    tables["artworks"] = [rows[1], rows[0]]  # newest first, as the database answers
    tables["home_blocks"] = [{"id": str(uuid.uuid4()), "kind": "all", "position": 1000000, "published": True, "settings": {}, "created_at": "0"}]

    def match(r, params):
        return all(str(r.get(k)) == v[3:] for k, v in params.items() if k == "id" and v.startswith("eq."))

    def select(table, params):
        return [dict(r) for r in tables[table] if match(r, params)]

    def insert(table, row, explain=False):
        new = {"id": str(uuid.uuid4()), "created_at": f"{len(tables[table]):03d}", **row}
        tables[table].append(new)
        return new

    def update(table, params, patch):
        hit = [r for r in tables[table] if match(r, params)]
        for r in hit:
            r.update(patch)
        return hit

    def delete(table, params):
        tables[table][:] = [r for r in tables[table] if not match(r, params)]

    for name, fn in (("select", select), ("insert", insert), ("update", update), ("delete", delete)):
        monkeypatch.setattr(db, name, fn)
    monkeypatch.setattr(auth, "_get_user", lambda t: {"id": "u1", "email": "boss@uncollos.test", "email_confirmed_at": "2026-12-01T00:00:00Z"})
    monkeypatch.setattr(events, "list_public", lambda: [])
    monkeypatch.setattr(furniture, "list_public", lambda limit=200: [])
    monkeypatch.setattr(media, "list_videos", lambda limit=50: [])
    monkeypatch.setattr(media, "get_video", lambda video_id: None)
    catalogue.clear_cache()
    feed.clear_cache()
    yield tables
    catalogue.clear_cache()
    feed.clear_cache()


def add(kind, **settings):
    res = client.post("/v1/atelier/home", json={"kind": kind, "settings": settings}, headers=STAFF)
    assert res.status_code == 201, res.text
    return [b for b in res.json()["blocks"] if b["kind"] == kind][-1]


def switch(block, on=True):
    return client.patch(f"/v1/atelier/home/{block['id']}", json={"published": on}, headers=STAFF)


def app_home():
    feed.clear_cache()
    return client.get("/v1/feed").json()


def test_only_staff_arrange_home(shop):
    assert client.get("/v1/atelier/home").status_code == 404
    assert client.post("/v1/atelier/home", json={"kind": "words"}).status_code == 404


def test_with_nothing_switched_on_the_app_builds_home_itself(shop):
    add("words", heading="Made to order")
    body = app_home()
    assert body["blocks"] == [] and body["endless"] is True and body["art"]


def test_a_new_block_starts_off_and_shows_once_switched_on(shop):
    words = add("words", heading="  Made   to order. ", line="Delivered by Goyar.")
    assert words["published"] is False and words["problem"] is None
    switch(words)
    got = app_home()["blocks"]
    assert [(b["kind"], b["heading"], b["line"]) for b in got] == [("words", "Made to order.", "Delivered by Goyar.")]


def test_blocks_keep_their_order_and_can_be_moved(shop):
    first, second = add("words", heading="One"), add("words", heading="Two")
    switch(first)
    switch(second)
    assert [b["heading"] for b in app_home()["blocks"]] == ["One", "Two"]
    listed = client.patch(f"/v1/atelier/home/{second['id']}", json={"move": "up"}, headers=STAFF).json()["blocks"]
    assert [b["kind"] for b in listed] == ["words", "words", "all"]  # "all art" is always last
    assert [b["heading"] for b in app_home()["blocks"]] == ["Two", "One"]


def test_products_are_picked_by_the_server_with_their_prices(shop):
    switch(add("products", source="newest", layout="two"))
    switch(add("products", source="album", categoryId=CAT_LAND, heading="Land"))
    switch(add("products", source="picked", ids=[ART_A, "not-a-piece", ART_B]))
    newest, album, picked = app_home()["blocks"]
    assert [a["id"] for a in newest["art"]] == [ART_B, ART_A] and newest["heading"] == "Just in" and newest["art"][0]["fromPrice"] > 0
    assert [a["id"] for a in album["art"]] == [ART_A] and album["album"] == "Landscape"
    assert [a["id"] for a in picked["art"]] == [ART_A, ART_B]  # the order staff chose


def test_a_block_with_nothing_to_show_stays_out_and_says_why(shop):
    for block in (add("film"), add("products", source="furniture"), add("banner", heading="Hello", background="photo"), add("words")):
        switch(block)
    assert app_home()["blocks"] == []
    listed = client.get("/v1/atelier/home", headers=STAFF).json()["blocks"]
    assert [b["problem"] for b in listed[:-1]] == ["Choose a film that is switched on (Videos).", "No furniture is switched on.", "Add a photo.", "Type a headline."]


def test_a_banner_hangs_the_albums_pieces_and_opens_it(shop):
    switch(add("banner", heading="The Minimal Collection", button="See it", opens={"kind": "album", "target": CAT_MIN}))
    banner = app_home()["blocks"][0]
    assert banner["opens"] == {"kind": "album", "target": "Minimal"} and banner["button"] == "See it"
    assert len(banner["covers"]) == 1 and "/artworks/b.jpg" in banner["covers"][0]


def test_a_button_that_leads_nowhere_is_left_off(shop):
    switch(add("banner", heading="Sale", button="Open", opens={"kind": "piece", "target": "11111111-1111-1111-1111-111111111111"}))
    banner = app_home()["blocks"][0]
    assert banner["button"] == "" and banner["opens"]["kind"] == "none"


def test_all_art_can_be_switched_off_but_not_deleted(shop):
    everything = client.get("/v1/atelier/home", headers=STAFF).json()["blocks"][-1]
    assert client.delete(f"/v1/atelier/home/{everything['id']}", headers=STAFF).status_code == 422
    switch(everything, False)
    assert app_home()["endless"] is False


def test_a_banner_photo_is_stored_and_removed_with_the_block(shop, monkeypatch):
    gone = []
    monkeypatch.setattr(cloudinary_store, "upload", lambda kind, name, data, ctype, private=False: {"url": CLOUD.format(name), "public_id": f"Uncollos/{kind}/{name}"})
    monkeypatch.setattr(cloudinary_store, "destroy", lambda public_id, private=False: gone.append(public_id))
    banner = add("banner", heading="Our studio", background="photo")
    buf = io.BytesIO()
    Image.new("RGB", (800, 600), "#336699").save(buf, "PNG")
    done = client.post(f"/v1/atelier/home/{banner['id']}/photo", headers=STAFF, files={"file": ("a.png", buf.getvalue(), "image/png")})
    assert done.status_code == 201
    switch(banner)
    assert app_home()["blocks"][0]["imageRatio"] == [4, 3]
    client.delete(f"/v1/atelier/home/{banner['id']}", headers=STAFF)
    assert len(gone) == 1 and gone[0].startswith("Uncollos/home/")


def test_a_banner_given_only_a_photo_shows_that_photo_with_no_headline(shop, monkeypatch):
    monkeypatch.setattr(cloudinary_store, "upload", lambda kind, name, data, ctype, private=False: {"url": CLOUD.format(name), "public_id": f"Uncollos/{kind}/{name}"})
    banner = add("banner")  # nothing typed, background left at its default
    switch(banner)
    assert app_home()["blocks"] == []  # no photo and no words: nothing to show
    buf = io.BytesIO()
    Image.new("RGB", (800, 600), "#336699").save(buf, "PNG")
    done = client.post(f"/v1/atelier/home/{banner['id']}/photo", headers=STAFF, files={"file": ("a.png", buf.getvalue(), "image/png")})
    assert done.status_code == 201
    shown = app_home()["blocks"]
    assert len(shown) == 1 and shown[0]["background"] == "photo" and shown[0]["imageUrl"] and shown[0]["heading"] == ""
