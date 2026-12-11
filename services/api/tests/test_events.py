"""Events and tickets: what the app reads, and the staff endpoints behind the Atelier's Events page."""

import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app import catalogue, db
from app.deps import auth
from app.main import app

client = TestClient(app)
STAFF = {"Authorization": "Bearer staff-token"}
EV1, EV2, EV3 = ("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "cccccccc-cccc-cccc-cccc-cccccccccccc")
T1, T2 = "dddddddd-dddd-dddd-dddd-dddddddddddd", "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee"


def iso(days):
    return (datetime.now(timezone.utc) + timedelta(days=days)).isoformat()


def fresh():
    base = {"venue": "[Venue]", "city": "Port Harcourt", "about": "", "cover_colour": "#7A4858"}
    return {
        "events": [
            {"id": EV1, "title": "Soon", "starts_at": iso(5), "published": True, **base},
            {"id": EV2, "title": "Sooner", "starts_at": iso(2), "published": True, **base},
            {"id": EV3, "title": "Draft", "starts_at": iso(3), "published": False, **base},
            {"id": "ffffffff-ffff-ffff-ffff-ffffffffffff", "title": "Long over", "starts_at": iso(-9), "published": True, **base},
        ],
        "event_tickets": [
            {"id": T1, "event_id": EV1, "name": "General", "price": 5000, "quantity": 10, "sold": 10, "position": 0},
            {"id": T2, "event_id": EV1, "name": "VIP", "price": 20000, "quantity": 5, "sold": 1, "position": 1},
        ],
    }


def _match(row, params):
    return all(str(row.get(k)).lower() == v[3:].lower() for k, v in params.items() if v.startswith("eq."))


@pytest.fixture
def mem(monkeypatch):
    tables, missing = fresh(), set()

    def select(table, params):
        rows = [r for r in tables[table] if _match(r, params)]
        order = params.get("order", "")
        if order == "starts_at.desc":
            rows = sorted(rows, key=lambda r: r["starts_at"], reverse=True)
        elif order:
            rows = sorted(rows, key=lambda r: tuple(r.get(c) for c in order.split(",") if "." not in c))
        return rows

    def insert(table, row, explain=False):
        new = {"id": str(uuid.uuid4()), "sold": 0, "position": 0, **row}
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
    monkeypatch.setattr(db, "table_exists", lambda t: t not in missing)
    catalogue.clear_cache()
    tables["_missing"] = missing
    yield tables
    catalogue.clear_cache()


def test_the_app_gets_switched_on_events_not_long_over_soonest_first(mem):
    body = client.get("/v1/events").json()
    assert [e["title"] for e in body] == ["Sooner", "Soon"]  # the draft and the long-over one are left out


def test_tickets_show_how_many_are_left_and_the_cheapest_open_one(mem):
    soon = next(e for e in client.get("/v1/events").json() if e["title"] == "Soon")
    assert [(t["name"], t["left"]) for t in soon["tickets"]] == [("General", 0), ("VIP", 4)]
    assert soon["fromPrice"] == 20000  # General is sold out, so the cheapest open ticket is VIP
    assert "sold" not in soon["tickets"][0] and "quantity" not in soon["tickets"][0]


def test_one_event_by_id_and_a_draft_is_not_found(mem):
    assert client.get(f"/v1/events/{EV1}").json()["title"] == "Soon"
    assert client.get(f"/v1/events/{EV3}").status_code == 404


def test_before_migration_0010_the_app_just_shows_no_events(mem):
    mem["_missing"].add("events")
    assert client.get("/v1/events").json() == []


def test_only_staff_reach_the_events_page(mem):
    assert client.get("/v1/atelier/events").status_code in (401, 403, 404)
    assert client.get("/v1/atelier/events", headers=STAFF).status_code == 200


def test_before_migration_0010_the_page_names_the_migration(mem):
    mem["_missing"].add("event_tickets")
    r = client.get("/v1/atelier/events", headers=STAFF)
    assert r.status_code == 409 and "0010" in r.json()["detail"]


def test_a_new_event_starts_as_a_draft_and_stays_out_of_the_app(mem):
    r = client.post("/v1/atelier/events", headers=STAFF, json={"title": "  Art   night ", "venue": "Gallery", "startsAt": iso(7), "coverColour": "#2f5d8a"})
    assert r.status_code == 201
    made = next(e for e in r.json() if e["title"] == "Art night")
    assert made["published"] is False and made["coverColour"] == "#2F5D8A"
    assert "Art night" not in [e["title"] for e in client.get("/v1/events").json()]
    client.patch(f"/v1/atelier/events/{made['id']}", headers=STAFF, json={"published": True})
    assert "Art night" in [e["title"] for e in client.get("/v1/events").json()]


def test_bad_event_input_is_refused(mem):
    assert client.post("/v1/atelier/events", headers=STAFF, json={"title": " ", "startsAt": iso(1)}).status_code == 422
    assert client.post("/v1/atelier/events", headers=STAFF, json={"title": "x", "startsAt": "tomorrow"}).status_code == 422
    assert client.post("/v1/atelier/events", headers=STAFF, json={"title": "x", "startsAt": iso(1), "coverColour": "red"}).status_code == 422
    assert client.patch(f"/v1/atelier/events/{EV1}", headers=STAFF, json={}).status_code == 422
    assert client.patch("/v1/atelier/events/not-an-id", headers=STAFF, json={"title": "x"}).status_code == 404


def test_ticket_types_are_added_and_edited_but_never_below_what_is_sold(mem):
    r = client.post(f"/v1/atelier/events/{EV2}/tickets", headers=STAFF, json={"name": "General", "price": 3000, "quantity": 50})
    assert r.status_code == 201
    assert client.post(f"/v1/atelier/events/{EV2}/tickets", headers=STAFF, json={"name": "general", "price": 1, "quantity": 1}).status_code == 409
    assert client.patch(f"/v1/atelier/event-tickets/{T1}", headers=STAFF, json={"quantity": 9}).status_code == 409  # 10 are sold
    ok = client.patch(f"/v1/atelier/event-tickets/{T2}", headers=STAFF, json={"price": 25000, "quantity": 8})
    assert ok.status_code == 200
    vip = next(t for e in ok.json() if e["id"] == EV1 for t in e["tickets"] if t["name"] == "VIP")
    assert (vip["price"], vip["quantity"], vip["sold"]) == (25000, 8, 1)
    assert client.post(f"/v1/atelier/events/{EV2}/tickets", headers=STAFF, json={"name": "Bad", "price": -1, "quantity": 1}).status_code == 422


def test_an_event_cover_picture_goes_to_our_events_folder_and_shows_in_the_app(mem, monkeypatch):
    import io

    from PIL import Image

    from app import cloudinary_store

    gone = []
    monkeypatch.setattr(cloudinary_store, "upload", lambda kind, name, data, ctype, private=False: {"url": f"https://res.cloudinary.com/x/{kind}/{name}.jpg", "public_id": f"Uncollos/{kind}/{name}"})
    monkeypatch.setattr(cloudinary_store, "destroy", lambda public_id, private=False: gone.append(public_id))
    buf = io.BytesIO()
    Image.new("RGB", (800, 600), "#336699").save(buf, "PNG")
    one = {"file": ("a.png", buf.getvalue(), "image/png")}
    first = client.post(f"/v1/atelier/events/{EV1}/photo", headers=STAFF, files=one)
    assert first.status_code == 201
    assert next(e for e in first.json() if e["id"] == EV1)["imageUrl"].startswith("https://res.cloudinary.com/x/events/")
    assert next(e for e in client.get("/v1/events").json() if e["id"] == EV1)["imageUrl"]
    client.post(f"/v1/atelier/events/{EV1}/photo", headers=STAFF, files=one)  # a second picture replaces the first and tidies it up
    assert len(gone) == 1 and gone[0].startswith("Uncollos/events/")
    assert client.post(f"/v1/atelier/events/{uuid.uuid4()}/photo", headers=STAFF, files=one).status_code == 404
