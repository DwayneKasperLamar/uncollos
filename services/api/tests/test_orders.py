"""Orders and money: the server prices them, saves them before payment, and marks them paid only on Paystack's word."""

import hashlib
import hmac
import itertools
import json

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app import catalogue, db, paystack
from app.config import settings
from app.deps import auth
from app.main import app

client = TestClient(app)
BUYER = {"Authorization": "Bearer buyer"}
OTHER = {"Authorization": "Bearer other"}
STAFF = {"Authorization": "Bearer staff"}
USERS = {
    "buyer": {"id": "11111111-1111-1111-1111-111111111111", "email": "amaka@example.test"},
    "other": {"id": "22222222-2222-2222-2222-222222222222", "email": "tunde@example.test"},
    "staff": {"id": "33333333-3333-3333-3333-333333333333", "email": "boss@uncollos.test", "email_confirmed_at": "2026-12-01T00:00:00Z"},
}
ADDRESS = {"name": "Amaka Obi", "phone": "0803 000 0000", "street": "12 Aba Road", "city": "Port Harcourt", "state": "Rivers"}
ITEM = {"artworkId": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "sizeIndex": 0, "colour": "black", "style": "classic", "qty": 1}
TOTAL = 35000 + 1500
ART = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"


def matches(row, params):
    for key, want in params.items():
        if key in ("select", "order", "limit", "offset"):
            continue
        value = row.get(key)
        if want == "is.null":
            if value is not None:
                return False
        elif want == "not.is.null":
            if value is None:
                return False
        elif want.startswith("eq."):
            if (str(value).lower() if isinstance(value, bool) else str(value)) != want[3:]:
                return False
        elif want.startswith("gte."):
            if str(value) < want[4:]:
                return False
        elif want.startswith("neq."):
            if str(value) == want[4:]:
                return False
        elif want.startswith("in.("):
            if str(value) not in want[4:-1].split(","):
                return False
    return True


@pytest.fixture(autouse=True)
def world(monkeypatch):
    tables = {"orders": [], "order_items": [], "order_payments": [], "ticket_orders": [], "ticket_payments": [], "artwork_copies": [], "stores": [], "store_album_sales": [],
              "artworks": [{"id": ART, "title": "Bauhaus", "edition_size": 5, "copies_sold": 0, "sold_out": False}]}
    ids = itertools.count(1)
    paid: dict[str, dict] = {}  # what the pretend Paystack says about each reference
    started: list[dict] = []

    def select(table, params):
        rows = [dict(r) for r in tables[table] if matches(r, params)]
        if params.get("order") == "copy_no.desc":
            rows.sort(key=lambda r: -r["copy_no"])
        return rows[int(params.get("offset", 0)):][: int(params.get("limit", 1000))]

    def insert(table, row, explain=False):
        n = next(ids)
        new = dict(row)
        if table == "orders":
            new = {"id": f"00000000-0000-0000-0000-{n:012d}", "number": f"UN-{1000 + n}", "status": "waiting", "note": "", "steps": {},
                   "created_at": "2026-12-06T10:00:00+00:00", "paid_at": None, **row}
        if table == "order_payments":
            new = {"paid_at": None, **row}
        if table == "artwork_copies":
            for other in tables[table]:  # the database's two promises: one row per copy number, and one copy per person
                if other["artwork_id"] == row["artwork_id"] and (other["copy_no"] == row["copy_no"] or other["user_id"] == row["user_id"]):
                    raise HTTPException(status_code=409, detail="That already exists.")
            new = {"id": f"c0000000-0000-0000-0000-{n:012d}", "sold_at": "2026-12-06T10:05:00+00:00", **row}
        tables[table].append(new)
        return dict(new)

    def update(table, params, patch):
        hit = [r for r in tables[table] if matches(r, params)]
        for r in hit:
            r.update(patch)
        return [dict(r) for r in hit]

    def delete(table, params):
        tables[table] = [r for r in tables[table] if not matches(r, params)]

    def lines(cart):
        return [catalogue.PricedLine("art", c.artwork_id, "Bauhaus", "16 × 20 in · Black Classic frame", None, c.qty, 35000) for c in cart]

    def start(email, naira, reference, callback_url, number):
        started.append({"email": email, "naira": naira, "reference": reference, "callback": callback_url})
        return f"https://checkout.paystack.test/{reference}"

    monkeypatch.setattr(db, "select", select)
    monkeypatch.setattr(db, "insert", insert)
    monkeypatch.setattr(db, "update", update)
    monkeypatch.setattr(db, "delete", delete)
    monkeypatch.setattr(auth, "_get_user", lambda token: USERS[token])
    monkeypatch.setattr(catalogue, "price_cart", lines)
    monkeypatch.setattr(catalogue, "list_shipping", lambda: [catalogue.ShippingArea(id="ph", name="Port Harcourt and Rivers State", how_long="Within 24 hours", fee=1500)])
    monkeypatch.setattr(settings, "paystack_secret_key", "sk_test_secret")
    monkeypatch.setattr(paystack, "start", start)
    monkeypatch.setattr(paystack, "verify", lambda reference: paid.get(reference))
    return {"tables": tables, "paid": paid, "started": started}


