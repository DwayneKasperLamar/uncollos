"""Furniture (Atelier and app), its stock when sold, and the Home feed."""

import itertools

import pytest
from fastapi.testclient import TestClient

from app import catalogue, db, furniture
from app.deps import auth
from app.main import app

client = TestClient(app)
STAFF = {"Authorization": "Bearer staff"}
CHAIR = {"name": "Oak Lounge Chair", "category": "Chairs", "price": 185000, "widthIn": 26, "depthIn": 30, "heightIn": 32,
         "colours": [{"name": "Oak", "hex": "#8A6544"}, {"name": "Black", "hex": "#222222"}], "about": "Solid oak.", "stock": 4}


def matches(row, params):
    for key, want in params.items():
        if key in ("select", "order", "limit", "offset"):
            continue
        value = row.get(key)
        if want.startswith("eq.") and str(value).lower() != want[3:].lower():
            return False
        if want.startswith("in.(") and str(value) not in want[4:-1].split(","):
            return False
    return True


@pytest.fixture(autouse=True)
def world(monkeypatch):
    tables = {"furniture": [], "furniture_pictures": []}
    ids = itertools.count(1)

    def select(table, params):
        return [dict(r) for r in tables[table] if matches(r, params)]

    def insert(table, row, explain=False):
        new = {"id": f"00000000-0000-0000-0000-{next(ids):012d}", "created_at": "2026-12-06T10:00:00+00:00", **row}
        if table == "furniture":
            new.setdefault("published", False)
        tables[table].append(new)
        return dict(new)

    def update(table, params, patch):
        hit = [r for r in tables[table] if matches(r, params)]
        for r in hit:
            r.update(patch)
        return [dict(r) for r in hit]

    def delete(table, params):
        tables[table] = [r for r in tables[table] if not matches(r, params)]

    monkeypatch.setattr(db, "select", select)
    monkeypatch.setattr(db, "insert", insert)
    monkeypatch.setattr(db, "update", update)
    monkeypatch.setattr(db, "delete", delete)
    monkeypatch.setattr(auth, "_get_user", lambda t: {"id": "u1", "email": "boss@uncollos.test", "email_confirmed_at": "2026-12-01T00:00:00Z"})
    return tables


def add(**over) -> str:
    res = client.post("/v1/atelier/furniture", json={**CHAIR, **over}, headers=STAFF)
    assert res.status_code == 201, res.text
    return res.json()["id"]


def picture(world, piece_id):
    world["furniture_pictures"].append({"id": f"pic-{len(world['furniture_pictures'])}", "furniture_id": piece_id, "position": 0,
                                        "image_url": "https://res.cloudinary.com/x/image/upload/a.jpg", "public_id": None, "width_px": 800, "height_px": 600})


def live(world, **over) -> str:
    piece_id = add(**over)
    picture(world, piece_id)
    assert client.patch(f"/v1/atelier/furniture/{piece_id}", json={"published": True}, headers=STAFF).status_code == 200
    return piece_id


def test_only_staff_can_change_furniture():
    assert client.get("/v1/atelier/furniture").status_code == 404
    assert client.post("/v1/atelier/furniture", json=CHAIR).status_code == 404


def test_a_piece_needs_a_picture_before_it_can_be_switched_on(world):
    piece_id = add()
    assert client.patch(f"/v1/atelier/furniture/{piece_id}", json={"published": True}, headers=STAFF).status_code == 422
    assert client.get("/v1/furniture").json() == []
    picture(world, piece_id)
    client.patch(f"/v1/atelier/furniture/{piece_id}", json={"published": True}, headers=STAFF)
    shown = client.get("/v1/furniture").json()[0]
    assert shown["price"] == 185000 and shown["sizeIn"] == [26, 30, 32] and shown["stock"] == 4 and shown["pictures"][0]["ratio"] == [4, 3]
    assert client.get(f"/v1/furniture/{piece_id}").status_code == 200


@pytest.mark.parametrize("over", [{"price": -1}, {"name": "  "}, {"widthIn": 0}, {"colours": [{"name": "Oak", "hex": "brown"}]}])
def test_bad_details_are_refused(over):
    assert client.post("/v1/atelier/furniture", json={**CHAIR, **over}, headers=STAFF).status_code == 422


