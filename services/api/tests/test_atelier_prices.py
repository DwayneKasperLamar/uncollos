"""The price list endpoints (staff only), with the database faked by a small in-memory one."""

import copy

import pytest
from fastapi.testclient import TestClient

from app import catalogue, db
from app.deps import auth
from app.main import app
from tests.test_catalogue import ART_A, ART_B, CAT_LAND, CAT_MIN, S1, S2, S3, TABLES, ARTWORKS

client = TestClient(app)
STAFF = {"Authorization": "Bearer staff-token"}


def _match(row: dict, params: dict[str, str]) -> bool:
    for key, want in params.items():
        if key in ("select", "limit", "offset", "order"):
            continue
        have = row.get(key)
        if want == "is.null":
            if have is not None:
                return False
        elif want.startswith("eq.") and key in row:  # a column the stand-in rows do not carry (active, status) is not filtered on
            value = want[3:]
            if str(have).lower() != value.lower():
                return False
    return True


@pytest.fixture
def mem(monkeypatch):
    tables = copy.deepcopy(TABLES)
    tables["artworks"] = copy.deepcopy(ARTWORKS)
    counter = {"n": 100}

    def select(table, params):
        rows = [r for r in tables[table] if _match(r, params)]
        return rows[int(params.get("offset", 0)):][: int(params["limit"])] if "limit" in params else rows

    def insert(table, row, explain=False):
        counter["n"] += 1
        new = {"id": f"id-{counter['n']}", "published": True, **row}
        tables[table].append(new)
        return new

    def update(table, params, patch):
        hit = [r for r in tables[table] if _match(r, params)]
        for r in hit:
            r.update(patch)
        return hit

    def delete(table, params):
        tables[table] = [r for r in tables[table] if not _match(r, params)]

    def upsert(table, row, on_conflict):
        keys = on_conflict.split(",")
        for r in tables[table]:
            if all(r[k] == row[k] for k in keys):
                r.update(row)
                return r
        tables[table].append(dict(row))
        return row

    monkeypatch.setattr(auth, "_get_user", lambda t: {"id": "u1", "email": "boss@uncollos.test", "email_confirmed_at": "2026-12-01T00:00:00Z"})
    for name, fn in (("select", select), ("insert", insert), ("update", update), ("delete", delete), ("upsert", upsert)):
        monkeypatch.setattr(db, name, fn)
    # the catalogue module reads through db.select, which is now the memory one
    catalogue.clear_cache()
    yield tables
    catalogue.clear_cache()


def put(path, body):
    return client.put(f"/v1/atelier{path}", headers=STAFF, json=body)


def test_only_staff_may_touch_prices(mem):
    assert client.get("/v1/atelier/prices").status_code == 404
    assert client.put("/v1/atelier/prices", json={"cells": []}).status_code == 404


def test_the_price_page_lists_shapes_sizes_and_what_is_set(mem):
    body = client.get("/v1/atelier/prices", headers=STAFF).json()
    assert body["ready"] is True
    assert [s["label"] for s in body["shapes"][0]["sizes"]] == ["9 × 12 in", "12 × 16 in", "18 × 24 in"]
    assert body["starting"][S1] == {"framed": 28000, "unframed": 30000}
    assert body["byCategory"][CAT_LAND][S1] == {"framed": None, "unframed": 32000}
    assert body["styleExtras"]["classic"][S1] == 5000 and body["colourExtras"] == {"walnut": 3000}
    minimal = [c for c in body["categories"] if c["id"] == CAT_MIN][0]
    assert minimal["pictures"] == 2 and minimal["unpriced"] == 1  # Odd Shape has no sizes at all


def test_before_migration_0008_the_page_says_so(mem, monkeypatch):
    monkeypatch.setattr(db, "table_exists", lambda table: False)
    assert client.get("/v1/atelier/prices", headers=STAFF).json() == {"ready": False, "shapes": [], "categories": [], "starting": {}, "byCategory": {}, "styles": [], "colours": [], "styleExtras": {}, "colourExtras": {}}
    assert put("/prices", {"cells": [{"sizeId": S1, "framed": False, "amount": 1}]}).status_code == 409


def test_setting_a_starting_price_adds_or_changes_it(mem):
    assert put("/prices", {"cells": [{"sizeId": S3, "framed": True, "amount": 70000}, {"sizeId": S1, "framed": False, "amount": 31000}]}).json() == {"saved": 2}
    rows = [r for r in mem["size_prices"] if r["category_id"] is None and r["artwork_id"] is None]
    assert {(r["size_id"], r["framed"]): r["amount"] for r in rows}[(S3, True)] == 70000
    assert {(r["size_id"], r["framed"]): r["amount"] for r in rows}[(S1, False)] == 31000
    assert len([r for r in rows if r["size_id"] == S1 and not r["framed"]]) == 1  # changed, not duplicated


def test_a_category_price_and_a_picture_price(mem):
    put("/prices", {"cells": [{"sizeId": S2, "framed": False, "categoryId": CAT_MIN, "amount": 47000}, {"sizeId": S2, "framed": False, "artworkId": ART_B, "amount": 49000}]})
    assert client.post("/v1/quote", json={"artworkId": ART_B, "sizeIndex": 1, "colour": "oak", "style": "classic"}).json()["lines"][0]["amount"] == 49000