def place(headers=BUYER, **over):
    body = {"items": [ITEM], "address": ADDRESS, "expectedTotal": TOTAL, "returnUrl": "uncollos-preview://order/x", **over}
    return client.post("/v1/orders", json=body, headers=headers)


def money_in(world, reference, naira=TOTAL):
    world["paid"][reference] = {"status": "success", "amount": naira * 100, "currency": "NGN"}


def test_an_order_is_saved_with_the_servers_price_and_waits_for_payment(world):
    res = place()
    assert res.status_code == 201
    order = res.json()["order"]
    assert order["status"] == "waiting" and order["total"] == TOTAL and order["deliveryFee"] == 1500
    assert order["items"][0]["unitPrice"] == 35000 and order["items"][0]["qty"] == 1
    sent = world["started"][0]
    assert sent["naira"] == TOTAL and sent["email"] == "amaka@example.test"
    assert "to=uncollos-preview%3A%2F%2Forder%2Fx" in sent["callback"]


def test_ordering_needs_a_sign_in(world):
    assert client.post("/v1/orders", json={"items": [ITEM], "address": ADDRESS, "expectedTotal": TOTAL}).status_code == 401
    assert client.get("/v1/orders").status_code == 401


def test_a_price_that_moved_charges_nothing(world):
    assert place(expectedTotal=TOTAL - 500).status_code == 409
    assert world["tables"]["orders"] == [] and world["started"] == []


@pytest.mark.parametrize("missing", ["name", "phone", "street", "city", "state"])
def test_every_part_of_the_address_is_needed(world, missing):
    assert place(address={**ADDRESS, missing: "  "}).status_code == 422
    assert world["tables"]["orders"] == []


def test_without_a_paystack_key_nothing_is_ordered(world, monkeypatch):
    monkeypatch.setattr(settings, "paystack_secret_key", "")
    assert place().status_code == 503
    assert world["tables"]["orders"] == []


def test_a_stranger_link_is_never_used_to_send_the_buyer_back(world):
    place(returnUrl="https://evil.example/x")
    assert "evil" not in world["started"][0]["callback"]
    page = client.get("/paystack/return", params={"to": "javascript://alert(1)"})
    assert "javascript" not in page.text


def test_paid_only_when_paystack_says_so(world):
    order_id = place().json()["order"]["id"]
    assert client.post(f"/v1/orders/{order_id}/check", headers=BUYER).json()["status"] == "waiting"
    money_in(world, world["started"][0]["reference"])
    done = client.post(f"/v1/orders/{order_id}/check", headers=BUYER).json()
    assert done["status"] == "paid" and "paid" in done["steps"] and done["paidAt"]


def test_paying_less_than_the_total_does_not_count(world):
    order_id = place().json()["order"]["id"]
    money_in(world, world["started"][0]["reference"], naira=100)
    assert client.post(f"/v1/orders/{order_id}/check", headers=BUYER).json()["status"] == "waiting"
    assert "does not match" in world["tables"]["orders"][0]["note"]


