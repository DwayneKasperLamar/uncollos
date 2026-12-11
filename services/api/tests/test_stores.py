"""Partner stores: a store applies, a super admin approves it, it buys an album, prices what it holds, and buyers near it are sent there."""

import uuid
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app import audit, catalogue, db, editions, server_log, stores
from app.deps import auth
from app.main import app
from tests.test_orders import matches

client = TestClient(app)
now = lambda: datetime.now(timezone.utc).isoformat()  # noqa: E731
STAFF = {"Authorization": "Bearer staff"}
SHOP = {"Authorization": "Bearer shop"}
BUYER = {"Authorization": "Bearer buyer"}
CAT = "11111111-1111-1111-1111-111111111111"
A1, A2 = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1", "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2"
PHOTO = "https://res.cloudinary.com/demo/image/upload/v1/Uncollos/stores/photo/abc.jpg"
APPLY = {"name": "Lekki Frames", "contactName": "Tola", "phone": "0803 123 4567", "street": "12 Admiralty Way", "city": "Lekki", "state": "Lagos", "note": "", "goods": "Frames and furniture", "photoUrl": PHOTO, "lat": 6.45, "lng": 3.47}


def piece(pid, title, size=5):
    return {"id": pid, "title": title, "image_url": "https://res.cloudinary.com/x/image/upload/v1/a.jpg", "status": "live", "kind": "print", "category_id": CAT,
            "edition_size": size, "copies_sold": 0, "sold_out": False, "sort_order": 0, "created_at": "2026-12-05T10:00:00Z"}


@pytest.fixture(autouse=True)
def world(monkeypatch):
    tables = {"orders": [], "order_items": [], "store_notices": [], "store_products": [], "stores": [], "store_album_sales": [], "artwork_copies": [], "admin_audit": [], "server_logs": [],
              "artworks": [piece(A1, "Unicycle Rider"), piece(A2, "Orange Circle", size=1)]}

    def select(table, params):
        rows = [dict(r) for r in tables[table] if matches(r, params)]
        order = params.get("order", "")
        if order.endswith(".desc"):
            rows.sort(key=lambda r: r.get(order[:-5], 0), reverse=True)
        elif order and "," not in order and "." not in order:
            rows.sort(key=lambda r: r.get(order, 0))
        return rows[: int(params.get("limit", 1000))]

    def insert(table, row, explain=False):
        if table == "artwork_copies" and any(r["artwork_id"] == row["artwork_id"] and r["copy_no"] == row["copy_no"] for r in tables[table]):
            raise db.HTTPException(status_code=409, detail="taken")
        new = {"id": str(uuid.uuid4()), "status": "waiting" if table == "stores" else "requested" if table == "store_album_sales" else None,
               "created_at": now(), "requested_at": now(), "sold_at": now(), "note": "", "decline_reason": "", "active": True, **row}
        if table == "stores":
            new["status"] = "waiting"
        tables[table].append(new)
        return dict(new)

    def update(table, params, patch):
        hit = [r for r in tables[table] if matches(r, params)]
        for r in hit:
            r.update(patch)
        return [dict(r) for r in hit]

    users = {"staff": {"id": "s1", "email": "boss@uncollos.test", "email_confirmed_at": "2026-12-01T00:00:00Z"},
             "shop": {"id": "u-shop", "email": "shop@example.test"}, "buyer": {"id": "u-buyer", "email": "buyer@example.test"}}
    monkeypatch.setattr(auth, "_get_user", lambda token: users[token])
    monkeypatch.setattr(db, "select", select)
    monkeypatch.setattr(db, "insert", insert)
    monkeypatch.setattr(db, "update", update)
    monkeypatch.setattr(db, "table_exists", lambda name: True)
    monkeypatch.setattr(stores.settings, "cloudinary_cloud_name", "demo")
    monkeypatch.setattr(db, "column_exists", lambda table, column: True)
    monkeypatch.setattr(editions, "_ready", True)
    monkeypatch.setattr(audit, "available", lambda: True)
    monkeypatch.setitem(server_log._state, "ready", True)
    monkeypatch.setattr(catalogue, "config", lambda: SimpleNamespace(categories=[{"id": CAT, "name": "Unsullied", "is_published": True}]))
    return tables


