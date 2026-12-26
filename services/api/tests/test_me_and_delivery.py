"""A buyer's addresses, certificates, notifications and leaving; and asking Goyar for riders (with a pretend Goyar)."""

import itertools
from datetime import datetime, timezone

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app import accounts, catalogue, certificates, db, goyar, notices
from app.config import settings
from app.deps import auth
from app.main import app

client = TestClient(app)
BUYER = {"Authorization": "Bearer buyer"}
OTHER = {"Authorization": "Bearer other"}
STAFF = {"Authorization": "Bearer staff"}
BUYER_ID = "11111111-1111-1111-1111-111111111111"
USERS = {
    "buyer": {"id": BUYER_ID, "email": "amaka@example.test", "user_metadata": {"full_name": "Amaka Obi"}},
    "other": {"id": "22222222-2222-2222-2222-222222222222", "email": "tunde@example.test"},
    "staff": {"id": "33333333-3333-3333-3333-333333333333", "email": "boss@uncollos.test", "email_confirmed_at": "2026-12-01T00:00:00Z"},
}
ART = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
ORDER = "00000000-0000-0000-0000-000000000001"
CODE = "0123456789abcdef0123456789abcdef"
HOME = {"label": "Home", "name": "Amaka Obi", "phone": "0803 000 0000", "street": "12 Aba Road", "city": "Port Harcourt", "state": "Rivers"}
PICKUP = {"placeName": "Uncollos studio", "area": "GRA", "contact": "Dwayne", "lat": 4.81, "lng": 7.00}


def matches(row, params):
    for key, want in params.items():
        if key in ("select", "order", "limit", "offset"):
            continue
        if key == "or":  # only the one shape this code uses: (user_id.eq.X,user_id.is.null)
            user = want[1:-1].split(",")[0].removeprefix("user_id.eq.")
            if row.get("user_id") not in (user, None):
                return False
            continue
        value = row.get(key)
        if want == "is.null":
            ok = value is None
        elif want.startswith("eq."):
            ok = (str(value).lower() if isinstance(value, bool) else str(value)) == want[3:]
        elif want.startswith("in.("):
            ok = str(value) in want[4:-1].split(",")
        elif want.startswith("not.in.("):
            ok = str(value) not in want[8:-1].split(",")
        else:
            raise AssertionError(f"the pretend database does not know {want}")
        if not ok:
            return False
    return True


class Goyar:
    """Stands in for Goyar's server: remembers what it was asked and hands out the events a test puts in."""

    def __init__(self):
        self.calls, self.events, self.down = [], [], False

    def __call__(self, method, path, body=None):
        if self.down:
            raise HTTPException(status_code=503, detail="Goyar did not answer. Try again.")
        self.calls.append((method, path, body))
        if path == "/quote":
            return {"fee_naira": 1800, "eta_minutes": 35}
        if (method, path) == ("GET", "/events"):
            return list(self.events)
        if path == "/events/ack":
            self.events = [e for e in self.events if e["id"] not in body["ids"]]
            return {"marked": len(body["ids"])}
        return {"id": 1, "order_ref": (body or {}).get("order_ref", ""), "status": "requested"}

    def say(self, kind, ref, data=None):
        self.events.append({"id": len(self.calls) + len(self.events) + 1, "order_ref": ref, "kind": kind, "data": data})

    def sent(self, path):
        return [body for _, p, body in self.calls if p == path]