def test_paying_twice_is_flagged_for_a_refund(world):
    order_id = place().json()["order"]["id"]
    again = client.post(f"/v1/orders/{order_id}/pay", json={"returnUrl": ""}, headers=BUYER)
    assert again.status_code == 200
    first, second = (s["reference"] for s in world["started"])
    money_in(world, first)
    money_in(world, second)
    from app import orders

    orders.apply_payment(first)
    orders.apply_payment(second)
    orders.apply_payment(second)  # told again: nothing more happens
    row = world["tables"]["orders"][0]
    assert row["status"] == "paid" and row["note"].count("Paid twice") == 1 and second in row["note"]
    assert client.post(f"/v1/orders/{order_id}/pay", json={}, headers=BUYER).status_code == 409


def signed(body: bytes) -> dict:
    return {"x-paystack-signature": hmac.new(b"sk_test_secret", body, hashlib.sha512).hexdigest(), "Content-Type": "application/json"}


def test_paystacks_message_must_be_signed(world):
    place()
    reference = world["started"][0]["reference"]
    money_in(world, reference)
    body = json.dumps({"event": "charge.success", "data": {"reference": reference}}).encode()
    assert client.post("/v1/paystack/webhook", content=body, headers={"x-paystack-signature": "0" * 128}).status_code == 401
    assert client.post("/v1/paystack/webhook", content=body).status_code == 401
    assert world["tables"]["orders"][0]["status"] == "waiting"
    assert client.post("/v1/paystack/webhook", content=body, headers=signed(body)).status_code == 200
    assert world["tables"]["orders"][0]["status"] == "paid"


def test_people_see_only_their_own_orders(world):
    order_id = place().json()["order"]["id"]
    assert [o["id"] for o in client.get("/v1/orders", headers=BUYER).json()] == [order_id]
    assert client.get("/v1/orders", headers=OTHER).json() == []
    assert client.get(f"/v1/orders/{order_id}", headers=OTHER).status_code == 404
    assert client.post(f"/v1/orders/{order_id}/check", headers=OTHER).status_code == 404


def test_staff_move_a_paid_order_along_but_cannot_declare_it_paid(world):
    order_id = place().json()["order"]["id"]
    assert client.get("/v1/atelier/orders", headers=BUYER).status_code == 404
    assert client.patch(f"/v1/atelier/orders/{order_id}", json={"status": "paid"}, headers=STAFF).status_code == 409
    money_in(world, world["started"][0]["reference"])
    client.post(f"/v1/orders/{order_id}/check", headers=BUYER)
    moved = client.patch(f"/v1/atelier/orders/{order_id}", json={"status": "ready"}, headers=STAFF).json()["orders"][0]
    assert moved["status"] == "ready" and "ready" in moved["steps"] and moved["email"] == "amaka@example.test"
    back = client.patch(f"/v1/atelier/orders/{order_id}", json={"status": "made"}, headers=STAFF).json()["orders"][0]
    assert "ready" not in back["steps"]
    cancelled = client.patch(f"/v1/atelier/orders/{order_id}", json={"status": "cancelled"}, headers=STAFF).json()["orders"][0]
    assert "refund" in cancelled["note"]


def test_sales_count_paid_orders_only(world):
    place()
    order_id = place().json()["order"]["id"]
    money_in(world, world["started"][1]["reference"])
    client.post(f"/v1/orders/{order_id}/check", headers=BUYER)
    body = client.get("/v1/atelier/sales", headers=STAFF).json()
    assert body["monthOrders"] <= 1 and body["unpaid"] == 1 and body["waitingToMake"] == 1


# ---- Limited editions: one copy per person, a fixed number of copies, a hold while paying, and sold out.

def pay(world, headers=BUYER, **over):
    """Places an order, pays it with the pretend Paystack, and asks the server to check. Returns (order id, the order as the buyer sees it)."""
    placed = place(headers=headers, **over)
    assert placed.status_code == 201, placed.text
    order_id = placed.json()["order"]["id"]
    money_in(world, world["started"][-1]["reference"])
    return order_id, client.post(f"/v1/orders/{order_id}/check", headers=headers).json()


def the_piece(world):
    return world["tables"]["artworks"][0]


def test_paying_writes_down_which_copy_it_is(world):
    _, order = pay(world)
    assert order["status"] == "paid"
    assert order["items"][0]["copyNo"] == 1 and order["items"][0]["editionSize"] == 5
    assert the_piece(world)["copies_sold"] == 1 and the_piece(world)["sold_out"] is False
    assert [c["copy_no"] for c in world["tables"]["artwork_copies"]] == [1]