def partner(world):
    assert client.post("/v1/stores", json=APPLY, headers=SHOP).status_code == 201
    sid = world["stores"][0]["id"]
    assert client.post(f"/v1/atelier/stores/{sid}/decision", json={"decision": "approve"}, headers=STAFF).status_code == 200
    return sid


def test_a_store_applies_and_waits_and_cannot_apply_twice(world):
    got = client.post("/v1/stores", json=APPLY, headers=SHOP).json()
    assert got["store"]["status"] == "waiting" and got["albums"] == []
    assert client.post("/v1/stores", json=APPLY, headers=SHOP).status_code == 409
    assert client.get("/v1/me/store", headers=BUYER).json()["store"] is None


def test_an_application_must_be_complete(world):
    assert client.post("/v1/stores", json={**APPLY, "phone": "12"}, headers=SHOP).status_code == 422
    assert client.post("/v1/stores", json={**APPLY, "name": " "}, headers=SHOP).status_code == 422
    assert client.post("/v1/stores", json=APPLY).status_code == 401


def test_only_a_super_admin_decides_and_only_a_partner_can_ask_for_albums(world):
    client.post("/v1/stores", json=APPLY, headers=SHOP)
    sid = world["stores"][0]["id"]
    assert client.post(f"/v1/atelier/stores/{sid}/decision", json={"decision": "approve"}, headers=BUYER).status_code == 404
    assert client.post("/v1/me/store/albums", json={"album": "Unsullied"}, headers=SHOP).status_code == 403  # still waiting
    assert client.post(f"/v1/atelier/stores/{sid}/decision", json={"decision": "approve"}, headers=STAFF).status_code == 200
    mine = client.get("/v1/me/store", headers=SHOP).json()
    assert mine["store"]["status"] == "partner" and [a["name"] for a in mine["albums"]] == ["Unsullied"]


def test_a_declined_store_sees_the_reason_and_may_apply_again(world):
    client.post("/v1/stores", json=APPLY, headers=SHOP)
    sid = world["stores"][0]["id"]
    client.post(f"/v1/atelier/stores/{sid}/decision", json={"decision": "decline", "reason": "No shop address"}, headers=STAFF)
    assert client.get("/v1/me/store", headers=SHOP).json()["store"]["declineReason"] == "No shop address"
    assert client.post("/v1/stores", json={**APPLY, "street": "5 Marina"}, headers=SHOP).json()["store"]["status"] == "waiting"


def test_an_album_goes_from_request_to_copies_in_the_store(world):
    sid = partner(world)
    assert client.post("/v1/me/store/albums", json={"album": "Unsullied"}, headers=SHOP).status_code == 201
    assert client.post("/v1/me/store/albums", json={"album": "Unsullied"}, headers=SHOP).status_code == 409
    sale = client.get("/v1/atelier/album-sales", headers=STAFF).json()[0]
    assert sale["status"] == "requested" and sale["storeName"] == "Lekki Frames"
    done = client.post(f"/v1/atelier/album-sales/{sale['id']}/deliver", json={"price": 90000}, headers=STAFF).json()
    assert done["given"] == 2
    assert client.post(f"/v1/atelier/album-sales/{sale['id']}/deliver", json={"price": 90000}, headers=STAFF).status_code == 409
    held = client.get("/v1/me/store", headers=SHOP).json()["holdings"]
    assert sorted(h["title"] for h in held) == ["Orange Circle", "Unicycle Rider"] and all(h["copyNo"] == 1 and not h["sold"] for h in held)
    # the copies count against the edition, and the single release is now fully out of our hands but still in a store
    single = world["artworks"][1]
    assert single["copies_sold"] == 1 and single["sold_out"] is False
    assert world["artworks"][0]["copies_sold"] == 1
    assert world["store_album_sales"][0]["store_id"] == sid


def test_a_store_prices_its_copy_and_marks_it_sold(world):
    partner(world)
    client.post("/v1/me/store/albums", json={"album": "Unsullied"}, headers=SHOP)
    sale = client.get("/v1/atelier/album-sales", headers=STAFF).json()[0]
    client.post(f"/v1/atelier/album-sales/{sale['id']}/deliver", json={"price": 1}, headers=STAFF)
    held = client.get("/v1/me/store", headers=SHOP).json()["holdings"]
    single = next(h for h in held if h["title"] == "Orange Circle")
    assert client.patch(f"/v1/me/store/holdings/{single['id']}", json={"price": 250000}, headers=SHOP).json()["holdings"]
    assert client.patch(f"/v1/me/store/holdings/{single['id']}", json={"price": 250000}, headers=BUYER).status_code == 403
    assert client.post(f"/v1/me/store/holdings/{single['id']}/sold", headers=SHOP).status_code == 200
    assert world["artworks"][1]["sold_out"] is True  # the last copy of a single release left the store
    assert client.patch(f"/v1/me/store/holdings/{single['id']}", json={"price": 1}, headers=SHOP).status_code == 409