@pytest.fixture(autouse=True)
def world(monkeypatch):
    now = lambda: datetime.now(timezone.utc).isoformat()  # noqa: E731
    tables = {name: [] for name in ("addresses", "push_tokens", "user_notices", "notice_reads", "stores", "delivery_settings", "order_deliveries", "ticket_orders", "ticket_payments", "tickets")}
    tables["artworks"] = [{"id": ART, "title": "Bauhaus", "edition_size": 5, "creator_name": "[Creator name]", "image_url": "https://pictures.test/a.jpg", "created_at": "2026-12-05T00:00:00+00:00"}]
    tables["orders"] = [{"id": ORDER, "number": "UN-1001", "user_id": BUYER_ID, "status": "paid", "steps": {"paid": now()}, "name": "Amaka Obi", "phone": "0803 000 0000",
                         "street": "12 Aba Road", "city": "Port Harcourt", "state": "Rivers",
                         "email": "amaka@example.test", "note": "", "items_total": 35000, "delivery_fee": 1500, "total": 36500, "delivery_time": "Today", "created_at": now(), "paid_at": now()}]
    tables["order_items"] = [{"order_id": ORDER, "kind": "art", "piece_id": ART, "title": "Bauhaus", "detail": "16 × 20 in · Black Classic frame", "qty": 1, "unit_price": 35000, "position": 0}]
    tables["artwork_copies"] = [{"id": "c1", "artwork_id": ART, "copy_no": 3, "order_id": ORDER, "user_id": BUYER_ID, "sold_at": "2026-12-06T10:05:00+00:00",
                                 "qr_token": CODE, "show_owner": False, "owner_name": "", "store_id": None, "store_sold_at": None}]
    ids = itertools.count(1)

    def select(table, params):
        rows = [dict(r) for r in tables[table] if matches(r, params)]
        return rows[int(params.get("offset", 0)):][: int(params.get("limit", 1000))]

    def insert(table, row, explain=False):
        new = {"id": f"d0000000-0000-0000-0000-{next(ids):012d}", "created_at": now(), **row}
        if table == "order_deliveries":
            new = {"lat": None, "lng": None, "ref": None, "fee": None, "pickup_code": None, "delivery_code": None, "rider": None, "note": "", **new}
        tables[table].append(new)
        return dict(new)

    def update(table, params, patch):
        hit = [r for r in tables[table] if matches(r, params)]
        for r in hit:
            r.update(patch)
        return [dict(r) for r in hit]

    def upsert(table, row, on_conflict):
        found = next((r for r in tables[table] if r.get(on_conflict) == row[on_conflict]), None)
        if found:
            found.update(row)
        else:
            tables[table].append(dict(row))
        return dict(row)

    def delete(table, params):
        tables[table][:] = [r for r in tables[table] if not matches(r, params)]

    for name, fake in (("select", select), ("insert", insert), ("update", update), ("upsert", upsert), ("delete", delete)):
        monkeypatch.setattr(db, name, fake)
    monkeypatch.setattr(auth, "_get_user", lambda token: USERS[token] if token in USERS else (_ for _ in ()).throw(HTTPException(401, "Sign in required")))
    monkeypatch.setattr(notices, "_send", lambda tokens, title, body, data, image="": len(tokens))
    return tables


@pytest.fixture
def pretend_goyar(monkeypatch):
    fake = Goyar()
    monkeypatch.setattr(settings, "goyar_api_url", "https://goyar.test")
    monkeypatch.setattr(settings, "goyar_api_key", "k")
    monkeypatch.setattr(goyar, "_call", fake)
    return fake


# ---- addresses

def test_the_first_address_is_the_main_one_and_a_new_main_replaces_it(world):
    first = client.post("/v1/me/addresses", json=HOME, headers=BUYER).json()
    assert [a["isMain"] for a in first] == [True]
    both = client.post("/v1/me/addresses", json={**HOME, "label": "Office", "isMain": True}, headers=BUYER).json()
    assert [(a["label"], a["isMain"]) for a in both] == [("Office", True), ("Home", False)]
    left = client.delete(f"/v1/me/addresses/{both[0]['id']}", headers=BUYER).json()
    assert [(a["label"], a["isMain"]) for a in left] == [("Home", True)]


def test_an_address_is_private_and_checked(world):
    mine = client.post("/v1/me/addresses", json=HOME, headers=BUYER).json()[0]
    assert client.get("/v1/me/addresses", headers=OTHER).json() == []
    assert client.put(f"/v1/me/addresses/{mine['id']}", json=HOME, headers=OTHER).status_code == 404
    assert client.delete(f"/v1/me/addresses/{mine['id']}", headers=OTHER).status_code == 404
    assert client.post("/v1/me/addresses", json={**HOME, "phone": "12"}, headers=BUYER).status_code == 422
    assert client.post("/v1/me/addresses", json={**HOME, "lat": 4.8}, headers=BUYER).status_code == 422  # half a pin
    assert client.get("/v1/me/addresses").status_code == 401


