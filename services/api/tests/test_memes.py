"""Memes: the shop, Google Play payments checked with Google (never the phone's word), downloads only for owners, and the Atelier page."""

import io
import uuid
from datetime import datetime, timezone

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from PIL import Image

from app import audit, cloudinary_store, db, google_play, memes
from app.deps import auth
from app.main import app
from tests.test_orders import matches

client = TestClient(app)
now = lambda: datetime.now(timezone.utc).isoformat()  # noqa: E731
BOSS = {"Authorization": "Bearer boss"}
STAFF = {"Authorization": "Bearer staff"}
ADA = {"Authorization": "Bearer ada"}
BOB = {"Authorization": "Bearer bob"}
M1, M2, M3 = "71111111-1111-1111-1111-111111111111", "72222222-2222-2222-2222-222222222222", "73333333-3333-3333-3333-333333333333"
PACK = "74444444-4444-4444-4444-444444444444"


def meme(id_, title, price, live=True, cat="Funny"):
    return {"id": id_, "title": title, "category": cat, "price": price, "preview_url": f"https://p.test/{id_}.jpg", "file_public_id": f"Uncollos/memes/{id_}",
            "file_ext": "png", "ratio_w": 1, "ratio_h": 1, "is_live": live, "created_at": now()}


@pytest.fixture(autouse=True)
def world(monkeypatch):
    tables = {
        "memes": [meme(M1, "Shh", 200), meme(M2, "Wahala", 100), meme(M3, "Hidden", 500, live=False)],
        "meme_packs": [{"id": PACK, "title": "Starter", "price": 200, "is_live": True, "created_at": now()}],
        "meme_pack_items": [{"pack_id": PACK, "meme_id": M1, "sort_order": 0}, {"pack_id": PACK, "meme_id": M2, "sort_order": 1}, {"pack_id": PACK, "meme_id": M3, "sort_order": 2}],
        "meme_purchases": [], "meme_owned": [], "admin_audit": [],
    }

    def select(table, params):
        rows = [dict(r) for r in tables[table] if matches(r, params)]
        return rows[: int(params.get("limit", 1000))]

    def insert(table, row, explain=False):
        if table == "meme_purchases" and any(r["purchase_token"] == row["purchase_token"] for r in tables[table]):
            raise HTTPException(status_code=409, detail="That already exists.")
        new = {"id": str(uuid.uuid4()), "created_at": now(), **row}
        tables[table].append(new)
        return dict(new)

    def upsert(table, row, on_conflict):
        keys = on_conflict.split(",")
        for r in tables[table]:
            if all(r.get(k) == row.get(k) for k in keys):
                r.update(row)
                return dict(r)
        return insert(table, row)

    def update(table, params, patch):
        hit = [r for r in tables[table] if matches(r, params)]
        for r in hit:
            r.update(patch)
        return [dict(r) for r in hit]

    def delete(table, params):
        tables[table] = [r for r in tables[table] if not matches(r, params)]

    users = {"staff": {"id": "s1", "email": "admin@uncollos.test", "email_confirmed_at": "2026-12-01T00:00:00Z"},
             "boss": {"id": "s2", "email": "boss@uncollos.test", "email_confirmed_at": "2026-12-01T00:00:00Z"},
             "ada": {"id": "u-ada", "email": "ada@example.test"}, "bob": {"id": "u-bob", "email": "bob@example.test"}}
    monkeypatch.setattr(auth, "_get_user", lambda token: users[token])
    monkeypatch.setattr(auth.team, "role_of", lambda email: {"boss@uncollos.test": "super_admin", "admin@uncollos.test": "admin"}.get((email or "").lower()), raising=False)
    for name, fn in (("select", select), ("insert", insert), ("upsert", upsert), ("update", update), ("delete", delete)):
        monkeypatch.setattr(db, name, fn)
    monkeypatch.setattr(db, "table_exists", lambda name: True)
    monkeypatch.setattr(audit, "available", lambda: True)
    uploads = []
    monkeypatch.setattr(cloudinary_store, "upload", lambda kind, name, data, ctype, private=False: uploads.append((kind, private)) or {"url": f"https://x.test/{kind}/{name}", "public_id": f"Uncollos/{kind}/{name}"})
    monkeypatch.setattr(cloudinary_store, "destroy", lambda public_id, private=False: None)
    monkeypatch.setattr(cloudinary_store, "private_link", lambda public_id, ext, seconds=600: f"https://signed.test/{public_id}.{ext}")
    google = {"answers": {}, "consumed": []}
    monkeypatch.setattr(google_play, "configured", lambda: True)
    monkeypatch.setattr(google_play, "consume", lambda product, token: google["consumed"].append(token))

    def check(product, token):
        if token not in google["answers"]:
            raise HTTPException(status_code=402, detail="Google does not know this payment.")
        return google["answers"][token]

    monkeypatch.setattr(google_play, "check", check)
    tables["_google"], tables["_uploads"] = google, uploads
    return tables