def test_buyers_are_told_which_store_has_the_piece_and_the_near_ones_come_first(world):
    partner(world)
    client.post("/v1/me/store/albums", json={"album": "Unsullied"}, headers=SHOP)
    sale = client.get("/v1/atelier/album-sales", headers=STAFF).json()[0]
    client.post(f"/v1/atelier/album-sales/{sale['id']}/deliver", json={"price": 1}, headers=STAFF)
    held = client.get("/v1/me/store", headers=SHOP).json()["holdings"]
    rider = next(h for h in held if h["title"] == "Unicycle Rider")
    client.patch(f"/v1/me/store/holdings/{rider['id']}", json={"price": 180000}, headers=SHOP)
    here = client.get(f"/v1/artworks/{A1}/stores", params={"state": "Lagos State", "city": "lekki"}).json()
    assert [(h["storeName"], h["near"], h["sameCity"], h["price"]) for h in here] == [("Lekki Frames", True, True, 180000)]
    assert client.get(f"/v1/artworks/{A1}/stores", params={"state": "Abuja"}).json()[0]["near"] is False
    assert client.get(f"/v1/artworks/{A1}/stores").json()[0]["near"] is False


def test_an_order_for_a_piece_held_by_a_store_in_the_buyers_state_is_refused(world):
    partner(world)
    client.post("/v1/me/store/albums", json={"album": "Unsullied"}, headers=SHOP)
    sale = client.get("/v1/atelier/album-sales", headers=STAFF).json()[0]
    client.post(f"/v1/atelier/album-sales/{sale['id']}/deliver", json={"price": 1}, headers=STAFF)
    line = SimpleNamespace(kind="art", piece_id=A1, qty=1, title="Unicycle Rider")
    with pytest.raises(db.HTTPException) as err:
        editions.check_can_buy("u-buyer", [line], "Lagos")
    assert err.value.status_code == 409 and "Lekki Frames" in err.value.detail
    editions.check_can_buy("u-buyer", [line], "Kano")  # nobody near: the normal purchase goes ahead


def test_staff_actions_are_written_to_the_activity_log_and_errors_are_for_super_admins(world):
    partner(world)
    lines = client.get("/v1/atelier/logs/activity", headers=STAFF).json()
    assert lines[0]["action"] == "Approved a store" and lines[0]["who"] == "boss@uncollos.test" and lines[0]["target"] == "Lekki Frames"
    assert client.get("/v1/atelier/logs/activity", headers=BUYER).status_code == 404
    world["server_logs"].append({"id": "e1", "level": "ERROR", "category": "payments", "message": "bad signature", "created_at": "2026-12-11T10:00:00Z"})
    assert client.get("/v1/atelier/logs/errors", headers=STAFF).json()[0]["message"] == "bad signature"
    assert client.get("/v1/atelier/logs/errors", headers=BUYER).status_code == 404


def test_the_dashboard_counts_what_waits(world):
    client.post("/v1/stores", json=APPLY, headers=SHOP)
    assert client.get("/v1/atelier/dashboard", headers=STAFF).json()["storesWaiting"] == 1


def test_an_album_of_more_than_ten_pieces_is_not_offered_to_stores(world):
    for n in range(12):
        world["artworks"].append(piece(f"bbbbbbbb-bbbb-bbbb-bbbb-{n:012d}", f"Piece {n}"))
    partner(world)
    assert client.get("/v1/me/store", headers=SHOP).json()["albums"] == []
    assert client.post("/v1/me/store/albums", json={"album": "Unsullied"}, headers=SHOP).status_code == 409


def test_the_error_handler_writes_errors_and_does_not_loop(world):
    import logging
    handler = server_log.DbHandler()
    handler.emit(logging.LogRecord("uncollos.test", logging.ERROR, "f", 1, "it broke", None, None))
    assert world["server_logs"][-1]["message"] == "it broke"


