"""Buying event tickets (with a pretend Paystack), and the web pages: the certificate a sticker opens, the app-link file and the
privacy pages."""

import itertools

import pytest
from fastapi.testclient import TestClient

from app import db, paystack
from app.config import settings
from app.deps import auth
from app.main import app

client = TestClient(app)
BUYER = {"Authorization": "Bearer buyer"}
OTHER = {"Authorization": "Bearer other"}
USERS = {
    "buyer": {"id": "11111111-1111-1111-1111-111111111111", "email": "amaka@example.test"},
    "other": {"id": "22222222-2222-2222-2222-222222222222", "email": "tunde@example.test"},
}
EVENT = "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee"
KIND = "dddddddd-dddd-dddd-dddd-dddddddddddd"
ART = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
CODE = "0123456789abcdef0123456789abcdef"


def matches(row, params):
    for key, want in params.items():
        if key in ("select", "order", "limit", "offset"):
            continue
        value = row.get(key)
        op, _, arg = want.partition(".")
        if want == "is.null":
            ok = value is None
        elif op == "eq":
            ok = (str(value).lower() if isinstance(value, bool) else str(value)) == arg
        elif op == "in":
            ok = str(value) in arg[1:-1].split(",")
        elif op == "gte":
            ok = str(value) >= arg
        else:
            raise AssertionError(f"the pretend database does not know {want}")
        if not ok:
            return False
    return True


@pytest.fixture(autouse=True)
def world(monkeypatch):
    tables = {name: [] for name in ("ticket_orders", "ticket_payments", "tickets", "orders", "order_items", "stores", "user_notices", "push_tokens")}
    tables["events"] = [{"id": EVENT, "title": "Opening night", "venue": "The hall", "city": "Port Harcourt", "starts_at": "2030-01-01T18:00:00+00:00",
                         "about": "", "cover_colour": "#7A4858", "image_url": None, "published": True}]
    tables["event_tickets"] = [{"id": KIND, "event_id": EVENT, "name": "Regular", "price": 5000, "quantity": 3, "sold": 0, "position": 0}]
    tables["artworks"] = [{"id": ART, "title": "Bauhaus <b>", "edition_size": 5, "creator_name": "", "image_url": "https://res.cloudinary.com/a.jpg", "created_at": "2026-12-05T00:00:00+00:00"}]
    tables["artwork_copies"] = [{"id": "c1", "artwork_id": ART, "copy_no": 3, "order_id": None, "user_id": USERS["buyer"]["id"], "sold_at": "2026-12-06T10:05:00+00:00",
                                 "qr_token": CODE, "show_owner": False, "owner_name": "", "store_id": None, "store_sold_at": None}]
    ids = itertools.count(1)
    paid: dict[str, dict] = {}
    started: list[str] = []

    def select(table, params):
        return [dict(r) for r in tables[table] if matches(r, params)][: int(params.get("limit", 1000))]

    def insert(table, row, explain=False):
        new = dict(row)
        if table == "ticket_orders":
            new = {"id": f"b0000000-0000-0000-0000-{next(ids):012d}", "status": "waiting", "created_at": "2029-01-01T00:00:00+00:00", "paid_at": None, **row}
        if table == "ticket_payments":
            new = {"paid_at": None, **row}
        tables[table].append(new)
        return dict(new)

    def update(table, params, patch):
        hit = [r for r in tables[table] if matches(r, params)]
        for r in hit:
            r.update(patch)
        return [dict(r) for r in hit]

    def delete(table, params):
        tables[table][:] = [r for r in tables[table] if not matches(r, params)]

    def start(email, naira, reference, callback_url, label):
        started.append(reference)
        return f"https://checkout.paystack.test/{reference}"

    for name, fake in (("select", select), ("insert", insert), ("update", update), ("delete", delete)):
        monkeypatch.setattr(db, name, fake)
    monkeypatch.setattr(db, "table_exists", lambda table: table in tables)
    monkeypatch.setattr(db, "column_exists", lambda table, column: True)
    monkeypatch.setattr(auth, "_get_user", lambda token: USERS[token])
    monkeypatch.setattr(settings, "paystack_secret_key", "sk_test_secret")
    monkeypatch.setattr(paystack, "start", start)
    monkeypatch.setattr(paystack, "verify", lambda reference: paid.get(reference))
    return {"tables": tables, "paid": paid, "started": started}