def paid(world, token, product, kind, item, user="u-ada"):
    world["_google"]["answers"][token] = google_play.Checked(product_id=product, order_id="GPA.1", account=google_play.account_label(user),
                                                             item=google_play.item_label(kind, item), consumed=False)


def buy(token, kind="meme", item=M1, product="meme_200", headers=ADA):
    return client.post("/v1/me/memes/purchase", json={"kind": kind, "itemId": item, "productId": product, "purchaseToken": token}, headers=headers)


def test_the_shop_shows_live_memes_and_packs_with_the_servers_prices(world):
    got = client.get("/v1/memes").json()
    assert got["ready"] and got["buying"]
    assert {m["title"] for m in got["memes"]} == {"Shh", "Wahala"}
    assert {m["productId"] for m in got["memes"]} == {"meme_200", "meme_100"}
    pack = got["packs"][0]
    assert pack["count"] == 2 and pack["singlesTotal"] == 300 and pack["productId"] == "meme_200" and M3 not in pack["memeIds"]
    assert client.get(f"/v1/memes/packs/{PACK}").json()["memes"][1]["title"] == "Wahala"


def test_a_checked_payment_gives_the_meme_once_and_consumes_it(world):
    paid(world, "tok-1-xxxxxxxx", "meme_200", "meme", M1)
    res = buy("tok-1-xxxxxxxx")
    assert res.status_code == 200, res.text
    assert res.json() == {"memeIds": [M1], "already": False}
    assert world["_google"]["consumed"] == ["tok-1-xxxxxxxx"]
    again = buy("tok-1-xxxxxxxx")
    assert again.json()["already"] is True and len(world["meme_purchases"]) == 1
    assert [m["id"] for m in client.get("/v1/me/memes", headers=ADA).json()] == [M1]
    assert client.get(f"/v1/me/memes/{M1}/file", headers=ADA).json()["url"] == f"https://signed.test/Uncollos/memes/{M1}.png"


def test_only_an_owner_gets_the_clean_file(world):
    assert client.get(f"/v1/me/memes/{M1}/file", headers=ADA).status_code == 403
    assert client.get(f"/v1/me/memes/{M1}/file").status_code == 401


def test_the_phones_word_is_never_enough(world):
    assert buy("tok-unknown-xxxx").status_code == 402  # Google does not know it
    paid(world, "tok-cheap-xxxxxx", "meme_100", "meme", M2)
    assert buy("tok-cheap-xxxxxx", item=M1, product="meme_100").status_code == 402  # a ₦100 payment for a ₦200 meme
    paid(world, "tok-other-xxxxxx", "meme_200", "meme", M1)
    world["_google"]["answers"]["tok-other-xxxxxx"].item = google_play.item_label("pack", PACK)
    assert buy("tok-other-xxxxxx").status_code == 402  # paid for something else at the same price
    paid(world, "tok-bob-xxxxxxxx", "meme_200", "meme", M1, user="u-bob")
    assert buy("tok-bob-xxxxxxxx").status_code == 409  # Bob's payment sent from Ada's account
    assert world["meme_owned"] == [] and world["meme_purchases"] == []


def test_a_used_payment_cannot_be_used_by_someone_else(world):
    paid(world, "tok-2-xxxxxxxx", "meme_200", "meme", M1)
    buy("tok-2-xxxxxxxx")
    assert buy("tok-2-xxxxxxxx", headers=BOB).status_code == 409


def test_a_pack_gives_the_live_memes_in_it_on_the_day(world):
    paid(world, "tok-pack-xxxxxx", "meme_200", "pack", PACK)
    res = buy("tok-pack-xxxxxx", kind="pack", item=PACK)
    assert res.status_code == 200, res.text
    assert sorted(res.json()["memeIds"]) == sorted([M1, M2])
    assert client.get("/v1/memes").json()["packs"][0]["owned"] is False  # the public shop never knows who you are