# ---- photo, goods, location, notices, products and paying for an album

def deliver_one(world):
    partner(world)
    client.post("/v1/me/store/albums", json={"album": "Unsullied"}, headers=SHOP)
    return client.get("/v1/atelier/album-sales", headers=STAFF).json()[0]


def test_an_application_needs_a_photo_of_the_shop_and_the_goods_it_sells(world):
    assert client.post("/v1/stores", json={**APPLY, "photoUrl": ""}, headers=SHOP).status_code == 422
    assert client.post("/v1/stores", json={**APPLY, "photoUrl": "https://evil.test/x.jpg"}, headers=SHOP).status_code == 422
    assert client.post("/v1/stores", json={**APPLY, "goods": " "}, headers=SHOP).status_code == 422
    assert client.post("/v1/stores", json={**APPLY, "paperwork": "x", "paperworkUrl": "https://evil.test/p.pdf"}, headers=SHOP).status_code == 422
    assert client.post("/v1/stores", json={**APPLY, "lat": None}, headers=SHOP).status_code == 422  # one half of a location
    ok = client.post("/v1/stores", json={**APPLY, "paperworkUrl": PHOTO.replace("photo", "paperwork")}, headers=SHOP)
    assert ok.status_code == 201 and ok.json()["store"]["goods"] == "Frames and furniture" and ok.json()["store"]["paperworkUrl"]


def test_the_phone_location_decides_what_is_near(world):
    sale = deliver_one(world)
    client.post(f"/v1/atelier/album-sales/{sale['id']}/deliver", json={"price": 1}, headers=STAFF)
    close = client.get(f"/v1/artworks/{A1}/stores", params={"lat": 6.46, "lng": 3.46}).json()[0]
    assert close["near"] is True and close["distanceKm"] < 3 and close["sameCity"] is True
    far = client.get(f"/v1/artworks/{A1}/stores", params={"lat": 9.07, "lng": 7.40}).json()[0]  # Abuja
    assert far["near"] is False and far["distanceKm"] > 500
    # a Lagos buyer far from this Lagos store by phone is not sent to it, even though the state matches
    assert client.get(f"/v1/artworks/{A1}/stores", params={"state": "Lagos", "lat": 6.9, "lng": 3.0}).json()[0]["near"] is False
    # no phone location: the state decides
    assert client.get(f"/v1/artworks/{A1}/stores", params={"state": "Lagos"}).json()[0]["near"] is True


def test_an_order_by_a_buyer_close_to_a_store_is_refused_by_phone_location(world):
    sale = deliver_one(world)
    client.post(f"/v1/atelier/album-sales/{sale['id']}/deliver", json={"price": 1}, headers=STAFF)
    line = SimpleNamespace(kind="art", piece_id=A1, qty=1, title="Unicycle Rider")
    with pytest.raises(db.HTTPException):
        editions.check_can_buy("u-buyer", [line], "Kano", 6.45, 3.47)
    editions.check_can_buy("u-buyer", [line], "Lagos", 9.07, 7.40)  # in Lagos on paper, but the phone says Abuja


def test_the_store_is_told_when_it_is_decided_and_when_a_customer_is_coming(world, monkeypatch):
    sent = []
    monkeypatch.setattr(stores.mailer, "send", lambda to, subject, text: sent.append((to, subject)) or True)
    sale = deliver_one(world)
    client.post(f"/v1/atelier/album-sales/{sale['id']}/deliver", json={"price": 1}, headers=STAFF)
    shop = client.get("/v1/me/store", headers=SHOP).json()
    assert [n["kind"] for n in shop["notices"]][-1] == "approved" and shop["unread"] == 1 and sent[0][0] == "shop@example.test"
    holder = client.get(f"/v1/artworks/{A1}/stores").json()[0]
    assert client.post(f"/v1/artworks/{A1}/stores/{holder['storeId']}/coming", json={"name": "Amaka"}, headers=BUYER).status_code == 202
    client.post(f"/v1/artworks/{A1}/stores/{holder['storeId']}/coming", json={"name": "Amaka"}, headers=BUYER)  # the same person again: not told twice
    after = client.get("/v1/me/store", headers=SHOP).json()
    assert [n["title"] for n in after["notices"]].count("Amaka is on the way for Unicycle Rider") == 1
    assert any("on the way" in subject for _to, subject in sent)
    assert client.post(f"/v1/artworks/{A1}/stores/{holder['storeId']}/coming", json={}).status_code == 401
    assert client.post("/v1/me/store/notices/read", headers=SHOP).json()["unread"] == 0