# ---- certificates

def test_a_scanned_code_says_what_the_copy_is_and_keeps_the_owner_private(world):
    got = client.get(f"/v1/certificates/{CODE}").json()
    assert (got["kind"], got["title"], got["artist"], got["copyNo"], got["editionSize"]) == ("copy", "Bauhaus", "Uncollos", 3, 5)
    assert got["owner"] == certificates.PRIVATE and got["soldOn"] == "2026-12-06"
    assert "amaka" not in str(got).lower() and "0803" not in str(got)


def test_the_owner_can_show_their_account_name_and_take_it_off(world):
    path = f"/v1/me/copies/{ART}/certificate"
    assert client.put(path, json={"showOwner": True}, headers=BUYER).json()["showOwner"] is True
    assert client.get(f"/v1/certificates/{CODE}").json()["owner"] == "Amaka Obi"
    client.put(path, json={"showOwner": False}, headers=BUYER)
    assert client.get(f"/v1/certificates/{CODE}").json()["owner"] == certificates.PRIVATE
    assert client.put(path, json={"showOwner": True}, headers=OTHER).status_code == 404  # not their copy


def test_no_frame_gives_general_information_only_and_a_cancelled_order_is_void(world):
    world["order_items"][0]["detail"] = "16 × 20 in · no frame"
    got = client.get(f"/v1/certificates/{CODE}").json()
    assert got["kind"] == "print" and got["copyNo"] is None and got["owner"] is None
    world["orders"][0]["status"] = "cancelled"
    assert client.get(f"/v1/certificates/{CODE}").json()["kind"] == "void"


def test_a_code_that_is_not_ours_is_not_found(world):
    for code in ("f" * 32, "not-a-code", "A" * 32):
        assert client.get(f"/v1/certificates/{code}").status_code == 404


def test_stickers_carry_a_square_pattern_and_the_address(world):
    got = client.get(f"/v1/atelier/orders/{ORDER}/labels", headers=STAFF).json()
    assert got[0]["url"] == f"https://c.uncollos.site/c/{CODE}" and got[0]["copyNo"] == 3
    assert got[0]["qrSvg"].startswith("<svg") and "</svg>" in got[0]["qrSvg"]
    assert client.get(f"/v1/atelier/orders/{ORDER}/labels", headers=BUYER).status_code == 404


# ---- notifications

def test_moving_an_order_tells_the_buyer_and_moving_back_does_not(world):
    client.post("/v1/me/push-token", json={"token": "ExponentPushToken[abcdefghij12345]"}, headers=BUYER)
    assert client.patch(f"/v1/atelier/orders/{ORDER}", json={"status": "made"}, headers=STAFF).status_code == 200
    client.patch(f"/v1/atelier/orders/{ORDER}", json={"status": "paid"}, headers=STAFF)
    box = client.get("/v1/me/notifications", headers=BUYER).json()
    assert [n["title"] for n in box["notices"]] == ["Your order is framed"] and box["unread"] == 1
    assert client.post("/v1/me/notifications/read", headers=BUYER).status_code == 204
    assert client.get("/v1/me/notifications", headers=BUYER).json()["unread"] == 0
    assert client.get("/v1/me/notifications", headers=OTHER).json()["notices"] == []


def test_a_message_to_everyone_reaches_everyone_and_only_a_super_admin_sends_it(world):
    body = {"title": "New pieces", "body": "Come and look."}
    assert client.post("/v1/atelier/notifications", json=body, headers=BUYER).status_code == 404
    assert client.post("/v1/atelier/notifications", json=body, headers=STAFF).status_code == 200
    for who in (BUYER, OTHER):
        assert [n["title"] for n in client.get("/v1/me/notifications", headers=who).json()["notices"]] == ["New pieces"]