def test_buying_is_refused_honestly_while_payments_are_off(world, monkeypatch):
    monkeypatch.setattr(google_play, "configured", lambda: False)
    assert client.get("/v1/memes").json()["buying"] is False
    assert buy("tok-3-xxxxxxxx").status_code == 503


def png(w=300, h=200):
    buf = io.BytesIO()
    Image.new("RGB", (w, h), (200, 30, 30)).save(buf, "PNG")
    return buf.getvalue()


def test_the_atelier_uploads_memes_privately_with_a_marked_preview(world):
    files = [("files", ("funny_cat.png", png(), "image/png")), ("files", ("notes.txt", b"hello", "text/plain"))]
    res = client.post("/v1/atelier/memes", data={"category": "Animals", "price": "300"}, files=files, headers=BOSS)
    assert res.status_code == 201, res.text
    got = res.json()
    assert len(got["added"]) == 1 and got["failed"][0]["name"] == "notes.txt"
    row = next(m for m in world["memes"] if m["id"] == got["added"][0])
    assert row["title"] == "Funny cat" and row["price"] == 300 and (row["ratio_w"], row["ratio_h"]) == (3, 2)
    assert ("memes", True) in world["_uploads"] and ("meme-previews", False) in world["_uploads"]
    assert any(a["action"] == "Added memes" for a in world["admin_audit"])


def test_only_a_super_admin_sets_meme_prices_and_only_the_five_prices(world):
    assert client.get("/v1/atelier/memes", headers=STAFF).status_code == 403
    assert client.patch(f"/v1/atelier/memes/{M1}", json={"price": 250}, headers=BOSS).status_code == 422
    assert client.patch(f"/v1/atelier/memes/{M1}", json={"price": 1000, "live": False}, headers=BOSS).status_code == 200
    assert world["memes"][0]["price"] == 1000 and world["memes"][0]["is_live"] is False


def test_a_pack_needs_two_known_memes_and_a_listed_price(world):
    assert client.post("/v1/atelier/meme-packs", json={"title": "Solo", "price": 200, "memeIds": [M1]}, headers=BOSS).status_code == 422
    assert client.post("/v1/atelier/meme-packs", json={"title": "Odd", "price": 150, "memeIds": [M1, M2]}, headers=BOSS).status_code == 422
    res = client.post("/v1/atelier/meme-packs", json={"title": "Duo", "price": 100, "memeIds": [M2, M1]}, headers=BOSS)
    assert res.status_code == 201, res.text
    pid = res.json()["id"]
    assert [i["meme_id"] for i in world["meme_pack_items"] if i["pack_id"] == pid] == [M2, M1]
    listed = client.get("/v1/atelier/memes", headers=BOSS).json()
    assert any(p["id"] == pid and p["memeIds"] == [M2, M1] for p in listed["packs"])


def test_the_watermark_keeps_the_shape_and_shrinks_the_preview():
    jpeg, w, h = memes.watermark(png(1600, 900))
    small = Image.open(io.BytesIO(jpeg))
    assert (w, h) == (1600, 900) and max(small.size) == memes.PREVIEW_SIDE and small.format == "JPEG"


def test_the_google_sign_in_is_a_properly_signed_request(monkeypatch):
    import base64
    import json

    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import padding, rsa

    from app.config import settings

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pem = key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()).decode()
    monkeypatch.setattr(settings, "google_play_service_account", json.dumps({"client_email": "buyer-check@x.iam.gserviceaccount.com", "private_key": pem, "token_uri": "https://oauth2.test/token"}))
    monkeypatch.setattr(google_play, "_token", {"value": "", "until": 0.0})
    sent = {}

    class Res:
        status_code = 200

        def json(self):
            return {"access_token": "ya29.test", "expires_in": 3600}

    monkeypatch.setattr(google_play._client, "post", lambda url, data=None, **kw: sent.update(url=url, data=data) or Res())
    assert google_play._access_token() == "ya29.test"
    head, claims, sig = sent["data"]["assertion"].split(".")
    pad = lambda s: base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))  # noqa: E731
    key.public_key().verify(pad(sig), f"{head}.{claims}".encode(), padding.PKCS1v15(), hashes.SHA256())
    assert json.loads(pad(claims))["scope"] == google_play.SCOPE and sent["url"] == "https://oauth2.test/token"
    assert google_play._access_token() == "ya29.test"  # kept, not asked again