def test_an_empty_box_clears_the_price(mem):
    put("/prices", {"cells": [{"sizeId": S2, "framed": False, "amount": None}]})
    assert client.get(f"/v1/artworks/{ART_A}").json()["sizes"] == [[9, 12]]  # 12 x 16 is no longer for sale


def test_a_price_cannot_be_negative_or_for_both_a_category_and_a_picture(mem):
    assert put("/prices", {"cells": [{"sizeId": S1, "framed": False, "amount": -5}]}).status_code == 422
    assert put("/prices", {"cells": [{"sizeId": S1, "framed": False, "categoryId": CAT_MIN, "artworkId": ART_B, "amount": 5}]}).status_code == 422


@pytest.mark.parametrize("cell", [{"sizeId": "nope"}, {"sizeId": "99999999-0000-0000-0000-000000000009"}, {"sizeId": S1, "categoryId": "99999999-0000-0000-0000-000000000009"}])
def test_a_price_for_something_that_does_not_exist_is_refused(mem, cell):
    assert put("/prices", {"cells": [{"framed": False, "amount": 5, **cell}]}).status_code == 422


def test_frame_extras(mem):
    assert put("/frame-prices", {"styles": [{"key": "slim", "sizeId": S2, "amount": 3500}, {"key": "classic", "sizeId": S1, "amount": None}], "colours": [{"key": "oak", "amount": 1000}]}).json() == {"saved": 3}
    assert {(r["style_key"], r["size_id"]): r["amount"] for r in mem["frame_style_prices"]} == {("slim", S1): 2000, ("slim", S2): 3500}
    assert {r["colour_key"]: r["amount"] for r in mem["frame_colour_prices"]} == {"walnut": 3000, "oak": 1000}
    assert put("/frame-prices", {"styles": [{"key": "baroque", "sizeId": S1, "amount": 1}]}).status_code == 422


def test_adding_a_size_checks_the_shape(mem):
    ok = client.post("/v1/atelier/sizes", headers=STAFF, json={"ratio": [3, 4], "widthIn": 15, "heightIn": 20})
    assert ok.status_code == 201 and ok.json()["label"] == "15 × 20 in" and ok.json()["isDefault"] is False
    stretched = client.post("/v1/atelier/sizes", headers=STAFF, json={"ratio": [3, 4], "widthIn": 15, "heightIn": 21})
    assert stretched.status_code == 422 and "stretched" in stretched.json()["detail"]
    assert client.post("/v1/atelier/sizes", headers=STAFF, json={"ratio": [3, 4], "widthIn": 9, "heightIn": 12}).status_code == 409
    assert client.post("/v1/atelier/sizes", headers=STAFF, json={"ratio": [7, 9], "widthIn": 7, "heightIn": 9}).status_code == 422  # not a shape we sell


def test_a_size_can_be_hidden_and_made_the_default(mem):
    assert client.patch(f"/v1/atelier/sizes/{S2}", headers=STAFF, json={"published": False, "isDefault": True}).json() == {"ok": True}
    rows = {r["id"]: r for r in mem["size_options"]}
    assert rows[S2]["published"] is False and rows[S2]["is_default"] is True and rows[S1]["is_default"] is False
    assert client.get(f"/v1/artworks/{ART_A}").json()["sizes"] == [[9, 12]]
    assert client.patch(f"/v1/atelier/sizes/{S2}", headers=STAFF, json={}).status_code == 422


def test_one_pictures_prices_show_where_each_comes_from(mem):
    body = client.get(f"/v1/atelier/artworks/{ART_A}/prices", headers=STAFF).json()
    assert body["framed"] is False and body["category"] == "Landscape"
    first = body["sizes"][0]
    assert (first["own"], first["inherited"], first["inheritedFrom"], first["price"]) == (None, 32000, "category", 32000)
    assert body["sizes"][1]["inheritedFrom"] == "starting"
    assert client.get("/v1/atelier/artworks/not-an-id/prices", headers=STAFF).status_code == 422


def test_unpriced_groups_pictures_by_category(mem):
    body = client.get("/v1/atelier/unpriced", headers=STAFF).json()
    assert body["ready"] is True and body["sold"] == 3 and body["unpriced"] == 1
    assert body["categories"] == [{"id": CAT_MIN, "name": "Minimal", "pictures": 2, "unpriced": 1}]
    assert body["allUnpriced"] == [] and [p["title"] for p in body["pictures"]] == ["Odd Shape"]


def test_a_category_where_nothing_is_priced_is_named(mem):
    mem["size_prices"].clear()
    body = client.get("/v1/atelier/unpriced", headers=STAFF).json()
    assert body["allUnpriced"] == ["Landscape", "Minimal"] and body["unpriced"] == 3


def test_a_refused_save_tells_staff_the_databases_reason():
    class R:
        status_code, text = 400, '{"message":"permission denied for sequence artwork_code_seq","hint":null}'

        def json(self):
            return {"message": "permission denied for sequence artwork_code_seq", "hint": None}

    plain, explained = db._refused("artworks", R()), db._refused("artworks", R(), explain=True)
    assert plain.detail == "Could not save. Try again."  # the phone and the public never see database words
    assert explained.detail == "The database refused to save: permission denied for sequence artwork_code_seq"