def buy(qty=2, total=10000, headers=BUYER):
    return client.post("/v1/tickets", json={"ticketId": KIND, "qty": qty, "expectedTotal": total, "returnUrl": "uncollos://my-tickets"}, headers=headers)


def money_in(world, naira=10000):
    world["paid"][world["started"][-1]] = {"status": "success", "amount": naira * 100, "currency": "NGN"}


def sold(world):
    return world["tables"]["event_tickets"][0]["sold"]


def test_tickets_are_yours_only_once_paystack_says_paid_and_are_counted_once(world):
    made = buy().json()
    assert made["payUrl"].startswith("https://checkout.paystack.test/") and made["order"]["status"] == "waiting" and made["order"]["codes"] == []
    order = made["order"]["id"]
    assert client.post(f"/v1/me/tickets/{order}/check", headers=BUYER).json()["status"] == "waiting"
    money_in(world)
    got = client.post(f"/v1/me/tickets/{order}/check", headers=BUYER).json()
    assert got["status"] == "paid" and len(set(got["codes"])) == 2
    client.post(f"/v1/me/tickets/{order}/check", headers=BUYER)
    assert sold(world) == 2
    assert client.get("/v1/me/tickets", headers=BUYER).json()[0]["codes"] == got["codes"]
    assert client.get("/v1/me/tickets", headers=OTHER).json() == []
    assert client.post(f"/v1/me/tickets/{order}/check", headers=OTHER).status_code == 404


def test_tickets_being_paid_for_are_held_and_the_price_and_payment_are_checked(world, monkeypatch):
    assert buy(total=1).status_code == 409  # the price shown was not the price
    assert buy(qty=11, total=55000).status_code == 422
    assert buy().status_code == 201  # two of the three are now held
    assert buy(headers=OTHER).json()["detail"] == "Only 1 left."
    monkeypatch.setattr(settings, "paystack_secret_key", "")
    assert buy(qty=1, total=5000, headers=OTHER).status_code == 503


def test_money_that_arrives_after_the_last_ticket_has_gone_is_marked_for_refund(world):
    order = buy().json()["order"]["id"]
    world["tables"]["event_tickets"][0]["sold"] = 2
    money_in(world)
    got = client.post(f"/v1/me/tickets/{order}/check", headers=BUYER).json()
    assert got["status"] == "refund" and got["codes"] == [] and sold(world) == 2


def test_a_free_ticket_is_given_at_once_and_only_once(world):
    world["tables"]["event_tickets"][0]["price"] = 0
    got = buy(qty=1, total=0).json()
    assert got["payUrl"] is None and got["order"]["status"] == "paid" and len(got["order"]["codes"]) == 1
    assert buy(qty=1, total=0).status_code == 409
    assert world["started"] == [] and sold(world) == 1


def test_the_certificate_page_is_plain_escaped_and_private(world):
    page = client.get(f"/c/{CODE}")
    assert page.status_code == 200 and "No. 3 of 5" in page.text and "Private collector" in page.text
    assert "Bauhaus &lt;b&gt;" in page.text and "Bauhaus <b>" not in page.text and "amaka" not in page.text.lower()
    assert "Get the Uncollos app" in page.text and "play.google.com/store/apps/details?id=com.blaxksheep.uncollos" in page.text
    unknown = client.get("/c/" + "f" * 32)
    assert unknown.status_code == 404 and "We do not know this code" in unknown.text


def test_android_is_told_which_app_may_open_our_links():
    got = client.get("/.well-known/assetlinks.json").json()[0]["target"]
    assert got["package_name"] == "com.blaxksheep.uncollos" and len(got["sha256_cert_fingerprints"][0].split(":")) == 32


def test_the_legal_pages_stay_off_until_switched_on(monkeypatch):
    for path in ("/privacy", "/terms", "/delete-account"):
        assert client.get(path).status_code == 404
    monkeypatch.setattr(settings, "legal_pages_live", True)
    for path in ("/privacy", "/terms", "/delete-account"):
        page = client.get(path)
        assert page.status_code == 200 and "privacy@uncollos.site" in page.text