def test_the_server_prices_furniture_and_guards_the_stock(world):
    piece_id = live(world, stock=2)
    line = furniture.price_line(piece_id, "Oak", 2, 2)
    assert line.unit_price == 185000 and line.kind == "furniture" and "26 × 30 × 32 in · Oak" == line.detail
    with pytest.raises(Exception) as too_many:
        catalogue.price_cart([catalogue.CartItem("", 0, "", "Oak", 2, piece_id), catalogue.CartItem("", 0, "", "Black", 1, piece_id)])
    assert "Only 2 left" in too_many.value.detail
    with pytest.raises(Exception):
        furniture.price_line(piece_id, "Pink", 1, 1)


def test_sold_pieces_leave_stock_and_made_to_order_never_runs_out(world):
    piece_id = live(world, stock=3)
    assert furniture.take(piece_id, 2) and world["furniture"][0]["stock"] == 1
    assert not furniture.take(piece_id, 2) and world["furniture"][0]["stock"] == 1
    other = live(world, name="Table", madeToOrder=True, stock=0)
    assert furniture.take(other, 50)
    assert client.get(f"/v1/furniture/{other}").json()["stock"] is None


def test_removing_the_last_picture_takes_it_off_the_app(world):
    piece_id = live(world)
    res = client.delete(f"/v1/atelier/furniture/{piece_id}/pictures/pic-0", headers=STAFF)
    assert res.json()["items"][0]["published"] is False


def test_a_cart_line_is_art_or_furniture_never_both():
    body = {"items": [{"artworkId": "a", "furnitureId": "b", "qty": 1}]}
    assert client.post("/v1/checkout/quote", json=body).status_code == 422
    assert client.post("/v1/checkout/quote", json={"items": [{"qty": 1}]}).status_code == 422


def test_pieces_from_photos_start_switched_off_with_asking_price(world, monkeypatch):
    from app import cloudinary_store, photos

    class Done:
        display, width_px, height_px = b"jpg", 800, 600

    monkeypatch.setattr(photos, "process", lambda data, crops: Done())
    monkeypatch.setattr(cloudinary_store, "upload", lambda kind, name, data, ctype, private=False: {"url": f"https://res.cloudinary.com/x/image/upload/{name}.jpg", "public_id": name})
    files = [("files", (f"lamp{i}.jpg", b"x", "image/jpeg")) for i in range(2)]
    res = client.post("/v1/atelier/furniture/from-photos", files=files, data={"category": "Lamps"}, headers=STAFF)
    assert res.status_code == 201, res.text
    made = [p for p in res.json()["page"]["items"]]
    assert res.json()["added"] == 2 and sorted(p["name"] for p in made) == ["[Lamps 1]", "[Lamps 2]"]
    assert all(p["price"] == 0 and not p["published"] and p["madeToOrder"] for p in made)
    assert client.get("/v1/furniture").json() == []  # nothing shows until staff fill one in and switch it on


def test_a_whole_kind_switches_on_at_once_but_never_a_piece_without_a_picture(world):
    lamps = [add(category="Lamps") for _ in range(3)]
    picture(world, lamps[0])
    picture(world, lamps[1])
    chair = add(category="Chairs")
    picture(world, chair)
    res = client.post("/v1/atelier/furniture/switch-kind", json={"category": "Lamps", "published": True}, headers=STAFF)
    assert res.status_code == 200, res.text
    assert res.json()["changed"] == 2 and res.json()["skipped"] == 1
    on = {p["id"] for p in res.json()["page"]["items"] if p["published"]}
    assert on == {lamps[0], lamps[1]}  # the chair and the lamp with no picture stay off
    off = client.post("/v1/atelier/furniture/switch-kind", json={"category": "Lamps", "published": False}, headers=STAFF)
    assert off.json()["changed"] == 2 and not any(p["published"] for p in off.json()["page"]["items"])
    assert client.post("/v1/atelier/furniture/switch-kind", json={"category": "Lamps", "published": True}).status_code == 404  # hidden from anyone not staff
