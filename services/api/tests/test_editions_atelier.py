"""The Atelier's side of limited editions: set a piece's edition size, see who owns each copy, and an album's starting number."""

import pytest
from fastapi.testclient import TestClient

from app import catalogue, db, editions
from app.deps import auth
from app.main import app
from tests.test_orders import matches

client = TestClient(app)
STAFF = {"Authorization": "Bearer staff"}
ART = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
CAT = "11111111-1111-1111-1111-111111111111"
ORDER = "00000000-0000-0000-0000-000000000001"


@pytest.fixture(autouse=True)
def books(monkeypatch):
    piece = {"id": ART, "title": "Bauhaus", "tags": [], "ratio_w": 3, "ratio_h": 4, "image_url": "https://x/y.jpg", "creator_name": "[Creator name]", "status": "live", "kind": "print",
             "sort_order": 0, "created_at": "2026-12-05T10:00:00Z", "category_id": CAT, "categories": {"name": "Landscape"}, "edition_size": 5, "copies_sold": 2, "sold_out": False}
    tables = {
        "artworks": [piece],
        "artwork_copies": [{"id": "c1", "artwork_id": ART, "copy_no": 1, "order_id": ORDER, "user_id": "u1", "sold_at": "2026-12-06T10:05:00+00:00"},
                           {"id": "c2", "artwork_id": ART, "copy_no": 2, "order_id": ORDER, "user_id": "u2", "sold_at": "2026-12-07T10:05:00+00:00"}],
        "orders": [{"id": ORDER, "number": "UN-1001", "name": "Amaka Obi", "email": "amaka@example.test", "user_id": "u1", "status": "paid", "created_at": "2026-12-06T10:00:00+00:00"}],
        "order_items": [],
        "categories": [{"id": CAT, "name": "Landscape", "sort_order": 0, "edition_default": 5}],
    }

    def select(table, params):
        if table == "size_options":
            return []
        return [dict(r) for r in tables[table] if matches(r, params)][: int(params.get("limit", 1000))]

    def update(table, params, patch):
        hit = [r for r in tables[table] if matches(r, params)]
        for r in hit:
            r.update(patch)
        return [dict(r) for r in hit]

    users = {"staff": {"id": "s1", "email": "boss@uncollos.test", "email_confirmed_at": "2026-12-01T00:00:00Z"}}
    monkeypatch.setattr(auth, "_get_user", lambda token: users[token])
    monkeypatch.setattr(db, "select", select)
    monkeypatch.setattr(db, "update", update)
    monkeypatch.setattr(catalogue, "config", lambda: (_ for _ in ()).throw(db.HTTPException(status_code=503, detail="Prices are not set up yet.")))
    return tables


def test_the_edition_size_can_be_raised_and_lowered_down_to_what_is_sold(books):
    assert client.patch(f"/v1/atelier/artworks/{ART}", json={"edition_size": 10}, headers=STAFF).json()["editionSize"] == 10
    assert client.patch(f"/v1/atelier/artworks/{ART}", json={"edition_size": 2}, headers=STAFF).status_code == 200
    low = client.patch(f"/v1/atelier/artworks/{ART}", json={"edition_size": 1}, headers=STAFF)
    assert low.status_code == 422 and "2 copies are already sold" in low.json()["detail"]
    assert books["artworks"][0]["edition_size"] == 2


def test_a_whole_edition_sold_marks_the_piece_sold_out_and_a_bigger_one_puts_it_back(books):
    client.patch(f"/v1/atelier/artworks/{ART}", json={"edition_size": 2}, headers=STAFF)
    assert books["artworks"][0]["sold_out"] is True
    client.patch(f"/v1/atelier/artworks/{ART}", json={"edition_size": 3}, headers=STAFF)
    assert books["artworks"][0]["sold_out"] is False


@pytest.mark.parametrize("size", [0, -4, 100_001])
def test_an_edition_must_be_at_least_one(size):
    assert client.patch(f"/v1/atelier/artworks/{ART}", json={"edition_size": size}, headers=STAFF).status_code == 422


def test_staff_see_every_copy_and_who_bought_it():
    book = client.get(f"/v1/atelier/artworks/{ART}/copies", headers=STAFF).json()
    assert book["editionSize"] == 5 and book["sold"] == 2 and book["held"] == 0
    assert book["copies"][0] == {"copyNo": 1, "soldAt": "2026-12-06T10:05:00+00:00", "orderNumber": "UN-1001", "buyer": "Amaka Obi", "email": "amaka@example.test"}
    assert client.get("/v1/atelier/artworks/not-an-id/copies", headers=STAFF).status_code == 404


def test_nobody_but_staff_sees_the_books():  # everyone else is told "not found"
    assert client.get(f"/v1/atelier/artworks/{ART}/copies").status_code == 404


def test_an_album_sets_how_many_copies_its_new_pieces_start_with(books):
    from app.routers import atelier

    assert atelier._edition_default(CAT) == 5
    changed = client.patch(f"/v1/atelier/categories/{CAT}", json={"edition_default": 10}, headers=STAFF)
    assert changed.status_code == 200 and changed.json()["editionDefault"] == 10
    assert atelier._edition_default(CAT) == 10
    assert editions.DEFAULT_SIZE == 5