def test_a_test_alert_goes_only_to_the_senders_own_phones(world):
    world["push_tokens"].extend([{"token": "ExponentPushToken[boss]", "user_id": USERS["staff"]["id"]}, {"token": "ExponentPushToken[amaka]", "user_id": BUYER_ID}])
    res = client.post("/v1/atelier/notifications/test", json={"title": "Test", "body": "Does this arrive?"}, headers=STAFF)
    assert res.json() == {"phones": 1, "sent": 1}
    assert client.get("/v1/me/notifications", headers=BUYER).json()["notices"] == []  # nobody's list gets it
    bad = {"title": "Test", "body": "With a picture", "imageUrl": "https://example.test/x.jpg"}
    assert client.post("/v1/atelier/notifications/test", json=bad, headers=STAFF).status_code == 422


def test_only_a_real_push_token_is_kept(world):
    assert client.post("/v1/me/push-token", json={"token": "anything"}, headers=BUYER).status_code == 422
    assert world["push_tokens"] == []


# ---- leaving

def test_deleting_an_account_removes_the_person_and_keeps_the_paid_order(world, monkeypatch):
    gone = []
    monkeypatch.setattr(accounts, "_delete_sign_in", gone.append)
    client.post("/v1/me/addresses", json=HOME, headers=BUYER)
    client.put(f"/v1/me/copies/{ART}/certificate", json={"showOwner": True}, headers=BUYER)
    assert client.post("/v1/me/delete", json={"confirm": "yes"}, headers=BUYER).status_code == 422
    assert client.post("/v1/me/delete", json={"confirm": "DELETE"}, headers=BUYER).status_code == 204
    assert gone == [BUYER_ID] and world["addresses"] == []
    assert world["artwork_copies"][0]["user_id"] is None
    assert client.get(f"/v1/certificates/{CODE}").json()["owner"] == certificates.PRIVATE
    assert len(world["orders"]) == 1


def test_staff_and_partner_stores_cannot_delete_themselves_by_accident(world, monkeypatch):
    monkeypatch.setattr(accounts, "_delete_sign_in", lambda user_id: pytest.fail("nothing should be deleted"))
    assert client.post("/v1/me/delete", json={"confirm": "DELETE"}, headers=STAFF).status_code == 409
    world["stores"].append({"id": "s1", "user_id": BUYER_ID, "status": "partner"})
    assert client.post("/v1/me/delete", json={"confirm": "DELETE"}, headers=BUYER).status_code == 409


# ---- Goyar

def _ready_with_pin(world):
    world["orders"][0]["status"] = "ready"
    assert client.put("/v1/atelier/delivery-settings", json=PICKUP, headers=STAFF).status_code == 200
    goyar.pin(ORDER, 4.84, 7.01)


def ask(body=None):
    return client.post(f"/v1/atelier/orders/{ORDER}/goyar", json=body or {}, headers=STAFF)


def test_without_goyar_connected_nothing_can_be_asked(world):
    assert client.get(f"/v1/atelier/orders/{ORDER}/goyar", headers=STAFF).json()["configured"] is False
    assert ask().status_code == 409


def test_a_rider_needs_a_ready_order_and_a_map_pin(world, pretend_goyar):
    client.put("/v1/atelier/delivery-settings", json=PICKUP, headers=STAFF)
    assert "Ready" in ask().json()["detail"]
    world["orders"][0]["status"] = "ready"
    assert "pin" in ask().json()["detail"]
    assert ask({"lat": 4.84, "lng": 7.01}).status_code == 200  # staff type the pin


def test_asking_once_sends_the_order_and_asking_twice_is_refused(world, pretend_goyar):
    _ready_with_pin(world)
    got = ask().json()
    assert got["status"] == "requested" and got["fee"] == 1800 and len(got["pickupCode"]) == 4
    sent = pretend_goyar.sent("/deliveries")[0]
    assert sent["order_ref"] == "UN-1001-1" and sent["fee_naira"] == 1800 and sent["pickup_code"] != sent["delivery_code"]
    assert sent["drop"]["address"] == "12 Aba Road, Port Harcourt, Rivers"
    assert ask().status_code == 409 and len(pretend_goyar.sent("/deliveries")) == 1


