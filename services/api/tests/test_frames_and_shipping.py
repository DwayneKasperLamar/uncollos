"""Frame colours and styles, and delivery areas: the public lists the app reads and the staff endpoints behind the Atelier pages."""

import copy

import pytest
from fastapi.testclient import TestClient

from app import catalogue, db
from app.deps import auth
from app.main import app

client = TestClient(app)
STAFF = {"Authorization": "Bearer staff-token"}

AREA_PH, AREA_REST = "11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"


def fresh_tables():
    return {
        "frame_colours": [
            {"key": "black", "label": "Black", "hex": "#1B1B1D", "sort_order": 0, "active": True},
            {"key": "white", "label": "White", "hex": "#ECE8E0", "sort_order": 1, "active": True},
            {"key": "gold", "label": "Gold", "hex": "#C9A24B", "sort_order": 2, "active": True},
            {"key": "grey", "label": "Grey", "hex": "#8E9196", "sort_order": 3, "active": True},
            {"key": "oak", "label": "Oak", "hex": "#B98A52", "sort_order": 4, "active": False},
        ],
        "frame_styles": [
            {"key": "slim", "label": "Slim", "width_cm": 2, "sort_order": 0, "active": True},
            {"key": "classic", "label": "Classic", "width_cm": 4, "sort_order": 1, "active": True},
        ],
        "shipping_areas": [
            {"id": AREA_PH, "name": "Port Harcourt and Rivers State", "how_long": "Same day or within 24 hours", "fee": 1000, "published": True, "position": 0},
            {"id": AREA_REST, "name": "Rest of Nigeria", "how_long": "About 14 days", "fee": 2500, "published": True, "position": 1},
        ],
    }


def _match(row, params):
    for key, want in params.items():
        if key in ("select", "limit", "offset", "order"):
            continue
        if want.startswith("eq.") and str(row.get(key)).lower() != want[3:].lower():
            return False
    return True


@pytest.fixture
def mem(monkeypatch):
    tables = fresh_tables()
    seen = {"missing": set()}

    def select(table, params):
        rows = [r for r in tables[table] if _match(r, params)]
        order = [c for c in params.get("order", "").split(",") if c and "." not in c]
        return sorted(rows, key=lambda r: tuple(r.get(c) for c in order)) if order else rows

    def insert(table, row, explain=False):
        new = {"id": f"id-{len(tables[table]) + 1}", "published": True, **row}  # published: the database default
        tables[table].append(new)
        return new

    def update(table, params, patch):
        hit = [r for r in tables[table] if _match(r, params)]
        for r in hit:
            r.update(patch)
        return hit

    monkeypatch.setattr(auth, "_get_user", lambda t: {"id": "u1", "email": "boss@uncollos.test", "email_confirmed_at": "2026-12-01T00:00:00Z"})
    monkeypatch.setattr(db, "select", select)
    monkeypatch.setattr(db, "insert", insert)
    monkeypatch.setattr(db, "update", update)
    monkeypatch.setattr(db, "table_exists", lambda t: t not in seen["missing"])
    catalogue.clear_cache()
    tables["_seen"] = seen
    yield tables
    catalogue.clear_cache()


# ---- what the app reads ---------------------------------------------------------------------------------

def test_the_app_gets_the_switched_on_colours_in_order_default_first(mem):
    body = client.get("/v1/frames").json()
    assert [c["key"] for c in body["colours"]] == ["black", "white", "gold", "grey"]  # oak is off
    assert body["colours"][0] == {"key": "black", "label": "Black", "hex": "#1B1B1D"}
    assert [s["key"] for s in body["styles"]] == ["slim", "classic"]


def test_delivery_lines_are_the_published_areas_with_their_fees(mem):
    mem["shipping_areas"][1]["published"] = False
    assert client.get("/v1/shipping").json() == [{"id": AREA_PH, "name": "Port Harcourt and Rivers State", "howLong": "Same day or within 24 hours", "fee": 1000}]


def test_before_migration_0009_the_app_just_shows_no_delivery_lines(mem):
    mem["_seen"]["missing"].add("shipping_areas")
    assert client.get("/v1/shipping").json() == []


# ---- the Frames page ------------------------------------------------------------------------------------

def test_only_staff_reach_the_frames_and_shipping_pages(mem):
    for method, path in (("get", "/v1/atelier/frames"), ("get", "/v1/atelier/shipping")):
        assert getattr(client, method)(path).status_code == 404


def test_the_frames_page_shows_every_colour_and_which_is_the_default(mem):
    body = client.get("/v1/atelier/frames", headers=STAFF).json()
    assert [(c["key"], c["published"], c["isDefault"]) for c in body["colours"]] == [
        ("black", True, True), ("white", True, False), ("gold", True, False), ("grey", True, False), ("oak", False, False)]
    assert body["colours"][0]["hex"] == "#1B1B1D" and [s["key"] for s in body["styles"]] == ["slim", "classic"]


def test_a_colour_can_be_switched_off_and_on_again(mem):
    off = client.patch("/v1/atelier/frames/colours/gold", headers=STAFF, json={"published": False}).json()
    assert [c["published"] for c in off["colours"] if c["key"] == "gold"] == [False]
    assert "gold" not in [c["key"] for c in client.get("/v1/frames").json()["colours"]]
    on = client.patch("/v1/atelier/frames/colours/gold", headers=STAFF, json={"published": True}).json()
    assert [c["published"] for c in on["colours"] if c["key"] == "gold"] == [True]