def test_a_payment_heard_twice_writes_one_copy(world):
    order_id, _ = pay(world)
    client.post(f"/v1/orders/{order_id}/check", headers=BUYER)
    assert len(world["tables"]["artwork_copies"]) == 1


def test_copy_numbers_go_up_one_buyer_at_a_time(world):
    pay(world)
    _, order = pay(world, headers=OTHER)
    assert order["items"][0]["copyNo"] == 2


def test_one_copy_per_person(world):
    pay(world)
    again = place()
    assert again.status_code == 409 and "already own" in again.json()["detail"]


@pytest.mark.parametrize("items", [[{**ITEM, "qty": 2}], [ITEM, {**ITEM, "sizeIndex": 1}]])
def test_a_cart_cannot_hold_two_copies_of_one_piece(world, items):
    res = place(items=items, expectedTotal=TOTAL + 35000)
    assert res.status_code == 422 and "one copy of each piece" in res.json()["detail"]
    assert world["tables"]["orders"] == []


def test_the_last_copy_is_held_for_whoever_is_paying(world):
    the_piece(world).update(edition_size=1)
    assert place(headers=OTHER).status_code == 201
    world["tables"]["orders"][0]["created_at"] = __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat()  # started just now
    held = place()
    assert held.status_code == 409 and "being paid for" in held.json()["detail"]
    world["tables"]["orders"][0]["created_at"] = "2026-12-06T10:00:00+00:00"  # the hold has run out
    assert place().status_code == 201


def test_your_own_unpaid_order_does_not_hold_the_piece_against_you(world):
    the_piece(world).update(edition_size=1)
    place()
    world["tables"]["orders"][0]["created_at"] = __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat()
    assert place().status_code == 201


def test_the_last_copy_sells_out_and_cannot_be_ordered(world):
    the_piece(world).update(edition_size=1)
    _, order = pay(world)
    assert order["items"][0]["copyNo"] == 1 and the_piece(world)["sold_out"] is True
    gone = place(headers=OTHER)
    assert gone.status_code == 409 and "Every copy is sold" in gone.json()["detail"]


def test_two_late_payments_for_the_last_copy_give_the_second_a_refund_note(world):
    the_piece(world).update(edition_size=1)
    # both orders were made while the hold had run out, then both paid
    first = place(); second = place(headers=OTHER)
    refs = [s["reference"] for s in world["started"]]
    for ref in refs:
        money_in(world, ref)
    client.post(f"/v1/orders/{first.json()['order']['id']}/check", headers=BUYER)
    client.post(f"/v1/orders/{second.json()['order']['id']}/check", headers=OTHER)
    assert len(world["tables"]["artwork_copies"]) == 1
    assert "already full" in world["tables"]["orders"][1]["note"]


def test_my_copies_lists_what_i_own(world):
    pay(world)
    mine = client.get("/v1/me/copies", headers=BUYER).json()
    assert mine == [{"artworkId": ART, "copyNo": 1, "editionSize": 5, "title": "Bauhaus"}]
    assert client.get("/v1/me/copies", headers=OTHER).json() == []
    assert client.get("/v1/me/copies").status_code == 401


def test_product_sales_are_counted_per_kind_and_category(world, monkeypatch):
    from app import db as dbmod
    world["tables"]["categories"] = [{"id": "c1", "name": "Abstract"}]
    world["tables"]["artworks"][0]["category_id"] = "c1"
    monkeypatch.setattr(dbmod, "table_exists", lambda t: t != "meme_purchases")
    pay(world)
    place()  # never paid: not counted
    body = client.get("/v1/atelier/sales/products?period=all", headers=STAFF).json()
    art = next(k for k in body["kinds"] if k["kind"] == "art")
    assert art == {"kind": "art", "qty": 1, "total": 35000}
    assert body["categories"] == [{"kind": "art", "category": "Abstract", "qty": 1, "total": 35000}]
    assert body["top"][0]["title"] == "Bauhaus"
    assert client.get("/v1/atelier/sales/products?period=year", headers=STAFF).status_code == 422
