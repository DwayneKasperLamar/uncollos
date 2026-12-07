"""One size list for every piece, buying with no frame, sizes a buyer types, and plain art."""

import copy
import io
import uuid

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app import catalogue, cloudinary_store, db, pricelist
from app.deps import auth
from app.main import app
from tests.test_catalogue import ART_A, CAT_LAND, TABLES, art_row

client = TestClient(app)
STAFF = {"Authorization": "Bearer staff-token"}
DEF, TALL = "51510000-0000-0000-0000-000000000011", "51510000-0000-0000-0000-000000000012"
WIDE, PHOTO = "aaaaaaaa-0000-0000-0000-000000000001", "aaaaaaaa-0000-0000-0000-000000000002"
CLOUD = "https://res.cloudinary.com/demo/image/upload/v1/Uncollos/artworks/{}.jpg"


def option(id_, w, h, default=False):
    return {"id": id_, "ratio_w": None, "ratio_h": None, "width_in": w, "height_in": h, "is_default": default, "published": True, "position": 0}


def price(size, amount, framed=False, plain=False):
    return {"id": str(uuid.uuid4()), "size_id": size, "framed": framed, "plain": plain, "category_id": None, "artwork_id": None, "amount": amount}


@pytest.fixture
def shop(monkeypatch):
    tables = copy.deepcopy(TABLES)
    tables["size_options"] = [option(DEF, 16, 20, True), option(TALL, 24, 48)]
    tables["size_prices"] = [price(DEF, 35000), price(DEF, 35000, framed=True)]
    tables["frame_style_prices"], tables["frame_colour_prices"] = [], [{"colour_key": "walnut", "amount": 3000}]
    tables["size_settings"] = [{"id": True, "custom_on": False, "framed_per_sqft": None, "plain_per_sqft": None, "smallest_price": None,
                                "min_side_in": 6, "max_side_in": 96}]
    tables["artworks"] = [
        art_row(ART_A, "Tall Sun", CAT_LAND, "Landscape", ratio=(3, 4), image_url=CLOUD.format("a"), is_framed=False),
        art_row(WIDE, "Wide Sea", CAT_LAND, "Landscape", ratio=(3, 2), image_url=CLOUD.format("w"), is_framed=False),
        art_row(PHOTO, "Framed Photo", CAT_LAND, "Landscape", ratio=(1, 1), image_url=CLOUD.format("p"), is_framed=True),
    ]

    def select(table, params):
        rows = tables[table]
        if table == "artworks" and params.get("id", "").startswith("eq."):
            rows = [r for r in rows if r["id"] == params["id"][3:]]
        return rows

    def update(table, params, patch):
        hit = [r for r in tables[table] if r["id"] == params["id"][3:]]
        for r in hit:
            r.update(patch)
        return hit

    monkeypatch.setattr(db, "select", select)
    monkeypatch.setattr(db, "update", update)
    monkeypatch.setattr(auth, "_get_user", lambda t: {"id": "u1", "email": "boss@uncollos.test", "email_confirmed_at": "2026-12-01T00:00:00Z"})
    catalogue.clear_cache()
    yield tables
    catalogue.clear_cache()


def one(art_id):
    return client.get(f"/v1/artworks/{art_id}").json()


def quote(art_id=ART_A, **over):
    return client.post("/v1/quote", json={"artworkId": art_id, "colour": "oak", "style": "classic", **over})


def switch_on(tables, **rates):
    tables["size_settings"][0].update({"custom_on": True, **rates})
    catalogue.clear_cache()


def test_every_piece_gets_the_same_sizes_turned_to_suit_it(shop):
    assert one(ART_A)["sizes"] == [[16, 20]]  # 24 x 48 has no price yet, so it is not offered
    assert one(WIDE)["sizes"] == [[20, 16]]
    assert one(PHOTO)["sizes"] == [[16, 20]]  # a square photo takes the size as listed
    assert one(ART_A)["fromPrice"] == 35000


def test_no_frame_is_not_for_sale_until_it_has_a_price(shop):
    assert one(ART_A)["plainSizes"] == [] and "plainFromPrice" not in one(ART_A)
    assert quote(noFrame=True, widthIn=16, heightIn=20).status_code == 422
    shop["size_prices"].append(price(DEF, 15000, plain=True))
    catalogue.clear_cache()
    got = one(ART_A)
    assert got["plainSizes"] == [[16, 20]] and got["plainFromPrice"] == 15000 and got["fromPrice"] == 35000
    q = quote(noFrame=True, widthIn=16, heightIn=20, colour="walnut").json()
    assert q["total"] == 15000 and q["noFrame"] is True and q["lines"] == [{"label": "Print, 16 × 20 in", "amount": 15000}]  # no frame, so no colour