def test_a_partner_lists_its_own_goods_and_buyers_see_the_nearest_first(world):
    partner(world)
    assert client.post("/v1/me/store/products", json={"name": "Oak table", "price": 250000, "description": "Solid oak"}, headers=SHOP).status_code == 201
    assert client.post("/v1/me/store/products", json={"name": "Chair", "price": -1}, headers=SHOP).status_code == 422
    assert client.post("/v1/me/store/products", json={"name": "Bad photo", "price": 1, "photoUrl": "https://evil.test/a.jpg"}, headers=SHOP).status_code == 422
    assert client.post("/v1/me/store/products", json={"name": "No", "price": 1}, headers=BUYER).status_code == 403
    listed = client.get("/v1/store-products", params={"lat": 6.46, "lng": 3.46}).json()
    assert listed[0]["name"] == "Oak table" and listed[0]["storeName"] == "Lekki Frames" and listed[0]["near"] is True and listed[0]["price"] == 250000
    pid = listed[0]["id"]
    client.patch(f"/v1/me/store/products/{pid}", json={"active": False}, headers=SHOP)
    assert client.get("/v1/store-products").json() == []
    client.patch(f"/v1/me/store/products/{pid}", json={"edit": True, "name": "Oak table", "price": 300000, "active": True}, headers=SHOP)
    assert client.get("/v1/store-products").json()[0]["price"] == 300000


def test_a_partner_can_set_where_its_shop_is(world):
    partner(world)
    got = client.post("/v1/me/store/location", json={"lat": 6.5, "lng": 3.4}, headers=SHOP).json()
    assert got["store"]["lat"] == 6.5
    assert client.post("/v1/me/store/location", json={"lat": 99, "lng": 3.4}, headers=SHOP).status_code == 422


def test_an_album_paid_with_paystack_is_delivered_once(world, monkeypatch):
    sale = deliver_one(world)
    asked = []
    monkeypatch.setattr(stores.paystack, "start", lambda email, naira, ref, cb, label: asked.append((email, naira, ref)) or "https://pay.test/x")
    monkeypatch.setattr(stores.paystack, "verify", lambda ref: {"status": "success", "amount": 9000000, "currency": "NGN"})
    assert client.post(f"/v1/me/store/sales/{sale['id']}/pay", json={}, headers=SHOP).status_code == 409  # no price yet
    assert client.post(f"/v1/atelier/album-sales/{sale['id']}/quote", json={"price": 90000}, headers=STAFF).status_code == 200
    assert client.post(f"/v1/me/store/sales/{sale['id']}/pay", json={}, headers=BUYER).status_code == 403
    assert client.post(f"/v1/me/store/sales/{sale['id']}/pay", json={}, headers=SHOP).json()["payUrl"] == "https://pay.test/x"
    assert asked[0][1] == 90000 and asked[0][2].startswith("uncollos-")
    done = client.post(f"/v1/me/store/sales/{sale['id']}/check", headers=SHOP).json()
    assert len(done["holdings"]) == 2 and done["sales"][0]["status"] == "delivered"
    client.post(f"/v1/me/store/sales/{sale['id']}/check", headers=SHOP)
    assert len(world["artwork_copies"]) == 2  # a second check gives nothing more
    assert client.post(f"/v1/me/store/sales/{sale['id']}/pay", json={}, headers=SHOP).status_code == 409


def test_a_payment_that_is_too_small_gives_nothing(world, monkeypatch):
    sale = deliver_one(world)
    client.post(f"/v1/atelier/album-sales/{sale['id']}/quote", json={"price": 90000}, headers=STAFF)
    monkeypatch.setattr(stores.paystack, "start", lambda *a: "https://pay.test/x")
    monkeypatch.setattr(stores.paystack, "verify", lambda ref: {"status": "success", "amount": 100, "currency": "NGN"})
    client.post(f"/v1/me/store/sales/{sale['id']}/pay", json={}, headers=SHOP)
    assert client.post(f"/v1/me/store/sales/{sale['id']}/check", headers=SHOP).json()["holdings"] == []