def test_the_default_colour_cannot_be_switched_off_until_another_is_made_default(mem):
    refused = client.patch("/v1/atelier/frames/colours/black", headers=STAFF, json={"published": False})
    assert refused.status_code == 409 and "default" in refused.json()["detail"]
    made = client.patch("/v1/atelier/frames/colours/white", headers=STAFF, json={"isDefault": True}).json()
    assert [c["key"] for c in made["colours"] if c["isDefault"]] == ["white"]
    assert client.get("/v1/frames").json()["colours"][0]["key"] == "white"  # the app's first colour
    assert client.patch("/v1/atelier/frames/colours/black", headers=STAFF, json={"published": False}).status_code == 200


def test_making_a_switched_off_colour_the_default_switches_it_on(mem):
    made = client.patch("/v1/atelier/frames/colours/oak", headers=STAFF, json={"isDefault": True}).json()
    oak = [c for c in made["colours"] if c["key"] == "oak"][0]
    assert oak["published"] is True and oak["isDefault"] is True


def test_a_new_colour_starts_switched_off(mem):
    made = client.post("/v1/atelier/frames/colours", headers=STAFF, json={"label": "Forest green", "hex": "#2f5238"}).json()
    green = [c for c in made["colours"] if c["label"] == "Forest green"][0]
    assert green["key"] == "forest_green" and green["hex"] == "#2F5238" and green["published"] is False
    assert "forest_green" not in [c["key"] for c in client.get("/v1/frames").json()["colours"]]


@pytest.mark.parametrize("body,status", [({"label": "Rose", "hex": "pink"}, 422), ({"label": "Rose", "hex": "#12345"}, 422), ({"label": "  ", "hex": "#123456"}, 422), ({"label": "gold", "hex": "#123456"}, 409)])
def test_a_bad_colour_is_refused(mem, body, status):
    assert client.post("/v1/atelier/frames/colours", headers=STAFF, json=body).status_code == status


def test_styles_switch_off_but_one_always_stays(mem):
    assert client.patch("/v1/atelier/frames/styles/slim", headers=STAFF, json={"published": False}).status_code == 200
    last = client.patch("/v1/atelier/frames/styles/classic", headers=STAFF, json={"published": False})
    assert last.status_code == 409 and "At least one" in last.json()["detail"]
    assert client.patch("/v1/atelier/frames/styles/nope", headers=STAFF, json={"published": True}).status_code == 404


def test_an_unknown_colour_is_not_found_and_an_empty_change_is_refused(mem):
    assert client.patch("/v1/atelier/frames/colours/nope", headers=STAFF, json={"published": True}).status_code == 404
    assert client.patch("/v1/atelier/frames/colours/gold", headers=STAFF, json={}).status_code == 422


# ---- the Shipping page ----------------------------------------------------------------------------------

def test_shipping_lists_every_area_with_its_fee(mem):
    body = client.get("/v1/atelier/shipping", headers=STAFF).json()
    assert [(a["name"], a["fee"], a["published"]) for a in body] == [("Port Harcourt and Rivers State", 1000, True), ("Rest of Nigeria", 2500, True)]


def test_an_area_is_added_edited_and_switched_off(mem):
    added = client.post("/v1/atelier/shipping", headers=STAFF, json={"name": " Abuja ", "howLong": "3 to 5 days", "fee": 4000}).json()
    abuja = [a for a in added if a["name"] == "Abuja"][0]
    assert abuja["howLong"] == "3 to 5 days" and abuja["fee"] == 4000
    edited = client.patch(f"/v1/atelier/shipping/{AREA_REST}", headers=STAFF, json={"fee": 3000, "published": False}).json()
    assert [(a["fee"], a["published"]) for a in edited if a["id"] == AREA_REST] == [(3000, False)]
    assert [a["name"] for a in client.get("/v1/shipping").json()] == ["Port Harcourt and Rivers State", "Abuja"]  # Rest of Nigeria is off, Abuja was added on


@pytest.mark.parametrize("body,status", [
    ({"name": "rest of nigeria", "howLong": "x", "fee": 1}, 409), ({"name": "Abuja", "howLong": "x", "fee": -1}, 422),
    ({"name": "", "howLong": "x", "fee": 1}, 422), ({"name": "Abuja", "howLong": "", "fee": 1}, 422)])
def test_a_bad_area_is_refused(mem, body, status):
    assert client.post("/v1/atelier/shipping", headers=STAFF, json=body).status_code == status


def test_editing_an_unknown_or_empty_area_is_refused(mem):
    assert client.patch("/v1/atelier/shipping/not-an-id", headers=STAFF, json={"fee": 1}).status_code == 404
    assert client.patch("/v1/atelier/shipping/33333333-3333-3333-3333-333333333333", headers=STAFF, json={"fee": 1}).status_code == 404
    assert client.patch(f"/v1/atelier/shipping/{AREA_PH}", headers=STAFF, json={}).status_code == 422
    assert client.patch(f"/v1/atelier/shipping/{AREA_PH}", headers=STAFF, json={"name": "Rest of Nigeria"}).status_code == 409


def test_before_migration_0009_shipping_says_what_to_run(mem):
    mem["_seen"]["missing"].add("shipping_areas")
    r = client.get("/v1/atelier/shipping", headers=STAFF)
    assert r.status_code == 409 and "0009" in r.json()["detail"]