def test_no_answer_from_goyar_sends_the_same_reference_and_codes_again(world, pretend_goyar, monkeypatch):
    _ready_with_pin(world)
    real = pretend_goyar.__call__

    def lost(method, path, body=None):
        real(method, path, body)
        if path == "/deliveries" and len(pretend_goyar.sent("/deliveries")) == 1:
            raise HTTPException(status_code=503, detail="Goyar did not answer. Try again.")
        return {"fee_naira": 1800, "eta_minutes": 35}

    monkeypatch.setattr(goyar, "_call", lost)
    assert ask().status_code == 503
    assert ask().status_code == 200
    first, second = pretend_goyar.sent("/deliveries")
    assert (first["order_ref"], first["pickup_code"], first["delivery_code"]) == (second["order_ref"], second["pickup_code"], second["delivery_code"])


def test_what_goyar_reports_moves_the_order_and_tells_the_buyer(world, pretend_goyar):
    _ready_with_pin(world)
    ask()
    rider = {"rider_first_name": "Tunde", "vehicle_type": "motorbike", "vehicle_colour": "red", "vehicle_plate": "PH-123"}
    pretend_goyar.say("assigned", "UN-1001-1", rider)
    goyar.sync()
    seen = client.get(f"/v1/orders/{ORDER}/delivery", headers=BUYER).json()
    assert seen["riderFirstName"] == "Tunde" and seen["vehicle"] == "red motorbike" and len(seen["deliveryCode"]) == 4
    assert client.get(f"/v1/orders/{ORDER}/delivery", headers=OTHER).status_code == 404
    pretend_goyar.say("picked_up", "UN-1001-1")
    goyar.sync()
    assert world["orders"][0]["status"] == "sent"
    pretend_goyar.say("delivered", "UN-1001-1")
    goyar.sync()
    assert world["orders"][0]["status"] == "delivered" and pretend_goyar.events == []
    assert [n["title"] for n in world["user_notices"]] == ["Your order is on its way", "Delivered"]
    assert client.get(f"/v1/orders/{ORDER}/delivery", headers=BUYER).json()["deliveryCode"] is None  # over: nothing to show


def test_a_parcel_that_comes_back_can_be_asked_for_again_under_a_new_reference(world, pretend_goyar):
    _ready_with_pin(world)
    ask()
    for kind in ("picked_up", "failed", "returned"):
        pretend_goyar.say(kind, "UN-1001-1")
        goyar.sync()
    assert world["orders"][0]["status"] == "ready" and "sent" not in world["orders"][0]["steps"]
    assert ask().status_code == 200
    assert pretend_goyar.sent("/deliveries")[-1]["order_ref"] == "UN-1001-2"
    pretend_goyar.say("delivered", "UN-1001-1")  # late news about the old try changes nothing
    goyar.sync()
    assert world["orders"][0]["status"] == "ready"


def test_outside_port_harcourt_the_price_is_ours_and_goyar_is_told_so(world, pretend_goyar, monkeypatch):
    monkeypatch.setattr(catalogue, "list_shipping", lambda: [catalogue.ShippingArea(id="rest", name="Rest of Nigeria", how_long="3 to 5 days", fee=2500)])
    _ready_with_pin(world)
    world["orders"][0].update(state="Lagos", city="Ikeja")
    seen = client.get(f"/v1/atelier/orders/{ORDER}/goyar", headers=STAFF).json()
    assert seen["agreed"] is True and seen["fee"] == 2500
    assert ask().json()["fee"] == 2500
    sent = pretend_goyar.sent("/deliveries")[0]
    assert sent["agreed_price"] is True and sent["fee_naira"] == 2500 and pretend_goyar.sent("/quote") == []