def test_a_framed_photo_needs_plain_art_before_it_is_sold_with_no_frame(shop):
    shop["size_prices"].append(price(DEF, 15000, plain=True))
    catalogue.clear_cache()
    assert one(PHOTO)["plainSizes"] == [] and "plainUrl" not in one(PHOTO)
    assert quote(PHOTO, noFrame=True, widthIn=16, heightIn=20).status_code == 422
    shop["artworks"][2].update(plain_url=CLOUD.format("p-plain"), plain_width_px=3000, plain_height_px=2000)
    catalogue.clear_cache()
    got = one(PHOTO)
    assert got["plainSizes"] == [[20, 16]] and got["sizes"] == [[20, 16]]  # the art is wide, whatever shape its photo is
    assert got["plainRatio"] == [3000, 2000] and "e_trim" in got["trimmedUrl"]


def test_a_typed_size_is_priced_per_square_foot_only_when_switched_on(shop):
    assert quote(widthIn=24, heightIn=36).status_code == 422
    switch_on(shop, framed_per_sqft=10000, smallest_price=20000)
    own = one(ART_A)["custom"]
    assert own == {"framed": True, "plain": False, "minIn": 6, "maxIn": 96}
    assert quote(widthIn=24, heightIn=36).json()["total"] == 60000  # 6 square feet
    assert quote(widthIn=24, heightIn=36, colour="walnut").json()["total"] == 63000
    assert quote(widthIn=8, heightIn=10).json()["total"] == 20000  # never below the smallest price
    assert quote(widthIn=20, heightIn=16).json()["total"] == 35000  # a listed size typed the other way round keeps its price
    assert quote(widthIn=200, heightIn=36).status_code == 422
    assert quote(widthIn=24.25, heightIn=36).status_code == 422
    assert quote(widthIn=24, heightIn=36, noFrame=True).status_code == 422  # no price per square foot without a frame


def test_the_square_foot_price_rounds_up_to_the_next_hundred():
    assert pricelist.custom_price(13, 17, 10000, None) == 15400  # 1.5347 square feet
    assert pricelist.custom_price(12, 12, 10000, None) == 10000


def test_the_cart_prices_a_print_with_no_frame_and_says_so(shop):
    shop["size_prices"].append(price(DEF, 15000, plain=True))
    catalogue.clear_cache()
    line = catalogue.price_cart([catalogue.CartItem(ART_A, 0, "", "", 2, no_frame=True, width_in=16, height_in=20)])[0]
    assert line.unit_price == 15000 and line.detail == "16 × 20 in · no frame"
    old_app = catalogue.price_cart([catalogue.CartItem(ART_A, 0, "classic", "oak", 1)])[0]  # an older app sends only the index
    assert old_app.unit_price == 35000 and old_app.detail == "16 × 20 in · Oak Classic frame"


def test_plain_art_is_added_and_removed(shop, monkeypatch):
    stored, gone = [], []

    def upload(kind, name, data, ctype, private=False):
        stored.append((kind, private))
        return {"url": CLOUD.format(name), "public_id": f"Uncollos/{kind}/{name}"}

    monkeypatch.setattr(cloudinary_store, "upload", upload)
    monkeypatch.setattr(cloudinary_store, "destroy", lambda public_id, private=False: gone.append(public_id))
    row = shop["artworks"][2]
    row.update(status="live", sort_order=0, created_at="2026-12-07T00:00:00Z")
    buf = io.BytesIO()
    Image.new("RGB", (400, 600), "#336699").save(buf, "PNG")
    assert client.post(f"/v1/atelier/artworks/{PHOTO}/plain", files={"file": ("a.png", buf.getvalue(), "image/png")}).status_code == 404  # staff only
    done = client.post(f"/v1/atelier/artworks/{PHOTO}/plain", headers=STAFF, files={"file": ("a.png", buf.getvalue(), "image/png")})
    assert done.status_code == 201 and done.json()["plainUrl"] and stored == [("artworks", False), ("originals", True)]
    assert row["plain_width_px"] == 400 and row["plain_height_px"] == 600
    assert client.delete(f"/v1/atelier/artworks/{PHOTO}/plain", headers=STAFF).status_code == 200
    assert row["plain_url"] is None and len(gone) == 2
